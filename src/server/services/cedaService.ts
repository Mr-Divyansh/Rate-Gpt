/**
 * CEDA Agri-Market API service
 *
 * CEDA (Centre for Economic Data and Analysis, Ashoka University) provides
 * an authenticated API that currently serves AGMARKNET-derived data. It is
 * registered as a shared-lineage mirror/fallback transport for AGMARKNET data,
 * NOT as an independent second market-price source.
 *
 * Official OpenAPI documentation: https://api.ceda.ashoka.edu.in/documentation/
 *
 * Verified live endpoints:
 * - GET  /v1/agmarknet/commodities
 * - GET  /v1/agmarknet/geographies
 * - POST /v1/agmarknet/markets
 * - POST /v1/agmarknet/prices
 *
 * Auth: Authorization: Bearer <CEDA_API_KEY> (server-side only; never exposed to clients).
 *
 * Data-integrity rules:
 * - Shared lineage ("agmarknet-current-daily-feed"): never counted as independent confirmation.
 * - Preserves "Not provided by source" when CEDA omits price units.
 * - Never invents missing prices, varieties, grades, or dates.
 * - Returns real CEDA records only when available; returns null/empty otherwise.
 */

import { GovernmentApiError, type MandiRecord } from "./mandiDataService.js";
import { MANDI_SOURCES } from "./mandiSourceContract.js";

const CEDA_BASE_URL = "https://api.ceda.ashoka.edu.in/v1";
const CEDA_REQUEST_TIMEOUT_MS = 6_000;
const CEDA_MAX_ATTEMPTS = 2;
const CEDA_RETRY_BASE_DELAY_MS = 150;
const DIRECTORY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface CedaCommodity {
  commodity_id: number;
  commodity_name: string;
}

export interface CedaDistrict {
  census_district_id: number;
  census_district_name: string;
}

export interface CedaState {
  census_state_id: number;
  census_state_name: string;
  districts: CedaDistrict[];
}

export interface CedaPriceQuery {
  commodity?: string;
  state?: string;
  district?: string;
  market?: string;
  limit?: number;
  offset?: number;
  fromDate?: string;
  toDate?: string;
}

export interface CedaFallbackRecord extends MandiRecord {
  unit_conversion_available: boolean;
  display_unit: string;
  modal_price_per_kg: number | null;
  min_price_per_kg: number | null;
  max_price_per_kg: number | null;
  fetched_at: string;
  source: string;
  source_id: string;
  price_basis: "daily-market-report";
  source_lineage_id: string | null;
  source_runtime_verified: boolean;
  source_record_id: string | null;
}

export interface CedaFallbackResult {
  records: CedaFallbackRecord[];
  meta: {
    limit: number;
    offset: number;
    nextOffset: number;
    total: number;
    hasNext: boolean;
    upstreamHasNext: boolean;
    truncated: boolean;
    source: string;
    sourceId: string;
    priceBasis: "daily-market-report";
    sourceLineageId: string | null;
    sourceRuntimeVerified: boolean;
    fetchedAt: string;
    upstreamUpdatedAt: string | null;
    cacheStatus: "live";
    freshnessStatus: string;
    fallbackUsed: true;
    fallbackNotice: string;
  };
}

let commodityCache: { expiresAt: number; items: CedaCommodity[] } | null = null;
let geographyCache: { expiresAt: number; items: CedaState[] } | null = null;

export function isCedaConfigured(): boolean {
  const key = process.env.CEDA_API_KEY?.trim();
  return Boolean(key && key !== "your_ceda_api_key_here");
}

function getCedaApiKey(): string {
  const apiKey = process.env.CEDA_API_KEY?.trim();
  if (!apiKey || apiKey === "your_ceda_api_key_here") {
    throw new GovernmentApiError(
      "CEDA Agri-Market API is not configured. Set CEDA_API_KEY in the server environment.",
      503,
    );
  }
  return apiKey;
}

function normalizeText(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function parsePrice(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
  }
  if (value === null || value === undefined || value === "") return null;
  const normalized = String(value).replace(/,/g, "").trim();
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const price = Number(normalized);
  return Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : null;
}

export function normalizeArrivalDate(rawDate: unknown): string | null {
  if (typeof rawDate !== "string" || !rawDate.trim()) return null;
  const trimmed = rawDate.trim();

  const dmyMatch = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:[T\s].*)?$/);
  if (dmyMatch) {
    return validIsoDate(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  const ymdMatch = trimmed.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})(?:[T\s].*)?$/);
  if (ymdMatch) {
    return validIsoDate(Number(ymdMatch[1]), Number(ymdMatch[2]), Number(ymdMatch[3]));
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function validIsoDate(year: number, month: number, day: number): string | null {
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isoDateDaysAgo(daysAgo: number): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() - daysAgo);
  return now.toISOString().slice(0, 10);
}

async function requestCedaJson(
  path: string,
  options: { method?: "GET" | "POST"; body?: Record<string, unknown> },
  fetcher: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const apiKey = getCedaApiKey();
  const url = `${CEDA_BASE_URL}${path}`;

  for (let attempt = 1; attempt <= CEDA_MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CEDA_REQUEST_TIMEOUT_MS);
    try {
      const response = await fetcher(url, {
        method: options.method ?? "GET",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          ...(options.body ? { "Content-Type": "application/json" } : {}),
        },
        ...(options.body ? { body: JSON.stringify(options.body) } : {}),
        signal: controller.signal,
      });

      if ((response.status === 429 || response.status >= 500) && attempt < CEDA_MAX_ATTEMPTS) {
        clearTimeout(timeout);
        await delay(CEDA_RETRY_BASE_DELAY_MS * attempt);
        continue;
      }

      if (!response.ok) {
        throw new GovernmentApiError(
          response.status === 429
            ? "CEDA API rate limit reached."
            : "CEDA API could not fulfill the fallback request.",
          response.status === 429 ? 503 : 502,
          response.status,
        );
      }

      const payload: unknown = await response.json();
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new GovernmentApiError("CEDA API returned invalid JSON.", 502);
      }
      return payload as Record<string, unknown>;
    } catch (error) {
      if (error instanceof GovernmentApiError) throw error;
      if (attempt < CEDA_MAX_ATTEMPTS) {
        await delay(CEDA_RETRY_BASE_DELAY_MS * attempt);
        continue;
      }
      throw new GovernmentApiError(
        controller.signal.aborted
          ? "CEDA API request timed out."
          : "CEDA API could not be reached.",
        controller.signal.aborted ? 504 : 503,
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new GovernmentApiError("CEDA API could not be reached.", 503);
}

function extractOutputData(payload: Record<string, unknown>): unknown[] {
  const output = payload.output;
  if (output && typeof output === "object" && !Array.isArray(output)) {
    const data = (output as Record<string, unknown>).data;
    if (Array.isArray(data)) return data;
  }
  if (Array.isArray(payload.data)) return payload.data;
  return [];
}

export async function getCedaCommodities(fetcher: typeof fetch = fetch): Promise<CedaCommodity[]> {
  if (commodityCache && Date.now() < commodityCache.expiresAt) {
    return commodityCache.items;
  }
  const payload = await requestCedaJson("/agmarknet/commodities", { method: "GET" }, fetcher);
  const items = extractOutputData(payload)
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Record<string, unknown>;
      const id = Number(row.commodity_id ?? row.id);
      const name = String(row.commodity_name ?? row.name ?? "").trim();
      return Number.isInteger(id) && name ? { commodity_id: id, commodity_name: name } : null;
    })
    .filter((item): item is CedaCommodity => item !== null);
  commodityCache = { expiresAt: Date.now() + DIRECTORY_CACHE_TTL_MS, items };
  return items;
}

export async function getCedaGeographies(fetcher: typeof fetch = fetch): Promise<CedaState[]> {
  if (geographyCache && Date.now() < geographyCache.expiresAt) {
    return geographyCache.items;
  }
  const payload = await requestCedaJson("/agmarknet/geographies", { method: "GET" }, fetcher);
  const items = extractOutputData(payload)
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Record<string, unknown>;
      const stateId = Number(row.census_state_id ?? row.state_id);
      const stateName = String(row.census_state_name ?? row.state_name ?? "").trim();
      const rawDistricts = Array.isArray(row.districts) ? row.districts : [];
      const districts = rawDistricts
        .map((d) => {
          if (!d || typeof d !== "object") return null;
          const dist = d as Record<string, unknown>;
          const id = Number(dist.census_district_id ?? dist.district_id);
          const name = String(dist.census_district_name ?? dist.district_name ?? "").trim();
          return Number.isInteger(id) && name
            ? { census_district_id: id, census_district_name: name }
            : null;
        })
        .filter((d): d is CedaDistrict => d !== null);
      return Number.isInteger(stateId) && stateName
        ? { census_state_id: stateId, census_state_name: stateName, districts }
        : null;
    })
    .filter((item): item is CedaState => item !== null);
  geographyCache = { expiresAt: Date.now() + DIRECTORY_CACHE_TTL_MS, items };
  return items;
}

function findMatchingCommodity(items: CedaCommodity[], query: string): CedaCommodity | null {
  const needle = normalizeText(query);
  if (!needle) return null;
  const exact = items.find((item) => normalizeText(item.commodity_name) === needle);
  if (exact) return exact;
  return (
    items.find((item) => normalizeText(item.commodity_name).startsWith(needle)) ??
    items.find((item) => normalizeText(item.commodity_name).includes(needle)) ??
    null
  );
}

function findMatchingState(items: CedaState[], query?: string): CedaState | null {
  if (!query) return null;
  const needle = normalizeText(query);
  if (!needle) return null;
  return (
    items.find((item) => normalizeText(item.census_state_name) === needle) ??
    items.find((item) => normalizeText(item.census_state_name).includes(needle)) ??
    null
  );
}

function findMatchingDistrict(state: CedaState | null, query?: string): CedaDistrict | null {
  if (!state || !query) return null;
  const needle = normalizeText(query);
  if (!needle) return null;
  return (
    state.districts.find((d) => normalizeText(d.census_district_name) === needle) ??
    state.districts.find((d) => normalizeText(d.census_district_name).includes(needle)) ??
    null
  );
}

async function resolveMarketId(
  commodityId: number,
  stateId: number,
  districtId: number,
  marketQuery: string,
  fetcher: typeof fetch,
): Promise<{ id: number; name: string } | null> {
  const needle = normalizeText(marketQuery);
  if (!needle) return null;
  const payload = await requestCedaJson(
    "/agmarknet/markets",
    {
      method: "POST",
      body: {
        commodity_id: commodityId,
        state_id: stateId,
        district_id: districtId,
        indicator: "price",
      },
    },
    fetcher,
  );
  const rows = extractOutputData(payload);
  const markets = rows
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const row = entry as Record<string, unknown>;
      const id = Number(row.market_id ?? row.id);
      const name = String(row.market_name ?? row.name ?? "").trim();
      return Number.isInteger(id) && name ? { id, name } : null;
    })
    .filter((item): item is { id: number; name: string } => item !== null);
  return (
    markets.find((m) => normalizeText(m.name) === needle) ??
    markets.find((m) => normalizeText(m.name).includes(needle)) ??
    null
  );
}

/**
 * Fetches real AGMARKNET-mirror price observations from CEDA when the primary
 * OGD resource is unavailable. Only invoked when CEDA_API_KEY is configured
 * and a commodity is specified so national averages are never misrepresented.
 */
export async function fetchCedaFallbackPrices(
  query: CedaPriceQuery,
  fetcher: typeof fetch = fetch,
): Promise<CedaFallbackResult | null> {
  if (!isCedaConfigured() || !query.commodity?.trim()) return null;

  const [commodities, geographies] = await Promise.all([
    getCedaCommodities(fetcher),
    getCedaGeographies(fetcher),
  ]);

  const commodity = findMatchingCommodity(commodities, query.commodity);
  if (!commodity) return null;

  const matchedState = findMatchingState(geographies, query.state);
  const matchedDistrict = findMatchingDistrict(matchedState, query.district);
  const matchedMarket =
    matchedState && matchedDistrict && query.market
      ? await resolveMarketId(
          commodity.commodity_id,
          matchedState.census_state_id,
          matchedDistrict.census_district_id,
          query.market,
          fetcher,
        ).catch(() => null)
      : null;

  const body: Record<string, unknown> = {
    commodity_id: commodity.commodity_id,
    state_id: matchedState ? matchedState.census_state_id : 0,
    from_date: query.fromDate ?? isoDateDaysAgo(30),
    to_date: query.toDate ?? isoDateDaysAgo(0),
  };
  if (matchedDistrict) body.district_id = [matchedDistrict.census_district_id];
  if (matchedMarket) body.market_id = [matchedMarket.id];

  const payload = await requestCedaJson("/agmarknet/prices", { method: "POST", body }, fetcher);
  const rawRows = extractOutputData(payload);
  if (rawRows.length === 0) return null;

  const fetchedAt = new Date().toISOString();
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
  const offset = Math.max(query.offset ?? 0, 0);

  const normalized: CedaFallbackRecord[] = [];
  for (const entry of rawRows) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const arrivalDate = normalizeArrivalDate(row.date ?? row.arrival_date);
    if (!arrivalDate) continue;
    const stateId = matchedState?.census_state_id ?? 0;
    const districtId = matchedDistrict?.census_district_id ?? 0;
    const marketId = matchedMarket?.id ?? 0;
    normalized.push({
      id: `ceda:${commodity.commodity_id}:${stateId}:${districtId}:${marketId}:${arrivalDate}`,
      state: matchedState?.census_state_name ?? "All India (CEDA aggregate)",
      district: matchedDistrict?.census_district_name ?? "All districts",
      market: matchedMarket?.name ?? "AGMARKNET mirror aggregate",
      commodity: commodity.commodity_name,
      variety: "Not provided by source",
      grade: "Not provided by source",
      arrival_date: arrivalDate,
      min_price: parsePrice(row.min_price),
      max_price: parsePrice(row.max_price),
      modal_price: parsePrice(row.modal_price),
      source_unit: "Not provided by source",
      unit_conversion_available: false,
      display_unit: "Not provided by source",
      modal_price_per_kg: null,
      min_price_per_kg: null,
      max_price_per_kg: null,
      fetched_at: fetchedAt,
      source: MANDI_SOURCES.cedaAgmarknetMirror.name,
      source_id: MANDI_SOURCES.cedaAgmarknetMirror.id,
      price_basis: "daily-market-report",
      source_lineage_id: MANDI_SOURCES.cedaAgmarknetMirror.lineageId,
      source_runtime_verified: false,
      source_record_id: null,
    });
  }

  if (normalized.length === 0) return null;
  normalized.sort((a, b) => b.arrival_date.localeCompare(a.arrival_date));

  const page = normalized.slice(offset, offset + limit);
  const hasNext = offset + limit < normalized.length;

  return {
    records: page,
    meta: {
      limit,
      offset,
      nextOffset: offset + page.length,
      total: normalized.length,
      hasNext,
      upstreamHasNext: hasNext,
      truncated: false,
      source: MANDI_SOURCES.cedaAgmarknetMirror.name,
      sourceId: MANDI_SOURCES.cedaAgmarknetMirror.id,
      priceBasis: "daily-market-report",
      sourceLineageId: MANDI_SOURCES.cedaAgmarknetMirror.lineageId,
      sourceRuntimeVerified: false,
      fetchedAt,
      upstreamUpdatedAt: null,
      cacheStatus: "live",
      freshnessStatus: "fallback-mirror",
      fallbackUsed: true,
      fallbackNotice:
        "Primary OGD feed was unavailable. Showing real records from CEDA Agri-Market API (AGMARKNET mirror), which shares upstream lineage and may lag recent daily updates.",
    },
  };
}
