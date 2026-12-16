/* Shared API access + remembered location. Endpoints are unchanged from the original build. */

import { linkedTimeoutSignal } from "./abort-signal.js";

const FILTER_CACHE_TTL_MS = 15 * 60 * 1000;
const FILTER_CACHE_PREFIX = "rategpt.filters.v2:";

function readFilterCache(key) {
  try {
    const raw = localStorage.getItem(FILTER_CACHE_PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || !entry.data || !Number.isFinite(entry.savedAt)) return null;
    return entry;
  } catch {
    return null;
  }
}

function writeFilterCache(key, data) {
  try {
    localStorage.setItem(
      FILTER_CACHE_PREFIX + key,
      JSON.stringify({ data, savedAt: Date.now() }),
    );
  } catch {
    // Storage can be unavailable or full; network loading remains functional.
  }
}

function validateFilters(data) {
  if (
    !data ||
    !Array.isArray(data.states) || !data.states.every((item) => typeof item === "string") ||
    !Array.isArray(data.districts) || !data.districts.every((item) => typeof item === "string") ||
    !Array.isArray(data.markets) || !data.markets.every((item) => typeof item === "string") ||
    !data.coverage ||
    !["catalogue", "complete", "partial"].includes(data.coverage.status) ||
    !Number.isInteger(data.coverage.pagesScanned) ||
    !Number.isInteger(data.coverage.recordsScanned) ||
    !Number.isInteger(data.coverage.maxOffset) ||
    data.coverage.maxOffset < 0 ||
    (data.coverage.total !== null &&
      (!Number.isInteger(data.coverage.total) || data.coverage.total < 0))
  ) {
    throw new Error("The market filters response has an invalid format.");
  }
  return data;
}

async function fetchFiltersFromNetwork(query, cacheKey) {
  const suffix = query.toString() ? `?${query}` : "";
  const { data } = await requestJson(`/api/v1/meta/filters${suffix}`);
  const validated = validateFilters(data);
  writeFilterCache(cacheKey, validated);
  return validated;
}

const filterRefreshes = new Map();

export async function requestJson(path, options = {}) {
  const { timeoutMs = 20_000, signal: callerSignal, ...fetchOptions } = options;
  const { signal, cleanup } = linkedTimeoutSignal(callerSignal, timeoutMs);
  try {
    const response = await fetch(path, {
      ...fetchOptions,
      signal,
      headers: { Accept: "application/json", ...fetchOptions.headers },
    });
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new Error(
        response.ok
          ? "The server returned an unexpected response."
          : `The server returned HTTP ${response.status}.`,
      );
    }
    const payload = await response.json();
    if (payload?.meta && response.headers.get("x-vercel-cache") === "HIT") {
      payload.meta.cacheStatus = "temporary-cache";
    }
    if (!response.ok || payload?.success !== true) {
      throw new Error(
        payload?.error?.message || `The request failed (HTTP ${response.status}).`,
      );
    }
    return payload;
  } finally {
    cleanup();
  }
}

export async function fetchFilters({ state = "", district = "" } = {}) {
  const query = new URLSearchParams();
  // Bypass any edge-cached responses produced when selectors were derived
  // from OGD price rows instead of the AGMARKNET administrative directory.
  query.set("directoryVersion", "2");
  if (state) query.set("state", state);
  if (district) query.set("district", district);
  const cacheKey = query.toString() || "all";
  const cached = readFilterCache(cacheKey);

  if (cached) {
    const isFresh = Date.now() - cached.savedAt < FILTER_CACHE_TTL_MS;
    if (!isFresh && !filterRefreshes.has(cacheKey)) {
      const refresh = fetchFiltersFromNetwork(query, cacheKey)
        .catch(() => null)
        .finally(() => filterRefreshes.delete(cacheKey));
      filterRefreshes.set(cacheKey, refresh);
    }
    return validateFilters(cached.data);
  }

  if (filterRefreshes.has(cacheKey)) return filterRefreshes.get(cacheKey);
  const request = fetchFiltersFromNetwork(query, cacheKey)
    .finally(() => filterRefreshes.delete(cacheKey));
  filterRefreshes.set(cacheKey, request);
  return request;
}

function validPrice(value) {
  if (value === null || value === undefined) return true;
  if (typeof value !== "number" && typeof value !== "string") return false;
  if (typeof value === "string" && value.trim() === "") return false;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0;
}

export function isPriceRecord(record) {
  if (
    record === null ||
    typeof record !== "object" ||
    typeof record.commodity !== "string" ||
    !record.commodity.trim() ||
    typeof record.market !== "string" ||
    !record.market.trim() ||
    typeof record.state !== "string" ||
    !record.state.trim() ||
    typeof record.district !== "string" ||
    !record.district.trim() ||
    typeof record.arrival_date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(record.arrival_date) ||
    typeof record.source_unit !== "string" ||
    !record.source_unit.trim() ||
    (record.variety !== null && record.variety !== undefined && typeof record.variety !== "string") ||
    (record.grade !== null && record.grade !== undefined && typeof record.grade !== "string")
  ) {
    return false;
  }

  const prices = [record.min_price, record.max_price, record.modal_price];
  return prices.every(validPrice);
}

export async function fetchPrices(params, { signal } = {}) {
  const payload = await requestJson(`/api/v1/prices?${new URLSearchParams(params)}`, { signal });
  if (!Array.isArray(payload.data) || !payload.data.every(isPriceRecord)) {
    throw new Error("The market data service returned invalid price records.");
  }
  const updatedAt = payload.meta?.upstreamUpdatedAt;
  if (
    updatedAt !== null &&
    updatedAt !== undefined &&
    (typeof updatedAt !== "string" || Number.isNaN(Date.parse(updatedAt)))
  ) {
    throw new Error("The market data service returned an invalid source update timestamp.");
  }
  return payload;
}

export async function fetchHistoricalPrices(params, { signal } = {}) {
  const payload = await requestJson(`/api/v1/prices/trend?${new URLSearchParams(params)}`, { signal });
  if (!Array.isArray(payload.data)) {
    throw new Error("The saved mandi history returned invalid price records.");
  }
  payload.data = payload.data.map((record) => ({
    ...record,
    source_unit: typeof record?.source_unit === "string" && record.source_unit.trim()
      ? record.source_unit.trim()
      : "Not provided by source",
  }));
  if (!payload.data.every(isPriceRecord)) {
    throw new Error("The saved mandi history returned invalid price records.");
  }
  const meta = payload.meta;
  if (
    !meta ||
    !Number.isInteger(meta.limit) || meta.limit < 1 ||
    !Number.isInteger(meta.offset) || meta.offset < 0 ||
    !Number.isInteger(meta.nextOffset) || meta.nextOffset < meta.offset ||
    !Number.isInteger(meta.total) || meta.total < 0 ||
    typeof meta.hasNext !== "boolean" ||
    typeof meta.upstreamHasNext !== "boolean" ||
    typeof meta.truncated !== "boolean"
  ) {
    throw new Error("The saved mandi history returned invalid pagination data.");
  }
  return payload;
}


// Convert source-aware aggregate groups to the legacy daily-row shape used by
// the existing table, CSV export and comparisons. Other price bases remain
// available through the API but are never mixed into the daily mandi table.
export function normalizeAggregatedPricePayload(payload) {
  if (!payload || !Array.isArray(payload.data) || !payload.meta) {
    throw new Error("The aggregated mandi response has an invalid format.");
  }

  const records = [];
  for (const group of payload.data) {
    if (!group || group.priceBasis !== "daily-market-report") continue;
    const selected = group.selectedObservation;
    const observation = selected?.observation;
    if (!observation || !observation.location || !observation.crop) continue;

    const sourceUnit = typeof observation.unit === "string" && observation.unit.trim()
      ? observation.unit.trim()
      : "Not provided by source";
    const sourceRecord = {
      id: [
        observation.sourceId || "unknown-source",
        observation.sourceRecordId || group.aggregateId || group.eventDate,
        observation.location.market,
        observation.crop.commodity,
      ].join(":"),
      state: observation.location.state,
      district: observation.location.district,
      market: observation.location.market,
      commodity: observation.crop.commodity,
      variety: observation.crop.variety ?? null,
      grade: observation.crop.grade ?? null,
      arrival_date: group.eventDate,
      min_price: observation.minPrice ?? null,
      max_price: observation.maxPrice ?? null,
      modal_price: observation.modalPrice ?? null,
      source_unit: sourceUnit,
      price_source_id: selected.sourceId,
      price_source_name: selected.sourceName,
      price_lineage_id: selected.lineageId,
      price_basis: group.priceBasis,
      price_freshness_status: selected.freshnessStatus,
      price_freshness_age_days: selected.freshnessAgeDays,
      price_comparison_status: group.comparisonStatus,
      price_source_count: group.sourceCount,
      price_independent_source_count: group.independentSourceCount,
      price_observation_date: group.eventDate,
      price_source_updated_at: observation.sourceUpdatedAt ?? null,
      price_fetched_at: observation.fetchedAt,
    };
    if (isPriceRecord(sourceRecord)) records.push(sourceRecord);
  }

  const meta = payload.meta;
  const updatedAt = meta.upstreamUpdatedAt;
  if (
    updatedAt !== null &&
    updatedAt !== undefined &&
    (typeof updatedAt !== "string" || Number.isNaN(Date.parse(updatedAt)))
  ) {
    throw new Error("The aggregated response has an invalid source update timestamp.");
  }
  if (
    !Number.isInteger(meta.limit) || meta.limit < 1 ||
    !Number.isInteger(meta.offset) || meta.offset < 0 ||
    !Number.isInteger(meta.nextOffset) || meta.nextOffset < meta.offset ||
    typeof meta.hasNext !== "boolean" ||
    typeof meta.upstreamHasNext !== "boolean" ||
    typeof meta.truncated !== "boolean"
  ) {
    throw new Error("The aggregated response has invalid pagination metadata.");
  }

  return {
    ...payload,
    data: records,
    meta: {
      ...meta,
      source: meta.source || "Government of India OGD / AGMARKNET",
      sourceId: meta.sourceId || null,
      fetchedAt: meta.fetchedAt || null,
      upstreamUpdatedAt: updatedAt ?? null,
      cacheStatus: meta.cacheStatus || "live",
    },
  };
}

export async function fetchAggregatedPrices(params, { signal } = {}) {
  const payload = await requestJson(
    `/api/v1/prices/aggregate?${new URLSearchParams(params)}`,
    { signal },
  );
  return normalizeAggregatedPricePayload(payload);
}

export async function fetchSyncStatus() {
  const { data } = await requestJson("/api/v1/sync-status");
  // The sync-status endpoint reports database retention/sync state, not
  // live-price freshness. Validate the fields that endpoint actually returns.
  if (!data || typeof data.storageConfigured !== "boolean" || data.retentionDays !== 15) {
    throw new Error("The sync status response has an invalid format.");
  }
  return data;
}

/* ---- remembered location (per device) ---- */
const LOCATION_KEY = "rategpt.location";
const RECENT_KEY = "rategpt.recent";

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be blocked */
  }
}

export const loadLocation = () => {
  const saved = readJson(LOCATION_KEY, null);
  return saved && typeof saved.state === "string" ? saved : null;
};
export const saveLocation = (location) => writeJson(LOCATION_KEY, location);
export const loadRecent = () => {
  const list = readJson(RECENT_KEY, []);
  return Array.isArray(list)
    ? list.filter((r) => r && r.state && r.district && r.market).slice(0, 3)
    : [];
};
export function pushRecent(entry) {
  const next = [
    entry,
    ...loadRecent().filter(
      (r) => !(r.state === entry.state && r.district === entry.district && r.market === entry.market),
    ),
  ].slice(0, 3);
  writeJson(RECENT_KEY, next);
}
