# Rate-GPT

Rate-GPT is a mandi-price discovery website for Indian farmers, traders, students, and researchers. It retrieves government-reported market observations and displays minimum, maximum, modal and arrival-date values when those fields are actually available.

## Project leadership

- **Project Owner & Platform Lead:** Mr. Divyansh — leads Rate-GPT's product direction, technical strategy and platform development. [GitHub](https://github.com/Mr-Divyansh)
- **Founder:** Abhay Gautam — founder of Rate-GPT, credited with starting the project and shaping its founding direction. [GitHub](https://github.com/AbhayWebWorld)

Official team information: https://rategpt.cv/about.html. These labels describe the project's stated roles; repository contribution statistics are a separate measure of recorded GitHub activity and are not used to determine founder or owner status.

Rate-GPT is not a price-prediction service. A successful fetch means the source was queried; it does not mean the observation is a real-time trading quote. Always check the arrival date, source and unit, and confirm a current offer with the relevant mandi.

## Public production architecture

The public website at `https://rategpt.cv` uses this request path:

```text
Browser → Cloudflare Worker → static assets / API routing
                            ├─ history, trend and sync-status → Cloudflare D1
                            └─ ordinary API requests → Vercel Express API
                                                       ├─ live prices → OGD / AGMARKNET
                                                       └─ location directory → AGMARKNET 2.0

Cloudflare Worker Cron (every 10 minutes)
  → bounded, resumable pages from the live OGD API
  → daily snapshots in Cloudflare D1
  → 15-calendar-day rolling retention
```

The live price adapter currently uses the Government of India OGD / AGMARKNET resource. AGMARKNET 2.0 supplies the administrative state, district, market and commodity directory; its directory is not a second price feed. The public Worker serves history from the D1 database bound in `wrangler.jsonc`.

The Vercel Express origin still contains legacy MongoDB history routes for direct-origin/local compatibility. The public `rategpt.cv` Worker intercepts the public history, trend and sync-status routes and uses D1 instead. See [Cloudflare deployment](docs/cloudflare-deployment.md) and [architecture](docs/architecture.md).

## Data coverage and limitations

- Registered mandis are directory entries, not proof that a mandi published a price for a particular date.
- The national snapshot job collects only observations the OGD feed actually returns. It can be marked partial when the upstream pagination limit is reached.
- The source does not provide a reliable historical-date filter through the current public price API. Snapshots cannot be backfilled for dates before collection began.
- Missing source units remain unknown; Rate-GPT does not assume every value is `Rs/Quintal`.
- A mandi without a returned observation remains without a price. Rate-GPT does not create, infer or silently reuse an old quote as today's price.

See [live-data coverage and source limitations](docs/live-data-coverage.md) and the [All-India aggregation execution plan](docs/all-india-mandi-aggregation-plan.md).
## Engineering documentation

- Node.js 20 or newer
- npm
- An OGD API key configured server-side for the Vercel Express API
- [API reference](docs/api.md)
- [Deployment guide](docs/deployment.md)
- [Environment configuration](docs/environment.md)
- [Live data coverage](docs/live-data-coverage.md)
- [Mandi source discovery and verification](docs/mandi-source-discovery.md)
- [All-India aggregation execution plan](docs/all-india-mandi-aggregation-plan.md)

## Development

Install the locked dependencies and use the project scripts:

```sh
npm ci
npm run dev
```

<<<<<<< HEAD
Set `DATA_GOV_API_KEY` in `.env`; do not commit it or put it in browser code. For local history testing, configure `MONGODB_URI` and `MONGODB_DATABASE`; the protected scheduled sync also requires `CRON_SECRET`. Set `VITE_WEB3FORMS_ACCESS_KEY` to enable the public contact form. Web3Forms access keys are public form identifiers intended for browser-side submission; they are not account passwords. The Weather page uses Open-Meteo and requires no API key.
=======
Set `DATA_GOV_API_KEY` in `.env`; do not commit it or put it in browser code. The legacy Vercel-origin history routes can use `MONGODB_URI` and `CRON_SECRET`, but those variables are not required for the public Cloudflare D1 history path. Set `VITE_WEB3FORMS_ACCESS_KEY` to enable the public contact form. The Weather page uses Open-Meteo and requires no API key.
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681

The local Express API and site are available at `http://localhost:3000`. Use `/api/v1/health` for a basic process check; it does not verify a particular government-data request. The production Worker configuration is in `wrangler.jsonc`.

## Verification

```bash
npm test
npm run build
npm run test:integration
npm run test:api-contract
npm run test:agmarknet2
npm run test:site
npm run test:responsive
npm run test:release-gate
npm run lint
```

The CI workflow runs deterministic tests, the public AGMARKNET directory check, dependency audit, TypeScript checks and production build. Production smoke checks run after a successful main-branch CI workflow and verify the deployed commit before checking public endpoints.

## Documentation

- [Architecture](docs/architecture.md)
- [API contract](docs/api.md)
- [Environment](docs/environment.md)
- [Security](docs/security.md)
- [Deployment](docs/deployment.md)
- [Cloudflare deployment](docs/cloudflare-deployment.md)
- [Live-data coverage and limitations](docs/live-data-coverage.md)
- [Mandi source discovery matrix](docs/mandi-source-discovery.md)
- [All-India aggregation execution plan](docs/all-india-mandi-aggregation-plan.md)

Some integration and production checks require the relevant configured services and environment variables. See the deployment and environment guides before running those checks.
