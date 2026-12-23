#!/usr/bin/env node
/**
 * Rate-GPT — Safe MongoDB Connection Probe
 *
 * Tests connectivity and ping latency without ever printing MONGODB_URI or credentials.
 */
import dotenv from "dotenv";
import { MongoClient } from "mongodb";
import { classifyMongoFailure, loadMongoConfig } from "../../../src/server/services/mongoConfig.ts";

dotenv.config({ quiet: true });

async function main() {
  const config = loadMongoConfig();
  if (!config.configured) {
    console.log(JSON.stringify({ status: "BLOCKED", reason: "MONGODB_URI is not set." }));
    process.exitCode = 2;
    return;
  }
  if (!config.uriValid || !config.uri) {
    console.log(JSON.stringify({ status: "FAIL", reason: "MONGODB_URI has an invalid scheme." }));
    process.exitCode = 1;
    return;
  }

  const start = Date.now();
  const client = new MongoClient(config.uri, {
    maxPoolSize: 1,
    serverSelectionTimeoutMS: config.serverSelectionTimeoutMS,
    connectTimeoutMS: config.connectTimeoutMS,
  });

  try {
    await client.connect();
    const db = config.databaseName ? client.db(config.databaseName) : client.db();
    await db.command({ ping: 1 });
    console.log(
      JSON.stringify({
        status: "PASS",
        database: db.databaseName,
        latencyMs: Date.now() - start,
        targetCollections: {
          history: config.historyCollection,
          runs: config.syncCollection,
          locks: config.lockCollection,
        },
      }),
    );
  } catch (error) {
    console.log(
      JSON.stringify({
        status: "BLOCKED",
        database: config.databaseName ?? "(uri-default)",
        latencyMs: Date.now() - start,
        reason: classifyMongoFailure(error),
      }),
    );
    process.exitCode = 1;
  } finally {
    await client.close().catch(() => {});
  }
}

main();
