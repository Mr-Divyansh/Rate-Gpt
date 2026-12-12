# Rate-GPT API

Base URL: `https://rategpt.cv/api/v1`. Cloudflare Workers is the public API edge; live OGD requests are forwarded server-to-server to the Vercel API origin. All successful responses use `{ success: true, data, meta?, message }`; errors use `{ success: false, error: { code, message } }`. The browser never receives the government API key.

## Endpoints

- `GET /health` — minimal process availability check.
- `GET /meta/sources` — credential-free registry of known providers, their role, integration state, price basis, lineage and whether they are enabled for live price results or selector metadata. Discovery-only sources are not queried automatically.
- `GET /meta/filters?state=&district=&market=` — canonical state/UT names and registered districts/markets from the Government of India AGMARKNET 2.0 administrative directory. These options are independent of whether a market has published a price row today. `data.coverage` and `meta.coverage` describe directory coverage; `maxOffset` reports the application boundary.
- `GET /prices?state=&district=&market=&commodity=&search=&limit=&offset=&sort=` — latest government-reported normalized records. `limit` is 1–100; `offset` is 0–1,000,000. Missing prices are `null`, never zero. Arbitrary historical date filtering is not supported by the current upstream feed; requests that include `date` return HTTP 410 rather than silently returning unrelated records.
- `GET /commodities/search?q=&limit=` — source-derived commodity names from an on-demand upstream response. A suggestion is not emitted merely because it exists in a local catalogue.
- `GET /prices/compare?commodity=&date=` — currently returns HTTP 410 because the upstream source does not provide a reliable historical date query. It is not safe to present current records as if they belonged to a requested date.
- `GET /prices/trend?state=&district=&market=&commodity=&days=15&limit=500` — reads rolling Cloudflare D1 snapshot history. `days` is capped at 15; results include the snapshot date, source arrival date, prices, unit and fetch timestamp. Results are bounded by `limit` (maximum 5,000).
- `GET /sync-status` — reports Cloudflare D1 configuration and readiness, 15-day retention, latest sync progress and stored-record count without exposing credentials. `storageAvailable` is true only after successful D1 queries. A configured but unreachable database is reported as `live-only-degraded`.
- `POST /internal/mandi-sync` — retired on the public Cloudflare API (HTTP 410). Snapshot collection runs automatically through a Cloudflare Worker Cron trigger every ten minutes; no browser-callable sync endpoint is exposed.
- `POST /contact` — optional server-side contact proxy. It validates consent and forwards to Web3Forms only when the account has a Pro plan and the Vercel server IP is allowlisted. The public `contact.html` form uses the browser-side Web3Forms API instead, which is the standard supported integration for an access key.

`/prices` metadata includes the upstream `total` where available, the next raw upstream offset, source attribution, an ISO `fetchedAt` timestamp for the successful API request, and `upstreamUpdatedAt` when the source provides its dataset update time. Responses also include `sourceId`, `priceBasis`, `sourceLineageId` and `sourceRuntimeVerified` for provider attribution and safe distinction between daily market reports and electronic trades. The record's `arrival_date` remains the government-reported arrival date and is not inferred from either timestamp. The OGD feed does not consistently provide a per-record unit; Rate-GPT keeps missing units unknown and disables unsupported conversions rather than assuming ₹/quintal or ₹/kg. `upstreamHasNext` reports upstream coverage; `hasNext` is false when the supported offset boundary prevents another request, and `truncated` identifies that case. Modal-price sorting applies to each returned page; page offsets still follow upstream order and do not imply a globally ranked result. Each record's `arrival_date` is displayed exactly as returned by the government source. API data uses `Cache-Control: no-store`.

The Mandi Prices page can browse the unfiltered national feed in upstream pages and exports matching live records client-side, subject to a 25,000-record / 250-page safety bound. Separately, a Cloudflare Worker Cron job stores daily national snapshots in Cloudflare D1. A unique snapshot/record key prevents duplicates, a persisted offset makes batches resumable, and scheduled cleanup removes snapshots outside the rolling 15-calendar-day window. Historical snapshots begin only after the first successful sync; the upstream feed cannot reliably backfill arbitrary older dates.

## Failure behavior

Validation failures return 400. Upstream rejection or invalid upstream content returns 502; an unavailable or rate-limited source returns 503; a timed-out upstream request returns 504. The historical trend endpoint returns 503 when Cloudflare D1 is not configured or cannot be reached. In that state the sync-status endpoint remains HTTP 200 and explicitly reports `storageAvailable: false`. The server does not return credentials, upstream response bodies, or stack traces in production error responses.

## AI and agent integration

AI assistants should use the REST API rather than scrape rendered HTML. The machine-readable OpenAPI contract is published at `/openapi.json`; concise agent instructions are at `/llms.txt`; `GET /api/v1/` returns a discovery document with canonical links, endpoint names and `data.commitSha` (the Vercel Git commit SHA serving the live OGD API request, or `null` outside a Git-backed Vercel deployment). Release checks must compare this value with the exact source SHA they expect before running production smoke tests. Public price/history endpoints are read-only. The internal sync endpoint is write-capable but requires a private bearer secret and is not intended for browser use. No authentication is required for public read endpoints. API responses are JSON and use the standard success/error envelope.

Example:
```http
GET /api/v1/meta/filters?state=Himachal%20Pradesh
GET /api/v1/prices?state=Himachal%20Pradesh&limit=50&offset=0
Accept: application/json
```

Agents must preserve the source attribution, arrival date, fetch timestamp, unit, null values, pagination and coverage metadata. An administrative mandi directory is not proof that a daily price observation exists. Never infer missing prices or claim complete national coverage from one page.

## Verified source coverage

The current live price adapter is the Government of India OGD / AGMARKNET daily market-report feed. AGMARKNET 2.0 is used for the administrative state, district, mandi and commodity directory only; it is not treated as a second price feed. e-NAM trading details are a discovery candidate with a different electronic-trade basis; unattended API access, reuse permission and independent lineage have not been verified, so it is not an automatic fallback. The OGD variety-wise dataset is not counted as independent confirmation while its lineage may share the same upstream webservice. The source registry exposes these states at runtime.

A registered mandi can have no published price observation for a selected crop/date. Rate-GPT shows only source-published observations; it must not synthesize prices, silently substitute another crop or mandi, combine daily market reports with electronic trades, or invent a unit. National background snapshots are resumable and bounded by the provider's published rows and pagination limits; they do not imply every state, mandi or crop publishes data every day.
