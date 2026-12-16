export const INDIA_TIME_ZONE = "Asia/Kolkata";

export function indiaDateKey(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError("A valid date is required.");
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function localDateKey(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError("A valid date is required.");
  }
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function shiftDateKey(dateKey, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Number.isInteger(days)) {
    throw new TypeError("A YYYY-MM-DD date and an integer day offset are required.");
  }
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateKey) {
    throw new RangeError("The supplied date is invalid.");
  }
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function shiftIndiaDateKey(dateKey, days) {
  return shiftDateKey(dateKey, days);
}

export function dateFromIsoDateKey(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new TypeError("A YYYY-MM-DD date is required.");
  }
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateKey) {
    throw new RangeError("The supplied date is invalid.");
  }
  return date;
}

function dateWindow(days, today) {
  if (!Number.isInteger(days) || days < 1 || days > 366) {
    throw new RangeError("The date window must contain between 1 and 366 days.");
  }
  return Array.from({ length: days }, (_, daysAgo) => ({
    key: shiftDateKey(today, -daysAgo),
    daysAgo,
  }));
}

export function indiaDateWindow(days = 15, now = new Date()) {
  return dateWindow(days, indiaDateKey(now));
}

export function localDateWindow(days = 15, now = new Date()) {
  return dateWindow(days, localDateKey(now));
}
