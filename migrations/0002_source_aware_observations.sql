-- Source-aware observation storage. The legacy history table remains intact
-- for existing trend consumers while this table preserves per-provider lineage.

CREATE TABLE IF NOT EXISTS mandi_source_observations (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  source_lineage_id TEXT,
  lineage_status TEXT NOT NULL DEFAULT 'unknown',
  price_basis TEXT NOT NULL,
  source_record_id TEXT,
  record_key TEXT NOT NULL,
  snapshot_date TEXT NOT NULL,
  event_date TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  source_updated_at TEXT,
  source_url TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  market TEXT NOT NULL,
  commodity TEXT NOT NULL,
  variety TEXT,
  grade TEXT,
  min_price REAL,
  max_price REAL,
  modal_price REAL,
  trade_price REAL,
  quantity_traded REAL,
  reference_price REAL,
  price_type TEXT,
  unit TEXT,
  UNIQUE(source_id, snapshot_date, record_key)
);

CREATE TABLE IF NOT EXISTS mandi_source_sync_runs (
  source_id TEXT NOT NULL,
  sync_date TEXT NOT NULL,
  status TEXT NOT NULL,
  next_offset INTEGER NOT NULL DEFAULT 0,
  pages_fetched INTEGER NOT NULL DEFAULT 0,
  records_seen INTEGER NOT NULL DEFAULT 0,
  records_saved INTEGER NOT NULL DEFAULT 0,
  source_total INTEGER,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  last_error TEXT,
  PRIMARY KEY(source_id, sync_date)
);

CREATE INDEX IF NOT EXISTS idx_mandi_source_observations_expiry
  ON mandi_source_observations(expires_at);

CREATE INDEX IF NOT EXISTS idx_mandi_source_observations_lookup
  ON mandi_source_observations(
    source_id, price_basis, state, district, market, commodity, event_date DESC
  );

CREATE INDEX IF NOT EXISTS idx_mandi_source_observations_lineage
  ON mandi_source_observations(
    source_lineage_id, price_basis, snapshot_date DESC, record_key
  );

CREATE INDEX IF NOT EXISTS idx_mandi_source_sync_runs_status
  ON mandi_source_sync_runs(status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_mandi_source_sync_runs_source_date
  ON mandi_source_sync_runs(source_id, sync_date DESC);

-- Backfill existing rolling history before new source-aware writes start.
INSERT OR IGNORE INTO mandi_source_observations (
  id, source_id, source_lineage_id, lineage_status, price_basis,
  source_record_id, record_key, snapshot_date, event_date,
  fetched_at, source_updated_at, source_url, expires_at,
  state, district, market, commodity, variety, grade,
  min_price, max_price, modal_price, unit
)
SELECT
  'ogd-agmarknet-current-daily:' || snapshot_date || ':' || record_key,
  'ogd-agmarknet-current-daily',
  'agmarknet-current-daily-feed',
  'confirmed',
  'daily-market-report',
  CASE WHEN record_key LIKE 'source:%' THEN substr(record_key, 8) ELSE NULL END,
  record_key,
  snapshot_date,
  arrival_date,
  fetched_at,
  NULL,
  'https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070',
  expires_at,
  state,
  district,
  market,
  commodity,
  variety,
  grade,
  min_price,
  max_price,
  modal_price,
  NULLIF(source_unit, 'Not provided by source')
FROM mandi_price_history;

INSERT OR IGNORE INTO mandi_source_sync_runs (
  source_id, sync_date, status, next_offset, pages_fetched, records_seen,
  records_saved, source_total, updated_at, completed_at, last_error
)
SELECT
  'ogd-agmarknet-current-daily', sync_date, status, next_offset, pages_fetched,
  records_seen, records_saved, source_total, updated_at, completed_at, last_error
FROM mandi_sync_runs;
