# Rate-GPT architecture

## Live data flow

```text
Browser → /api/v1 → Express validation and rate limits → OGD / AGMARKNET
Browser ← normalized current page ← timeout, retry, validation, and deduplication
```

`src/server/services/mandiDataService.ts` is the government-data client. It reads `DATA_GOV_API_KEY` on the server, requests the configured AGMARKNET resource over HTTPS in production, validates pagination, normalizes source field names and dates, preserves missing prices as `null`, and retries only transient upstream failures.

`src/server/routes/api.ts` validates public parameters with Zod and returns a consistent JSON envelope. `server.ts` applies request-size limits, Helmet, rate limiting, request IDs, compression, and a default `Cache-Control: no-store` policy to API responses. Public read-only GET routes explicitly override that default with bounded Vercel edge caching. `api/index.ts` adapts the Express app to Vercel serverless functions.

## Storage and caching policy

Rate-GPT stores daily snapshots in MongoDB. The `mandi_price_history` collection stores normalized government observations with a snapshot date, fetch timestamp and expiry timestamp. A unique `{ snapshotDate, recordKey }` index makes repeated batches idempotent. A MongoDB TTL index on `expiresAt` with `expireAfterSeconds: 0` automatically removes snapshots 15 days after collection. TTL deletion is asynchronous, so expired documents may remain briefly while MongoDB runs its background monitor. The `mandi_sync_runs` collection persists the current daily offset and progress; `mandi_sync_locks` prevents overlapping workers.

To reduce repeated public catalogue and price requests, Vercel edge caching is configured per read-only endpoint:

| Endpoint | Shared edge TTL | Browser policy |
|---|---:|---|
| `/api/v1/prices` | 60 seconds | `max-age=0` |
| `/api/v1/prices/compare` | 60 seconds | `max-age=0` |
| `/api/v1/meta/filters` | 15 minutes | Revalidate according to response headers |
| `/api/v1/commodities/search` | 5 minutes | `max-age=0` |
| Contact, health, sync status, and other default API responses | No shared cache | `no-store` |

The service also keeps a bounded process-memory cache for filter metadata only. The AGMARKNET directory cache is 15 minutes; the OGD metadata fallback cache is bounded separately. The public live-price route remains on-demand and short edge-cached. Historical trend reads come from the MongoDB snapshots.

## Pagination and ordering

The application forwards the requested `limit` and `offset` to OGD, caps pages at 100 records, and advances from the upstream raw offset even when a response contains duplicate or invalid rows. The upstream-reported `total` is a source count; it can be greater than the number of normalized rows shown on a page.

AGMARKNET's current index does not support arrival-date sorting. Rate-GPT sorts the validated records within the returned page before rendering a date sort. It does not claim that this is a globally sorted historical catalogue. Market comparison is likewise one bounded live page, and the historical trend route returns HTTP 410 because no multi-day history is retained.

## MongoDB national history worker

- Configure `MONGODB_URI` and optional `MONGODB_DATABASE` in Vercel Production and Preview environments. Keep the URI private; never commit it or send it in chat.
- Configure the same high-entropy `CRON_SECRET` in Vercel and the GitHub repository Actions secret `RATE_GPT_CRON_SECRET`.
- The GitHub Actions workflow calls `POST /api/v1/internal/mandi-sync` every 10 minutes. Each invocation processes at most 10 pages (100 records per page), stores its offset in MongoDB, and resumes on a later invocation. Each serverless batch is time-bounded and does not attempt to fetch the entire national feed in one execution.
- GitHub scheduled workflows run from the repository's default branch. The schedule becomes active only after this feature branch is reviewed and merged; it is not activated by a preview branch.
- The worker uses the existing server-side `DATA_GOV_API_KEY` configured in Vercel. It does not expose that key to GitHub Actions or the browser.
- The worker is bounded by the upstream API's 1,000,000 offset limit. If the upstream reports more rows beyond that boundary, the run is marked `partial`; it does not claim complete all-India coverage.
- Historical rows are available only from the first successful collection onward. No unsupported backfill is fabricated.
