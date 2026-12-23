# MongoDB Migrations & Safe Cutover Plan

No destructive migrations are executed automatically.

## Existing State

- Legacy MongoDB database: `rate_gpt` (do **not** drop or modify).
- Target MongoDB database: `rategpt_production`.
- Active public production history store (`rategpt.cv`): Cloudflare D1 (`rate-gpt-history`, table `mandi_source_observations`).

## Safe Cutover Checklist (Requires Explicit Approval)

1. Allowlist production egress IPs in MongoDB Atlas Network Access (`RateGPT-Cluster`).
2. Confirm `npx tsx data/mongodb/scripts/check-connection.js` returns `"status":"PASS"` against `rategpt_production`.
3. Export legacy `rate_gpt` collections (if populated) using `export-data.js` and dry-run import into `rategpt_production` using `import-data.js` before adding `--apply`.
4. Run `npx tsx data/mongodb/scripts/verify-indexes.js --apply` on `rategpt_production`.
5. Run `verify-collections.js` and compare record counts, min/max dates, and duplicate keys against Cloudflare D1 (`mandi_source_observations`).
6. Enable scheduled `POST /api/v1/internal/mandi-sync` (with `CRON_SECRET`) in shadow mode for at least 7 days.
7. Only after parity is verified and explicitly approved, switch public routing and update `.github/workflows/mandi-history-status.yml` and `.github/workflows/production-smoke.yml`.

## Rollback

- Keep Cloudflare D1 (`rate-gpt-history`) running untouched during shadow mode and post-cutover verification.
- To roll back immediately, point routing/Worker origin back to D1 or set `MONGODB_DATABASE=rate_gpt` and redeploy. Never drop collections during rollback.
