import {
  dateFromIsoDateKey,
  indiaDateKey,
  indiaDateWindow,
  localDateKey,
  localDateWindow,
  shiftDateKey,
} from "../../../script/india-date.js";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

assert(
  indiaDateKey(new Date("2026-12-11T18:29:59.999Z")) === "2026-12-11",
  "India's date is used before midnight IST",
);
assert(
  indiaDateKey(new Date("2026-12-11T18:30:00.000Z")) === "2026-12-12",
  "India's date rolls over at midnight IST",
);
assert(shiftDateKey("2026-12-12", -14) === "2026-11-28", "date shifting is timezone independent");
assert(
  dateFromIsoDateKey("2026-12-12").toISOString() === "2026-12-12T12:00:00.000Z",
  "date labels use a stable UTC-noon anchor",
);
const window = indiaDateWindow(15, new Date("2026-12-11T18:30:00.000Z"));
assert(window.length === 15, "the history selector exposes exactly 15 dates");
assert(window[0].key === "2026-12-12", "the latest history date is today's India date");
assert(window[14].key === "2026-11-28", "the 15-day window includes today and the previous 14 dates");
const localNow = new Date(2026, 11, 16, 16, 55);
const localWindow = localDateWindow(15, localNow);
assert(localDateKey(localNow) === "2026-12-16", "the browser's local calendar date is preserved");
assert(localWindow[0].key === "2026-12-16", "the history selector defaults to the browser's current date");
assert(localWindow[14].key === "2026-12-02", "the local history window does not include future dates");
console.log("India date utility tests passed.");
