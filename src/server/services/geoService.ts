/**
 * Reverse geocoding for the "use my location" flows (weather + mandi finder).
 *
 * A device GPS fix is only a pair of numbers. Showing "Device location" (or a
 * place guessed from a distant city) is what made detected locations feel
 * random. This service turns the coordinates into the place the person is
 * actually standing in — for example "Baijnath, Kangra, Himachal Pradesh" —
 * using OpenStreetMap Nominatim.
 *
 * Privacy / integrity rules:
 * - Coordinates are rounded to 4 decimal places (~11 m) before they leave the
 *   server and are never written to logs or a database.
 * - Results are cached in memory only (bounded, short-lived) so repeated taps
 *   do not hammer the public Nominatim instance (usage policy: <= 1 req/s).
 * - If the geocoder is unavailable or finds nothing we return an honest error;
 *   we never guess or invent a place name.
 */

export const GEOCODER_SOURCE = "OpenStreetMap Nominatim" as const;
export const GEOCODER_ATTRIBUTION = "© OpenStreetMap contributors" as const;

const DEFAULT_BASE_URL = "https://nominatim.openstreetmap.org";
const USER_AGENT = "Rate-GPT/1.0 (+https://rategpt.cv; contact: https://rategpt.cv/contact.html)";
const COORDINATE_DECIMALS = 4;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const UPSTREAM_TIMEOUT_MS = 6_000;
/** Nominatim's public instance allows at most one request per second. */
const MIN_UPSTREAM_SPACING_MS = 1_100;
const MAX_WAITING_REQUESTS = 6;

export type ReversePlace = {
  latitude: number;
  longitude: number;
  /** Village / town / city the point belongs to. */
  locality: string | null;
  /** Bazaar / neighbourhood / suburb inside the locality, when mapped. */
  subLocality: string | null;
  /** Tehsil / taluka / block (administrative level below district). */
  subdistrict: string | null;
  district: string | null;
  state: string | null;
  postcode: string | null;
  country: string | null;
  countryCode: string | null;
  /** Short, de-duplicated label such as "Baijnath, Kangra, Himachal Pradesh". */
  displayName: string;
  source: typeof GEOCODER_SOURCE;
  attribution: typeof GEOCODER_ATTRIBUTION;
  fetchedAt: string;
};

export type GeocoderErrorCode =
  | "GEOCODER_NO_RESULT"
  | "GEOCODER_UNAVAILABLE"
  | "GEOCODER_BUSY"
  | "GEOCODER_DISABLED";

export class GeocoderError extends Error {
  readonly code: GeocoderErrorCode;
  readonly httpStatus: number;

  constructor(code: GeocoderErrorCode, message: string, httpStatus: number) {
    super(message);
    this.name = "GeocoderError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

type NominatimAddress = Record<string, unknown>;

function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed.slice(0, 120) : null;
}

function firstName(address: NominatimAddress, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = cleanName(address[key]);
    if (value) return value;
  }
  return null;
}

/** Case/diacritic-insensitive comparison key used only for de-duplication. */
function dedupeKey(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ")
    .trim();
}

export function buildDisplayName(parts: ReadonlyArray<string | null | undefined>): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const cleaned = cleanName(part);
    if (!cleaned) continue;
    const key = dedupeKey(cleaned);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out.join(", ");
}

/**
 * Convert a Nominatim `address` object into Rate-GPT's place shape.
 *
 * Indian OSM data uses `state_district` for the district and `county` for the
 * tehsil/sub-district, so those are mapped explicitly instead of trusting the
 * generic English meaning of "county".
 */
export function normalizeNominatimAddress(
  address: NominatimAddress,
  latitude: number,
  longitude: number,
  now: Date = new Date(),
): ReversePlace {
  const subLocality = firstName(address, ["neighbourhood", "quarter", "suburb", "city_district", "borough"]);
  const locality = firstName(address, ["hamlet", "village", "town", "city", "municipality", "locality"]);
  const stateDistrict = cleanName(address.state_district);
  const county = cleanName(address.county);
  const district = stateDistrict ?? county ?? cleanName(address.district);
  const subdistrict = stateDistrict ? county : null;
  const state = cleanName(address.state) ?? cleanName(address.region) ?? cleanName(address.state_code);
  const countryCode = cleanName(address.country_code)?.toUpperCase() ?? null;

  const displayName = buildDisplayName([
    subLocality,
    locality ?? subdistrict,
    district,
    state,
  ]);

  return {
    latitude,
    longitude,
    locality,
    subLocality,
    subdistrict,
    district,
    state,
    postcode: cleanName(address.postcode),
    country: cleanName(address.country),
    countryCode,
    displayName,
    source: GEOCODER_SOURCE,
    attribution: GEOCODER_ATTRIBUTION,
    fetchedAt: now.toISOString(),
  };
}

export function roundCoordinate(value: number): number {
  const factor = 10 ** COORDINATE_DECIMALS;
  return Math.round(value * factor) / factor;
}

type CacheEntry = { expiresAt: number; place: ReversePlace };

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<ReversePlace>>();
let lastUpstreamAt = 0;
let waiting = 0;

export function resetGeoServiceForTests(): void {
  cache.clear();
  inFlight.clear();
  lastUpstreamAt = 0;
  waiting = 0;
}

function cacheGet(key: string, nowMs: number): ReversePlace | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= nowMs) {
    cache.delete(key);
    return null;
  }
  // Refresh insertion order so the Map behaves like a small LRU.
  cache.delete(key);
  cache.set(key, hit);
  return hit.place;
}

function cacheSet(key: string, place: ReversePlace, nowMs: number): void {
  cache.set(key, { expiresAt: nowMs + CACHE_TTL_MS, place });
  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

async function waitForUpstreamSlot(sleep: (ms: number) => Promise<void>): Promise<void> {
  if (waiting >= MAX_WAITING_REQUESTS) {
    throw new GeocoderError("GEOCODER_BUSY", "Place lookup is busy. Please try again in a moment.", 503);
  }
  waiting += 1;
  try {
    const wait = lastUpstreamAt + MIN_UPSTREAM_SPACING_MS - Date.now();
    // Reserve the slot before awaiting so concurrent callers queue up one per second.
    lastUpstreamAt = Math.max(Date.now(), lastUpstreamAt + MIN_UPSTREAM_SPACING_MS);
    if (wait > 0) await sleep(wait);
  } finally {
    waiting -= 1;
  }
}

export type ReverseGeocodeOptions = {
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
};

async function requestUpstream(
  latitude: number,
  longitude: number,
  options: ReverseGeocodeOptions,
): Promise<ReversePlace> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = (options.baseUrl ?? process.env.GEOCODER_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? (() => new Date());

  await waitForUpstreamSlot(sleep);

  const url = new URL(`${baseUrl}/reverse`);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  url.searchParams.set("zoom", "16");
  url.searchParams.set("addressdetails", "1");
  // Always English: the official mandi directory uses English names, and the
  // client matches on them. The UI shows these names as-is.
  url.searchParams.set("accept-language", "en");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? UPSTREAM_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", "Accept-Language": "en" },
      signal: controller.signal,
    });
  } catch {
    throw new GeocoderError("GEOCODER_UNAVAILABLE", "The place-name service did not respond. Please try again.", 502);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new GeocoderError(
      "GEOCODER_UNAVAILABLE",
      "The place-name service is temporarily unavailable. Please try again.",
      502,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new GeocoderError("GEOCODER_UNAVAILABLE", "The place-name service returned an unreadable response.", 502);
  }

  const record = payload as { error?: unknown; address?: unknown } | null;
  if (!record || typeof record !== "object" || record.error || typeof record.address !== "object" || record.address === null) {
    throw new GeocoderError("GEOCODER_NO_RESULT", "No place name is known for these coordinates.", 404);
  }

  const place = normalizeNominatimAddress(record.address as NominatimAddress, latitude, longitude, now());
  if (!place.displayName) {
    throw new GeocoderError("GEOCODER_NO_RESULT", "No place name is known for these coordinates.", 404);
  }
  return place;
}

/**
 * Resolve coordinates to a place. Inputs must already be validated finite
 * numbers inside the latitude/longitude ranges.
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
  options: ReverseGeocodeOptions = {},
): Promise<{ place: ReversePlace; cache: "hit" | "miss" }> {
  if (process.env.GEOCODER_DISABLED === "true") {
    throw new GeocoderError("GEOCODER_DISABLED", "Place lookup is turned off on this server.", 503);
  }

  const lat = roundCoordinate(latitude);
  const lon = roundCoordinate(longitude);
  const key = `${lat.toFixed(COORDINATE_DECIMALS)},${lon.toFixed(COORDINATE_DECIMALS)}`;
  const nowMs = (options.now ?? (() => new Date()))().getTime();

  const cached = cacheGet(key, nowMs);
  if (cached) return { place: cached, cache: "hit" };

  let pending = inFlight.get(key);
  if (!pending) {
    pending = requestUpstream(lat, lon, options)
      .then((place) => {
        cacheSet(key, place, nowMs);
        return place;
      })
      .finally(() => {
        inFlight.delete(key);
      });
    inFlight.set(key, pending);
  }
  return { place: await pending, cache: "miss" };
}
