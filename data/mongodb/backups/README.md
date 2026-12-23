# MongoDB Backups & Recovery

## Atlas Backups

1. Enable **Continuous Cloud Backup** or scheduled **Daily Snapshots** on `RateGPT-Cluster` in MongoDB Atlas (M10+ for PITR; on free/shared tiers, schedule `export-data.js` externally).
2. Store off-cluster NDJSON exports in encrypted private object storage (never commit dumps to Git; `data/mongodb/backups/exports/` is gitignored).

## Logical Export & Restore

```bash
# Export (read-only)
npx tsx data/mongodb/scripts/export-data.js --collection=mandi_price_history
npx tsx data/mongodb/scripts/export-data.js --collection=mandi_sync_runs

# Dry-run verify before restore
npx tsx data/mongodb/scripts/import-data.js --file=data/mongodb/backups/exports/<file>.ndjson --collection=mandi_price_history

# Restore via idempotent bulk upserts (never drops existing docs)
npx tsx data/mongodb/scripts/import-data.js --file=data/mongodb/backups/exports/<file>.ndjson --collection=mandi_price_history --apply
```

## Recovery After Failed Sync

1. Inspect the latest run in `mandi_sync_runs` via `GET /api/v1/sync-status` or `verify-collections.js`.
2. Expired leases in `mandi_sync_locks` automatically expire after `MONGODB_LOCK_DURATION_MS` (default 4 minutes).
3. Re-trigger `POST /api/v1/internal/mandi-sync` with `Authorization: Bearer <CRON_SECRET>`; failed runs resume automatically from their persisted `nextOffset`.
