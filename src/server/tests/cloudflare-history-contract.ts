import { readFile } from "node:fs/promises";
import {
  fetchPricePage,
  historyDateHelpersForTest,
  regionCoverageHelpersForTest,
} from "../../../cloudflare/mandi-history.js";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const helpers = historyDateHelpersForTest(new Date("2026-12-11T18:30:00.000Z"));
  const emptyPricePage = {
    success: true,
    data: [],
    meta: {
      limit: 100,
      offset: 0,
      nextOffset: 0,
      total: 0,
      upstreamHasNext: false,
      truncated: false,
    },
  };
  let statusAttempts = 0;
  const retriedStatusPage = await fetchPricePage(
    { RATE_GPT_API_ORIGIN: "https://example.invalid" },
    0,
    async () => {
      statusAttempts += 1;
      return statusAttempts === 1
        ? new Response("temporarily unavailable", { status: 503, headers: { "Retry-After": "0" } })
        : Response.json(emptyPricePage);
    },
  );
  assert(statusAttempts === 2 && retriedStatusPage.success, "transient 503 responses are retried once and a valid page is accepted");

  let networkAttempts = 0;
  await fetchPricePage(
    { RATE_GPT_API_ORIGIN: "https://example.invalid" },
    0,
    async () => {
      networkAttempts += 1;
      if (networkAttempts === 1) throw new Error("temporary network failure");
      return Response.json(emptyPricePage);
    },
  );
  assert(networkAttempts === 2, "transient network failures are retried with a fresh request timeout");

  let permanentAttempts = 0;
  let permanentError = false;
  try {
    await fetchPricePage(
      { RATE_GPT_API_ORIGIN: "https://example.invalid" },
      0,
      async () => {
        permanentAttempts += 1;
        return new Response("unauthorized", { status: 401 });
      },
    );
  } catch {
    permanentError = true;
  }
  assert(permanentError && permanentAttempts === 1, "permanent 4xx responses fail fast without retry");

  assert(helpers.today === "2026-12-12", "snapshot date rolls over at midnight India time");
  assert(helpers.fromDate === "2026-11-28", "15-day retention includes today and the previous 14 dates");
  assert(helpers.key.includes("smy baijnath") && helpers.key.endsWith("2026-12-12"), "fallback record identity includes market and arrival date");
  const regionCoverage = regionCoverageHelpersForTest([
    { state: "Andaman and Nicobar", observations: 10, districts: 1, markets: 1, unknownUnits: 10 },
    { state: "Andaman and Nicobar Islands", observations: 5, districts: 1, markets: 1, unknownUnits: 5 },
    { state: "Chattisgarh", observations: 4, districts: 2, markets: 3, unknownUnits: 4 },
    { state: "Keralam", observations: 7, districts: 2, markets: 2, unknownUnits: 7 },
    { state: "Himachal Pradesh", observations: 14, districts: 2, markets: 2, unknownUnits: 14 },
  ]);
  assert(regionCoverage.regionsWithObservationsCount === 4 && regionCoverage.regionsWithObservations.find((row) => row.state === "Andaman and Nicobar Islands")?.observations === 15, "coverage helper canonicalizes state aliases and combines duplicate region labels");
  assert(regionCoverage.regionsWithoutObservationsCount === 32 && regionCoverage.regionsWithoutObservations.includes("Meghalaya") && regionCoverage.regionalPublicationCoveragePercent === 11.11, "coverage helper lists absent publication regions without claiming their mandis are closed");

  const [
    worker, history, wranglerText, migration, sourceMigration, smoke, workflow, ui, assetScript, buildInfo,
    apiDocs, readme, architecture, deployment, environment, coverageDoc, sourceMatrix,
    executionPlan, envExample, monitorWorkflow, writeOptimizationMigration,
  ] = await Promise.all([
    readFile("cloudflare/worker.ts", "utf8"),
    readFile("cloudflare/mandi-history.ts", "utf8"),
    readFile("wrangler.jsonc", "utf8"),
    readFile("migrations/0001_mandi_history.sql", "utf8"),
    readFile("migrations/0002_source_aware_observations.sql", "utf8"),
    readFile("src/server/tests/production-smoke.ts", "utf8"),
    readFile(".github/workflows/production-smoke.yml", "utf8"),
    readFile("script/mandi-history.js", "utf8"),
    readFile("scripts/prepare-public-assets.js", "utf8"),
    readFile("cloudflare/build-info.generated.ts", "utf8"),
    readFile("docs/api.md", "utf8"),
    readFile("README.md", "utf8"),
    readFile("docs/architecture.md", "utf8"),
    readFile("docs/deployment.md", "utf8"),
    readFile("docs/environment.md", "utf8"),
    readFile("docs/live-data-coverage.md", "utf8"),
    readFile("docs/mandi-source-discovery.md", "utf8"),
    readFile("docs/all-india-mandi-aggregation-plan.md", "utf8"),
    readFile(".env.example", "utf8"),
    readFile(".github/workflows/mandi-history-status.yml", "utf8"),
    readFile("migrations/0003_reduce_observation_write_amplification.sql", "utf8"),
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
  assert(assetScript.includes("process.env.WORKERS_CI_COMMIT_SHA") && assetScript.includes("Workers Builds could not determine the checked-out commit SHA."), "Workers Builds validates its commit SHA and falls back to the checked-out Git HEAD when metadata is absent");
  assert(buildInfo.includes("WORKER_BUILD_COMMIT_SHA") && buildInfo.includes("= null"), "local development has an explicit null Worker build metadata fallback");
  assert(history.includes('import { WORKER_BUILD_COMMIT_SHA } from "./build-info.generated.js"') && history.includes("payload.data.originCommitSha = originCommitSha") && history.includes("payload.data.workerCommitSha = WORKER_BUILD_COMMIT_SHA") && history.includes("payload.data.commitSha = WORKER_BUILD_COMMIT_SHA"), "public API discovery exposes the true Cloudflare Worker SHA separately from the Vercel API-origin SHA");

  assert(apiDocs.includes("Cloudflare D1") && !apiDocs.includes("MongoDB snapshot history"), "the public API reference describes the Cloudflare history store");
  assert(history.includes("ON CONFLICT(snapshot_date, record_key) DO UPDATE"), "daily collection is idempotent for each snapshot and source record");
  assert(history.includes("UPDATE mandi_sync_runs") && history.includes("next_offset"), "the sync cursor is persisted so interrupted batches can resume");
  assert(history.includes("upstreamHasNext") && history.includes("reachedLimit ? \"partial\""), "truncated upstream pagination is not marked as fully complete");
  assert(history.includes("DELETE FROM mandi_price_history WHERE expires_at<=? OR snapshot_date<?"), "expired snapshots are cleaned up");
  assert(migration.includes("CREATE TABLE IF NOT EXISTS mandi_price_history") && migration.includes("CREATE INDEX IF NOT EXISTS idx_mandi_history_snapshot_market"), "the D1 migration safely covers the existing schema and query indexes");
  assert(sourceMigration.includes("CREATE TABLE IF NOT EXISTS mandi_source_observations") && sourceMigration.includes("UNIQUE(source_id, snapshot_date, record_key)"), "source-aware D1 storage separates providers and is idempotent per source/snapshot/record");
  assert(sourceMigration.includes("CREATE TABLE IF NOT EXISTS mandi_source_sync_runs") && sourceMigration.includes("PRIMARY KEY(source_id, sync_date)"), "D1 keeps independent resumable status for each provider");
  assert(sourceMigration.includes("FROM mandi_price_history") && sourceMigration.includes("FROM mandi_sync_runs"), "migration 0002 backfills retained OGD history and sync status instead of discarding existing snapshots");
  assert(writeOptimizationMigration.includes("DROP INDEX IF EXISTS idx_mandi_source_observations_expiry") && writeOptimizationMigration.includes("DROP INDEX IF EXISTS idx_mandi_source_observations_lineage") && writeOptimizationMigration.includes("CREATE INDEX IF NOT EXISTS idx_mandi_source_observations_lookup"), "migration 0003 removes unused high-write secondary indexes and retains one query-aligned source lookup index");
  assert(writeOptimizationMigration.includes("UPDATE mandi_source_sync_runs") && writeOptimizationMigration.includes("SELECT COUNT(*)") && writeOptimizationMigration.includes("observations.snapshot_date = mandi_source_sync_runs.sync_date"), "migration 0003 corrects previously over-counted legacy source sync totals using unique stored rows");
  assert(history.includes("DELETE FROM mandi_source_observations WHERE expires_at<=? OR snapshot_date<?"), "source-scoped observation retention remains bounded to the rolling 15-day window");
  assert(history.includes("toSourceObservationStatement") && history.includes("mandi_source_sync_runs") && history.includes("storedSourceObservations"), "the Cron collector writes provider-scoped observations and reports provider sync status");
  assert(
    history.includes('url.searchParams.get("snapshotDate")') &&
      history.includes('snapshot_date = ?') &&
      history.includes("LIMIT ? OFFSET ?") &&
      history.includes("hasNext: nextOffset < totalRecords"),
    "the public D1 history route supports an exact saved date and offset-based pagination",
  );
  assert(history.includes("const SOURCE_HISTORY_SELECT") && history.includes("event_date AS arrival_date") && history.includes("unit AS source_unit"), "source-aware observations map back to the unchanged public history response contract");
  assert(history.includes("FROM mandi_source_observations") && history.includes("WHERE source_id = ? AND price_basis = ?"), "source-aware history routes read only the canonical active price source");
  assert(history.includes("const sourceFilter = sourceAwareStorageAvailable ? \"source_id=? AND price_basis=? AND \" : \"\";"), "coverage metrics scope source-aware rows to the active provider and snapshot");
  assert(history.includes("COALESCE(SUM(records_saved),0) AS total") && history.includes("FROM mandi_source_sync_runs") && history.includes("WHERE sync_date >= ?"), "sync status derives retained observation totals from small per-source daily run rows rather than scanning the full observations table");
  assert(history.includes("SELECT COUNT(*) AS total") && history.includes("WHERE source_id=? AND price_basis=? AND snapshot_date=?") && history.includes("Number(finalCount?.total ?? 0)"), "terminal source syncs persist the exact unique observation count for the daily snapshot");
  assert(history.includes("if (run.pages_fetched === 0)") && history.includes("DELETE FROM mandi_source_observations WHERE expires_at<=? OR snapshot_date<?"), "retention cleanup runs only at the start of a daily snapshot");
  assert(history.includes("const preflightRun") && history.includes("already-complete"), "completed daily snapshots return before acquiring and writing a Cron lock");
  assert(history.includes("const statements = sourceAwareStorageAvailable") && history.includes("toHistoryStatement(db, record"), "source-aware deployments use one canonical write table and retain legacy storage only as a pre-migration fallback");
  assert(history.includes("lock_release_failed") && history.includes("failure_status_write_failed"), "quota-related secondary status/lock failures do not hide the original collector error");
  assert(history.includes("OR unit IS NOT excluded.unit"), "duplicate source records skip no-op updates to reduce D1 writes");
  assert(history.includes("let savedThisPage = 0") && history.includes("savedThisPage,") && history.includes("savedThisBatch += savedThisPage"), "per-page saved counts do not accidentally add cumulative batch totals repeatedly");
  assert(history.includes("hasSourceAwareStorage") && history.includes("const sourceAwareStorageAvailable = await hasSourceAwareStorage(db)"), "the Worker detects the source-aware schema before selecting the canonical store");
  assert(history.includes('url.pathname === "/api/v1/prices/coverage"') && history.includes("regionsWithoutObservations") && history.includes("unknownUnitObservations"), "coverage route reports published regions and unknown units");
  assert(history.includes("directoryComparisonAvailable: false") && history.includes("marketsWithoutObservation: null"), "coverage route does not claim an unimplemented administrative-directory join");
  assert(smoke.includes('process.env.RATE_GPT_BASE_URL || "https://rategpt.cv"') && smoke.includes('"cloudflare-d1-15-day"'), "production smoke tests target Cloudflare and require D1 history");
  assert(workflow.includes("BASE_URL: https://rategpt.cv") && workflow.includes("RATE_GPT_BASE_URL: https://rategpt.cv"), "the release workflow tests the public Cloudflare domain");
  assert(!ui.includes("MongoDB") && ui.includes("unitUnavailable: \"Unit not provided by source\""), "history UI has storage-provider-neutral errors and a defined unknown-unit label");


  assert(readme.includes("Cloudflare D1") && readme.includes("All-India aggregation execution plan"), "README explains the public D1 architecture and links the all-India execution plan");
  assert(architecture.includes("Cloudflare Worker Cron") && architecture.includes("8 pages") && architecture.includes("legacy MongoDB"), "architecture documentation describes the public D1 scheduler, bounded sync and legacy origin path");
  assert(deployment.includes("No MongoDB URI or GitHub Actions cron secret is required for the public") && deployment.includes("rategpt.cv"), "deployment documentation does not make legacy MongoDB a public D1 prerequisite");
  assert(environment.includes("Legacy origin/local only") && environment.includes("Cloudflare Worker Cron"), "environment documentation separates legacy secrets from the public D1 scheduler");
  assert(coverageDoc.includes("AGMARKNET 2.0") && coverageDoc.includes("directory") && coverageDoc.includes("not a second price-observation feed"), "coverage documentation distinguishes the directory from an actual price feed");
  assert(coverageDoc.includes("All-India") && coverageDoc.includes("source publication"), "coverage documentation does not claim every registered market publishes prices");
  assert(sourceMatrix.includes("Discovery candidate only") && sourceMatrix.includes("reuse permission") && sourceMatrix.includes("lineage"), "source discovery documents access, reuse and lineage gates");
  assert(executionPlan.includes("Task 0") && executionPlan.includes("Task 10") && executionPlan.includes("Task 3"), "the all-India implementation plan contains ordered engineering tasks");
  assert(envExample.includes("Legacy Vercel-origin / local Express") && envExample.includes("public D1 history path"), "the example environment file labels MongoDB as legacy-only");
  assert(
    monitorWorkflow.includes("notify-on-failure") &&
      monitorWorkflow.includes("close-recovered-alert") &&
      monitorWorkflow.includes("issues: write"),
    "the scheduled mandi monitor can create and close repository-level failure alerts",
  );
  assert(
    monitorWorkflow.includes("[Mandi monitor] Production data pipeline failure") &&
      monitorWorkflow.includes("github.ref == 'refs/heads/main' && needs.verify.result == 'failure'") &&
      monitorWorkflow.includes("github.ref == 'refs/heads/main' && needs.verify.result == 'success'"),
    "monitor alerts are deduplicated on failure and cleared only after a healthy run",
  );

  console.log("Cloudflare D1 history contract tests passed.");
}

main().catch((error) => {
  console.error("Cloudflare D1 history contract tests failed:", error);
  process.exitCode = 1;
});
