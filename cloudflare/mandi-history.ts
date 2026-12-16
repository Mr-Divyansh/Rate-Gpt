import { WORKER_BUILD_COMMIT_SHA } from "./build-info.generated.js";

interface D1Meta {
  changes?: number;
  duration?: number;
  last_row_id?: number;
  rows_read?: number;
  rows_written?: number;
  size_after?: number;
}

interface D1Result<T = Record<string, unknown>> {
  success: boolean;
  results?: T[];
  meta: D1Meta;
}

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface HistoryDatabase {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(
    statements: D1PreparedStatement[],
  ): Promise<Array<D1Result<T>>>;
}

interface Env {
  HISTORY_DB?: HistoryDatabase;
  RATE_GPT_API_ORIGIN?: string;
}

interface MandiRecord {
  id?: string | null;
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety?: string | null;
  grade?: string | null;
  arrival_date: string;
  min_price: number | null;
  max_price: number | null;
  modal_price: number | null;
  source_unit?: string | null;
}

interface PricePage {
  success: boolean;
  data: MandiRecord[];
  meta: {
    limit: number;
    offset: number;
    nextOffset: number;
    total: number | null;
    upstreamHasNext: boolean;
    truncated: boolean;
    upstreamUpdatedAt?: string | null;
  };
}

interface SyncRun {
  sync_date: string;
  status: "running" | "complete" | "partial" | "failed";
  next_offset: number;
  pages_fetched: number;
  records_seen: number;
  records_saved: number;
  source_total: number | null;
  updated_at: string;
  completed_at: string | null;
  last_error: string | null;
}

interface SourceSyncRun extends SyncRun {
  source_id: string;
}


const EXPECTED_INDIAN_REGIONS = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
  "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
  "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
  "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim",
  "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
] as const;

const STATE_LABEL_ALIASES: Record<string, string> = {
  "andaman and nicobar": "Andaman and Nicobar Islands",
  "chattisgarh": "Chhattisgarh",
  "keralam": "Kerala",
  "nct of delhi": "Delhi",
};

interface StateCoverageRow {
  state: string;
  observations: number;
  districts: number;
  markets: number;
  unknownUnits: number;
}

function buildPublishedRegionCoverage(rows: readonly StateCoverageRow[]) {
  const byRegion = new Map<string, StateCoverageRow>();
  const unexpectedStateLabels: string[] = [];
  const expected = new Set<string>(EXPECTED_INDIAN_REGIONS);
  for (const row of rows) {
    const raw = row.state.trim();
    const canonical = STATE_LABEL_ALIASES[raw.toLocaleLowerCase("en-IN")] ?? raw;
    if (!expected.has(canonical)) unexpectedStateLabels.push(raw);
    const current = byRegion.get(canonical);
    if (current) {
      current.observations += row.observations;
      current.districts += row.districts;
      current.markets += row.markets;
      current.unknownUnits += row.unknownUnits;
    } else {
      byRegion.set(canonical, { ...row, state: canonical });
    }
  }
  const regionsWithObservations = [...byRegion.values()]
    .filter((row) => row.observations > 0)
    .sort((left, right) => right.observations - left.observations || left.state.localeCompare(right.state));
  const observed = new Set(regionsWithObservations.map((row) => row.state));
  const regionsWithoutObservations = EXPECTED_INDIAN_REGIONS.filter((region) => !observed.has(region));
  return {
    expectedRegionCount: EXPECTED_INDIAN_REGIONS.length,
    regionsWithObservations,
    regionsWithoutObservations,
    unexpectedStateLabels: [...new Set(unexpectedStateLabels)].sort(),
    regionsWithObservationsCount: regionsWithObservations.length,
    regionsWithoutObservationsCount: regionsWithoutObservations.length,
    regionalPublicationCoveragePercent: Math.round(regionsWithObservations.length / EXPECTED_INDIAN_REGIONS.length * 10000) / 100,
  };
}

export function regionCoverageHelpersForTest(rows: readonly StateCoverageRow[]) {
  return buildPublishedRegionCoverage(rows);
}

const SOURCE_ID = "ogd-agmarknet-current-daily";
const SOURCE_LINEAGE_ID = "agmarknet-current-daily-feed";
const SOURCE_PRICE_BASIS = "daily-market-report";
const SOURCE_URL = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070";

const DEFAULT_API_ORIGIN = "https://rate-gpt.vercel.app";
const HISTORY_RETENTION_DAYS = 15;
const PAGE_SIZE = 100;
const MAX_PAGES_PER_BATCH = 8;
const MAX_SOURCE_OFFSET = 1_000_000;
const LOCK_ID = "national-mandi-sync";
// Cron runs every 10 minutes. The lease stays below that interval while
// leaving headroom for one bounded retry per slow upstream page.
const LOCK_DURATION_MS = 8 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 20_000;
const PRICE_PAGE_FETCH_ATTEMPTS = 2;
const PRICE_PAGE_RETRY_BASE_DELAY_MS = 250;
const PRICE_PAGE_RETRY_MAX_DELAY_MS = 1_500;

const HISTORY_SELECT = `
  SELECT
    id,
    record_key AS recordKey,
    snapshot_date AS snapshotDate,
    fetched_at AS fetchedAt,
    state,
    district,
    market,
    commodity,
    variety,
    grade,
    arrival_date,
    min_price,
    max_price,
    modal_price,
    source_unit
  FROM mandi_price_history
`;

const SOURCE_HISTORY_SELECT = `
  SELECT
    id,
    record_key AS recordKey,
    snapshot_date AS snapshotDate,
    fetched_at AS fetchedAt,
    source_updated_at AS sourceUpdatedAt,
    state,
    district,
    market,
    commodity,
    variety,
    grade,
    event_date AS arrival_date,
    min_price,
    max_price,
    modal_price,
    unit AS source_unit
  FROM mandi_source_observations
  WHERE source_id = ? AND price_basis = ?
`;

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

function indiaDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDateKey(dateKey: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Number.isInteger(days)) {
    throw new TypeError("A YYYY-MM-DD date and integer offset are required.");
  }
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateKey) {
    throw new RangeError("The supplied snapshot date is invalid.");
  }
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function retentionStartDate(now = new Date()): string {
  return shiftDateKey(indiaDateKey(now), -(HISTORY_RETENTION_DAYS - 1));
}

function isTerminal(status: string): boolean {
  return status === "complete" || status === "partial";
}

function validPrice(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function normaliseRecord(record: MandiRecord): MandiRecord | null {
  if (
    !record ||
    typeof record.state !== "string" || !record.state.trim() ||
    typeof record.district !== "string" || !record.district.trim() ||
    typeof record.market !== "string" || !record.market.trim() ||
    typeof record.commodity !== "string" || !record.commodity.trim() ||
    typeof record.arrival_date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(record.arrival_date)
  ) return null;

  return {
    id: typeof record.id === "string" ? record.id : null,
    state: record.state.trim(),
    district: record.district.trim(),
    market: record.market.trim(),
    commodity: record.commodity.trim(),
    variety: typeof record.variety === "string" ? record.variety.trim() : null,
    grade: typeof record.grade === "string" ? record.grade.trim() : null,
    arrival_date: record.arrival_date,
    min_price: validPrice(record.min_price),
    max_price: validPrice(record.max_price),
    modal_price: validPrice(record.modal_price),
    source_unit: typeof record.source_unit === "string" && record.source_unit.trim()
      ? record.source_unit.trim()
      : "Not provided by source",
  };
}

function recordIdentity(record: MandiRecord): string {
  if (record.id?.trim()) return `source:${record.id.trim()}`;
  return [
    record.state,
    record.district,
    record.market,
    record.commodity,
    record.variety ?? "",
    record.grade ?? "",
    record.arrival_date,
  ].map((value) => String(value).trim().toLocaleLowerCase()).join("|");
}

function toHistoryStatement(
  db: HistoryDatabase,
  record: MandiRecord,
  snapshotDate: string,
  fetchedAt: string,
  expiresAt: string,
): D1PreparedStatement {
  const recordKey = recordIdentity(record);
  const id = `${snapshotDate}:${recordKey}`;
  return db.prepare(`
    INSERT INTO mandi_price_history (
      id, record_key, snapshot_date, fetched_at, expires_at,
      state, district, market, commodity, variety, grade, arrival_date,
      min_price, max_price, modal_price, source_unit
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(snapshot_date, record_key) DO UPDATE SET
      fetched_at = excluded.fetched_at,
      expires_at = excluded.expires_at,
      state = excluded.state,
      district = excluded.district,
      market = excluded.market,
      commodity = excluded.commodity,
      variety = excluded.variety,
      grade = excluded.grade,
      arrival_date = excluded.arrival_date,
      min_price = excluded.min_price,
      max_price = excluded.max_price,
      modal_price = excluded.modal_price,
      source_unit = excluded.source_unit
  `).bind(
    id,
    recordKey,
    snapshotDate,
    fetchedAt,
    expiresAt,
    record.state,
    record.district,
    record.market,
    record.commodity,
    record.variety ?? null,
    record.grade ?? null,
    record.arrival_date,
    record.min_price,
    record.max_price,
    record.modal_price,
    record.source_unit ?? "Not provided by source",
  );
}

function toSourceObservationStatement(
  db: HistoryDatabase,
  record: MandiRecord,
  snapshotDate: string,
  fetchedAt: string,
  sourceUpdatedAt: string | null,
  expiresAt: string,
): D1PreparedStatement {
  const recordKey = recordIdentity(record);
  return db.prepare(`
    INSERT INTO mandi_source_observations (
      id, source_id, source_lineage_id, lineage_status, price_basis,
      source_record_id, record_key, snapshot_date, event_date,
      fetched_at, source_updated_at, source_url, expires_at,
      state, district, market, commodity, variety, grade,
      min_price, max_price, modal_price, unit
    ) VALUES (?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(source_id, snapshot_date, record_key) DO UPDATE SET
      source_lineage_id = excluded.source_lineage_id,
      lineage_status = excluded.lineage_status,
      price_basis = excluded.price_basis,
      source_record_id = excluded.source_record_id,
      event_date = excluded.event_date,
      fetched_at = excluded.fetched_at,
      source_updated_at = excluded.source_updated_at,
      source_url = excluded.source_url,
      expires_at = excluded.expires_at,
      state = excluded.state,
      district = excluded.district,
      market = excluded.market,
      commodity = excluded.commodity,
      variety = excluded.variety,
      grade = excluded.grade,
      min_price = excluded.min_price,
      max_price = excluded.max_price,
      modal_price = excluded.modal_price,
      unit = excluded.unit
    WHERE source_lineage_id IS NOT excluded.source_lineage_id
       OR lineage_status IS NOT excluded.lineage_status
       OR price_basis IS NOT excluded.price_basis
       OR source_record_id IS NOT excluded.source_record_id
       OR event_date IS NOT excluded.event_date
       OR source_updated_at IS NOT excluded.source_updated_at
       OR source_url IS NOT excluded.source_url
       OR state IS NOT excluded.state
       OR district IS NOT excluded.district
       OR market IS NOT excluded.market
       OR commodity IS NOT excluded.commodity
       OR variety IS NOT excluded.variety
       OR grade IS NOT excluded.grade
       OR min_price IS NOT excluded.min_price
       OR max_price IS NOT excluded.max_price
       OR modal_price IS NOT excluded.modal_price
       OR unit IS NOT excluded.unit
  `).bind(
    `${SOURCE_ID}:${snapshotDate}:${recordKey}`,
    SOURCE_ID,
    SOURCE_LINEAGE_ID,
    SOURCE_PRICE_BASIS,
    record.id?.trim() || null,
    recordKey,
    snapshotDate,
    record.arrival_date,
    fetchedAt,
    sourceUpdatedAt,
    SOURCE_URL,
    expiresAt,
    record.state,
    record.district,
    record.market,
    record.commodity,
    record.variety ?? null,
    record.grade ?? null,
    record.min_price,
    record.max_price,
    record.modal_price,
    record.source_unit && record.source_unit !== "Not provided by source"
      ? record.source_unit
      : null,
  );
}

async function hasSourceAwareStorage(db: HistoryDatabase): Promise<boolean> {
  const result = await db.prepare(`
    SELECT COUNT(*) AS total
    FROM sqlite_master
    WHERE type='table'
      AND name IN ('mandi_source_observations', 'mandi_source_sync_runs')
  `).first<{ total: number }>();
  return Number(result?.total ?? 0) === 2;
}

function isRetryablePricePageStatus(status: number): boolean {
  return [408, 425, 429, 500, 502, 503, 504].includes(status);
}

function retryDelayForResponse(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("Retry-After")?.trim();
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1_000, PRICE_PAGE_RETRY_MAX_DELAY_MS);
    }
    const retryAt = Date.parse(retryAfter);
    if (!Number.isNaN(retryAt)) {
      return Math.min(Math.max(0, retryAt - Date.now()), PRICE_PAGE_RETRY_MAX_DELAY_MS);
    }
  }
  return Math.min(PRICE_PAGE_RETRY_BASE_DELAY_MS * attempt, PRICE_PAGE_RETRY_MAX_DELAY_MS);
}

function waitBeforeRetry(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Fetch one bounded source page. Retry transient transport/upstream failures;
 * malformed successful responses and permanent 4xx errors fail fast.
 * The injectable fetcher makes retry behaviour testable without live services.
 */
export async function fetchPricePage(
  env: Pick<Env, "RATE_GPT_API_ORIGIN">,
  offset: number,
  fetcher: typeof fetch = fetch,
): Promise<PricePage> {
  const origin = (env.RATE_GPT_API_ORIGIN || DEFAULT_API_ORIGIN)
    .trim()
    .replace(/\/+$/, "");
  const url = new URL("/api/v1/prices", origin);
  url.searchParams.set("limit", String(PAGE_SIZE));
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("sort", "date_desc");

  let response: Response | null = null;
  for (let attempt = 1; attempt <= PRICE_PAGE_FETCH_ATTEMPTS; attempt += 1) {
    try {
      // A fresh timeout signal is required for each attempt.
      response = await fetcher(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (attempt >= PRICE_PAGE_FETCH_ATTEMPTS) throw error;
      console.warn(JSON.stringify({
        event: "mandi_history_upstream_retry",
        attempt,
        nextAttempt: attempt + 1,
        reason: "network_or_timeout",
      }));
      await waitBeforeRetry(PRICE_PAGE_RETRY_BASE_DELAY_MS * attempt);
      continue;
    }

    if (
      !response.ok &&
      isRetryablePricePageStatus(response.status) &&
      attempt < PRICE_PAGE_FETCH_ATTEMPTS
    ) {
      const delayMs = retryDelayForResponse(response, attempt);
      console.warn(JSON.stringify({
        event: "mandi_history_upstream_retry",
        attempt,
        nextAttempt: attempt + 1,
        status: response.status,
        delayMs,
      }));
      await waitBeforeRetry(delayMs);
      continue;
    }
    break;
  }

  if (!response) throw new Error("The live government price feed did not return a response.");
  const payload = await response.json().catch(() => null) as PricePage | null;
  if (!response.ok || payload?.success !== true || !Array.isArray(payload.data) || !payload.meta) {
    throw new Error(`Live government prices request failed (HTTP ${response.status}).`);
  }
  const meta = payload.meta;
  if (
    !Number.isInteger(meta.limit) || meta.limit < 1 ||
    !Number.isInteger(meta.offset) || meta.offset !== offset ||
    !Number.isInteger(meta.nextOffset) || meta.nextOffset < offset ||
    (meta.total !== null && (!Number.isInteger(meta.total) || meta.total < 0)) ||
    typeof meta.upstreamHasNext !== "boolean" ||
    typeof meta.truncated !== "boolean"
  ) {
    throw new Error("The live government price feed returned invalid pagination metadata.");
  }
  return payload;
}

function unavailableHistory(message = "Historical mandi prices are temporarily unavailable.") {
  return jsonResponse({
    success: false,
    error: { code: "HISTORY_UNAVAILABLE", message },
  }, 503);
}

export async function handleMandiHistoryRequest(
  request: Request,
  env: Env,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === "/api/v1/internal/mandi-sync" && request.method === "POST") {
    return jsonResponse({
      success: false,
      error: {
        code: "SYNC_TRIGGER_MOVED",
        message: "Daily history collection now runs on the Cloudflare Worker Cron schedule.",
      },
    }, 410);
  }

  if (url.pathname === "/api/v1/sync-status" && request.method === "GET") {
    if (!env.HISTORY_DB) {
      return jsonResponse({
        success: true,
        data: {
          mode: "live-only-degraded",
          storage: "cloudflare-d1",
          priceStorage: "cloudflare-d1-15-day",
          storageConfigured: false,
          storageAvailable: false,
          schedulerEnabled: true,
          retentionDays: HISTORY_RETENTION_DAYS,
          storedRecords: 0,
          latestSync: null,
        },
        message: "Live prices are available; history storage is not configured.",
      });
    }

    try {
      const sourceAwareStorageAvailable = await hasSourceAwareStorage(env.HISTORY_DB);
      let storedRecords = 0;
      let storedSourceObservations: number | null = null;
      let latestSync: SyncRun | SourceSyncRun | null = null;
      let sourceSyncRuns: Array<Record<string, unknown>> = [];

      if (sourceAwareStorageAvailable) {
        const cutoff = retentionStartDate(new Date());
        const [counts, runs] = await Promise.all([
          env.HISTORY_DB.prepare(`
            SELECT COALESCE(SUM(records_saved),0) AS total,
                   COALESCE(SUM(CASE WHEN source_id=? THEN records_saved ELSE 0 END),0) AS active_total
            FROM mandi_source_sync_runs
            WHERE sync_date >= ?
          `).bind(SOURCE_ID, cutoff)
            .first<{ total: number; active_total: number }>(),
          env.HISTORY_DB.prepare(`
            SELECT source_id,sync_date,status,next_offset,pages_fetched,records_seen,records_saved,
                   source_total,updated_at,completed_at,last_error
            FROM mandi_source_sync_runs
            ORDER BY sync_date DESC, source_id ASC LIMIT 100
          `).all<SourceSyncRun>(),
        ]);
        storedRecords = Number(counts?.active_total ?? 0);
        storedSourceObservations = Number(counts?.total ?? 0);
        sourceSyncRuns = (runs.results ?? []).map((run) => ({
          sourceId: run.source_id,
          date: run.sync_date,
          status: run.status,
          nextOffset: run.next_offset,
          pagesFetched: run.pages_fetched,
          recordsSeen: run.records_seen,
          recordsSaved: run.records_saved,
          sourceTotal: run.source_total,
          updatedAt: run.updated_at,
          completedAt: run.completed_at,
          lastError: run.last_error,
        }));
        const activeRun = (runs.results ?? []).find((run) => run.source_id === SOURCE_ID);
        latestSync = activeRun ?? null;
      } else {
        const [count, latest] = await Promise.all([
          env.HISTORY_DB.prepare(
            "SELECT COUNT(*) AS total FROM mandi_price_history",
          ).first<{ total: number }>(),
          env.HISTORY_DB.prepare(`
            SELECT sync_date,status,next_offset,pages_fetched,records_seen,records_saved,
                   source_total,updated_at,completed_at,last_error
            FROM mandi_sync_runs ORDER BY sync_date DESC LIMIT 1
          `).first<SyncRun>(),
        ]);
        storedRecords = Number(count?.total ?? 0);
        latestSync = latest;
      }

      return jsonResponse({
        success: true,
        data: {
          mode: "live-plus-daily-snapshots",
          storage: "cloudflare-d1",
          priceStorage: "cloudflare-d1-15-day",
          storageConfigured: true,
          storageAvailable: true,
          sourceAwareStorageAvailable,
          schedulerEnabled: true,
          retentionDays: HISTORY_RETENTION_DAYS,
          storedRecords,
          storedSourceObservations,
          sourceSyncRuns,
          latestSync: latestSync ? {
            date: latestSync.sync_date,
            status: latestSync.status,
            nextOffset: latestSync.next_offset,
            pagesFetched: latestSync.pages_fetched,
            recordsSeen: latestSync.records_seen,
            recordsSaved: latestSync.records_saved,
            sourceTotal: latestSync.source_total,
            updatedAt: latestSync.updated_at,
            completedAt: latestSync.completed_at,
            lastError: latestSync.last_error,
          } : null,
          source: "Government of India OGD / AGMARKNET",
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error(JSON.stringify({
        event: "mandi_history_status_failed",
        error: error instanceof Error ? error.message : String(error),
      }));
      return jsonResponse({
        success: true,
        data: {
          mode: "live-only-degraded",
          storage: "cloudflare-d1",
          priceStorage: "cloudflare-d1-15-day",
          storageConfigured: true,
          storageAvailable: false,
          schedulerEnabled: true,
          retentionDays: HISTORY_RETENTION_DAYS,
          storedRecords: 0,
          latestSync: null,
          source: "Government of India OGD / AGMARKNET",
          timestamp: new Date().toISOString(),
        },
        message: "Live prices are available; historical storage is temporarily unreachable.",
      });
    }
  }


  if (url.pathname === "/api/v1/prices/coverage" && request.method === "GET") {
    if (!env.HISTORY_DB) return unavailableHistory("Published price coverage is unavailable because D1 storage is not configured.");
    try {
      const sourceAwareStorageAvailable = await hasSourceAwareStorage(env.HISTORY_DB);
      const latest = sourceAwareStorageAvailable
        ? await env.HISTORY_DB.prepare(
            "SELECT MAX(snapshot_date) AS snapshot_date FROM mandi_source_observations WHERE source_id=? AND price_basis=?",
          ).bind(SOURCE_ID, SOURCE_PRICE_BASIS).first<{ snapshot_date: string | null }>()
        : await env.HISTORY_DB.prepare(
            "SELECT MAX(snapshot_date) AS snapshot_date FROM mandi_price_history",
          ).first<{ snapshot_date: string | null }>();
      const snapshotDate = latest?.snapshot_date ?? null;
      if (!snapshotDate) {
        return jsonResponse({
          success: true,
          data: {
            source: "Government of India OGD / AGMARKNET",
            sourceId: SOURCE_ID,
            coverageScope: "published-price-observations",
            snapshotDate: null,
            totalObservations: 0,
            expectedRegionCount: EXPECTED_INDIAN_REGIONS.length,
            regionsWithObservations: [],
            regionsWithoutObservations: [...EXPECTED_INDIAN_REGIONS],
            regionalPublicationCoveragePercent: 0,
            directoryComparisonAvailable: false,
          },
          message: "No daily price snapshot has been stored yet.",
        });
      }

      const table = sourceAwareStorageAvailable ? "mandi_source_observations" : "mandi_price_history";
      const unitColumn = sourceAwareStorageAvailable ? "unit" : "source_unit";
      const eventDateColumn = sourceAwareStorageAvailable ? "event_date" : "arrival_date";
      const sourceFilter = sourceAwareStorageAvailable ? "source_id=? AND price_basis=? AND " : "";
      const sourceBindings: unknown[] = sourceAwareStorageAvailable
        ? [SOURCE_ID, SOURCE_PRICE_BASIS, snapshotDate]
        : [snapshotDate];
      const [summary, stateRows] = await Promise.all([
        env.HISTORY_DB.prepare(
          `SELECT COUNT(*) AS total_observations,
                  COUNT(DISTINCT state) AS raw_state_labels,
                  COUNT(DISTINCT state || '|' || district) AS districts,
                  COUNT(DISTINCT state || '|' || district || '|' || market) AS markets,
                  COUNT(DISTINCT commodity) AS commodities,
                  SUM(CASE WHEN ${unitColumn} IS NULL OR trim(${unitColumn})='' OR lower(trim(${unitColumn}))='not provided by source' THEN 1 ELSE 0 END) AS unknown_units,
                  SUM(CASE WHEN min_price IS NULL OR max_price IS NULL OR modal_price IS NULL THEN 1 ELSE 0 END) AS incomplete_price_observations,
                  SUM(CASE WHEN min_price < 0 OR max_price < 0 OR modal_price < 0 THEN 1 ELSE 0 END) AS negative_price_observations,
                  MIN(${eventDateColumn}) AS oldest_event_date,
                  MAX(${eventDateColumn}) AS newest_event_date
           FROM ${table}
           WHERE ${sourceFilter}snapshot_date=?`
        ).bind(...sourceBindings).first<Record<string, number | string | null>>(),
        env.HISTORY_DB.prepare(
          `SELECT state, COUNT(*) AS observations,
                  COUNT(DISTINCT district) AS districts,
                  COUNT(DISTINCT market) AS markets,
                  SUM(CASE WHEN ${unitColumn} IS NULL OR trim(${unitColumn})='' OR lower(trim(${unitColumn}))='not provided by source' THEN 1 ELSE 0 END) AS unknown_units
           FROM ${table}
           WHERE ${sourceFilter}snapshot_date=?
           GROUP BY state ORDER BY observations DESC, state ASC`
        ).bind(...sourceBindings).all<{ state: string; observations: number; districts: number; markets: number; unknown_units: number }>(),
      ]);
      const regional = buildPublishedRegionCoverage((stateRows.results ?? []).map((row) => ({
        state: row.state,
        observations: Number(row.observations ?? 0),
        districts: Number(row.districts ?? 0),
        markets: Number(row.markets ?? 0),
        unknownUnits: Number(row.unknown_units ?? 0),
      })));
      const totalObservations = Number(summary?.total_observations ?? 0);
      const unknownUnits = Number(summary?.unknown_units ?? 0);
      return jsonResponse({
        success: true,
        data: {
          source: "Government of India OGD / AGMARKNET",
          sourceId: SOURCE_ID,
          coverageScope: "published-price-observations",
          coverageStatus: regional.regionsWithoutObservationsCount > 0 ? "partial" : "regional-publication-observed",
          snapshotDate,
          totalObservations,
          rawStateLabelCount: Number(summary?.raw_state_labels ?? 0),
          regionsWithObservations: regional.regionsWithObservations,
          regionsWithObservationsCount: regional.regionsWithObservationsCount,
          regionsWithoutObservations: regional.regionsWithoutObservations,
          regionsWithoutObservationsCount: regional.regionsWithoutObservationsCount,
          expectedRegionCount: regional.expectedRegionCount,
          regionalPublicationCoveragePercent: regional.regionalPublicationCoveragePercent,
          unexpectedStateLabels: regional.unexpectedStateLabels,
          districts: Number(summary?.districts ?? 0),
          markets: Number(summary?.markets ?? 0),
          commodities: Number(summary?.commodities ?? 0),
          unknownUnitObservations: unknownUnits,
          unknownUnitPercent: totalObservations > 0 ? Math.round(unknownUnits / totalObservations * 10000) / 100 : 0,
          incompletePriceObservations: Number(summary?.incomplete_price_observations ?? 0),
          negativePriceObservations: Number(summary?.negative_price_observations ?? 0),
          oldestEventDate: summary?.oldest_event_date ?? null,
          newestEventDate: summary?.newest_event_date ?? null,
          directoryComparisonAvailable: false,
          marketsWithoutObservation: null,
          interpretation: "This endpoint reports records published by the active price source in the selected national snapshot. A region absent here has no observation in this snapshot; this does not mean its mandi is closed, unregistered or permanently unsupported. Market-level gaps require a separate join with the administrative mandi directory.",
          timestamp: new Date().toISOString(),
        },
        message: "Published mandi price source coverage",
      });
    } catch (error) {
      console.error(JSON.stringify({ event: "mandi_price_coverage_failed", error: error instanceof Error ? error.message : String(error) }));
      return unavailableHistory("Published price coverage is temporarily unavailable.");
    }
  }

  if (url.pathname === "/api/v1/prices/trend" && request.method === "GET") {
    if (!env.HISTORY_DB) return unavailableHistory("Historical storage is not configured.");

    const today = indiaDateKey();
    const retentionStart = shiftDateKey(today, -(HISTORY_RETENTION_DAYS - 1));
    const requestedSnapshotDate = url.searchParams.get("snapshotDate")?.trim() ?? "";
    const days = Number(url.searchParams.get("days") ?? HISTORY_RETENTION_DAYS);
    const limit = Number(url.searchParams.get("limit") ?? 10);
    const offset = Number(url.searchParams.get("offset") ?? 0);
    if (
      !Number.isInteger(days) || days < 1 || days > HISTORY_RETENTION_DAYS ||
      !Number.isInteger(limit) || limit < 1 || limit > 5_000 ||
      !Number.isInteger(offset) || offset < 0 || offset > MAX_SOURCE_OFFSET
    ) {
      return jsonResponse({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid historical price query." },
      }, 400);
    }

    if (requestedSnapshotDate) {
      try {
        shiftDateKey(requestedSnapshotDate, 0);
      } catch {
        return jsonResponse({
          success: false,
          error: { code: "VALIDATION_ERROR", message: "Choose a valid snapshot date." },
        }, 400);
      }
      if (requestedSnapshotDate < retentionStart || requestedSnapshotDate > today) {
        return jsonResponse({
          success: false,
          error: {
            code: "DATE_OUT_OF_RANGE",
            message: "Saved prices are available only within the rolling 15-day history window.",
          },
        }, 400);
      }
    }

    try {
      const sourceAwareStorageAvailable = await hasSourceAwareStorage(env.HISTORY_DB);
      const where = [requestedSnapshotDate ? "snapshot_date = ?" : "snapshot_date >= ?"];
      const fromDate = requestedSnapshotDate || shiftDateKey(today, -(days - 1));
      const toDate = requestedSnapshotDate || today;
      const filterValues: unknown[] = [fromDate];

      for (const field of ["state", "district", "market", "commodity"] as const) {
        const value = url.searchParams.get(field)?.trim();
        if (!value) continue;
        if (field === "commodity") {
          where.push("commodity LIKE ? COLLATE NOCASE");
          filterValues.push(`%${value}%`);
        } else {
          where.push(`${field} = ?`);
          filterValues.push(value);
        }
      }

      const sort = url.searchParams.get("sort") ?? "date_desc";
      const orderBy = sort === "modal_price_asc"
        ? "modal_price IS NULL ASC, modal_price ASC, commodity ASC"
        : sort === "modal_price_desc"
          ? "modal_price IS NULL ASC, modal_price DESC, commodity ASC"
          : sort === "commodity_asc"
            ? "commodity COLLATE NOCASE ASC, arrival_date DESC"
            : "arrival_date DESC, commodity ASC";

      const sourceBindings: unknown[] = sourceAwareStorageAvailable
        ? [SOURCE_ID, SOURCE_PRICE_BASIS]
        : [];
      const query = sourceAwareStorageAvailable
        ? `${SOURCE_HISTORY_SELECT} AND ${where.join(" AND ")}`
        : `${HISTORY_SELECT} WHERE ${where.join(" AND ")}`;
      const countPrefix = sourceAwareStorageAvailable ? "source_id=? AND price_basis=? AND " : "";
      const table = sourceAwareStorageAvailable ? "mandi_source_observations" : "mandi_price_history";
      const countSql = `SELECT COUNT(*) AS total FROM ${table} WHERE ${countPrefix}${where.join(" AND ")}`;
      const values = [...sourceBindings, ...filterValues];
      const [result, total] = await Promise.all([
        env.HISTORY_DB.prepare(`
          ${query}
          ORDER BY ${orderBy}, state ASC, market ASC
          LIMIT ? OFFSET ?
        `).bind(...values, limit, offset).all<Record<string, unknown>>(),
        env.HISTORY_DB.prepare(countSql).bind(...values).first<{ total: number }>(),
      ]);
      const records = (result.results ?? []).map((row) => ({
        ...row,
        snapshotDate: row.snapshotDate,
        fetchedAt: row.fetchedAt,
        sourceUpdatedAt: typeof row.sourceUpdatedAt === "string" ? row.sourceUpdatedAt : null,
        source_unit: typeof row.source_unit === "string" && row.source_unit.trim()
          ? row.source_unit.trim()
          : "Not provided by source",
        min_price: row.min_price === null ? null : Number(row.min_price),
        max_price: row.max_price === null ? null : Number(row.max_price),
        modal_price: row.modal_price === null ? null : Number(row.modal_price),
      }));
      const totalRecords = Number(total?.total ?? 0);
      const nextOffset = offset + records.length;
      return jsonResponse({
        success: true,
        data: records,
        meta: {
          count: records.length,
          limit,
          offset,
          nextOffset,
          total: totalRecords,
          hasNext: nextOffset < totalRecords,
          upstreamHasNext: nextOffset < totalRecords,
          truncated: false,
          snapshotDate: requestedSnapshotDate || null,
          fromDate,
          toDate,
          days,
          retentionDays: HISTORY_RETENTION_DAYS,
          fetchedAt: typeof records[0]?.fetchedAt === "string" ? records[0].fetchedAt : null,
          upstreamUpdatedAt: typeof records[0]?.sourceUpdatedAt === "string" ? records[0].sourceUpdatedAt : null,
          cacheStatus: "stored-history",
          freshnessStatus: "Saved Cloudflare D1 snapshot; this is historical data, not a live quote.",
          source: "Rate-GPT daily Cloudflare D1 snapshots of Government of India OGD / AGMARKNET observations",
          sourceId: SOURCE_ID,
        },
        message: "Historical mandi prices retrieved",
      });
    } catch (error) {
      console.error(JSON.stringify({
        event: "mandi_history_query_failed",
        error: error instanceof Error ? error.message : String(error),
      }));
      return unavailableHistory();
    }
  }

  if (url.pathname === "/api/v1/" && request.method === "GET") {
    const origin = (env.RATE_GPT_API_ORIGIN || DEFAULT_API_ORIGIN)
      .trim()
      .replace(/\/+$/, "");
    try {
      const upstream = await fetch(new URL("/api/v1/", origin), {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const payload = await upstream.json().catch(() => null) as {
        success?: boolean;
        data?: Record<string, unknown>;
        [key: string]: unknown;
      } | null;
      if (!upstream.ok || !payload?.data) return jsonResponse(payload, upstream.status);
      payload.data.priceStorage = "cloudflare-d1-15-day";
      payload.data.priceDataMode = "live-plus-daily-snapshots";
      payload.data.description = "Live government-reported mandi prices with a rolling 15-day snapshot history stored in Cloudflare D1.";
      payload.data.historyStorage = "Cloudflare D1";
      payload.data.scheduler = "Cloudflare Worker Cron: every 10 minutes";
      if (payload.data.endpoints && typeof payload.data.endpoints === "object") {
        delete (payload.data.endpoints as Record<string, unknown>).historySync;
      }
      payload.data.openapi = "https://rategpt.cv/openapi.json";
      payload.data.documentation = "https://rategpt.cv/docs/api.md";
      const originCommitSha =
        typeof payload.data.commitSha === "string" ? payload.data.commitSha : null;
      payload.data.originCommitSha = originCommitSha;
      payload.data.workerCommitSha = WORKER_BUILD_COMMIT_SHA;
      if (WORKER_BUILD_COMMIT_SHA) {
        payload.data.commitSha = WORKER_BUILD_COMMIT_SHA;
      }
      payload.data.llms = "https://rategpt.cv/llms.txt";
      return jsonResponse(payload, upstream.status);
    } catch {
      return jsonResponse({
        success: false,
        error: { code: "UPSTREAM_UNAVAILABLE", message: "The Rate-GPT API is temporarily unavailable." },
      }, 502);
    }
  }

  return null;
}

export async function runMandiHistorySyncBatch(
  env: Env,
  scheduledAt = new Date(),
): Promise<Record<string, unknown>> {
  const db = env.HISTORY_DB;
  if (!db) throw new Error("Cloudflare D1 history binding is missing.");

  const now = new Date();
  const snapshotDate = indiaDateKey(scheduledAt);
  const lockUntil = new Date(now.getTime() + LOCK_DURATION_MS).toISOString();
  const epoch = "1970-01-01T00:00:00.000Z";

  // Avoid any lock writes once today's snapshot is terminal. This keeps the
  // ten-minute Cron from consuming D1 write quota for an already-complete day.
  const sourceAwareStorageAvailable = await hasSourceAwareStorage(db);
  const preflightRun = sourceAwareStorageAvailable
    ? await db.prepare(
        "SELECT * FROM mandi_source_sync_runs WHERE source_id=? AND sync_date=?",
      ).bind(SOURCE_ID, snapshotDate).first<SourceSyncRun>()
    : await db.prepare(
        "SELECT * FROM mandi_sync_runs WHERE sync_date=?",
      ).bind(snapshotDate).first<SyncRun>();
  if (preflightRun && isTerminal(preflightRun.status)) {
    return {
      status: "already-complete",
      syncDate: snapshotDate,
      nextOffset: preflightRun.next_offset,
      pagesFetched: preflightRun.pages_fetched,
      recordsSaved: preflightRun.records_saved,
      sourceTotal: preflightRun.source_total,
      message: `Today's national mandi snapshot is already ${preflightRun.status}.`,
    };
  }

  await db.prepare(
    "INSERT OR IGNORE INTO mandi_sync_locks(lock_id,lock_until) VALUES(?,?)",
  ).bind(LOCK_ID, epoch).run();
  const acquired = await db.prepare(
    "UPDATE mandi_sync_locks SET lock_until=? WHERE lock_id=? AND lock_until<=?",
  ).bind(lockUntil, LOCK_ID, now.toISOString()).run();
  if (Number(acquired.meta?.changes ?? 0) !== 1) {
    return { status: "busy", syncDate: snapshotDate, message: "Another national mandi sync batch is already running." };
  }

  try {
    if (sourceAwareStorageAvailable) {
      await db.prepare(`
        INSERT OR IGNORE INTO mandi_source_sync_runs (
          source_id,sync_date,status,next_offset,pages_fetched,records_seen,records_saved,
          source_total,updated_at,completed_at,last_error
        ) VALUES (?, ?, 'running', 0, 0, 0, 0, NULL, ?, NULL, NULL)
      `).bind(SOURCE_ID, snapshotDate, now.toISOString()).run();
    } else {
      await db.prepare(`
        INSERT OR IGNORE INTO mandi_sync_runs (
          sync_date,status,next_offset,pages_fetched,records_seen,records_saved,
          source_total,updated_at,completed_at,last_error
        ) VALUES (?, 'running', 0, 0, 0, 0, NULL, ?, NULL, NULL)
      `).bind(snapshotDate, now.toISOString()).run();
    }

    const readActiveRun = () => sourceAwareStorageAvailable
      ? db.prepare(
          "SELECT * FROM mandi_source_sync_runs WHERE source_id=? AND sync_date=?",
        ).bind(SOURCE_ID, snapshotDate).first<SourceSyncRun>()
      : db.prepare(
          "SELECT * FROM mandi_sync_runs WHERE sync_date=?",
        ).bind(snapshotDate).first<SyncRun>();
    let run = await readActiveRun();
    if (!run) throw new Error("Could not initialise the daily D1 sync record.");

    if (isTerminal(run.status)) {
      return {
        status: "already-complete",
        syncDate: snapshotDate,
        nextOffset: run.next_offset,
        pagesFetched: run.pages_fetched,
        recordsSaved: run.records_saved,
        sourceTotal: run.source_total,
        message: `Today's national mandi snapshot is already ${run.status}.`,
      };
    }

    if (run.status === "failed") {
      if (sourceAwareStorageAvailable) {
        await db.prepare(
          "UPDATE mandi_source_sync_runs SET status='running',updated_at=?,last_error=NULL WHERE source_id=? AND sync_date=?",
        ).bind(new Date().toISOString(), SOURCE_ID, snapshotDate).run();
      } else {
        await db.prepare(
          "UPDATE mandi_sync_runs SET status='running',updated_at=?,last_error=NULL WHERE sync_date=?",
        ).bind(new Date().toISOString(), snapshotDate).run();
      }
      run = { ...run, status: "running" };
    }

    // Cleanup is a once-per-snapshot operation. The canonical source table
    // replaces the legacy table as the active store after migration 0002.
    if (run.pages_fetched === 0) {
      const cutoff = retentionStartDate(scheduledAt);
      if (sourceAwareStorageAvailable) {
        await db.prepare(
          "DELETE FROM mandi_source_observations WHERE expires_at<=? OR snapshot_date<?",
        ).bind(now.toISOString(), cutoff).run();
        await db.prepare(
          "DELETE FROM mandi_source_sync_runs WHERE sync_date<?",
        ).bind(cutoff).run();
      } else {
        await db.prepare(
          "DELETE FROM mandi_price_history WHERE expires_at<=? OR snapshot_date<?",
        ).bind(now.toISOString(), cutoff).run();
      }
    }

    let pagesThisBatch = 0;
    let savedThisBatch = 0;
    while (pagesThisBatch < MAX_PAGES_PER_BATCH) {
      const page = await fetchPricePage(env, run.next_offset);
      const fetchedAt = new Date().toISOString();
      const expiresAt = new Date(Date.parse(fetchedAt) + HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1_000).toISOString();
      const records = page.data.map(normaliseRecord).filter((record): record is MandiRecord => record !== null);
      let savedThisPage = 0;

      if (records.length) {
        const statements = sourceAwareStorageAvailable
          ? records.map((record) => toSourceObservationStatement(
              db,
              record,
              snapshotDate,
              fetchedAt,
              page.meta.upstreamUpdatedAt ?? null,
              expiresAt,
            ))
          : records.map((record) => toHistoryStatement(db, record, snapshotDate, fetchedAt, expiresAt));
        const writeResults = await db.batch(statements);
        savedThisPage = writeResults.reduce(
          (sum, result) => sum + Number(result.meta?.changes ?? 0),
          0,
        );
        savedThisBatch += savedThisPage;
      }

      const offset = run.next_offset;
      const nextOffset = page.meta.nextOffset;
      const hasMore = page.meta.upstreamHasNext && !page.meta.truncated;
      const reachedLimit = page.meta.truncated || (hasMore && nextOffset >= MAX_SOURCE_OFFSET);
      const status: SyncRun["status"] = reachedLimit ? "partial" : hasMore ? "running" : "complete";
      const completedAt = status === "running" ? null : new Date().toISOString();
      const updatedAt = new Date().toISOString();

      if (sourceAwareStorageAvailable) {
        await db.prepare(`
          UPDATE mandi_source_sync_runs
          SET next_offset=?,pages_fetched=pages_fetched+1,records_seen=records_seen+?,
              records_saved=records_saved+?,source_total=?,status=?,updated_at=?,
              completed_at=?,last_error=NULL
          WHERE source_id=? AND sync_date=?
        `).bind(
          nextOffset,
          page.data.length,
          savedThisPage,
          page.meta.total,
          status,
          updatedAt,
          completedAt,
          SOURCE_ID,
          snapshotDate,
        ).run();
      } else {
        await db.prepare(`
          UPDATE mandi_sync_runs
          SET next_offset=?,pages_fetched=pages_fetched+1,records_seen=records_seen+?,
              records_saved=records_saved+?,source_total=?,status=?,updated_at=?,
              completed_at=?,last_error=NULL
          WHERE sync_date=?
        `).bind(
          nextOffset,
          page.data.length,
          savedThisPage,
          page.meta.total,
          status,
          updatedAt,
          completedAt,
          snapshotDate,
        ).run();
      }

      pagesThisBatch += 1;
      run = await readActiveRun();
      if (!run) throw new Error("The daily D1 sync progress record disappeared.");
      if (status !== "running") break;
      if (nextOffset <= offset) {
        throw new Error("Government price pagination did not advance.");
      }
    }

    if (sourceAwareStorageAvailable && isTerminal(run.status)) {
      const finalCount = await db.prepare(`
        SELECT COUNT(*) AS total
        FROM mandi_source_observations
        WHERE source_id=? AND price_basis=? AND snapshot_date=?
      `).bind(SOURCE_ID, SOURCE_PRICE_BASIS, snapshotDate)
        .first<{ total: number }>();
      await db.prepare(`
        UPDATE mandi_source_sync_runs SET records_saved=?,updated_at=?
        WHERE source_id=? AND sync_date=?
      `).bind(
        Number(finalCount?.total ?? 0),
        new Date().toISOString(),
        SOURCE_ID,
        snapshotDate,
      ).run();
      run = await readActiveRun() ?? run;
    }

    return {
      status: run.status,
      syncDate: snapshotDate,
      nextOffset: run.next_offset,
      pagesFetched: pagesThisBatch,
      recordsSaved: run.records_saved,
      sourceTotal: run.source_total,
      message: run.status === "complete"
        ? "National mandi snapshot completed successfully."
        : run.status === "partial"
          ? "Sync stopped at the supported upstream pagination limit; coverage is partial."
          : "Batch saved. The next scheduled invocation will resume from the saved offset.",
    };
  } catch (error) {
    const failedAt = new Date().toISOString();
    const failureMessage = error instanceof Error ? error.message.slice(0, 300) : "Unknown sync error";
    try {
      if (sourceAwareStorageAvailable) {
        await db.prepare(`
          UPDATE mandi_source_sync_runs
          SET status='failed',updated_at=?,last_error=?
          WHERE source_id=? AND sync_date=?
        `).bind(failedAt, failureMessage, SOURCE_ID, snapshotDate).run();
      } else {
        await db.prepare(`
          UPDATE mandi_sync_runs
          SET status='failed',updated_at=?,last_error=?
          WHERE sync_date=?
        `).bind(failedAt, failureMessage, snapshotDate).run();
      }
    } catch (statusError) {
      console.error(JSON.stringify({
        event: "mandi_history_failure_status_write_failed",
        error: statusError instanceof Error ? statusError.message : String(statusError),
      }));
    }
    throw error;
  } finally {
    try {
      await db.prepare(
        "UPDATE mandi_sync_locks SET lock_until=? WHERE lock_id=? AND lock_until=?",
      ).bind(epoch, LOCK_ID, lockUntil).run();
    } catch (lockError) {
      // If D1 is over quota, the lease naturally expires. Do not replace the
      // original upstream/write error with a secondary lock-release error.
      console.error(JSON.stringify({
        event: "mandi_history_lock_release_failed",
        error: lockError instanceof Error ? lockError.message : String(lockError),
      }));
    }
  }
}

export function historyDateHelpersForTest(now: Date): {
  today: string;
  fromDate: string;
  key: string;
} {
  const today = indiaDateKey(now);
  return {
    today,
    fromDate: shiftDateKey(today, -(HISTORY_RETENTION_DAYS - 1)),
    key: recordIdentity({
      state: "Himachal Pradesh",
      district: "Kangra",
      market: "SMY Baijnath",
      commodity: "Apple",
      arrival_date: today,
      min_price: null,
      max_price: null,
      modal_price: null,
    }),
  };
}
