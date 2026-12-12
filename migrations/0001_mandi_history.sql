-- Existing D1 schema is intentionally retained; IF NOT EXISTS also
-- makes the migration safe against the already-provisioned history tables.

CREATE TABLE IF NOT EXISTS mandi_price_history (
  id TEXT PRIMARY KEY,
  record_key TEXT NOT NULL,
  snapshot_date TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  market TEXT NOT NULL,
  commodity TEXT NOT NULL,
  variety TEXT,
  grade TEXT,
  arrival_date TEXT NOT NULL,
  min_price REAL,
  max_price REAL,
  modal_price REAL,
  source_unit TEXT NOT NULL,
  UNIQUE(snapshot_date, record_key)
);

CREATE TABLE IF NOT EXISTS mandi_sync_locks (
  lock_id TEXT PRIMARY KEY,
  lock_until TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mandi_sync_runs (
  sync_date TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  next_offset INTEGER NOT NULL DEFAULT 0,
  pages_fetched INTEGER NOT NULL DEFAULT 0,
  records_seen INTEGER NOT NULL DEFAULT 0,
  records_saved INTEGER NOT NULL DEFAULT 0,
  source_total INTEGER,
  updated_at TEXT NOT NULL,
  completed_at TEXT,
  last_error TEXT
);

CREATE INDEX IF NOT EXISTS idx_mandi_history_expiry
  ON mandi_price_history(expires_at);

CREATE INDEX IF NOT EXISTS idx_mandi_history_snapshot_market
  ON mandi_price_history(snapshot_date DESC, state, district, market, commodity);

CREATE INDEX IF NOT EXISTS idx_mandi_history_commodity_date
  ON mandi_price_history(commodity, snapshot_date DESC);

CREATE INDEX IF NOT EXISTS idx_mandi_sync_runs_date
  ON mandi_sync_runs(sync_date DESC);

CREATE INDEX IF NOT EXISTS idx_mandi_sync_locks_expiry
  ON mandi_sync_locks(lock_until);
