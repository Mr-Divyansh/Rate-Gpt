/**
 * CEDA Agri-Market API service
 * 
 * CEDA (Centre for Economic Data and Analysis, Ashoka University) provides
 * an API that currently serves AGMARKNET-derived data. This is registered as
 * an alternate access/provider integration for AGMARKNET data, NOT as an
 * independent market-data source.
 * 
 * See: https://api.ceda.ashoka.edu.in/documentation/
 * 
 * Data integrity rules (per mandi-source-discovery.md and all-india-mandi-aggregation-plan.md):
 * - CEDA currently mirrors AGMARKNET data; do not double-count observations.
 * - Preserve source lineage and original record identifiers.
 * - Do not average conflicting prices silently.
 * - Do not replace missing prices with another market, crop, or date.
 * - Keep existing verified OGD/AGMARKNET ingestion working.
 * - Keep CEDA disabled for production ingestion until commercial-use permission is confirmed.
 */

import { GovernmentApiError, type MandiRecord } from "./mandiDataService";

// CEDA API base endpoint
const CEDA_BASE_URL = "https://api.ceda.ashoka.edu.in";

// Timeout configuration (matching mandiDataService patterns)
const CEDA_REQUEST_TIMEOUT_MS = 6_000;
const CEDA_MAX_ATTEMPTS = 3;
const CEDA_RETRY_BASE_DELAY_MS = 100;
const CEDA_RETRY_MAX_DELAY_MS = 2_000;

// CEDA API endpoint paths
const CEDA_ENDPOINCES = {
  prices: "/v1/prices",
  filters: "/v1/filters",
};

// Export interface for CEDA record mapping
export interface CEDARecord {
  id: string | null;
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string | null;
  grade: string | null;
  arrivalDate: string;
  minPrice: number | null;
  maxPrice: number | null;
  modalPrice: number | null;
  sourceUnit: string;
  sourceRecordId: string | null;
}

/**
 * Normalize a raw CEDA API record into a CEDARecord format.
 * Preserves original source identifiers and does not invent missing values.
 */
export function mapCedarawRecord(raw: Record<string, unknown>): CEDARecord | null {
  if (!raw || typeof raw !== "object") return null;

  const record = raw as Record<string, unknown>;

  // CEDA field mapping - based on official API documentation and scraper patterns
  const field = (lower: string, upper: string) => record[lower] ?? record[upper];

  const state = String(field("state", "State") ?? "").trim();
  const district = String(field("district", "District") ?? "").trim();
  const market = String(field("market", "Market") ?? "").trim();
  const commodity = String(field("commodity", "Commodity") ?? "").trim();
  const arrivalDate = normalizeArrivalDate(
    field("date", "Date") ?? field("arrival_date", "Arrival_Date") ?? record.date,
  );
  const minPrice = parsePrice(field("min_price", "Min_Price") ?? field("minimum_price", "Minimum_Price"));
  const maxPrice = parsePrice(field("max_price", "Max_Price") ?? field("maximum_price", "Maximum_Price"));
  const modalPrice = parsePrice(field("modal_price", "Modal_Price") ?? field("mode_price", "Mode_Price"));
  const sourceUnit = normalizeSourceUnit(field("unit", "Unit") ?? record.source_unit);

  // Validation: must have essential fields
  if (!state || !district || !market || !commodity || !arrivalDate) return null;

  // Get the source record ID if available (for lineage tracking)
  const sourceRecordId = String(record.id ?? record._id ?? "").trim() || null;

  return {
    id: sourceRecordId,
    state,
    district,
    market,
    commodity,
    variety: String(field("variety", "Variety") ?? "").trim() || null,
    grade: String(field("grade", "Grade") ?? "").trim() || null,
    arrivalDate,
    minPrice,
    maxPrice,
    modalPrice,
    sourceUnit,
    sourceRecordId,
  };
}

/**
 * Parse a price value from the API response, returning null for missing/invalid values.
 */
function parsePrice(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const normalized = String(value).replace(/,/g, "").trim();
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const price = Number(normalized);
  return Number.isFinite(price) ? price : null;
}

/**
 * Normalize a source unit value, returning "Not provided by source" if absent.
 */
function normalizeSourceUnit(value: unknown): string {
  if (typeof value !== "string") return "Not provided by source";
  const trimmed = value.trim();
  return trimmed || "Not provided by source";
}

/**
 * Normalize arrival date from various formats.
 */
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
  )
    return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Check if the CEDA API key is configured.
 * Throws a GovernmentApiError if missing or invalid, following existing patterns.
 */
function getCedApiKey(): string {
  const apiKey = process.env.CEDA_API_KEY?.trim();
  if (!apiKey || apiKey === "your_ceda_api_key_here") {
    throw new GovernmentApiError(
      "CEDA Agri-Market API is not configured. Set CEDA_API_KEY in the server environment.",
      503,
    );
  }
  return apiKey;
}

/**
 * Build the CEDA API request URL for price fetching.
 * Follows the pattern from mandiDataService.ts buildUrl function.
 */
function buildCedaPriceUrl(options: {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
}): URL {
  const url = new URL(`${CEDA_BASE_URL}${CEDA_ENDPOINCES.prices}`);

  // Add API key
  url.searchParams.set("api-key", getCedApiKey());
  url.searchParams.set("format", "json");

  // Add filter parameters if provided
  if (options.state) url.searchParams.set("state", options.state);
  if (options.district) url.searchParams.set("district", options.district);
  if (options.market) url.searchParams.set("market", options.market);
  if (options.commodity) url.searchParams.set("commodity", options.commodity);

  return url;
}

/**
 * Fetch a single page of CEDA price records.
 * Includes timeout, retry, and error handling.
 */
async function requestCedaPage(
  url: URL,
  fetcher: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  for (let attempt = 1; attempt <= CEDA_MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CEDA_REQUEST_TIMEOUT_MS);
    let response: Response;

    try {
      response = await fetcher(url, {
        method: "GET",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "User-Agent": "RateGPT-CEDA-Client/1.0",
        },
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timeout);
      if (attempt < CEDA_MAX_ATTEMPTS) {
        await delay(200 * attempt);
        continue;
      }
      if (controller.signal.aborted) {
        throw new GovernmentApiError("CEDA API request timed out.", 504);
      }
      throw new GovernmentApiError("CEDA API could not be reached.", 503);
    }

    try {
      if (response.status === 429 || response.status >= 500) {
        if (attempt < CEDA_MAX_ATTEMPTS) {
          const retryAfter = retryAfterMilliseconds(response.headers.get("retry-after"));
          const backoff = Math.min(
            CEDA_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1),
            CEDA_RETRY_MAX_DELAY_MS,
          );
          clearTimeout(timeout);
          await delay(retryAfter ?? backoff);
          continue;
        }
        throw new GovernmentApiError(
          response.status === 429
            ? "CEDA API rate limit reached. Please try again shortly."
            : "CEDA API is temporarily unavailable.",
          response.status === 429 ? 503 : 502,
          response.status,
        );
      }
      if (!response.ok) {
        throw new GovernmentApiError(
          "CEDA API rejected the price request.",
          502,
          response.status,
        );
      }

      const payload: unknown = await response.json();
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new GovernmentApiError("CEDA API returned invalid JSON.", 502);
      }
      return payload as Record<string, unknown>;
    } catch {
      if (controller.signal.aborted) {
        if (attempt < CEDA_MAX_ATTEMPTS) {
          clearTimeout(timeout);
          await delay(200 * attempt);
          continue;
        }
        throw new GovernmentApiError("CEDA API request timed out.", 504);
      }
      throw new GovernmentApiError("CEDA API request timed out.", 504);
    } finally {
      clearTimeout(timeout);
    }
  }
  throw new GovernmentApiError("CEDA API could not be reached.", 503);
}

/**
 * Delay utility for retry backoff.
 */
function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Retry-after milliseconds parser.
 */
function retryAfterMilliseconds(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, CEDA_RETRY_MAX_DELAY_MS);
  }
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.min(Math.max(0, date - Date.now()), CEDA_RETRY_MAX_DELAY_MS);
}
��/ /   C E D A   A g r i - M a r k e t   A P I   s e r v i c e   / / \ n / / \ n / /   C E D A   ( C e n t r e   f o r   E c o n o m i c   D a t a   a n d   A n a l y s i s ,   A s h o k a   U n i v e r s i t y )   p r o v i d e s \ n / /   a n   A P I   t h a t   c u r r e n t l y   s e r v e s   A G M A R K N E T - d e r i v e d   d a t a .   T h i s   i s   r e g i s t e r e d   a s \ n / /   a n   a l t e r n a t e   a c c e s s / p r o v i d e r   i n t e g r a t i o n   f o r   A G M A R K N E T   d a t a ,   N O T   a s   a n \ n / /   i n d e p e n d e n t   m a r k e t - d a t a   s o u r c e .   / / \ n / /   S e e :   h t t p s : / / a p i . c e d a . a s h o k a . e d u . i n / d o c u m e n t a t i o n /   / / \ n / / \ n / /   D a t a   i n t e g r i t y   r u l e s : \ n / /   -   C E D A   c u r r e n t l y   m i r r o r s   A G M A R K N E T   d a t a ;   d o   n o t   d o u b l e - c o u n t   o b s e r v a t i o n s . \ n / /   -   P r e s e r v e   s o u r c e   l i n e a g e   a n d   o r i g i n a l   r e c o r d   i d e n t i f i e r s . \ n / /   -   D o   n o t   a v e r a g e   c o n f l i c t i n g   p r i c e s   s i l e n t l y . \ n / /   -   D o   n o t   r e p l a c e   m i s s i n g   p r i c e s   w i t h   a n o t h e r   m a r k e t ,   c r o p ,   o r   d a t e . \ n / /   -   K e e p   e x i s t i n g   v e r i f i e d   O G D / A G M A R K N E T   i n g e s t i o n   w o r k i n g . \ n / /   -   K e e p   C E D A   d i s a b l e d   f o r   p r o d u c t i o n   i n g e s t i o n   u n t i l   c o m m e r c i a l - u s e   p e r m i s s i o n   i s   c o n f i r m e d .   / / \ n  
 