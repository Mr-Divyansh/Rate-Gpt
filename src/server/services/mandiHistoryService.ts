import { MongoClient, type Db, type Filter } from "mongodb";
import {
  fetchLivePrices,
  type MandiRecord,
} from "./mandiDataService.js";
import {
  buildMandiRecordKey,
  historyDateFromDays,
  historyExpiryDate,
  HISTORY_RETENTION_DAYS,
  indiaDateKey,
  isTerminalSyncStatus,
} from "./mandiHistoryUtils.js";
import {
  classifyMongoFailure,
  loadMongoConfig,
  logMongoEvent,
  redactSecrets,
} from "./mongoConfig.js";

export { classifyMongoFailure };

const UPSTREAM_MAX_RETRIES = 3;
const UPSTREAM_RETRY_BASE_MS = 250;

type HistoryDocument = MandiRecord & {
  _id: string;
  recordKey: string;
  snapshotDate: string;
  fetchedAt: Date;
  expiresAt: Date;
  updatedAt: Date;
};

type SyncLock = {
  _id: string;
  token?: string;
  owner?: string;
  lockUntil?: Date;
  expiresAt?: Date;
  acquiredAt?: Date;
};

type SyncRun = {
  _id: string;
  jobName?: string;
  source?: string;
  syncDate: string;
  status: "running" | "complete" | "partial" | "failed";
  nextOffset: number;
  pagesFetched: number;
  recordsSeen: number;
  recordsSaved: number;
  recordsInserted?: number;
  recordsUpdated?: number;
  recordsSkipped?: number;
  invalidRecords?: number;
  sourceTotal: number | null;
  startedAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  durationMs?: number;
  lastError?: string;
};

export type SyncResult = {
  status: SyncRun["status"] | "already-complete" | "busy";
  syncDate: string;
  nextOffset: number;
  pagesFetched: number;
  recordsSaved: number;
  recordsInserted: number;
  recordsUpdated: number;
  recordsSkipped: number;
  invalidRecords: number;
  sourceTotal: number | null;
  message: string;
};

type HistoryFilters = {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  days?: number;
  limit?: number;
};

export type MongoHealthStatus = {
  configured: boolean;
  uriValid: boolean;
  available: boolean;
  database: string | null;
  latencyMs: number | null;
  reason: string | null;
  retryAfterSeconds: number;
};

let clientPromise: Promise<MongoClient> | null = null;
let clientConfigKey: string | null = null;
let indexesReady: Promise<void> | null = null;
let mongoRetryAfter = 0;
let lastMongoFailureReason: string | null = null;
let lastMongoLogAt = 0;

export class MongoStorageUnavailableError extends Error {
  constructor(readonly reason: string, readonly retryAfterSeconds: number) {
    super(`MongoDB history storage is temporarily unavailable (${reason}).`);
    this.name = "MongoStorageUnavailableError";
  }
}

function getMongoRetryAfterSeconds(): number {
  return Math.max(0, Math.ceil((mongoRetryAfter - Date.now()) / 1000));
}

function resetClientState() {
  clientPromise = null;
  clientConfigKey = null;
  indexesReady = null;
}

/**
 * Validates that a source mandi observation has the required fields and sane
 * numeric values before persisting. Missing prices remain null (never invented).
 */
export function validateMandiRecord(record: MandiRecord): boolean {
  if (!record || typeof record !== "object") return false;
  if (!record.state?.trim() || !record.district?.trim() || !record.market?.trim() || !record.commodity?.trim()) {
    return false;
  }
  const dateStr = record.arrival_date?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const parsedDate = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dateStr) {
    return false;
  }
  for (const field of [record.min_price, record.max_price, record.modal_price]) {
    if (field !== null && (typeof field !== "number" || !Number.isFinite(field) || field < 0)) {
      return false;
    }
  }
  if (record.min_price !== null && record.max_price !== null && record.min_price > record.max_price) {
    return false;
  }
  return true;
}

async function getDatabase(options: { bypassCooldown?: boolean } = {}): Promise<{ db: Db; config: ReturnType<typeof loadMongoConfig> }> {
  const config = loadMongoConfig();
  if (!config.configured) {
    throw new MongoStorageUnavailableError("not-configured", 0);
  }
  if (!config.uriValid || !config.uri) {
    throw new MongoStorageUnavailableError("invalid-uri", 0);
  }
  if (!options.bypassCooldown && Date.now() < mongoRetryAfter) {
    throw new MongoStorageUnavailableError(
      lastMongoFailureReason ?? "connection-failed",
      getMongoRetryAfterSeconds(),
    );
  }

  const nextKey = `${config.databaseName ?? ""}|${config.maxPoolSize}|${config.serverSelectionTimeoutMS}`;
  if (clientPromise && clientConfigKey !== nextKey) {
    const stale = clientPromise;
    resetClientState();
    void stale.then((c) => c.close()).catch(() => {});
  }

  if (!clientPromise) {
    const startMs = Date.now();
    clientConfigKey = nextKey;
    const client = new MongoClient(config.uri, {
      maxPoolSize: config.maxPoolSize,
      minPoolSize: config.minPoolSize,
      serverSelectionTimeoutMS: config.serverSelectionTimeoutMS,
      connectTimeoutMS: config.connectTimeoutMS,
      socketTimeoutMS: config.socketTimeoutMS,
      retryWrites: true,
    });
    clientPromise = client.connect().then((connected) => {
      mongoRetryAfter = 0;
      lastMongoFailureReason = null;
      logMongoEvent({
        service: "mongodb",
        operation: "connect",
        database: config.databaseName ?? "(uri-default)",
        durationMs: Date.now() - startMs,
        status: "ok",
        meta: {
          maxPoolSize: config.maxPoolSize,
        },
      });
      return connected;
    }).catch((error) => {
      resetClientState();
      // Close failed client so background topology monitors do not leak sockets/timers.
      void client.close().catch(() => {});
      const reason = classifyMongoFailure(error);
      lastMongoFailureReason = reason;
      mongoRetryAfter = Date.now() + config.retryCooldownMs;
      if (Date.now() - lastMongoLogAt >= config.retryCooldownMs) {
        lastMongoLogAt = Date.now();
        logMongoEvent({
          service: "mongodb",
          operation: "connect",
          database: config.databaseName ?? "(uri-default)",
          durationMs: Date.now() - startMs,
          status: "degraded",
          errorCode: reason,
          meta: {
            retryAfterSeconds: Math.round(config.retryCooldownMs / 1000),
          },
        });
      }
      throw new MongoStorageUnavailableError(
        reason,
        Math.round(config.retryCooldownMs / 1000),
      );
    });
  }
  const client = await clientPromise;
  const db = config.databaseName ? client.db(config.databaseName) : client.db();
  return { db, config };
}

async function getCollections(options: { bypassCooldown?: boolean } = {}) {
  const { db, config } = await getDatabase(options);
  const history = db.collection<HistoryDocument>(config.historyCollection);
  const runs = db.collection<SyncRun>(config.syncCollection);
  const locks = db.collection<SyncLock>(config.lockCollection);

  if (!indexesReady) {
    const startMs = Date.now();
    indexesReady = Promise.all([
      history.createIndex(
        { snapshotDate: 1, recordKey: 1 },
        { unique: true, name: "uniq_snapshot_record" },
      ),
      history.createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "ttl_15_day_history" },
      ),
      history.createIndex(
        { commodity: 1, state: 1, snapshotDate: -1 },
        { name: "history_commodity_state_date" },
      ),
      history.createIndex(
        { state: 1, district: 1, market: 1, commodity: 1, snapshotDate: -1 },
        { name: "history_market_filters_date" },
      ),
      runs.createIndex({ syncDate: -1 }, { name: "sync_date_desc" }),
      locks.createIndex({ lockUntil: 1 }, { name: "sync_lock_expiry" }),
    ]).then(() => {
      logMongoEvent({
        service: "mongodb",
        operation: "ensure-indexes",
        database: db.databaseName,
        durationMs: Date.now() - startMs,
        status: "ok",
      });
    }).catch((error) => {
      indexesReady = null;
      logMongoEvent({
        service: "mongodb",
        operation: "ensure-indexes",
        database: db.databaseName,
        durationMs: Date.now() - startMs,
        status: "error",
        errorCode: classifyMongoFailure(error),
      });
      throw error;
    });
  }
  await indexesReady;
  return { db, config, history, runs, locks };
}

function toHistoryDocument(
  record: MandiRecord,
  snapshotDate: string,
  fetchedAt: Date,
  retentionDays: number,
): HistoryDocument {
  const recordKey = buildMandiRecordKey(record);
  const expiresAt = retentionDays === HISTORY_RETENTION_DAYS
    ? historyExpiryDate(fetchedAt)
    : new Date(fetchedAt.getTime() + retentionDays * 24 * 60 * 60 * 1000);
  return {
    ...record,
    _id: `${snapshotDate}:${recordKey}`,
    recordKey,
    snapshotDate,
    fetchedAt,
    expiresAt,
    updatedAt: fetchedAt,
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchPageWithRetry(offset: number, limit: number) {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await fetchLivePrices({ limit, offset });
    } catch (error) {
      const status = (error as { httpStatus?: number })?.httpStatus;
      const retryable = status === undefined || status === 429 || status >= 500;
      if (!retryable || attempt >= UPSTREAM_MAX_RETRIES) throw error;
      const waitMs = UPSTREAM_RETRY_BASE_MS * Math.pow(2, attempt - 1);
      logMongoEvent({
        service: "mandi-sync",
        jobName: "national-mandi-sync",
        operation: "upstream-retry",
        status: "degraded",
        errorCode: typeof status === "number" ? `http-${status}` : "network-or-timeout",
        meta: { attempt, nextAttempt: attempt + 1, waitMs, offset },
      });
      await delay(waitMs);
    }
  }
}

export async function acquireSyncLock(
  locks: {
    findOneAndUpdate: (...args: any[]) => Promise<SyncLock | null>;
  },
  options: { lockId?: string; lockMs?: number; owner?: string; now?: Date } = {},
): Promise<string | null> {
  const now = options.now ?? new Date();
  const lockId = options.lockId ?? "national-mandi-sync";
  const lockMs = options.lockMs ?? 4 * 60 * 1000;
  const owner = options.owner ?? `${process.pid}-${process.env.VERCEL_REGION ?? "local"}`;
  const token = `${now.getTime()}-${Math.random().toString(36).slice(2)}`;
  const expiry = new Date(now.getTime() + lockMs);
  try {
    const result = await locks.findOneAndUpdate(
      {
        _id: lockId,
        $or: [
          { lockUntil: { $lte: now } },
          { lockUntil: { $exists: false } },
        ],
      },
      {
        $set: {
          token,
          owner,
          lockUntil: expiry,
          expiresAt: expiry,
          acquiredAt: now,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    return result?.token === token ? token : null;
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) return null;
    throw error;
  }
}

export async function releaseSyncLock(
  locks: {
    updateOne: (...args: any[]) => Promise<unknown>;
  },
  token: string,
  lockId = "national-mandi-sync",
): Promise<void> {
  await locks.updateOne(
    { _id: lockId, token },
    { $set: { lockUntil: new Date(0), expiresAt: new Date(0) }, $unset: { token: "" } },
  );
}

export async function runMandiHistorySyncBatch(): Promise<SyncResult> {
  const jobStart = Date.now();
  const { config, history, runs, locks } = await getCollections({ bypassCooldown: true });
  const syncDate = indiaDateKey();
  const token = await acquireSyncLock(locks, { lockMs: config.lockDurationMs });
  if (!token) {
    logMongoEvent({
      service: "mandi-sync",
      jobName: "national-mandi-sync",
      operation: "lock-acquire",
      status: "busy",
      meta: { syncDate },
    });
    return {
      status: "busy",
      syncDate,
      nextOffset: 0,
      pagesFetched: 0,
      recordsSaved: 0,
      recordsInserted: 0,
      recordsUpdated: 0,
      recordsSkipped: 0,
      invalidRecords: 0,
      sourceTotal: null,
      message: "Another national mandi sync batch is already running.",
    };
  }

  logMongoEvent({
    service: "mandi-sync",
    jobName: "national-mandi-sync",
    operation: "sync-start",
    status: "ok",
    meta: { syncDate },
  });

  try {
    // Initialize only on insert. Do not put the same path in $setOnInsert and
    // $set (MongoDB rejects conflicting update paths), and never reset a
    // completed/partial daily run to "running" on the next scheduled call.
    await runs.updateOne(
      { _id: syncDate },
      {
        $setOnInsert: {
          jobName: "national-mandi-sync",
          source: "ogd-agmarknet-current-daily",
          syncDate,
          status: "running",
          nextOffset: 0,
          pagesFetched: 0,
          recordsSeen: 0,
          recordsSaved: 0,
          recordsInserted: 0,
          recordsUpdated: 0,
          recordsSkipped: 0,
          invalidRecords: 0,
          sourceTotal: null,
          startedAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );
    let run = await runs.findOne({ _id: syncDate });
    if (!run) throw new Error("Could not initialize the daily sync record.");

    if (isTerminalSyncStatus(run.status)) {
      logMongoEvent({
        service: "mandi-sync",
        jobName: "national-mandi-sync",
        operation: "sync-skip-terminal",
        status: "skipped",
        meta: { syncDate, existingStatus: run.status },
      });
      return {
        status: "already-complete",
        syncDate,
        nextOffset: run.nextOffset,
        pagesFetched: run.pagesFetched,
        recordsSaved: run.recordsSaved,
        recordsInserted: run.recordsInserted ?? 0,
        recordsUpdated: run.recordsUpdated ?? 0,
        recordsSkipped: run.recordsSkipped ?? 0,
        invalidRecords: run.invalidRecords ?? 0,
        sourceTotal: run.sourceTotal,
        message: run.status === "complete"
          ? "Today's national mandi snapshot is already complete."
          : "Today's sync reached the upstream pagination limit; saved data is marked partial.",
      };
    }

    // Failed runs may safely resume from their last persisted offset.
    if (run.status === "failed") {
      await runs.updateOne(
        { _id: syncDate, status: "failed" },
        { $set: { status: "running", updatedAt: new Date() } },
      );
      run = await runs.findOne({ _id: syncDate });
      if (!run) throw new Error("Could not reload the daily sync record.");
    }

    const deadline = Date.now() + config.syncBudgetMs;
    let pagesThisBatch = 0;
    let insertedThisBatch = 0;
    let updatedThisBatch = 0;
    let skippedThisBatch = 0;
    let invalidThisBatch = 0;

    while (pagesThisBatch < config.syncBatchPages && Date.now() < deadline) {
      const offset = run.nextOffset;
      const page = await fetchPageWithRetry(offset, config.syncPageSize);
      const fetchedAt = new Date();
      const validRecords: MandiRecord[] = [];
      let pageInvalid = 0;

      for (const record of page.records) {
        if (validateMandiRecord(record)) {
          validRecords.push(record);
        } else {
          pageInvalid += 1;
        }
      }

      const documents = validRecords.map((record) =>
        toHistoryDocument(record, syncDate, fetchedAt, config.retentionDays),
      );

      let pageInserted = 0;
      let pageUpdated = 0;
      let pageSkipped = 0;

      if (documents.length) {
        const operations = documents.map((document) => {
          const { _id, ...fields } = document;
          return {
            updateOne: {
              filter: { _id },
              update: { $set: fields },
              upsert: true,
            },
          };
        });
        const write = await history.bulkWrite(operations, { ordered: false });
        pageInserted = write.upsertedCount;
        pageUpdated = write.modifiedCount;
        pageSkipped = Math.max(0, documents.length - pageInserted - pageUpdated);
      }

      insertedThisBatch += pageInserted;
      updatedThisBatch += pageUpdated;
      skippedThisBatch += pageSkipped;
      invalidThisBatch += pageInvalid;

      const nextOffset = page.meta.nextOffset;
      if (nextOffset <= offset) {
        throw new Error("Government API pagination did not advance.");
      }

      const hasMore = page.meta.upstreamHasNext && !page.meta.truncated;
      const reachedLimit = page.meta.truncated || nextOffset >= 1_000_000;
      const nextStatus: SyncRun["status"] = reachedLimit
        ? "partial"
        : hasMore
          ? "running"
          : "complete";

      await runs.updateOne(
        { _id: syncDate },
        {
          $set: {
            nextOffset,
            sourceTotal: page.meta.total,
            status: nextStatus,
            updatedAt: new Date(),
            durationMs: Date.now() - jobStart,
            ...(nextStatus === "complete" || nextStatus === "partial"
              ? { completedAt: new Date() }
              : {}),
          },
          $inc: {
            pagesFetched: 1,
            recordsSeen: page.records.length,
            recordsSaved: pageInserted + pageUpdated,
            recordsInserted: pageInserted,
            recordsUpdated: pageUpdated,
            recordsSkipped: pageSkipped,
            invalidRecords: pageInvalid,
          },
          $unset: { lastError: "" },
        },
      );

      pagesThisBatch += 1;
      run = (await runs.findOne({ _id: syncDate }))!;
      if (nextStatus === "complete" || nextStatus === "partial") break;
    }

    const savedThisBatch = insertedThisBatch + updatedThisBatch;
    logMongoEvent({
      service: "mandi-sync",
      jobName: "national-mandi-sync",
      operation: "sync-end",
      durationMs: Date.now() - jobStart,
      status: run.status === "partial" ? "degraded" : "ok",
      counts: {
        pagesFetched: pagesThisBatch,
        recordsInserted: insertedThisBatch,
        recordsUpdated: updatedThisBatch,
        recordsSkipped: skippedThisBatch,
        invalidRecords: invalidThisBatch,
      },
      meta: { syncDate, syncStatus: run.status, nextOffset: run.nextOffset },
    });

    return {
      status: run.status,
      syncDate,
      nextOffset: run.nextOffset,
      pagesFetched: pagesThisBatch,
      recordsSaved: savedThisBatch,
      recordsInserted: insertedThisBatch,
      recordsUpdated: updatedThisBatch,
      recordsSkipped: skippedThisBatch,
      invalidRecords: invalidThisBatch,
      sourceTotal: run.sourceTotal,
      message: run.status === "complete"
        ? "National mandi snapshot completed successfully."
        : run.status === "partial"
          ? "Sync stopped at the supported upstream pagination limit; coverage is partial."
          : "Batch saved. The next scheduled invocation will resume from the saved offset.",
    };
  } catch (error) {
    const safeError = error instanceof Error
      ? redactSecrets(error.message).slice(0, 300)
      : "Unknown sync error";
    await runs.updateOne(
      { _id: syncDate },
      {
        $set: {
          status: "failed",
          updatedAt: new Date(),
          durationMs: Date.now() - jobStart,
          lastError: safeError,
        },
      },
    ).catch(() => {});
    logMongoEvent({
      service: "mandi-sync",
      jobName: "national-mandi-sync",
      operation: "sync-end",
      durationMs: Date.now() - jobStart,
      status: "error",
      errorCode: classifyMongoFailure(error),
      meta: { syncDate },
    });
    throw error;
  } finally {
    await releaseSyncLock(locks, token).catch(() => {});
    logMongoEvent({
      service: "mandi-sync",
      jobName: "national-mandi-sync",
      operation: "lock-release",
      status: "ok",
      meta: { syncDate },
    });
  }
}

export async function getMandiPriceHistory(filters: HistoryFilters = {}) {
  const startMs = Date.now();
  const { history, config } = await getCollections();
  const maxDays = config.retentionDays;
  const days = Math.min(Math.max(Math.trunc(filters.days ?? maxDays), 1), maxDays);
  const fromDate = historyDateFromDays(days);
  const query: Record<string, unknown> = {
    snapshotDate: { $gte: fromDate },
  };
  for (const field of ["state", "district", "market", "commodity"] as const) {
    const value = filters[field]?.trim();
    if (value) query[field] = value;
  }
  const limit = Math.min(Math.max(Math.trunc(filters.limit ?? 500), 1), 5_000);
  const [records, total] = await Promise.all([
    history.find(query as Filter<HistoryDocument>, { projection: { _id: 0, recordKey: 0, expiresAt: 0 } })
      .sort({ snapshotDate: -1, arrival_date: -1, state: 1, market: 1 })
      .limit(limit)
      .toArray(),
    history.countDocuments(query),
  ]);
  logMongoEvent({
    service: "mongodb",
    operation: "history-query",
    durationMs: Date.now() - startMs,
    status: "ok",
    counts: { returned: records.length, total },
  });
  return {
    records,
    total,
    days,
    fromDate,
    toDate: indiaDateKey(),
    retentionDays: maxDays,
  };
}

export async function getMandiHistorySyncStatus() {
  const { runs, history, config } = await getCollections();
  const [latest, storedRecords] = await Promise.all([
    runs.findOne({}, { sort: { syncDate: -1 } }),
    history.estimatedDocumentCount(),
  ]);
  return {
    storage: "mongodb",
    retentionDays: config.retentionDays,
    storedRecords,
    latestSync: latest ? {
      date: latest.syncDate,
      status: latest.status,
      nextOffset: latest.nextOffset,
      pagesFetched: latest.pagesFetched,
      recordsSeen: latest.recordsSeen,
      recordsSaved: latest.recordsSaved,
      recordsInserted: latest.recordsInserted ?? 0,
      recordsUpdated: latest.recordsUpdated ?? 0,
      recordsSkipped: latest.recordsSkipped ?? 0,
      invalidRecords: latest.invalidRecords ?? 0,
      sourceTotal: latest.sourceTotal,
      updatedAt: latest.updatedAt.toISOString(),
      completedAt: latest.completedAt?.toISOString() ?? null,
      lastError: latest.lastError ?? null,
    } : null,
  };
}

/**
 * Performs a lightweight ping check without exposing credentials or throwing.
 */
export async function checkMongoHealth(): Promise<MongoHealthStatus> {
  const config = loadMongoConfig();
  if (!config.configured) {
    return {
      configured: false,
      uriValid: false,
      available: false,
      database: null,
      latencyMs: null,
      reason: "not-configured",
      retryAfterSeconds: 0,
    };
  }
  if (!config.uriValid) {
    return {
      configured: true,
      uriValid: false,
      available: false,
      database: config.databaseName,
      latencyMs: null,
      reason: "invalid-uri",
      retryAfterSeconds: 0,
    };
  }
  if (Date.now() < mongoRetryAfter) {
    return {
      configured: true,
      uriValid: true,
      available: false,
      database: config.databaseName,
      latencyMs: null,
      reason: lastMongoFailureReason ?? "connection-failed",
      retryAfterSeconds: getMongoRetryAfterSeconds(),
    };
  }
  const startMs = Date.now();
  try {
    const { db } = await getDatabase();
    await db.command({ ping: 1 });
    return {
      configured: true,
      uriValid: true,
      available: true,
      database: db.databaseName,
      latencyMs: Date.now() - startMs,
      reason: null,
      retryAfterSeconds: 0,
    };
  } catch (error) {
    const reason = error instanceof MongoStorageUnavailableError
      ? error.reason
      : classifyMongoFailure(error);
    return {
      configured: true,
      uriValid: true,
      available: false,
      database: config.databaseName,
      latencyMs: Date.now() - startMs,
      reason,
      retryAfterSeconds: getMongoRetryAfterSeconds(),
    };
  }
}
