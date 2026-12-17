import { linkedTimeoutSignal } from "./abort-signal.js";
import { dateFromIsoDateKey, indiaDateWindow } from "./india-date.js";
import { displayUnitForSource } from "./price-units.js";

const form = document.getElementById("historySearchForm");
const statusNode = document.getElementById("historyStatus");
const tableWrap = document.getElementById("historyTableWrap");
const tableBody = document.getElementById("historyTableBody");
const datePicker = document.getElementById("historyDatePicker");
const dateChips = document.getElementById("historyDateChips");
const presentButton = document.getElementById("viewPresent");
const messages = {
  en: {
    loading: "Loading saved prices for this date…",
    empty: "No saved price records match this selection and date. The government source may not have published a matching report, or that date may not have been collected yet.",
    failed: "Historical prices are temporarily unavailable because history storage could not be reached. Please retry shortly.",
    timeout: "The history request timed out. The server is not responding; please retry.",
    retry: "Retry",
    loaded: (count, date) => `Showing ${count.toLocaleString("en-IN")} saved records for ${date}`,
    today: "Today", ago: (n) => n === 1 ? "1 day ago" : `${n} days ago`,
    choose: "Choose a day", present: "Present prices are shown in the live table above.",
    unitUnavailable: "Unit not provided by source"
  },
  hi: {
    loading: "इस तारीख के सेव किए गए भाव लोड हो रहे हैं…",
    empty: "इस तारीख और चुने हुए फ़िल्टर के लिए कोई सेव किया हुआ भाव रिकॉर्ड नहीं मिला। सरकारी स्रोत ने मेल खाती रिपोर्ट प्रकाशित न की हो या उस तारीख का संग्रह उपलब्ध न हो सकता है।",
    failed: "पुराने भाव अभी उपलब्ध नहीं हैं क्योंकि हिस्ट्री स्टोरेज से कनेक्शन नहीं हो पा रहा है। थोड़ी देर बाद फिर कोशिश करें।",
    timeout: "हिस्ट्री रिक्वेस्ट का समय समाप्त हो गया। सर्वर जवाब नहीं दे रहा है; फिर कोशिश करें।",
    retry: "फिर कोशिश करें",
    loaded: (count, date) => `${date} के ${count.toLocaleString("en-IN")} सेव रिकॉर्ड दिखाए जा रहे हैं`,
    today: "आज", ago: (n) => `${n} दिन पहले`,
    choose: "तारीख चुनें", present: "ऊपर लाइव टेबल में आज के वर्तमान भाव दिखाए जा रहे हैं।",
    unitUnavailable: "स्रोत ने इकाई नहीं बताई"
  },
};
const lang = () => document.documentElement.lang === "hi" ? "hi" : "en";
const message = (key, ...args) => { const value = messages[lang()][key]; return typeof value === "function" ? value(...args) : value; };
const formatPrice = (value) => { if (value === null || value === undefined || value === "") return "—"; const number = Number(value); return Number.isFinite(number) ? number.toLocaleString("en-IN") : String(value); };
const appendCell = (row, value) => { const cell = document.createElement("td"); cell.textContent = value === null || value === undefined || value === "" ? "—" : String(value); row.append(cell); };
const dateLabel = (key) => new Intl.DateTimeFormat(
  lang() === "hi" ? "hi-IN" : "en-IN",
  { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
).format(dateFromIsoDateKey(key));
const dates = indiaDateWindow(15).map(({ key, daysAgo }) => ({
  key,
  date: dateFromIsoDateKey(key),
  daysAgo,
}));
let selectedDate = dates[0].key;
let cachedRecords = null;
let requestController = null;
let requestSequence = 0;
if (datePicker) {
  datePicker.max = dates[0].key;
  datePicker.min = dates[14].key;
  datePicker.value = selectedDate;
}
function renderDateChips() {
  if (!dateChips) return;
  dateChips.replaceChildren();
  for (const item of dates) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "history-date-chip";
    button.dataset.date = item.key;
    button.setAttribute("aria-pressed", String(item.key === selectedDate));
    const dayNumber = document.createElement("span");
    dayNumber.className = "day-number";
    dayNumber.textContent = new Intl.DateTimeFormat(lang() === "hi" ? "hi-IN" : "en-IN", { day: "numeric", timeZone: "UTC" }).format(item.date);
    const caption = document.createElement("span");
    caption.className = "day-caption";
    caption.textContent = item.daysAgo === 0 ? message("today") : message("ago", item.daysAgo);
    const week = document.createElement("span");
    week.className = "day-week";
    week.textContent = new Intl.DateTimeFormat(lang() === "hi" ? "hi-IN" : "en-IN", { weekday: "short", timeZone: "UTC" }).format(item.date);
    button.append(dayNumber, caption, week);
    button.addEventListener("click", () => selectDate(item.key));
    dateChips.append(button);
  }
}
function renderRecords(records) {
  tableBody.replaceChildren();
  for (const record of records) {
    const row = document.createElement("tr");
    appendCell(row, record.snapshotDate);
    appendCell(row, record.arrival_date);
    appendCell(row, record.commodity);
    appendCell(row, record.market);
    appendCell(row, record.district);
    appendCell(row, record.state);
    appendCell(row, formatPrice(record.min_price) + " – " + formatPrice(record.max_price));
    appendCell(row, formatPrice(record.modal_price));
    appendCell(row, displayUnitForSource(record.source_unit, "quintal", message("unitUnavailable")));
    tableBody.append(row);
  }
  tableWrap.hidden = records.length === 0;
}
function setStatus(text, state = "") {
  statusNode.replaceChildren(document.createTextNode(text));
  statusNode.dataset.state = state;
  if (state === "error") {
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "btn history-retry-btn";
    retry.textContent = message("retry");
    retry.addEventListener("click", () => { cachedRecords = null; loadHistory(); });
    statusNode.append(" ", retry);
  }
}
async function loadHistory() {
  requestController?.abort();
  const controller = new AbortController();
  requestController = controller;
  const requestId = ++requestSequence;
  const { signal, cleanup: cleanupSignal } = linkedTimeoutSignal(controller.signal, 15_000);
  setStatus(message("loading"));
  tableWrap.hidden = true;

  try {
    const params = new URLSearchParams({ days: "15", limit: "5000" });
    const values = new FormData(form);
    for (const name of ["state", "district", "market", "commodity"]) {
      const value = values.get(name)?.toString().trim();
      if (value) params.set(name, value);
    }
    const response = await fetch("/api/v1/prices/trend?" + params.toString(), {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.success !== true || !Array.isArray(body.data)) {
      const error = new Error("Historical API request failed");
      error.status = response.status;
      throw error;
    }
    if (requestId !== requestSequence || controller.signal.aborted) return;

    cachedRecords = body.data;
    const records = cachedRecords.filter((record) => record.snapshotDate === selectedDate);
    renderRecords(records);
    setStatus(
      records.length
        ? message("loaded", records.length, dateLabel(selectedDate))
        : message("empty"),
      records.length ? "success" : "empty",
    );
  } catch (error) {
    if (requestId !== requestSequence || controller.signal.aborted) return;
    cachedRecords = null;
    setStatus(
      error?.name === "TimeoutError" || error?.name === "AbortError"
        ? message("timeout")
        : message("failed"),
      "error",
    );
  } finally {
    cleanupSignal();
    if (requestId === requestSequence && requestController === controller) {
      requestController = null;
    }
  }
}
function selectDate(key) {
  if (!dates.some((item) => item.key === key)) return;
  selectedDate = key;
  if (datePicker) datePicker.value = key;
  renderDateChips();
  if (cachedRecords) {
    const records = cachedRecords.filter((record) => record.snapshotDate === selectedDate);
    renderRecords(records);
    setStatus(records.length ? message("loaded", records.length, dateLabel(selectedDate)) : message("empty"), records.length ? "success" : "empty");
  } else {
    loadHistory();
  }
}
form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  cachedRecords = null;
  await loadHistory();
});
datePicker?.addEventListener("change", () => selectDate(datePicker.value));
presentButton?.addEventListener("click", () => {
  requestController?.abort();
  requestController = null;
  requestSequence += 1;
  cachedRecords = null;
  selectedDate = dates[0].key;
  if (datePicker) datePicker.value = selectedDate;
  const liveRefresh = document.getElementById("refreshPrices");
  if (liveRefresh && !liveRefresh.disabled) liveRefresh.click();
  document.getElementById("pricesHeading")?.scrollIntoView({ behavior: "smooth", block: "start" });
  setStatus(message("present"));
  tableWrap.hidden = true;
  renderDateChips();
});
document.addEventListener("langchange", renderDateChips);
renderDateChips();
