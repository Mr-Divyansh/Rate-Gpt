#!/usr/bin/env node
/**
 * Rate-GPT — Safe Read-Only NDJSON Export Script
 *
 * Usage:
 *   npx tsx data/mongodb/scripts/export-data.js [--collection=mandi_price_history] [--force]
 *
 * Writes to untracked data/mongodb/backups/exports/ (ignored by .gitignore).
 */
import dotenv from "dotenv";
import { createWriteStream, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { MongoClient } from "mongodb";
import { classifyMongoFailure, loadMongoConfig } from "../../../src/server/services/mongoConfig.ts";

dotenv.config({ quiet: true });

function argValue(prefix, fallback) {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : fallback;
}

async function main() {
  const config = loadMongoConfig();
  if (!config.configured || !config.uriValid || !config.uri) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: config.configured ? "invalid-uri" : "not-configured" }));
    process.exitCode = 2;
    return;
  }

  const collection = argValue("--collection=", config.historyCollection);
  const allowed = new Set([config.historyCollection, config.syncCollection, config.lockCollection]);
  if (!allowed.has(collection)) {
    console.log(JSON.stringify({ status: "FAIL", reason: "Collection must match one of the configured Rate-GPT collections." }));
    process.exitCode = 1;
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outDir = path.resolve("data/mongodb/backups/exports");
  mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `${collection}-${stamp}.ndjson`);
  if (existsSync(outPath) && !process.argv.includes("--force")) {
    console.log(JSON.stringify({ status: "FAIL", reason: "Target export file already exists. Pass --force to overwrite." }));
    process.exitCode = 1;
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
    const stream = createWriteStream(outPath, { encoding: "utf8" });
    let count = 0;
    const cursor = db.collection(collection).find({});
    for await (const doc of cursor) {
      stream.write(`${JSON.stringify(doc)}\n`);
      count += 1;
    }
    await new Promise((resolve, reject) => {
      stream.end(resolve);
      stream.on("error", reject);
    });
    console.log(JSON.stringify({ status: "PASS", database: db.databaseName, collection, exportedDocuments: count, output: path.relative(process.cwd(), outPath) }));
  } catch (error) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: classifyMongoFailure(error) }));
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => {});
  }
}

main();
