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

const PAGE_SIZE = 100;
const MAX_PAGES_PER_BATCH = 10;
const SYNC_BUDGET_MS = 45_000;
const LOCK_MS = 4 * 60 * 1000;

type HistoryDocument = MandiRecord & {
  _id: string;
  recordKey: string;
  snapshotDate: string;
  fetchedAt: Date;
  expiresAt: Date;
};

type SyncLock = {
  _id: string;
  token?: string;
  lockUntil?: Date;
  acquiredAt?: Date;
};

type SyncRun = {
  _id: string;
  syncDate: string;
  status: "running" | "complete" | "partial" | "failed";
  nextOffset: number;
  pagesFetched: number;
  recordsSeen: number;
  recordsSaved: number;
  sourceTotal: number | null;
  startedAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  lastError?: string;
};

type SyncResult = {
  status: SyncRun["status"] | "already-complete" | "busy";
  syncDate: string;
  nextOffset: number;
  pagesFetched: number;
  recordsSaved: number;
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

const MONGO_RETRY_COOLDOWN_MS = 60_000;

let clientPromise: Promise<MongoClient> | null = null;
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

export function classifyMongoFailure(error: unknown): string {
  const err = error as { name?: string; message?: string; reason?: { servers?: Map<string, { error?: { message?: string } }> } } | null;
  const msg = String(err?.message ?? "");
  if (/ssl alert|tlsv1 alert|ERR_SSL|HANDSHAKE_FAILURE/i.test(msg)) {
    return "atlas-ip-allowlist-or-tls";
  }
  const servers = err?.reason?.servers;
  if (servers && typeof servers.values === "function") {
    for (const s of servers.values()) {
      const serverMsg = String(s?.error?.message ?? "");
      if (/ssl alert|tlsv1 alert|ERR_SSL|HANDSHAKE_FAILURE/i.test(serverMsg)) {
        return "atlas-ip-allowlist-or-tls";
      }
    }
  }
  if (/ENOTFOUND|EAI_AGAIN|querySrv/i.test(msg)) return "dns-lookup-failed";
  if (/auth/i.test(msg)) return "authentication-failed";
  if (err?.name === "MongoServerSelectionError" || /timed out/i.test(msg)) {
    return "server-selection-timeout";
  }
  return "connection-failed";
}

function getMongoRetryAfterSeconds(): number {
  return Math.max(0, Math.ceil((mongoRetryAfter - Date.now()) / 1000));
}

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MongoDB is not configured. Set MONGODB_URI.");
  return uri;
}

async function getDatabase(options: { bypassCooldown?: boolean } = {}): Promise<Db> {
  if (!options.bypassCooldown && Date.now() < mongoRetryAfter) {
    throw new MongoStorageUnavailableError(
      lastMongoFailureReason ?? "connection-failed",
      getMongoRetryAfterSeconds(),
    );
  }
  if (!clientPromise) {
    const client = new MongoClient(getMongoUri(), {
      maxPoolSize: 5,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5_000,
      connectTimeoutMS: 5_000,
      retryWrites: true,
    });
    clientPromise = client.connect().then((connected) => {
      mongoRetryAfter = 0;
      lastMongoFailureReason = null;
      return connected;
    }).catch((error) => {
      clientPromise = null;
      // Close failed client so background topology monitors do not leak sockets/timers.
      void client.close().catch(() => {});
      const reason = classifyMongoFailure(error);
      lastMongoFailureReason = reason;
      mongoRetryAfter = Date.now() + MONGO_RETRY_COOLDOWN_MS;
      if (Date.now() - lastMongoLogAt >= MONGO_RETRY_COOLDOWN_MS) {
        lastMongoLogAt = Date.now();
        console.info(
          `[MongoDB] History storage unreachable (${reason}); live prices continue normally. Next retry in ${Math.round(MONGO_RETRY_COOLDOWN_MS / 1000)}s.`,
        );
      }
      throw new MongoStorageUnavailableError(
        reason,
        Math.round(MONGO_RETRY_COOLDOWN_MS / 1000),
      );
    });
  }
  const client = await clientPromise;
  const databaseName = process.env.MONGODB_DATABASE?.trim();
  return databaseName ? client.db(databaseName) : client.db();
}

async function getCollections() {
  const db = await getDatabase();
  const history = db.collection<HistoryDocument>(
    process.env.MONGODB_HISTORY_COLLECTION?.trim() || "mandi_price_history",
  );
  const runs = db.collection<SyncRun>(
    process.env.MONGODB_SYNC_COLLECTION?.trim() || "mandi_sync_runs",
  );
  const locks = db.collection<SyncLock>(
    process.env.MONGODB_LOCK_COLLECTION?.trim() || "mandi_sync_locks",
  );

  if (!indexesReady) {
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
    ]).then(() => undefined).catch((error) => {
      indexesReady = null;
      throw error;
    });
  }
  await indexesReady;
  return { db, history, runs, locks };
}

function toHistoryDocument(
  record: MandiRecord,
  snapshotDate: string,
  fetchedAt: Date,
): HistoryDocument {
  const recordKey = buildMandiRecordKey(record);
  return {
    ...record,
    _id: `${snapshotDate}:${recordKey}`,
    recordKey,
    snapshotDate,
    fetchedAt,
    expiresAt: historyExpiryDate(fetchedAt),
  };
}

async function acquireLock(locks: Awaited<ReturnType<typeof getCollections>>["locks"]) {
  const now = new Date();
  const token = `${now.getTime()}-${Math.random().toString(36).slice(2)}`;
  try {
    const result = await locks.findOneAndUpdate(
      {
        _id: "national-mandi-sync",
        $or: [
          { lockUntil: { $lte: now } },
          { lockUntil: { $exists: false } },
        ],
      },
      {
        $set: { token, lockUntil: new Date(now.getTime() + LOCK_MS), acquiredAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );
    return result?.token === token ? token : null;
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) return null;
    throw error;
  }
}

export async function runMandiHistorySyncBatch(): Promise<SyncResult> {
  const { history, runs, locks } = await getCollections();
  const syncDate = indiaDateKey();
  const token = await acquireLock(locks);
  if (!token) {
    return {
      status: "busy",
      syncDate,
      nextOffset: 0,
      pagesFetched: 0,
      recordsSaved: 0,
      sourceTotal: null,
      message: "Another national mandi sync batch is already running.",
    };
  }

  try {
    // Initialize only on insert. Do not put the same path in $setOnInsert and
    // $set (MongoDB rejects conflicting update paths), and never reset a
    // completed/partial daily run to "running" on the next scheduled call.
    await runs.updateOne(
      { _id: syncDate },
      {
        $setOnInsert: {
          syncDate,
          status: "running",
          nextOffset: 0,
          pagesFetched: 0,
          recordsSeen: 0,
          recordsSaved: 0,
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
      return {
        status: "already-complete",
        syncDate,
        nextOffset: run.nextOffset,
        pagesFetched: run.pagesFetched,
        recordsSaved: run.recordsSaved,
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

    const deadline = Date.now() + SYNC_BUDGET_MS;
    let pagesThisBatch = 0;
    let savedThisBatch = 0;

    while (pagesThisBatch < MAX_PAGES_PER_BATCH && Date.now() < deadline) {
      const offset = run.nextOffset;
      const page = await fetchLivePrices({ limit: PAGE_SIZE, offset });
      const fetchedAt = new Date();
      const documents = page.records.map((record) =>
        toHistoryDocument(record, syncDate, fetchedAt),
      );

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
        savedThisBatch += write.upsertedCount + write.modifiedCount;
      }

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
            ...(nextStatus === "complete" || nextStatus === "partial"
              ? { completedAt: new Date() }
              : {}),
          },
          $inc: {
            pagesFetched: 1,
            recordsSeen: page.records.length,
            recordsSaved: documents.length,
          },
          $unset: { lastError: "" },
        },
      );

      pagesThisBatch += 1;
      run = (await runs.findOne({ _id: syncDate }))!;
      if (nextStatus === "complete" || nextStatus === "partial") break;
    }

    return {
      status: run.status,
      syncDate,
      nextOffset: run.nextOffset,
      pagesFetched: pagesThisBatch,
      recordsSaved: savedThisBatch,
      sourceTotal: run.sourceTotal,
      message: run.status === "complete"
        ? "National mandi snapshot completed successfully."
        : run.status === "partial"
          ? "Sync stopped at the supported upstream pagination limit; coverage is partial."
          : "Batch saved. The next scheduled invocation will resume from the saved offset.",
    };
  } catch (error) {
    await runs.updateOne(
      { _id: syncDate },
      {
        $set: {
          status: "failed",
          updatedAt: new Date(),
          lastError: error instanceof Error ? error.message.slice(0, 300) : "Unknown sync error",
        },
      },
    );
    throw error;
  } finally {
    await locks.updateOne(
      { _id: "national-mandi-sync", token },
      { $set: { lockUntil: new Date(0) }, $unset: { token: "" } },
    );
  }
}

export async function getMandiPriceHistory(filters: HistoryFilters = {}) {
  const { history } = await getCollections();
  const days = Math.min(Math.max(Math.trunc(filters.days ?? HISTORY_RETENTION_DAYS), 1), HISTORY_RETENTION_DAYS);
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
  return {
    records,
    total,
    days,
    fromDate,
    toDate: indiaDateKey(),
    retentionDays: HISTORY_RETENTION_DAYS,
  };
}

export async function getMandiHistorySyncStatus() {
  const { runs, history } = await getCollections();
  const [latest, storedRecords] = await Promise.all([
    runs.findOne({}, { sort: { syncDate: -1 } }),
    history.estimatedDocumentCount(),
  ]);
  return {
    storage: "mongodb",
    retentionDays: HISTORY_RETENTION_DAYS,
    storedRecords,
    latestSync: latest ? {
      date: latest.syncDate,
      status: latest.status,
      nextOffset: latest.nextOffset,
      pagesFetched: latest.pagesFetched,
      recordsSeen: latest.recordsSeen,
      recordsSaved: latest.recordsSaved,
      sourceTotal: latest.sourceTotal,
      updatedAt: latest.updatedAt.toISOString(),
      completedAt: latest.completedAt?.toISOString() ?? null,
      lastError: latest.lastError ?? null,
    } : null,
  };
}
