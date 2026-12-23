/**
 * Deterministic unit tests for Rate-GPT MongoDB configuration, validation,
 * secret redaction, error classification, duplicate prevention, and sync locking.
 *
 * Uses mocks only — never requires a live MongoDB Atlas connection.
 */
import assert from "node:assert/strict";
import {
  classifyMongoFailure,
  isValidMongoUri,
  loadMongoConfig,
  redactSecrets,
} from "../services/mongoConfig.js";
import {
  acquireSyncLock,
  releaseSyncLock,
  validateMandiRecord,
} from "../services/mandiHistoryService.js";
import { buildMandiRecordKey } from "../services/mandiHistoryUtils.js";

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

async function main() {
  await test("missing MONGODB_URI reports unconfigured safely", () => {
    const cfg = loadMongoConfig({});
    assert.equal(cfg.configured, false);
    assert.equal(cfg.uriValid, false);
    assert.equal(cfg.uri, null);
    assert.equal(cfg.historyCollection, "mandi_price_history");
    assert.equal(cfg.syncCollection, "mandi_sync_runs");
    assert.equal(cfg.lockCollection, "mandi_sync_locks");
  });

  await test("invalid MONGODB_URI scheme is rejected without leaking raw URI", () => {
    const bad = "http://secret-user:super-secret@evil.example/db";
    assert.equal(isValidMongoUri(bad), false);
    const cfg = loadMongoConfig({ MONGODB_URI: bad });
    assert.equal(cfg.configured, true);
    assert.equal(cfg.uriValid, false);
    assert.equal(cfg.uri, null);
    assert.equal(cfg.warnings.join(" ").includes("super-secret"), false);
  });

  await test("valid mongodb+srv URI passes validation and clamps pool/timeouts", () => {
    const cfg = loadMongoConfig({
      MONGODB_URI: "mongodb+srv://example.invalid/rategpt_production",
      MONGODB_DATABASE: "rategpt_production",
      MONGODB_MAX_POOL_SIZE: "500",
      MONGODB_MIN_POOL_SIZE: "99",
      MONGODB_SERVER_SELECTION_TIMEOUT_MS: "100",
      MONGODB_HISTORY_RETENTION_DAYS: "999",
      MONGODB_SYNC_PAGE_SIZE: "5000",
    });
    assert.equal(cfg.uriValid, true);
    assert.equal(cfg.databaseName, "rategpt_production");
    assert.equal(cfg.maxPoolSize, 50);
    assert.equal(cfg.minPoolSize, 10);
    assert.equal(cfg.serverSelectionTimeoutMS, 1000);
    assert.equal(cfg.retentionDays, 365);
    assert.equal(cfg.syncPageSize, 100);
  });

  await test("redactSecrets removes MongoDB URIs and key/password params", () => {
    const raw = "failed connecting mongodb+srv://u:p@cluster.invalid/db?api-key=abc123&password=xyz";
    const safe = redactSecrets(raw);
    assert.equal(safe.includes("u:p"), false);
    assert.equal(safe.includes("abc123"), false);
    assert.equal(safe.includes("xyz"), false);
    assert.equal(safe.includes("[REDACTED_MONGODB_URI]"), true);
  });

  await test("classifyMongoFailure detects Atlas TLS/IP allowlist, DNS, auth, and timeouts", () => {
    assert.equal(
      classifyMongoFailure({
        name: "MongoServerSelectionError",
        message: "SSL alert internal error",
      }),
      "atlas-ip-allowlist-or-tls",
    );
    assert.equal(
      classifyMongoFailure({ message: "querySrv ENOTFOUND _mongodb._tcp.bad" }),
      "dns-lookup-failed",
    );
    assert.equal(
      classifyMongoFailure({ code: 8000, message: "bad auth" }),
      "authentication-failed",
    );
    assert.equal(
      classifyMongoFailure({ name: "MongoServerSelectionError", message: "selection timed out" }),
      "server-selection-timeout",
    );
  });

  await test("validateMandiRecord keeps null prices valid and rejects corrupt records", () => {
    assert.equal(
      validateMandiRecord({
        id: "1",
        state: "Punjab",
        district: "Amritsar",
        market: "Amritsar",
        commodity: "Wheat",
        variety: null,
        grade: null,
        arrival_date: "2026-12-23",
        min_price: null,
        max_price: null,
        modal_price: null,
        source_unit: "Not provided by source",
      }),
      true,
    );
    assert.equal(
      validateMandiRecord({
        id: "2",
        state: "Punjab",
        district: "Amritsar",
        market: "Amritsar",
        commodity: "Wheat",
        variety: null,
        grade: null,
        arrival_date: "2026-02-30",
        min_price: 100,
        max_price: 200,
        modal_price: 150,
        source_unit: "Rs/Quintal",
      }),
      false,
    );
    assert.equal(
      validateMandiRecord({
        id: "3",
        state: "Punjab",
        district: "Amritsar",
        market: "Amritsar",
        commodity: "Wheat",
        variety: null,
        grade: null,
        arrival_date: "2026-12-23",
        min_price: 300,
        max_price: 200,
        modal_price: 250,
        source_unit: "Rs/Quintal",
      }),
      false,
    );
    assert.equal(
      validateMandiRecord({
        id: "4",
        state: "Punjab",
        district: "Amritsar",
        market: "Amritsar",
        commodity: "Wheat",
        variety: null,
        grade: null,
        arrival_date: "2026-12-23",
        min_price: -1,
        max_price: 200,
        modal_price: 100,
        source_unit: "Rs/Quintal",
      }),
      false,
    );
  });

  await test("buildMandiRecordKey is deterministic and prevents case/whitespace duplicates", () => {
    const a = buildMandiRecordKey({
      state: "Punjab",
      district: "Amritsar",
      market: "Amritsar",
      commodity: "Wheat",
      variety: "HD-2967",
      grade: "FAQ",
      arrival_date: "2026-12-23",
    });
    const b = buildMandiRecordKey({
      state: "  punjab ",
      district: "AMRITSAR",
      market: "Amritsar",
      commodity: " wheat ",
      variety: "hd-2967",
      grade: "faq",
      arrival_date: "2026-12-23",
    });
    assert.equal(a, b);
  });

  await test("sync lock prevents overlapping jobs, recovers after expiry, and releases only by matching token", async () => {
    let lockDoc: any = null;
    const mockLocks = {
      async findOneAndUpdate(filter: any, update: any) {
        const now = filter.$or[0].lockUntil.$lte as Date;
        if (!lockDoc || !lockDoc.lockUntil || lockDoc.lockUntil <= now) {
          lockDoc = { _id: filter._id, ...update.$set };
          return lockDoc;
        }
        return null;
      },
      async updateOne(filter: any, update: any) {
        if (lockDoc && lockDoc._id === filter._id && lockDoc.token === filter.token) {
          lockDoc = { ...lockDoc, ...update.$set };
          delete lockDoc.token;
        }
      },
    };

    const t0 = new Date("2026-12-23T10:00:00Z");
    const token1 = await acquireSyncLock(mockLocks, { now: t0, lockMs: 60_000, owner: "worker-1" });
    assert.ok(token1);
    assert.equal(lockDoc.owner, "worker-1");

    // Overlapping acquisition while lease is active returns null.
    const blocked = await acquireSyncLock(mockLocks, { now: new Date(t0.getTime() + 10_000), lockMs: 60_000 });
    assert.equal(blocked, null);

    // Release with wrong token leaves lock intact.
    await releaseSyncLock(mockLocks, "wrong-token");
    assert.equal(lockDoc.token, token1);

    // After expiry, a new worker safely recovers the lock.
    const token2 = await acquireSyncLock(mockLocks, { now: new Date(t0.getTime() + 61_000), lockMs: 60_000, owner: "worker-2" });
    assert.ok(token2);
    assert.notEqual(token2, token1);

    // Matching token releases cleanly.
    await releaseSyncLock(mockLocks, token2!);
    assert.equal(lockDoc.token, undefined);
    assert.equal(lockDoc.lockUntil.getTime(), 0);
  });

  console.log(`\nMongoDB unit tests: ${passed} passed, 0 failed`);
}

main().catch((error) => {
  console.error("MongoDB unit test failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
