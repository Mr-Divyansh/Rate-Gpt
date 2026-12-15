# Rate-GPT

Rate-GPT is an agricultural market-intelligence platform for exploring government-reported mandi prices by crop and location. The site helps users compare reported minimum, maximum and modal prices alongside market and arrival-date context.

## Public production architecture

The public site is served through a Cloudflare Worker with static assets. The Worker handles the public history, trend and sync-status routes using **Cloudflare D1** for rolling mandi-price snapshots, while ordinary live-price API requests are forwarded to the existing API origin. The public D1 history collector runs on a scheduled Cloudflare Worker Cron trigger and processes bounded, resumable batches.

The currently integrated live price observations come from the Government of India OGD / AGMARKNET resource. The AGMARKNET 2.0 filters endpoint supplies administrative directory information; it is not treated as a separate price-observation feed. Rate-GPT does not invent missing prices or treat unverified sources as independent confirmations.

For implementation details, data-flow boundaries and legacy-origin notes, see [Architecture](docs/architecture.md).

## Engineering documentation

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
npm run build
npm test
npm run lint
```

Some integration and production checks require the relevant configured services and environment variables. See the deployment and environment guides before running those checks.
