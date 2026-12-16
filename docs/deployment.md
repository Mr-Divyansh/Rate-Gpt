# Deployment

## Production architecture

The public website is served by Cloudflare Workers. The Worker serves the Vite build from `dist/`, applies shared security headers, handles the public D1 history routes, and proxies ordinary API requests to the existing Vercel Express API.

Vercel remains the server-side origin for live OGD prices and AGMARKNET 2.0 directory requests. The public price page at `https://rategpt.cv` is therefore a Cloudflare-fronted site, not a Vercel-hosted static site.

See [Cloudflare deployment](cloudflare-deployment.md) for the Worker build, D1 binding, migrations and Cron configuration.

## Required production configuration

Configure `DATA_GOV_API_KEY` server-side in the Vercel environment used by the Express API. Do not expose it through a `VITE_` variable, browser code, Cloudflare public vars or GitHub Actions.

Configure `WEATHERAPI_KEY` as a Cloudflare Worker Secret for the production Worker (`npx wrangler secret put WEATHERAPI_KEY`). For local Wrangler development, put the key in an untracked `.dev.vars` file at the project root. Never put the key in `wrangler.jsonc`, a `VITE_` variable, frontend JavaScript, or a committed file. WeatherAPI.com is primary; Open-Meteo is used for Indian place search and as the forecast fallback.

Configure `VITE_WEB3FORMS_ACCESS_KEY` in Workers Builds for the public contact form. It is a public form identifier, not a private server credential. The optional server-side `WEB3FORMS_ACCESS_KEY` proxy requires a Web3Forms Pro plan and server-IP safelisting; the public contact page does not use that proxy.

The public history storage and scheduler are configured in the root `wrangler.jsonc`:

- D1 binding: `HISTORY_DB`
- Database: `rate-gpt-history`
- Retention: 15 calendar dates
- Cron: every 10 minutes (`*/10 * * * *`)
- API origin: `RATE_GPT_API_ORIGIN`, which points to the Vercel Express API

No MongoDB URI or GitHub Actions cron secret is required for the public `rategpt.cv` D1 history path.

## D1 migration

Apply schema migrations to the existing production database only when the migration has been reviewed and the target database is confirmed:

```bash
npx wrangler d1 migrations apply rate-gpt-history --remote
```

The production database is bound in `wrangler.jsonc`. Apply migrations in numerical order before deploying a Worker version that depends on them. Migration 0003 is index-only and reduces write amplification on the source-aware history table; do not create a second database or change the existing database ID as part of a routine code deployment.

## Legacy Vercel-origin compatibility

The Express codebase still contains the older MongoDB history service and protected internal sync route. Those routes may be relevant when running the Vercel origin directly or for local legacy compatibility. They are not the public history implementation for `rategpt.cv`, because `cloudflare/worker.ts` intercepts the public trend, sync-status and internal-sync paths.

The legacy origin path uses `MONGODB_URI`, optional `MONGODB_DATABASE` and `CRON_SECRET`. Do not add these credentials to browser variables. Do not configure broad database network access as a workaround. For public production history, use the D1 status endpoint instead.

## Local verification

Use Node.js 20 or newer:

```bash
npm ci
npm test
npm run test:integration
npm run test:api-contract
npm run test:agmarknet2
npm run test:site
npm run test:responsive
npm run test:release-gate
npm run lint
npm run build
```

For the Vercel Express API, configure `DATA_GOV_API_KEY` in the local `.env`. To exercise the Worker and D1 locally, use Wrangler's local development mode and the D1 migration setup described in [Cloudflare deployment](cloudflare-deployment.md).

The CI workflow additionally runs the public AGMARKNET directory check, the deterministic browser suites, a dependency audit, TypeScript checks and the production frontend build. Pull-request preview checks run when a public preview is available.

## Production release verification

After a successful main-branch CI workflow, the production smoke workflow waits until the public API reports the exact source commit SHA being released. It then checks the public API discovery document, OpenAPI specification, AI usage guide, health and sync status, location catalogue, live price endpoints, and representative Himachal Pradesh data. It also runs real-browser checks at mobile, tablet and desktop viewports.

For a manual release review, verify:

1. The Cloudflare Worker deployment is healthy and serves the intended static build.
2. `/api/v1/health` responds successfully and `/api/v1/` reports the expected deployed commit SHA and D1 storage mode.
3. `/api/v1/sync-status` reports D1 configured and available, with an advancing or completed sync run.
4. The homepage, Mandi Prices, About, Contact, Weather, Privacy and Terms pages load.
5. Mandi filters, price results, pagination, language switching, navigation and mobile layouts work.
6. No private credentials are committed or exposed through public browser configuration.
7. The live result shows the actual source arrival date and source unit; do not treat a successful HTTP response as proof of a current trading quote.

Price observations are fetched from Government of India OGD / AGMARKNET. They are not guaranteed real-time trading quotes; check each record's arrival date and source unit. A production deployment is not considered verified until the deployed commit, D1 status and actual public API responses have been checked.
