#!/usr/bin/env node
/**
 * Rate-GPT — Verify Required MongoDB Collections & Coverage (Read-Only)
 */
import dotenv from "dotenv";
import { MongoClient } from "mongodb";
import { classifyMongoFailure, loadMongoConfig } from "../../../src/server/services/mongoConfig.ts";

dotenv.config({ quiet: true });

async function main() {
  const config = loadMongoConfig();
  if (!config.configured || !config.uriValid || !config.uri) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: config.configured ? "invalid-uri" : "not-configured" }));
    process.exitCode = 2;
    return;
  }

  const client = new MongoClient(config.uri, {
    maxPoolSize: 1,
    serverSelectionTimeoutMS: config.serverSelectionTimeoutMS,
    connectTimeoutMS: config.connectTimeoutMS,
  });

  try {
    await client.connect();
    const db = config.databaseName ? client.db(config.databaseName) : client.db();
    const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
    const required = [
      { key: "history", name: config.historyCollection },
      { key: "runs", name: config.syncCollection },
      { key: "locks", name: config.lockCollection },
    ];
    const report = [];
    for (const item of required) {
      const exists = existing.has(item.name);
      let count = null;
      let minDate = null;
      let maxDate = null;
      if (exists) {
        const col = db.collection(item.name);
        count = await col.estimatedDocumentCount();
        if (item.key === "history" && count > 0) {
          const oldest = await col.find({}, { projection: { snapshotDate: 1 } }).sort({ snapshotDate: 1 }).limit(1).toArray();
          const newest = await col.find({}, { projection: { snapshotDate: 1 } }).sort({ snapshotDate: -1 }).limit(1).toArray();
          minDate = oldest[0]?.snapshotDate ?? null;
          maxDate = newest[0]?.snapshotDate ?? null;
        }
      }
      report.push({ collection: item.name, exists, count, ...(item.key === "history" ? { minDate, maxDate } : {}) });
    }
    const allPresent = report.every((r) => r.exists);
    console.log(JSON.stringify({ status: allPresent ? "PASS" : "FAIL", database: db.databaseName, collections: report }, null, 2));
    if (!allPresent) process.exitCode = 1;
  } catch (error) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: classifyMongoFailure(error) }));
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => {});
  }
}

main();
