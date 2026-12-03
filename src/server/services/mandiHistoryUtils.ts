import { createHash } from "node:crypto";

export const HISTORY_RETENTION_DAYS = 15;
export const HISTORY_RETENTION_MS = HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function indiaDateKey(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function historyExpiryDate(fetchedAt: Date): Date {
  return new Date(fetchedAt.getTime() + HISTORY_RETENTION_MS);
}

export function buildMandiRecordKey(record: {
  id?: string | null;
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety?: string | null;
  grade?: string | null;
  arrival_date: string;
}): string {
  const identity = record.id?.trim()
    ? `source:${record.id.trim()}`
    : [
        record.state,
        record.district,
        record.market,
        record.commodity,
        record.variety ?? "",
        record.grade ?? "",
        record.arrival_date,
      ].map((value) => value.trim().toLocaleLowerCase()).join("|");
  return createHash("sha256").update(identity).digest("hex");
}

export function historyDateFromDays(days: number, now = new Date()): string {
  const indiaToday = indiaDateKey(now);
  const [year, month, day] = indiaToday.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, day));
  start.setUTCDate(start.getUTCDate() - Math.max(0, days - 1));
  return start.toISOString().slice(0, 10);
}


/** Terminal daily sync states must never be reset by a later scheduled invocation. */
export function isTerminalSyncStatus(status: string): boolean {
  return status === "complete" || status === "partial";
}
