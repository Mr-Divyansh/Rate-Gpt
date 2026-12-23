#!/usr/bin/env node
/**
 * Rate-GPT — Verify MongoDB Indexes Against data/mongodb/indexes.js (Read-Only)
 * Pass --apply to idempotently create any missing indexes (never drops indexes).
 */
import dotenv from "dotenv";
import { MongoClient } from "mongodb";
import { ensureIndexes, INDEX_DEFINITIONS } from "../indexes.js";
import { classifyMongoFailure, loadMongoConfig } from "../../../src/server/services/mongoConfig.ts";

dotenv.config({ quiet: true });

async function main() {
  const apply = process.argv.includes("--apply");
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
    const collections = {
      history: config.historyCollection,
      runs: config.syncCollection,
      locks: config.lockCollection,
    };
    if (apply) {
      await ensureIndexes(db, collections);
    }

    const report = [];
    let missingTotal = 0;
    for (const [group, collectionName] of Object.entries(collections)) {
      const liveIndexes = await db.collection(collectionName).indexes().catch(() => []);
      const liveNames = new Set(liveIndexes.map((idx) => idx.name));
      const expected = INDEX_DEFINITIONS[group].map((d) => d.name);
      const missing = expected.filter((name) => !liveNames.has(name));
      missingTotal += missing.length;
      report.push({ collection: collectionName, expected, present: [...liveNames], missing });
    }
    console.log(JSON.stringify({ status: missingTotal === 0 ? "PASS" : "FAIL", applied: apply, database: db.databaseName, report }, null, 2));
    if (missingTotal > 0) process.exitCode = 1;
  } catch (error) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: classifyMongoFailure(error) }));
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => {});
  }
}

main();
