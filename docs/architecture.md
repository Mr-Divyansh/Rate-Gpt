# Rate-GPT architecture

## Public production request flow

```text
Browser
  │
  ▼
Cloudflare Worker (rategpt.cv)
  ├─ static website assets from dist/
  ├─ /api/v1/sync-status ────────────────┐
  ├─ /api/v1/prices/trend ──────────────┤
  └─ ordinary /api/* requests           │
       │                                │
       ▼                                ▼
  Vercel Express API                Cloudflare D1
       ├─ /prices → OGD / AGMARKNET  └─ 15-day snapshots
       └─ /meta/filters → AGMARKNET 2.0 directory

Cloudflare Worker Cron (*/10 * * * *)
  → Vercel /api/v1/prices (bounded pages)
  → D1 legacy trend snapshot + source-scoped observations + per-source resumable cursor
```

The public domain is served by the Worker configured in `wrangler.jsonc`. The Worker sends ordinary API requests to `RATE_GPT_API_ORIGIN` (currently the Vercel Express API), and intercepts the public history, trend and sync-status paths so those operations use the bound Cloudflare D1 database.

## Source responsibilities

| Source | Current responsibility | Not currently used for |
|---|---|---|
| Government of India OGD / AGMARKNET resource `9ef84268-d588-465a-a308-a864a43d0070` | Live price observations and the source observations collected by the daily snapshot job | Guaranteed real-time quotes or reliable arbitrary-date queries |
| AGMARKNET 2.0 `/daily-price-arrival/filters` | State, district, mandi and commodity directory | A second automatic price-observation feed |
| e-NAM public trading/live-price pages | Discovery candidate for a distinct e-NAM trade-price feed | Production ingestion until an unattended documented access path, permitted reuse and data lineage are verified |

`src/server/services/mandiDataService.ts` is the current OGD price client. It reads `DATA_GOV_API_KEY` on the server, requests the configured resource over HTTPS in production, validates pagination, normalizes source field names and dates, preserves missing prices as `null`, and retries transient upstream failures.

`src/server/services/agmarknet2Service.ts` retrieves the AGMARKNET 2.0 administrative catalogue. Its 15-minute process-memory cache applies to directory data only; it does not cache prices. A registered market may have no price row for the requested time period.

`src/server/routes/api.ts` validates public parameters with Zod and returns a consistent JSON envelope. `server.ts` applies request-size limits, Helmet, rate limiting, request IDs, compression, and a default `Cache-Control: no-store` policy. Public read-only GET routes use bounded Vercel edge caching. `api/index.ts` adapts the Express app to Vercel serverless functions.

## Cloudflare D1 daily snapshots

The public Worker binds the `rate-gpt-history` D1 database as `HISTORY_DB`. The migrations in `migrations/` create the legacy trend history, lock tables, source-scoped observation store and per-source sync-run status. Migration 0002 backfills the existing rolling OGD history into source-scoped rows so the previous 15 days remain queryable after the schema upgrade.

- The Worker Cron trigger is configured as `*/10 * * * *` (every ten minutes).
- Each invocation processes at most 8 pages, with up to 100 source records per page.
- The sync cursor is stored in D1 and resumes from the next offset on a later invocation.
- A D1 lease prevents overlapping national sync batches.
- Legacy trend records remain idempotent per snapshot date and record identity. The source-aware store uses `(source_id, snapshot_date, record_key)` so separate providers cannot overwrite each other.
- `mandi_source_sync_runs` stores progress and failure status per provider. Only OGD / AGMARKNET is currently scheduled because no independent fallback provider has passed machine-access and lineage verification.
- The sync is marked `partial` if the upstream feed is truncated or the supported offset boundary is reached; it is not labelled complete.
- The public history retention window is 15 calendar dates, including today and the previous 14 dates.
- History contains only observations collected after a successful sync. It cannot be backfilled from unsupported upstream historical queries.

The public `/api/v1/sync-status` route reports configured/available D1 storage and the latest persisted sync run. The public `/api/v1/prices/trend` endpoint reads D1 snapshots. These routes are handled by `cloudflare/worker.ts` and `cloudflare/mandi-history.ts`.

## Legacy Vercel-origin history implementation

The Express application still contains a legacy MongoDB history implementation and its legacy internal sync route. That path is retained in the Vercel-origin/local codebase; it is not the history store used by the public `rategpt.cv` Worker routes. The public Worker intercepts the history and sync-status paths and uses D1. Do not use direct-origin MongoDB status as evidence that the public D1 scheduler is healthy; use `https://rategpt.cv/api/v1/sync-status`.

## Live-price caching and pagination

- The live price API is short edge-cached at the Vercel origin; the browser revalidates rather than treating the response as a long-lived quote.
- The AGMARKNET administrative catalogue is cached for 15 minutes in the Express process and at the edge for a bounded interval.
- The OGD source total and pagination describe the records returned by the selected upstream query, not the number of registered mandis.
- The upstream arrival-date field is not a reliable filter or globally sortable field in the current OGD index. Date sorting is applied only within each returned page; it is not a claim of globally sorted national results.
- Page cursors advance by the raw upstream row count even when invalid or duplicate rows are excluded.

## Data correctness rules

1. Keep the source arrival date distinct from the time Rate-GPT fetched the record and from the D1 snapshot date.
2. Preserve source-native units. If a unit is absent, return `Not provided by source`; never assume `Rs/Quintal`.
3. Keep missing minimum, maximum or modal prices as `null`.
4. Do not silently average conflicting source observations.
5. Do not infer price availability from a directory entry.
6. Do not present an old arrival date as today's quote.
7. A mirror of the same upstream feed is not an independent confirmation.

## Planned multi-source extension

The all-India aggregation work is tracked in [the execution plan](all-india-mandi-aggregation-plan.md). A provider will be added only after its unattended access method, terms/reuse permission, schema, freshness, unit semantics and upstream lineage are verified. Source-specific observations must be retained separately before any cross-source reconciliation is attempted.


The D1 source-aware observations table is the canonical active OGD history store after migration 0002; the legacy history table remains a frozen migration/rollback archive. The collector avoids duplicate legacy/source writes, skips no-op updates, and runs retention once per daily snapshot to reduce write amplification.
