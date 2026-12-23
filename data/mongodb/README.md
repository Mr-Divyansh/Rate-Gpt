# RateGPT MongoDB production data directory

This directory stores the MongoDB collection manifest and operational notes. It does not contain live mandi observations or credentials.

## Atlas target

- Existing Atlas project: `Project 0`
- Existing cluster: `RateGPT-Cluster` (AWS, `AP_SOUTH_1`, Free tier)
- New database created: `rategpt_production`
- Collections: `mandi_price_history`, `mandi_sync_runs`, `mandi_sync_locks`

The previous `rate_gpt` database had these three legacy collections but each contained zero documents when inspected. No records were copied or fabricated.

## Runtime configuration

Set these only in the server-side runtime secret/environment settings:

- `MONGODB_URI`: Atlas connection URI (secret; never commit it)
- `MONGODB_DATABASE=rategpt_production`
- `MONGODB_HISTORY_COLLECTION=mandi_price_history`
- `MONGODB_SYNC_COLLECTION=mandi_sync_runs`
- `MONGODB_LOCK_COLLECTION=mandi_sync_locks`

The service creates the 15-day TTL index on `expiresAt` when it first connects. The other query indexes are listed in `collection-manifest.json`.

## Important production architecture note

The public production history and sync-status endpoints currently use Cloudflare D1 (`rate-gpt-history`) through the Worker. The MongoDB service is a legacy Vercel-origin/local Express path. Creating this database does not automatically switch production traffic to MongoDB.

Do not add `0.0.0.0/0` to Atlas Network Access. Vercel Hobby deployments can have dynamic outbound IPs, so a new database alone does not solve Vercel-to-Atlas connectivity. Keep D1 as the production history store unless a supported fixed-egress/private-network solution is configured and verified.

## Data integrity

- Only real government source observations may be written.
- Do not seed fake prices or sample production records.
- The sync is idempotent by snapshot date and record key.
- Keep the 15-day retention policy and source lineage fields.
- Never commit `.env`, Atlas URIs, database passwords, or API keys.
