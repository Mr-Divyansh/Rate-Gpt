import { readFile } from "node:fs/promises";
import { historyDateHelpersForTest } from "../../../cloudflare/mandi-history.js";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const helpers = historyDateHelpersForTest(new Date("2026-12-11T18:30:00.000Z"));
  assert(helpers.today === "2026-12-12", "snapshot date rolls over at midnight India time");
  assert(helpers.fromDate === "2026-11-28", "15-day retention includes today and the previous 14 dates");
  assert(helpers.key.includes("smy baijnath") && helpers.key.endsWith("2026-12-12"), "fallback record identity includes market and arrival date");

  const [worker, history, wranglerText, migration, smoke, workflow, ui, assetScript, apiDocs] = await Promise.all([
    readFile("cloudflare/worker.ts", "utf8"),
    readFile("cloudflare/mandi-history.ts", "utf8"),
    readFile("wrangler.jsonc", "utf8"),
    readFile("migrations/0001_mandi_history.sql", "utf8"),
    readFile("src/server/tests/production-smoke.ts", "utf8"),
    readFile(".github/workflows/production-smoke.yml", "utf8"),
    readFile("script/mandi-history.js", "utf8"),
    readFile("scripts/prepare-public-assets.js", "utf8"),
    readFile("docs/api.md", "utf8"),
  ]);
  const wrangler = JSON.parse(wranglerText);

  assert(wrangler.d1_databases?.some((entry: any) =>
    entry.binding === "HISTORY_DB" &&
    entry.database_name === "rate-gpt-history" &&
    entry.database_id === "8fc98258-0f67-43cb-9828-e7cbe0bf4751"
  ), "the deployed Worker binds the existing production D1 database");
  assert(wrangler.triggers?.crons?.includes("*/10 * * * *"), "the Worker has a ten-minute history sync trigger");
  assert(wrangler.assets?.run_worker_first === true, "all static asset requests pass through the Worker so security headers are applied consistently");
  assert(wrangler.observability?.logs?.enabled && wrangler.observability?.traces?.enabled, "Worker logs and traces are enabled");
  assert(worker.includes("handleMandiHistoryRequest(request, env)") && worker.includes("scheduled("), "the Worker serves D1 history routes and runs the scheduled collector");
  assert(worker.includes("return addSecurityHeaders(assetResponse)"), "static assets receive the shared security headers");
  assert(worker.includes("return addSecurityHeaders(Response.redirect("), "legacy-route redirects receive the shared security headers");
  assert(worker.includes("return addSecurityHeaders(Response.json("), "upstream failure responses receive the shared security headers");
  assert(history.includes("SYNC_TRIGGER_MOVED") && history.includes("Cloudflare Worker Cron"), "the legacy Mongo sync endpoint is retired on the public Worker API");
  assert(assetScript.includes('"openapi.json"') && assetScript.includes('"llms.txt"') && assetScript.includes('"docs/api.md"'), "the build publishes OpenAPI, llms and API reference files to the static Worker assets");
  assert(apiDocs.includes("Cloudflare D1") && !apiDocs.includes("MongoDB snapshot history"), "the public API reference describes the Cloudflare history store");
  assert(history.includes("ON CONFLICT(snapshot_date, record_key) DO UPDATE"), "daily collection is idempotent for each snapshot and source record");
  assert(history.includes("UPDATE mandi_sync_runs") && history.includes("next_offset"), "the sync cursor is persisted so interrupted batches can resume");
  assert(history.includes("upstreamHasNext") && history.includes("reachedLimit ? \"partial\""), "truncated upstream pagination is not marked as fully complete");
  assert(history.includes("DELETE FROM mandi_price_history WHERE expires_at<=? OR snapshot_date<?"), "expired snapshots are cleaned up");
  assert(migration.includes("CREATE TABLE IF NOT EXISTS mandi_price_history") && migration.includes("CREATE INDEX IF NOT EXISTS idx_mandi_history_snapshot_market"), "the D1 migration safely covers the existing schema and query indexes");
  assert(smoke.includes('process.env.RATE_GPT_BASE_URL || "https://rategpt.cv"') && smoke.includes('"cloudflare-d1-15-day"'), "production smoke tests target Cloudflare and require D1 history");
  assert(workflow.includes("BASE_URL: https://rategpt.cv") && workflow.includes("RATE_GPT_BASE_URL: https://rategpt.cv"), "the release workflow tests the public Cloudflare domain");
  assert(!ui.includes("MongoDB") && ui.includes("unitUnavailable: \"Unit not provided by source\""), "history UI has storage-provider-neutral errors and a defined unknown-unit label");

  console.log("Cloudflare D1 history contract tests passed.");
}

main().catch((error) => {
  console.error("Cloudflare D1 history contract tests failed:", error);
  process.exitCode = 1;
});
