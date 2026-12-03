const form = document.getElementById("historySearchForm");
const statusNode = document.getElementById("historyStatus");
const tableWrap = document.getElementById("historyTableWrap");
const tableBody = document.getElementById("historyTableBody");
const messages = {
  en: { loading: "Loading historical records…", empty: "No matching historical records are stored yet. Daily history becomes available as collection runs.", failed: "Historical prices are temporarily unavailable. Please try again later.", loaded: (count, from, to) => `Showing ${count.toLocaleString("en-IN")} stored records · ${from} to ${to}` },
  hi: { loading: "पुराने रिकॉर्ड लोड हो रहे हैं…", empty: "अभी मेल खाते पुराने रिकॉर्ड उपलब्ध नहीं हैं। दैनिक संग्रह चलने पर इतिहास उपलब्ध होगा।", failed: "पुराने भाव अभी उपलब्ध नहीं हैं। कृपया बाद में फिर कोशिश करें।", loaded: (count, from, to) => `${count.toLocaleString("en-IN")} रिकॉर्ड दिखाए जा रहे हैं · ${from} से ${to} तक` },
};
const message = (key, ...args) => { const lang = document.documentElement.lang === "hi" ? "hi" : "en"; const value = messages[lang][key]; return typeof value === "function" ? value(...args) : value; };
const formatPrice = (value) => { if (value === null || value === undefined || value === "") return "—"; const number = Number(value); return Number.isFinite(number) ? number.toLocaleString("en-IN") : String(value); };
const appendCell = (row, value) => { const cell = document.createElement("td"); cell.textContent = value === null || value === undefined || value === "" ? "—" : String(value); row.append(cell); };
form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  statusNode.textContent = message("loading");
  tableWrap.hidden = true;
  tableBody.replaceChildren();
  try {
    const params = new URLSearchParams({ days: "15", limit: "500" });
    const values = new FormData(form);
    for (const name of ["state", "district", "market", "commodity"]) { const value = values.get(name)?.toString().trim(); if (value) params.set(name, value); }
    const response = await fetch("/api/v1/prices/trend?" + params.toString(), { headers: { Accept: "application/json" }, cache: "no-store" });
    const body = await response.json().catch(() => null);
    if (!response.ok || body?.success !== true || !Array.isArray(body.data)) throw new Error("Historical API request failed");
    if (body.data.length === 0) { statusNode.textContent = message("empty"); return; }
    for (const record of body.data) { const row = document.createElement("tr"); appendCell(row, record.snapshotDate); appendCell(row, record.arrival_date); appendCell(row, record.commodity); appendCell(row, record.market); appendCell(row, record.district); appendCell(row, record.state); appendCell(row, formatPrice(record.min_price) + " – " + formatPrice(record.max_price)); appendCell(row, formatPrice(record.modal_price)); appendCell(row, record.source_unit); tableBody.append(row); }
    const meta = body.meta ?? {};
    statusNode.textContent = message("loaded", meta.total ?? body.data.length, meta.fromDate ?? "", meta.toDate ?? "");
    tableWrap.hidden = false;
  } catch { statusNode.textContent = message("failed"); }
  finally { submit.disabled = false; }
});
