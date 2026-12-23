/**
 * Rate-GPT — Non-Destructive MongoDB JSON Schema Validators
 *
 * Uses validationLevel: "moderate" and validationAction: "warn" by default so
 * existing legacy documents in rate_gpt are never rejected or broken while
 * new invalid writes surface immediately in Atlas logs.
 */

export const SCHEMA_VALIDATORS = {
  history: {
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["_id", "recordKey", "snapshotDate", "state", "district", "market", "commodity", "arrival_date", "fetchedAt", "expiresAt"],
        properties: {
          recordKey: { bsonType: "string", minLength: 16 },
          snapshotDate: { bsonType: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
          arrival_date: { bsonType: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
          state: { bsonType: "string", minLength: 1 },
          district: { bsonType: "string", minLength: 1 },
          market: { bsonType: "string", minLength: 1 },
          commodity: { bsonType: "string", minLength: 1 },
          min_price: { bsonType: ["double", "int", "long", "decimal", "null"], minimum: 0 },
          max_price: { bsonType: ["double", "int", "long", "decimal", "null"], minimum: 0 },
          modal_price: { bsonType: ["double", "int", "long", "decimal", "null"], minimum: 0 },
          source_unit: { bsonType: "string" },
          fetchedAt: { bsonType: "date" },
          expiresAt: { bsonType: "date" },
        },
      },
    },
    validationLevel: "moderate",
    validationAction: "warn",
  },
  runs: {
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["_id", "syncDate", "status", "nextOffset", "pagesFetched", "recordsSeen", "recordsSaved", "startedAt", "updatedAt"],
        properties: {
          syncDate: { bsonType: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
          status: { enum: ["running", "complete", "partial", "failed"] },
          nextOffset: { bsonType: ["int", "long", "double"], minimum: 0 },
          pagesFetched: { bsonType: ["int", "long", "double"], minimum: 0 },
          recordsSeen: { bsonType: ["int", "long", "double"], minimum: 0 },
          recordsSaved: { bsonType: ["int", "long", "double"], minimum: 0 },
          startedAt: { bsonType: "date" },
          updatedAt: { bsonType: "date" },
        },
      },
    },
    validationLevel: "moderate",
    validationAction: "warn",
  },
  locks: {
    validator: {
      $jsonSchema: {
        bsonType: "object",
        required: ["_id", "lockUntil"],
        properties: {
          _id: { bsonType: "string", minLength: 1 },
          owner: { bsonType: "string" },
          token: { bsonType: "string" },
          acquiredAt: { bsonType: "date" },
          lockUntil: { bsonType: "date" },
          expiresAt: { bsonType: "date" },
        },
      },
    },
    validationLevel: "moderate",
    validationAction: "warn",
  },
};

/**
 * Applies non-destructive validators (collMod on existing collections only).
 * Does not create or drop data. Pass dryRun=true to preview only.
 */
export async function applySchemaValidators(db, collections, { dryRun = true } = {}) {
  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const report = [];
  for (const [key, collectionName] of [
    ["history", collections.history],
    ["runs", collections.runs],
    ["locks", collections.locks],
  ]) {
    if (!existing.has(collectionName)) {
      report.push({ collection: collectionName, action: "skip-missing" });
      continue;
    }
    if (dryRun) {
      report.push({ collection: collectionName, action: "would-collMod-warn" });
      continue;
    }
    await db.command({
      collMod: collectionName,
      ...SCHEMA_VALIDATORS[key],
    });
    report.push({ collection: collectionName, action: "applied-collMod-warn" });
  }
  return report;
}
