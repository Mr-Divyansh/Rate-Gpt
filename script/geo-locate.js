/*
 * Precise device location + place-name helpers shared by the weather page and
 * the mandi finder.
 *
 * Why this exists:
 *  - The browser's one-shot getCurrentPosition call returns the FIRST fix, which is
 *    very often a coarse Wi-Fi / mobile-tower / IP position (hundreds of metres
 *    to tens of kilometres off). getBestPosition() keeps listening and returns
 *    the most accurate fix it sees, and tells the caller how accurate it is.
 *  - Coordinates alone say nothing about WHERE the person is, so the old UI
 *    showed "Device location" and the result felt random. reversePlace() asks
 *    our own /api/v1/geo/reverse endpoint for the real place name.
 *  - resolveMandiFromPlace() matches that place against the official mandi
 *    directory by NAME (state -> district -> mandi). The directory has no
 *    coordinates, so we never claim a "nearest mandi by distance"; a mandi is
 *    only selected when its name genuinely matches, otherwise the person gets
 *    honest suggestions.
 *
 * The module has no DOM access at import time, so the pure helpers can be
 * unit-tested under plain Node.
 */

export const ACCURACY_LIMITS = Object.freeze({ precise: 100, good: 500, approximate: 5000 });

/** Above this accuracy radius we do not auto-pick a mandi (the match could be a neighbouring town). */
export const MANDI_AUTO_MAX_ACCURACY_M = 3000;
/** Above this radius we do not even pre-select a district. */
export const DISTRICT_AUTO_MAX_ACCURACY_M = 20000;

export function classifyAccuracy(meters) {
  if (!Number.isFinite(meters) || meters < 0) return "unknown";
  if (meters <= ACCURACY_LIMITS.precise) return "precise";
  if (meters <= ACCURACY_LIMITS.good) return "good";
  if (meters <= ACCURACY_LIMITS.approximate) return "approximate";
  return "coarse";
}

export function formatAccuracy(meters) {
  if (!Number.isFinite(meters) || meters < 0) return "";
  if (meters >= 1000) {
    const km = meters / 1000;
    return `±${km >= 10 ? Math.round(km) : km.toFixed(1)} km`;
  }
  return `±${Math.max(1, Math.round(meters))} m`;
}

export function formatCoordinates(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return "";
  const lat = `${Math.abs(latitude).toFixed(4)}°${latitude >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(longitude).toFixed(4)}°${longitude >= 0 ? "E" : "W"}`;
  return `${lat}, ${lon}`;
}

/** Rough bounding box of India incl. islands; only used when the geocoder gives no country. */
export function isInsideIndiaBox(latitude, longitude) {
  return latitude >= 6 && latitude <= 37.6 && longitude >= 68 && longitude <= 97.6;
}

export class LocationError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = "LocationError";
    /** permission-denied | unavailable | timeout | unsupported | insecure | aborted */
    this.code = code;
  }
}

const POSITION_ERROR_CODES = { 1: "permission-denied", 2: "unavailable", 3: "timeout" };

/**
 * Collect device fixes for a few seconds and return the most accurate one.
 *
 * Resolves as soon as a fix is at least as good as `targetAccuracy`; otherwise
 * after `patienceMs` once the best fix is `acceptableAccuracy` or better; if the
 * fixes stop improving for `stallMs`; or at `maxWaitMs` with the best fix seen.
 * Rejects with a LocationError when no usable fix arrives.
 */
export async function getBestPosition(options = {}) {
  const {
    targetAccuracy = 40,
    acceptableAccuracy = 250,
    patienceMs = 7000,
    stallMs = 9000,
    maxWaitMs = 20000,
    /** How long to wait for the person to answer the browser's permission prompt. */
    promptGraceMs = 60000,
    highAccuracy = true,
    maximumAge = 0,
    onProgress,
    signal,
    geolocation = typeof navigator !== "undefined" ? navigator.geolocation : undefined,
    now = () => Date.now(),
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
    secureContext = typeof isSecureContext === "boolean" ? isSecureContext : true,
  } = options;

  if (!secureContext) throw new LocationError("insecure");
  if (!geolocation || typeof geolocation.watchPosition !== "function") throw new LocationError("unsupported");
  if (signal?.aborted) throw new LocationError("aborted");
  const permission = options.permission ?? (await getPermissionState());

  return new Promise((resolve, reject) => {
    const startedAt = now();
    // While the permission prompt is open the clock must not run: it starts
    // when the first fix/error proves the person answered.
    let clockStart = startedAt;
    let sawCallback = false;
    let best = null;
    let fixes = 0;
    let lastImprovementAt = startedAt;
    let lastError = null;
    let watchId = null;
    let tickTimer = null;
    let settled = false;

    const snapshot = () => ({
      latitude: best.latitude,
      longitude: best.longitude,
      accuracy: best.accuracy,
      timestamp: best.timestamp,
      tier: classifyAccuracy(best.accuracy),
      fixes,
      elapsedMs: now() - startedAt,
    });

    function cleanup() {
      if (watchId !== null) {
        try { geolocation.clearWatch(watchId); } catch { /* ignore */ }
        watchId = null;
      }
      if (tickTimer !== null) clearTimer(tickTimer);
      tickTimer = null;
      signal?.removeEventListener?.("abort", onAbort);
    }

    function finish(action, value) {
      if (settled) return;
      settled = true;
      cleanup();
      action(value);
    }

    function onAbort() {
      finish(reject, new LocationError("aborted"));
    }

    function evaluate() {
      if (settled) return;
      const elapsed = now() - clockStart;
      if (best) {
        if (best.accuracy <= targetAccuracy) return finish(resolve, snapshot());
        if (elapsed >= patienceMs && best.accuracy <= acceptableAccuracy) return finish(resolve, snapshot());
        if (now() - lastImprovementAt >= stallMs) return finish(resolve, snapshot());
        if (elapsed >= maxWaitMs) return finish(resolve, snapshot());
      } else {
        const limit = permission === "prompt" && !sawCallback ? promptGraceMs : maxWaitMs;
        if (now() - startedAt >= limit) return finish(reject, lastError ?? new LocationError("timeout"));
      }
    }

    function tick() {
      evaluate();
      if (!settled) tickTimer = setTimer(tick, 400);
    }

    function onFix(position) {
      if (settled) return;
      const coords = position?.coords;
      const latitude = Number(coords?.latitude);
      const longitude = Number(coords?.longitude);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
      if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return;
      // Ignore a clearly stale cached fix some browsers deliver first.
      const timestamp = Number(position.timestamp);
      if (Number.isFinite(timestamp) && timestamp > 0 && timestamp < startedAt - 30_000) return;
      const accuracy = Number.isFinite(Number(coords.accuracy)) ? Number(coords.accuracy) : Infinity;
      if (!sawCallback) {
        sawCallback = true;
        if (permission === "prompt") {
          clockStart = now();
          lastImprovementAt = clockStart;
        }
      }
      fixes += 1;
      if (!best || accuracy < best.accuracy) {
        best = { latitude, longitude, accuracy, timestamp: Number.isFinite(timestamp) ? timestamp : now() };
        lastImprovementAt = now();
      }
      try { onProgress?.(snapshot()); } catch { /* UI callback errors must not break location */ }
      evaluate();
    }

    function onError(error) {
      if (settled) return;
      const code = POSITION_ERROR_CODES[error?.code] || "unavailable";
      if (!sawCallback) {
        sawCallback = true;
        if (permission === "prompt") clockStart = now();
      }
      lastError = new LocationError(code, error?.message);
      if (code === "permission-denied") {
        finish(reject, lastError);
      } else if (code === "timeout") {
        if (best) finish(resolve, snapshot());
        else finish(reject, lastError);
      } else if (code === "unavailable" && !best) {
        finish(reject, lastError);
      }
    }

    signal?.addEventListener?.("abort", onAbort, { once: true });
    try {
      watchId = geolocation.watchPosition(onFix, onError, {
        enableHighAccuracy: highAccuracy,
        maximumAge,
        timeout: maxWaitMs,
      });
    } catch (error) {
      return finish(reject, new LocationError("unavailable", error?.message));
    }
    tickTimer = setTimer(tick, 400);
  });
}

/** Read the geolocation permission without prompting. Returns granted | denied | prompt | unknown. */
export async function getPermissionState() {
  try {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return "unknown";
    const status = await navigator.permissions.query({ name: "geolocation" });
    return status.state || "unknown";
  } catch {
    return "unknown";
  }
}

/* ======================= reverse geocoding (our API) ======================= */

const text = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");

export function validateReversePlace(data) {
  if (!data || typeof data !== "object") throw new Error("invalid-place");
  const displayName = text(data.displayName);
  if (!displayName) throw new Error("invalid-place");
  return {
    latitude: Number(data.latitude),
    longitude: Number(data.longitude),
    locality: text(data.locality),
    subLocality: text(data.subLocality),
    subdistrict: text(data.subdistrict),
    district: text(data.district),
    state: text(data.state),
    postcode: text(data.postcode),
    country: text(data.country),
    countryCode: text(data.countryCode).toUpperCase(),
    displayName,
    attribution: text(data.attribution),
  };
}

/**
 * Look up the real place name for coordinates. Throws an Error whose `code` is
 * "no-result" (nothing mapped there), "unavailable" or "invalid".
 */
export async function reversePlace(latitude, longitude, { signal, fetchImpl = globalThis.fetch, timeoutMs = 9000 } = {}) {
  const query = new URLSearchParams({ lat: latitude.toFixed(5), lon: longitude.toFixed(5) });
  // AbortSignal.timeout()/any() are missing from older Android WebViews, so link the signals by hand.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", forwardAbort, { once: true });
  }
  const cleanup = () => {
    clearTimeout(timer);
    signal?.removeEventListener?.("abort", forwardAbort);
  };

  let response;
  let payload;
  try {
    response = await fetchImpl(`/api/v1/geo/reverse?${query}`, { signal: controller.signal, headers: { Accept: "application/json" } });
    payload = await response.json().catch(() => null);
  } catch (error) {
    if (signal?.aborted) throw Object.assign(new Error("aborted"), { code: "aborted" });
    throw Object.assign(new Error("Place lookup did not respond."), { code: "unavailable", cause: error });
  } finally {
    cleanup();
  }
  if (!response.ok || payload?.success !== true) {
    const apiCode = payload?.error?.code;
    const code = apiCode === "GEOCODER_NO_RESULT" ? "no-result" : "unavailable";
    throw Object.assign(new Error(payload?.error?.message || `Place lookup failed (HTTP ${response.status}).`), { code });
  }
  try {
    return validateReversePlace(payload.data);
  } catch {
    throw Object.assign(new Error("Place lookup returned an unexpected response."), { code: "invalid" });
  }
}

/* ===================== name matching against the directory ===================== */

const GENERIC_WORDS = /\b(bazar|bazaar|mandi|market|apmc|chowk)\b/g;
const ADMIN_WORDS = /\b(district|zila|jila|tehsil|tahsil|taluka|taluk|mandal|block|state|union territory)\b/g;

const STATE_ALIASES = new Map([
  ["orissa", "odisha"],
  ["uttaranchal", "uttarakhand"],
  ["pondicherry", "puducherry"],
  ["nct of delhi", "delhi"],
  ["national capital territory of delhi", "delhi"],
  ["new delhi", "delhi"],
  ["andaman and nicobar", "andaman and nicobar islands"],
  ["dadra and nagar haveli", "dadra and nagar haveli and daman and diu"],
  ["daman and diu", "dadra and nagar haveli and daman and diu"],
]);

export function normalizePlaceName(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’'`.]/g, "")
    .replace(/[^a-z0-9\u0900-\u097f()]+/g, " ")
    .replace(ADMIN_WORDS, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Name without bracketed qualifiers and generic words such as "bazaar"/"mandi". */
function coreName(normalized) {
  return normalized
    .replace(/\([^)]*\)/g, " ")
    .replace(GENERIC_WORDS, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalStateName(value) {
  const normalized = normalizePlaceName(value);
  return STATE_ALIASES.get(normalized) ?? normalized;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * 0..1 similarity of two place names. 1 = identical, ~0.95 = identical after
 * dropping words like "Bazaar"/"(Bageshwar)", ~0.86 = one name contains the other,
 * ~0.9/0.8 = a one/two letter spelling difference on a longer name.
 */
export function nameSimilarity(a, b, { state = false } = {}) {
  const na = state ? canonicalStateName(a) : normalizePlaceName(a);
  const nb = state ? canonicalStateName(b) : normalizePlaceName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ca = coreName(na);
  const cb = coreName(nb);
  if (!ca || !cb) return 0;
  if (ca === cb) return 0.95;
  const ta = ca.split(" ");
  const tb = cb.split(" ");
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (short.join("").length >= 4 && short.every((token) => long.includes(token))) return 0.86;
  const longest = Math.max(ca.length, cb.length);
  if (longest >= 5) {
    const distance = levenshtein(ca, cb);
    if (distance === 1) return 0.9;
    if (distance === 2 && longest >= 8) return 0.8;
  }
  return 0;
}

/** Options ranked by similarity to any of the targets (best first), score >= minScore. */
export function rankNames(targets, options, { minScore = 0.5, state = false } = {}) {
  const wanted = (Array.isArray(targets) ? targets : [targets]).filter(Boolean);
  const ranked = [];
  for (const value of options) {
    let score = 0;
    for (const target of wanted) score = Math.max(score, nameSimilarity(target, value, { state }));
    if (score >= minScore) ranked.push({ value, score });
  }
  return ranked.sort((x, y) => y.score - x.score || x.value.localeCompare(y.value));
}

/**
 * Pick one option only when the match is confident AND unambiguous.
 * Targets are tried in priority order; the first target with a confident,
 * unique best match wins.
 */
export function pickConfidentMatch(targets, options, { minScore = 0.9, margin = 0.05, state = false } = {}) {
  const list = (Array.isArray(targets) ? targets : [targets]).filter(Boolean);
  for (const target of list) {
    const ranked = rankNames([target], options, { minScore, state });
    if (!ranked.length) continue;
    const [best, second] = ranked;
    if (second && best.score - second.score < margin) continue; // ambiguous: do not guess
    return { value: best.value, score: best.score, target };
  }
  return null;
}

/**
 * Map a reverse-geocoded place onto the official state -> district -> mandi
 * directory. `loadFilters({state, district})` must return {states, districts, markets}.
 *
 * Never invents a mandi: a market is only returned when its NAME confidently
 * matches the detected bazaar/town/tehsil inside the matched district.
 */
export async function resolveMandiFromPlace(place, accuracy, loadFilters) {
  const result = {
    status: "none", // market | district | state | none | outside-india | coarse
    state: "",
    district: "",
    market: "",
    suggestions: [],
    place,
    accuracy,
    accuracyTier: classifyAccuracy(accuracy),
  };

  if (Number.isFinite(accuracy) && accuracy > DISTRICT_AUTO_MAX_ACCURACY_M) {
    result.status = "coarse";
    return result;
  }
  const outside = place.countryCode
    ? place.countryCode !== "IN"
    : !isInsideIndiaBox(place.latitude, place.longitude);
  if (outside) {
    result.status = "outside-india";
    return result;
  }

  const root = await loadFilters({});
  const stateMatch = pickConfidentMatch(place.state, root.states, { minScore: 0.8, state: true });
  if (!stateMatch) return result;
  result.state = stateMatch.value;
  result.status = "state";

  const stateData = await loadFilters({ state: result.state });
  const districtMatch = pickConfidentMatch(
    [place.district, place.subdistrict, place.locality],
    stateData.districts,
    { minScore: 0.8 },
  );
  if (!districtMatch) return result;
  result.district = districtMatch.value;
  result.status = "district";

  const districtData = await loadFilters({ state: result.state, district: result.district });
  const markets = districtData.markets;
  const targets = [place.subLocality, place.locality, place.subdistrict].filter(Boolean);
  result.suggestions = rankNames(targets, markets, { minScore: 0.5 }).slice(0, 4).map((item) => item.value);

  const withinMandiRange = !Number.isFinite(accuracy) || accuracy <= MANDI_AUTO_MAX_ACCURACY_M;
  if (!withinMandiRange) return result;
  const marketMatch = pickConfidentMatch(targets, markets, { minScore: 0.86 });
  if (marketMatch) {
    result.market = marketMatch.value;
    result.status = "market";
  }
  return result;
}
