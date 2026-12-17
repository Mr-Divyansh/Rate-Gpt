# Environment variables

Use `.env.example` as the template. Keep `.env` local. Variables prefixed with `VITE_` are compiled into public browser code and must never contain passwords or private server credentials.

| Variable | Required | Purpose |
|---|---:|---|
| `DATA_GOV_API_KEY` | Yes for live prices | Server-side credential for OGD / AGMARKNET in the Vercel Express API. |
| `DATA_GOV_API_BASE_URL` | No | Defaults to `https://api.data.gov.in/resource`. Useful for isolated tests. |
| `DATA_GOV_RESOURCE_ID` | No | Defaults to AGMARKNET resource `9ef84268-d588-465a-a308-a864a43d0070`. |
<<<<<<< HEAD
| `VITE_WEB3FORMS_ACCESS_KEY` | Yes for the public contact form | Public Web3Forms form access key. Web3Forms documents this key as safe for browser-side use; it is not an account password or secret API key. |
| `WEB3FORMS_ACCESS_KEY` | Only for optional server proxy | Used only by `POST /api/v1/contact`. Web3Forms requires a Pro plan and the Vercel server IP on its safelist for server-side submissions. The public contact page does not use this proxy. |
| `PORT` | No | Local server port; defaults to 3000. |
| `MONGODB_URI` | Yes for 15-day history | Server-only MongoDB Atlas connection URI. Never expose it in a `VITE_` variable. |
| `MONGODB_DATABASE` | No | History database name; defaults to `rate_gpt`. |
| `CRON_SECRET` | Yes for scheduled history sync | Server-only bearer secret protecting `POST /api/v1/internal/mandi-sync`. Store the same value in GitHub Actions as `RATE_GPT_CRON_SECRET`. |
=======
| `VITE_WEB3FORMS_ACCESS_KEY` | Yes for the public contact form | Public Web3Forms form access key. It is intended for browser-side use and is not an account password or private API secret. |
| `WEB3FORMS_ACCESS_KEY` | Only for optional server proxy | Used only by `POST /api/v1/contact`. Web3Forms requires a Pro plan and the Vercel server IP on its safelist; the public contact page does not use this proxy. |
| `PORT` | No | Local Express server port; defaults to 3000. |
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
| `NODE_ENV` | No | Use `production` in production. |
| `MONGODB_URI` | Legacy origin/local only | Server-only MongoDB URI for the older Express/Vercel-origin history routes. It is not required by the public Cloudflare D1 history path. |
| `MONGODB_DATABASE` | Legacy origin/local only | Optional database name for the legacy MongoDB history routes; defaults to `rate_gpt`. |
| `CRON_SECRET` | Legacy origin/local only | Protects the older Express `POST /api/v1/internal/mandi-sync` route. The public D1 scheduler runs as a Cloudflare Worker Cron and does not use this secret. |

## Cloudflare configuration

The public production Worker configuration is managed in the root `wrangler.jsonc`, not through browser `VITE_` variables:

- `RATE_GPT_API_ORIGIN`: Vercel Express API origin used for ordinary API requests and OGD price-page reads.
- `HISTORY_DB`: binding to the existing `rate-gpt-history` D1 database.
- `triggers.crons`: scheduled Worker execution every 10 minutes.
- `assets.directory`: built static website directory (`dist/`).

D1 database IDs and public Worker vars are configuration, not secrets. Keep source credentials such as `DATA_GOV_API_KEY` on the server-side Vercel API only.

## Legacy MongoDB network readiness

The public `rategpt.cv/api/v1/sync-status` endpoint reports the Cloudflare D1 storage used by public production. The direct Vercel Express origin still contains a legacy MongoDB history path; its status is separate and must not be used as a proxy for D1 health.

Do not add `0.0.0.0/0` to a database IP access list as a workaround. Do not send database URIs, API keys or cron secrets in chat or commit them to the repository.
