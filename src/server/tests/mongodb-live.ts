/**
 * Opt-in live MongoDB Atlas integration test.
 * Never fakes a pass when MONGODB_URI is absent or Atlas blocks the egress IP.
 */
import dotenv from "dotenv";
import { checkMongoHealth } from "../services/mandiHistoryService.js";

dotenv.config({ quiet: true });

async function main() {
  const health = await checkMongoHealth();
  if (!health.configured) {
    console.log("SKIPPED live MongoDB test: MONGODB_URI is not configured.");
    return;
  }
  if (!health.available) {
    console.log(
      JSON.stringify({
        status: "BLOCKED",
        database: health.database ?? "(uri-default)",
        reason: health.reason,
        retryAfterSeconds: health.retryAfterSeconds,
      }),
    );
    process.exitCode = 1;
    return;
  }
  console.log(
    JSON.stringify({
      status: "PASS",
      database: health.database,
      latencyMs: health.latencyMs,
    }),
  );
}

main().catch((error) => {
  console.error("MongoDB live test error:", error instanceof Error ? error.name : "unknown");
  process.exitCode = 1;
});
