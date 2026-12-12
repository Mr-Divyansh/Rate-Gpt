# Rate-GPT

Rate-GPT is a mandi-price discovery website for Indian farmers, traders, students, and researchers. It retrieves available records on demand from the Government of India Open Government Data (OGD) / AGMARKNET resource and presents the source's minimum, maximum, modal, and arrival-date values clearly.

## Project leadership

- **Founder & Lead Developer:** Mr. Divyansh — leads Rate-GPT's product vision, technical direction and platform development. [GitHub](https://github.com/Mr-Divyansh)
- **Co-Founder:** Mr. Abhay — contributes to project development, implementation and continued improvement. [GitHub](https://github.com/AbhayWebWorld)

Official team information: https://rate-gpt.vercel.app/about.html. These titles describe project roles; repository contribution statistics are a separate measure of recorded GitHub activity.

Rate-GPT is not a price-prediction service. A successful fetch means the source was queried; it does not mean the observation is a real-time trading quote. Always check the arrival date and confirm a current offer with the relevant mandi.

## Architecture

```text
Browser → Rate-GPT Express API → data.gov.in / AGMARKNET
              validation, normalization, page-safe deduplication
Browser ← live response with source and fetch-time context
```

Live prices are still fetched on demand. A separate scheduled worker stores national daily snapshots in MongoDB with a 15-day TTL retention policy. The worker uses resumable batches so the full feed is not fetched in one serverless invocation. Historical records begin accumulating after the first successful sync; the government feed cannot reliably backfill arbitrary earlier dates.

## Prerequisites

- Node.js 20 or newer
- npm
- An OGD API key with access to resource `9ef84268-d588-465a-a308-a864a43d0070`

## Local setup

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Set `DATA_GOV_API_KEY` in `.env`; do not commit it or put it in browser code. For local history testing, configure `MONGODB_URI` and `MONGODB_DATABASE`; the protected scheduled sync also requires `CRON_SECRET`. Set `VITE_WEB3FORMS_ACCESS_KEY` to enable the public contact form. Web3Forms access keys are public form identifiers intended for browser-side submission; they are not account passwords. WeatherAPI configuration is documented in `docs/environment.md`.

The local API and site are available at `http://localhost:3000`. Use `/api/v1/health` for a basic process check; it does not verify a particular government-data request.

## Verification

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

The CI workflow also runs the deterministic Weather browser interaction suite on pull requests and every push to `main`. Production smoke checks run after a successful main-branch CI workflow and verify that the exact commit is deployed before checking public endpoints.

## Documentation

- [Architecture](docs/architecture.md)
- [API contract](docs/api.md)
- [Environment](docs/environment.md)
- [Security](docs/security.md)
- [Deployment](docs/deployment.md)
- [Live-data coverage and limitations](docs/live-data-coverage.md)
