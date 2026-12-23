#!/usr/bin/env node
/**
 * Rate-GPT — Safe Dry-Run-First NDJSON Import Script
 *
 * Usage:
 *   npx tsx data/mongodb/scripts/import-data.js --file=path/to/export.ndjson [--collection=mandi_price_history] [--apply]
 *
 * Defaults to DRY RUN. Requires explicit --apply to upsert records.
 * Never drops collections or deletes existing documents.
 */
import dotenv from "dotenv";
import { createReadStream, existsSync } from "node:fs";
import readline from "node:readline";
import { MongoClient } from "mongodb";
import { classifyMongoFailure, loadMongoConfig } from "../../../src/server/services/mongoConfig.ts";

dotenv.config({ quiet: true });

function argValue(prefix, fallback = "") {
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length).trim() : fallback;
}

function reviveDates(doc) {
  for (const key of ["fetchedAt", "updatedAt", "expiresAt", "startedAt", "completedAt", "acquiredAt", "lockUntil"]) {
    if (typeof doc[key] === "string" && !Number.isNaN(Date.parse(doc[key]))) {
      doc[key] = new Date(doc[key]);
    }
  }
  return doc;
}

async function main() {
  const filePath = argValue("--file=");
  const apply = process.argv.includes("--apply");
  if (!filePath || !existsSync(filePath)) {
    console.log(JSON.stringify({ status: "FAIL", reason: "Provide an existing --file=path/to/export.ndjson argument." }));
    process.exitCode = 1;
    return;
  }

  const config = loadMongoConfig();
  const collection = argValue("--collection=", config.historyCollection);
  const allowed = new Set([config.historyCollection, config.syncCollection, config.lockCollection]);
  if (!allowed.has(collection)) {
    console.log(JSON.stringify({ status: "FAIL", reason: "Collection must match one of the configured Rate-GPT collections." }));
    process.exitCode = 1;
    return;
  }

  const rl = readline.createInterface({ input: createReadStream(filePath, "utf8"), crlfDelay: Infinity });
  const docs = [];
  let invalidLines = 0;
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== "object" || parsed._id === undefined) {
        invalidLines += 1;
        continue;
      }
      docs.push(reviveDates(parsed));
    } catch {
      invalidLines += 1;
    }
  }

  if (!apply) {
    console.log(JSON.stringify({ status: "PASS", mode: "dry-run", collection, parsedDocuments: docs.length, invalidLines, note: "Re-run with --apply to upsert into MongoDB." }));
    return;
  }

  if (!config.configured || !config.uriValid || !config.uri) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: config.configured ? "invalid-uri" : "not-configured" }));
    process.exitCode = 2;
    return;
  }

  const client = new MongoClient(config.uri, {
    maxPoolSize: 2,
    serverSelectionTimeoutMS: config.serverSelectionTimeoutMS,
    connectTimeoutMS: config.connectTimeoutMS,
  });

  try {
    await client.connect();
    const db = config.databaseName ? client.db(config.databaseName) : client.db();
    let upserted = 0;
    let modified = 0;
    const chunkSize = 250;
    for (let i = 0; i < docs.length; i += chunkSize) {
      const ops = docs.slice(i, i + chunkSize).map((doc) => {
        const { _id, ...fields } = doc;
        return { updateOne: { filter: { _id }, update: { $set: fields }, upsert: true } };
      });
      if (ops.length) {
        const result = await db.collection(collection).bulkWrite(ops, { ordered: false });
        upserted += result.upsertedCount;
        modified += result.modifiedCount;
      }
    }
    console.log(JSON.stringify({ status: "PASS", mode: "apply", database: db.databaseName, collection, parsedDocuments: docs.length, upserted, modified, invalidLines }));
  } catch (error) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: classifyMongoFailure(error) }));
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => {});
  }
}

main();
