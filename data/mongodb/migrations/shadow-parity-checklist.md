# 7-Day MongoDB / Cloudflare D1 Shadow-Mode Parity Checklist

**Cutover policy:** Cloudflare D1 (`rate-gpt-history` / `mandi_source_observations`) remains the authoritative production history store for `https://rategpt.cv` until all 7 consecutive shadow days pass and explicit cutover approval is granted.

## Prerequisites (Before Day 1)

- [ ] Rotate any previously exposed credentials through their official dashboards (MongoDB Atlas, data.gov.in, CEDA, Web3Forms, `CRON_SECRET`).
- [ ] Allowlist fixed production/worker egress IP(s) in MongoDB Atlas (`RateGPT-Cluster` → Network Access). Do **not** use permanent `0.0.0.0/0`.
- [ ] Set server-side env vars: `MONGODB_URI`, `MONGODB_DATABASE=rategpt_production`, `MONGODB_HISTORY_COLLECTION=mandi_price_history`, `MONGODB_SYNC_COLLECTION=mandi_sync_runs`, `MONGODB_LOCK_COLLECTION=mandi_sync_locks`, `CRON_SECRET`.
- [ ] Confirm `npx tsx data/mongodb/scripts/check-connection.js` outputs `"status":"PASS"` with `"database":"rategpt_production"`.
- [ ] Confirm `npx tsx data/mongodb/scripts/verify-indexes.js --apply` outputs `"status":"PASS"` for all 6 expected indexes.
- [ ] Confirm `GET /api/v1/health/db` returns `HTTP 200` on the server-side API host.

## Daily Checks (Repeat for Days 1–7)

| Day | Date (IST) | Record Count Parity (D1 vs Mongo) | Date Coverage Match | Duplicate Check | Price Match (Sampled 20 rows) | Sync Status / Lock Health | Failures / Notes |
|---|---|---|---|---|---|---|---|
| 1 | `YYYY-MM-DD` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |
| 2 | `YYYY-MM-DD` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |
| 3 | `YYYY-MM-DD` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |
| 4 | `YYYY-MM-DD` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |
| 5 | `YYYY-MM-DD` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |
| 6 | `YYYY-MM-DD` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |
| 7 | `YYYY-MM-DD` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | `[ ]` | |

## Verification Criteria Per Day

1. **Record counts**: Compare daily snapshot row counts between D1 (`mandi_source_observations` for `ogd-agmarknet-current-daily`) and MongoDB (`rategpt_production.mandi_price_history`). Investigate any variance > 1% or missing upstream page offset.
2. **Date coverage**: Verify `minDate`, `maxDate`, and distinct `snapshotDate` / `arrival_date` values match (`verify-collections.js` vs `GET /api/v1/prices/coverage`).
3. **Duplicate checks**: Confirm `uniq_snapshot_record` (`snapshotDate`, `recordKey`) has zero duplicate violations and `recordsSkipped` reflects no-op re-runs accurately.
4. **Price comparisons**: Spot-check at least 20 `(state, district, market, commodity, arrival_date)` tuples: `min_price`, `max_price`, `modal_price`, and `source_unit` must match verbatim (never fabricate missing `null` prices or unreported units).
5. **Sync reliability**: Confirm `mandi_sync_runs` reaches `complete` (or honestly marked `partial` if upstream pagination limit is hit), no stale locks remain in `mandi_sync_locks`, and zero overlapping jobs execute.
6. **Failure reporting**: Record any `invalidRecords > 0`, `lastError`, HTTP `429`/`5xx` retries, or `atlas-ip-allowlist-or-tls` events from structured JSON logs.

## Go / No-Go Exit Gate

- [ ] 7 consecutive days passed with zero unexplained data loss, zero duplicate corruption, and zero fabricated values.
- [ ] Backup & restore dry-run tested (`export-data.js` → `import-data.js` dry-run).
- [ ] Rollback procedure rehearsed (D1 remains active and ready to serve immediately).
- [ ] Explicit owner sign-off obtained before modifying Worker routing or `mandi-history-status.yml` / `production-smoke.yml`.
