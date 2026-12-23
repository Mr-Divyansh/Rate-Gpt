/**
 * Rate-GPT — MongoDB Index Definitions
 *
 * Matches exact query patterns in src/server/services/mandiHistoryService.ts.
 * Never drops existing indexes or modifies production data automatically.
 */

export const INDEX_DEFINITIONS = {
  history: [
    {
      name: "uniq_snapshot_record",
      key: { snapshotDate: 1, recordKey: 1 },
      options: { unique: true, name: "uniq_snapshot_record" },
      rationale: "Prevents duplicate government observations within the same daily IST snapshot.",
    },
    {
      name: "ttl_15_day_history",
      key: { expiresAt: 1 },
      options: { expireAfterSeconds: 0, name: "ttl_15_day_history" },
      rationale: "Automatically expires snapshots outside the configured rolling retention window.",
    },
    {
      name: "history_commodity_state_date",
      key: { commodity: 1, state: 1, snapshotDate: -1 },
      options: { name: "history_commodity_state_date" },
      rationale: "Supports commodity-and-state historical trend queries sorted newest first.",
    },
    {
      name: "history_market_filters_date",
      key: { state: 1, district: 1, market: 1, commodity: 1, snapshotDate: -1 },
      options: { name: "history_market_filters_date" },
      rationale: "Supports filtered market history lookups with arrival/snapshot sorting.",
    },
  ],
  runs: [
    {
      name: "sync_date_desc",
      key: { syncDate: -1 },
      options: { name: "sync_date_desc" },
      rationale: "Supports /api/v1/sync-status latest run lookup in O(log n).",
    },
  ],
  locks: [
    {
      name: "sync_lock_expiry",
      key: { lockUntil: 1 },
      options: { name: "sync_lock_expiry" },
      rationale: "Supports fast expired-lock detection and recovery checks.",
    },
  ],
};

/**
 * Ensures all required indexes exist idempotently (createIndex is non-destructive).
 */
export async function ensureIndexes(db, collections) {
  const results = [];
  const mapping = [
    ["history", collections.history],
    ["runs", collections.runs],
    ["locks", collections.locks],
  ];
  for (const [group, collectionName] of mapping) {
    const col = db.collection(collectionName);
    for (const def of INDEX_DEFINITIONS[group]) {
      const createdName = await col.createIndex(def.key, def.options);
      results.push({ collection: collectionName, index: createdName });
    }
  }
  return results;
}
