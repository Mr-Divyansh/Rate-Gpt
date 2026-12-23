# MongoDB Monitoring & Structured Logging

All runtime events from `src/server/services/mongoConfig.ts` and `src/server/services/mandiHistoryService.ts` emit single-line JSON containing:

- `timestamp`, `env`, `service` (`mongodb` | `mandi-sync` | `api`)
- `jobName` (sync jobs), `operation`, `database`
- `durationMs`, `status` (`ok` | `degraded` | `skipped` | `busy` | `error`)
- `errorCode` (safe classified reason such as `atlas-ip-allowlist-or-tls`, `dns-lookup-failed`, `authentication-failed`, `server-selection-timeout`)
- `counts` (`pagesFetched`, `recordsInserted`, `recordsUpdated`, `recordsSkipped`, `invalidRecords`, `returned`, `total`)

## Secret Redaction Guarantee

`redactSecrets()` strips MongoDB URIs (`mongodb://`, `mongodb+srv://`) and credential query parameters (`api-key`, `token`, `secret`, `password`) before any log line or `lastError` string is emitted or stored.

## Recommended Alerts

1. `GET /api/v1/health/db` returns `503` for > 5 minutes.
2. `status: "error"` on `operation: "sync-end"` or `invalidRecords > 0` spike.
3. Atlas `Connections`, `Disk Usage`, and `Query Targeting` alerts in MongoDB Atlas UI.
4. `atlas-ip-allowlist-or-tls` appearing after deploying to a new host/IP range — update Atlas **Network Access**.
