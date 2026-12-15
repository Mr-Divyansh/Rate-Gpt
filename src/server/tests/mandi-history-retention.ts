import {
  buildMandiRecordKey,
  historyDateFromDays,
  historyExpiryDate,
  HISTORY_RETENTION_DAYS,
  indiaDateKey,
  isTerminalSyncStatus,
} from "../services/mandiHistoryUtils.js";

const now = new Date("2026-12-03T06:30:00.000Z");
const record = {
  id: "source-123",
  state: "Himachal Pradesh",
  district: "Kangra",
  market: "Palampur",
  commodity: "Apple",
  variety: "Royal",
  grade: "FAQ",
  arrival_date: "2026-12-02",
};

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

assert(HISTORY_RETENTION_DAYS === 15, "history retention is fixed to 15 days");
assert(isTerminalSyncStatus("complete"), "completed daily syncs remain terminal");
assert(isTerminalSyncStatus("partial"), "partial daily syncs remain terminal");
assert(!isTerminalSyncStatus("running"), "running daily syncs are resumable");
assert(!isTerminalSyncStatus("failed"), "failed daily syncs are retryable");
assert(indiaDateKey(now) === "2026-12-03", "snapshot date uses India timezone");
assert(historyDateFromDays(15, now) === "2026-11-19", "15-day query includes today and previous 14 dates");
assert(
  historyExpiryDate(now).getTime() === now.getTime() + 15 * 24 * 60 * 60 * 1000,
  "TTL expiry is set 15 days after collection",
);
assert(
  buildMandiRecordKey(record) === buildMandiRecordKey(record),
  "the same source record receives a stable deduplication key",
);
assert(
  buildMandiRecordKey(record) !== buildMandiRecordKey({ ...record, id: "source-456" }),
  "different source IDs receive different deduplication keys",
);
console.log("MongoDB history retention tests passed.");
