-- Reduce D1 write amplification for the daily source-aware snapshot collector.
-- Expiry cleanup is now once per daily snapshot and scans the bounded 15-day
-- table; the dedicated expiry index is therefore not worth one extra index
-- write for every inserted/deleted observation.
DROP INDEX IF EXISTS idx_mandi_source_observations_expiry;
DROP INDEX IF EXISTS idx_mandi_source_observations_lineage;
DROP INDEX IF EXISTS idx_mandi_source_observations_lookup;

-- Match the query shape used by trend/coverage endpoints while retaining only
-- one explicit secondary index on this high-volume observation table.
CREATE INDEX IF NOT EXISTS idx_mandi_source_observations_lookup
  ON mandi_source_observations(
    source_id, price_basis, snapshot_date DESC, state, district, market, commodity, event_date DESC
  );

-- Correct the backfilled migration-0002 counters to the number of unique
-- observations actually stored for each source/snapshot. Older collector
-- counters counted page upserts and could exceed the unique row count.
UPDATE mandi_source_sync_runs
SET records_saved = (
  SELECT COUNT(*)
  FROM mandi_source_observations AS observations
  WHERE observations.source_id = mandi_source_sync_runs.source_id
    AND observations.snapshot_date = mandi_source_sync_runs.sync_date
    AND observations.price_basis = 'daily-market-report'
)
WHERE source_id = 'ogd-agmarknet-current-daily';
