# Cloudflare deployment

Rate-GPT uses Cloudflare for the public website, API edge and historical price storage:

- Cloudflare Workers serves the Vite-built static website from `dist/`.
- Public `/api/*` requests are routed through `cloudflare/worker.ts`.
- Live government observations and AGMARKNET directory lookups are fetched by the existing Express API at `https://rate-gpt.vercel.app`.
- Daily snapshots, the resumable sync cursor, and the sync lock are stored in the Cloudflare D1 database `rate-gpt-history`.
- A Worker Cron trigger runs the national snapshot sync every ten minutes. Each invocation fetches a bounded number of OGD pages and resumes from the saved offset on the next invocation.
- The public history and sync-status endpoints are served directly by the Worker from D1. They do not depend on Vercel-to-MongoDB networking.

## Build configuration

Cloudflare Workers Builds uses:

- Root directory: `/`
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

The root `wrangler.jsonc` declares the Worker entry point, static asset directory, D1 binding and Cron schedule. `assets.run_worker_first: true` sends all requests through the Worker so both API responses and static HTML/assets receive the same Content-Security-Policy, HSTS, `nosniff`, referrer and permissions headers. Static files are still served from the built asset binding.

## D1 database

The production binding is:

- Binding: `HISTORY_DB`
- Database: `rate-gpt-history`
- Retention: 15 calendar dates, including today and the previous 14 days.

Schema migrations live in `migrations/`. Apply them to the existing production database with:

```sh
npx wrangler d1 migrations apply rate-gpt-history --remote
```

Migration `0002_source_aware_observations.sql` adds provider-scoped observations and per-provider sync runs while keeping the legacy history table intact. It also backfills retained OGD history into the new table, so the existing observations are preserved. Migration `0003_reduce_observation_write_amplification.sql` removes the source-observation table's unused expiry and lineage indexes and rebuilds a single lookup index. This is an index-only migration; it does not delete observations or change the public data schema. After 0002, the source-aware table is the canonical active history store and `mandi_price_history` is retained as a frozen rollback archive. Apply pending migrations to the existing database before deploying code that queries the updated schema; confirm the database name and ID in `wrangler.jsonc` and do not create a replacement database.

The collector writes one canonical observation per source/snapshot/record, skips no-op duplicate updates, and runs retention cleanup once at the start of the daily snapshot. It checks the persisted run status before acquiring a lock, so completed days do not generate ten-minute lock writes. D1 daily write limits are account-wide; a successful app-level write budget does not prove other databases in the Cloudflare account are idle.

## Sync behavior and reliability

- Sync is idempotent per snapshot date and source record identity. Source-aware deployments write to one canonical observation table; the legacy table is a frozen rollback archive.
- A database lease prevents overlapping Cron batches.
- Progress is persisted after every source page; failed and running snapshots resume from their last successful offset.
- Upstream pagination truncation is marked `partial`, never silently called complete.
- Old snapshots are removed once at the start of each daily sync, not on every ten-minute continuation. Price values and source-reported units are stored exactly as reported; missing units remain explicitly unknown.
- The sync never invents missing market prices. A registered mandi without a government observation remains an honest empty state.

## Vercel API origin

Vercel remains the server-side live OGD / AGMARKNET API origin only. Keep `DATA_GOV_API_KEY` and other live-source credentials there. Do not put server-only credentials in Vite variables or public Worker `vars`.

## Weather API secret

The Worker serves `GET /api/weather?lat=...&lon=...&lang=en|hi`. It validates the coordinates, verifies the reverse-geocoded country code is `IN`, then requests a three-day forecast from WeatherAPI.com. If WeatherAPI is unavailable or its key has not yet been configured, the Worker uses the existing Open-Meteo forecast as a clearly attributed fallback. Location responses are returned with `Cache-Control: private, no-store`.

Create a new WeatherAPI.com key if any previous key was shared in chat, then store it directly as a Cloudflare Worker Secret. Do not add it to source files, `.env` files, Wrangler `vars`, Vite variables, or browser code:

```sh
npx wrangler secret put WEATHERAPI_KEY
npx wrangler deploy
```

The secret is entered at the Wrangler prompt and is not included in the repository or deployment configuration. Until this secret is provisioned, the real Open-Meteo fallback keeps weather available; setting the secret makes WeatherAPI.com the primary provider.

Worker trace sampling is set to zero because WeatherAPI requires its key in the request query string and automatic fetch spans capture URL query attributes. Worker logs remain enabled. Do not increase trace sampling while this provider key is sent in the URL unless outgoing URLs are redacted first.

## Build variables

The following public variable is required at build time for the browser-side contact form:

- `VITE_WEB3FORMS_ACCESS_KEY`

It is public browser configuration, not a private server credential. It is configured in Workers Builds for production and previews.

## Git submodule

The repository includes a historical snapshot at `Rate-Gpt`. The Git tree contains it as a submodule entry, so `.gitmodules` must declare its repository URL for clone/build systems to initialise it correctly.
