// @ts-nocheck
import { t, tCount, getLang, onLangChange } from "./i18n.js";
import { hydrateIcons, icon } from "./icons.js";
import {
  fetchFilters, fetchPrices, fetchHistoricalPrices, fetchAggregatedPrices, fetchSyncStatus,
  loadLocation, saveLocation, loadRecent, pushRecent,
} from "./api.js";
import { indiaDateWindow } from "./india-date.js";
import {
  axisFor, spreadAxis, cropNames, createDelta, createRange,
  formatDate, formatDateTime, formatPrice,
} from "./rate-ui.js";
import { buildPreviousObservationIndex, summarizeLoadedRecords } from "./price-comparison.js";
import { attachImageFallback, showImageFallback } from "./crop-image-fallback.js";
import {
  createCsvFilename, fetchAllMatchingRecords, recordsToCsv,
} from "./csv-export.js";
import { commodityImageUrl, resolveId } from "../scripts/commodity-image-map.js";
import {
  convertPriceForUnit,
  displayUnitForSource,
} from "./price-units.js";

const PAGE_SIZE = 10;
const PRICE_HISTORY_DATES = indiaDateWindow(15);
const TODAY_SNAPSHOT_DATE = PRICE_HISTORY_DATES[0].key;
const PRICE_HISTORY_DATE_KEYS = new Set(PRICE_HISTORY_DATES.map(({ key }) => key));
const $ = (id) => document.getElementById(id);

function indiaTodayIsoDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

const INDIA_STATES_AND_UTS = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
  "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
  "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
  "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

const state = {
  states: [...INDIA_STATES_AND_UTS], districts: [], markets: [],
  filtersLoading: false,
  location: { state: "", district: "" },
  market: "",
  allIndia: false,
  snapshotDate: null,
  records: [],
  meta: {
    limit: PAGE_SIZE, offset: 0, nextOffset: 0, total: 0,
    hasNext: false, upstreamHasNext: false, truncated: false,
  },
  pageOffsets: [0],
  sort: "date_desc",
  priceUnit: "quintal",
  loading: false,
  error: "",
  finderError: "",
  filterCoverage: null,
  controller: null,
  alternativeController: null,
  exportController: null,
  exporting: false,
  exportStatus: null,
  sync: null,
  lastFetchedAt: null,
  upstreamUpdatedAt: null,
};
let navToken = 0; // guards async state → district → mandi chains against fast re-selection

const errorText = (e, fallback) => (e instanceof Error ? e.message : fallback);

/* ============================ finder ============================ */
function fill(select, values, placeholder, selected = "") {
  select.replaceChildren(new Option(placeholder, ""));
  for (const value of values) select.add(new Option(value, value));
  select.value = values.includes(selected) ? selected : "";
}

function chip(label, { pressed = false, sub = "", onClick }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chip";
  button.setAttribute("aria-pressed", String(pressed));
  if (pressed) button.append(icon("check", 16));
  const text = document.createElement("span");
  text.textContent = label;
  button.append(text);
  if (sub) {
    const small = document.createElement("small");
    small.textContent = sub;
    button.append(small);
  }
  button.addEventListener("click", onClick);
  return button;
}

function renderMandis() {
  const grid = $("mandiGrid");
  const help = $("mandiHelp");
  $("indiaBrowse").textContent = t(
    state.allIndia ? "finder.browsingIndia" : "finder.browseIndia",
  );
  $("indiaBrowse").setAttribute("aria-pressed", String(state.allIndia));
  grid.replaceChildren();
  const { state: s, district } = state.location;
  if (state.finderError) {
    help.textContent = state.finderError;
    return;
  }
  if (state.filtersLoading) {
    help.textContent = t("finder.loading");
    return;
  }
  if (!s || !district) {
    help.textContent = t("finder.pick");
    return;
  }
  if (state.markets.length === 0) {
    help.textContent = state.filterCoverage?.status === "partial"
      ? t("finder.partialEmpty", {
          records: state.filterCoverage.recordsScanned.toLocaleString("en-IN"),
          maxOffset: state.filterCoverage.maxOffset.toLocaleString("en-IN"),
        })
      : t("finder.none");
    return;
  }
  const coverageNote = state.filterCoverage?.status === "partial"
    ? ` · ${t("finder.partial", {
        records: state.filterCoverage.recordsScanned.toLocaleString("en-IN"),
        maxOffset: state.filterCoverage.maxOffset.toLocaleString("en-IN"),
      })}`
    : state.filterCoverage?.status === "complete"
      ? ` · ${t("finder.directoryNote")}`
      : "";
  help.textContent = `${t("finder.mandis", { district })} · ${tCount("finder.count", state.markets.length)}${coverageNote}`;
  for (const market of state.markets) {
    grid.append(
      chip(market, { pressed: state.market === market, onClick: () => selectMandi(market) }),
    );
  }
}

function renderRecent() {
  const wrap = $("recentWrap");
  const list = $("recentList");
  const items = loadRecent().filter(
    (r) =>
      !(r.state === state.location.state && r.district === state.location.district && r.market === state.market),
  );
  list.replaceChildren(
    ...items.map((r) =>
      chip(r.market, {
        sub: `${r.district}, ${r.state}`,
        onClick: () => chooseState(r.state, { district: r.district, market: r.market }),
      }),
    ),
  );
  wrap.hidden = items.length === 0;
}

function renderFinder() {
  const stateSelect = $("stateSelect");
  const districtSelect = $("districtSelect");
  fill(stateSelect, state.states, t("field.statePh"), state.location.state);
  const districtPlaceholder = state.filtersLoading && state.location.state && !state.location.district
    ? t("finder.loading")
    : t("field.districtPh");
  fill(districtSelect, state.districts, districtPlaceholder, state.location.district);
  stateSelect.disabled = state.states.length === 0;
  districtSelect.disabled = !state.location.state || state.districts.length === 0;
  renderMandis();
  renderRecent();
}

function persistLocation() {
  const entry = { ...state.location, market: state.market };
  saveLocation(entry);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(entry)) {
    if (value) params.set(key, value);
  }
  history.replaceState(null, "", params.size ? `${location.pathname}?${params}` : location.pathname);
}

async function chooseState(name, { district = "", market = "" } = {}) {
  const token = ++navToken;
  state.allIndia = false;
  state.location = { state: name, district: "" };
  state.districts = [];
  state.markets = [];
  state.market = "";
  state.finderError = "";
  state.filterCoverage = null;
  state.filtersLoading = Boolean(name);
  persistLocation();
  clearResults();
  renderFinder();
  if (!name) return;
  try {
    const data = await fetchFilters({ state: name });
    if (token !== navToken) return;
    state.districts = data.districts;
    state.filterCoverage = data.coverage ?? null;
    state.filtersLoading = false;
  } catch (error) {
    if (token !== navToken) return;
    state.filtersLoading = false;
    state.finderError = t("finder.fail", { reason: errorText(error, "") });
    renderFinder();
    return;
  }
  renderFinder();
  if (district && state.districts.includes(district)) {
    await chooseDistrict(district, { market });
  }
}

async function chooseDistrict(name, { market = "" } = {}) {
  const token = ++navToken;
  state.allIndia = false;
  state.location.district = name;
  state.markets = [];
  state.market = "";
  state.finderError = "";
  state.filterCoverage = null;
  state.filtersLoading = Boolean(name);
  persistLocation();
  clearResults();
  renderFinder();
  if (!name) return;
  try {
    const data = await fetchFilters({ state: state.location.state, district: name });
    if (token !== navToken) return;
    state.markets = data.markets;
    state.filterCoverage = data.coverage ?? null;
    state.filtersLoading = false;
  } catch (error) {
    if (token !== navToken) return;
    state.filtersLoading = false;
    state.finderError = t("finder.fail", { reason: errorText(error, "") });
    renderFinder();
    return;
  }
  renderFinder();
  const target =
    market && state.markets.includes(market)
      ? market
      : state.markets.length === 1
        ? state.markets[0]
        : "";
  if (target) selectMandi(target);
}

function selectMandi(market) {
  state.allIndia = false;
  state.market = market;
  persistLocation();
  const entry = { ...state.location, market };
  pushRecent(entry);
  renderMandis();
  renderRecent();
  loadPrices();
}

function toggleIndiaBrowse() {
  if (state.loading || state.exporting) return;
  state.allIndia = !state.allIndia;
  state.market = "";
  state.location = { state: "", district: "" };
  state.districts = [];
  state.markets = [];
  state.finderError = "";
  if (state.allIndia) {
    $("cropSearch").value = "";
    $("sortFilter").value = "date_desc";
    state.sort = "date_desc";
  } else {
    history.replaceState(null, "", location.pathname);
  }
  clearResults();
  renderFinder();
  if (state.allIndia) {
    history.replaceState(null, "", `${location.pathname}?scope=india`);
    loadPrices();
  }
}

/* ============================ results ============================ */
function resetResultState() {
  state.controller?.abort();
  clearAlternativeMandis();
  state.records = [];
  state.meta = {
    limit: PAGE_SIZE, offset: 0, nextOffset: 0, total: 0,
    hasNext: false, upstreamHasNext: false, truncated: false,
  };
  state.pageOffsets = [0];
  state.error = "";
  state.loading = false;
}

function clearResults() {
  resetResultState();
  pruneQueuedCommodityImages([]);
  updateControls();
  renderResults();
}

function renderHistoricalNotice() {
  const note = $("historicalViewNote");
  if (!note) return;
  if (!state.snapshotDate) {
    note.hidden = true;
    note.textContent = "";
    return;
  }

  const hindi = document.documentElement.lang === "hi";
  const date = new Intl.DateTimeFormat(hindi ? "hi-IN" : "en-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(`${state.snapshotDate}T12:00:00.000Z`));

  note.hidden = false;
  if (!state.market && !state.allIndia) {
    note.textContent = hindi
      ? `${date} के सेव किए गए भाव देखने के लिए मंडी चुनें या पूरे भारत के रिकॉर्ड खोलें।`
      : `Choose a mandi or browse India to view saved prices for ${date}.`;
  } else if (state.loading) {
    note.textContent = hindi
      ? `${date} के सेव किए गए भाव लोड हो रहे हैं…`
      : `Loading saved prices for ${date}…`;
  } else if (state.error) {
    note.textContent = hindi
      ? `${date} की हिस्ट्री अभी उपलब्ध नहीं है। दोबारा कोशिश करें।`
      : `Saved price history for ${date} is temporarily unavailable. Please retry.`;
  } else if (state.records.length === 0) {
    note.textContent = hindi
      ? `${date} के लिए इस चयन में कोई सेव रिकॉर्ड नहीं मिला। संग्रह शुरू होने से पहले की तारीखों का डेटा उपलब्ध नहीं हो सकता।`
      : `No saved records match this selection for ${date}. Dates before collection began may not have stored data.`;
  } else {
    note.textContent = hindi
      ? `${date} के सेव किए गए भाव दिखाए जा रहे हैं। ये पुराने रिकॉर्ड हैं, लाइव भाव नहीं।`
      : `Showing saved prices for ${date}. These are historical records, not live quotes.`;
  }
}

function setSnapshotDate(value) {
  const selectedDate = PRICE_HISTORY_DATE_KEYS.has(value) ? value : TODAY_SNAPSHOT_DATE;
  state.snapshotDate = selectedDate === TODAY_SNAPSHOT_DATE ? null : selectedDate;
  const picker = $("historyDatePicker");
  if (picker) picker.value = selectedDate;
  updateControls();
  renderHistoricalNotice();
  renderSync();
  if (state.market || state.allIndia) {
    void loadPrices();
  } else {
    renderResults();
  }
}

function setupHistoryDatePicker() {
  const picker = $("historyDatePicker");
  if (!picker) return;
  picker.min = PRICE_HISTORY_DATES[PRICE_HISTORY_DATES.length - 1].key;
  picker.max = TODAY_SNAPSHOT_DATE;
  picker.value = TODAY_SNAPSHOT_DATE;
  const present = $("viewPresent");
  if (present) present.hidden = true;
}

function updateControls() {
  const locked = state.loading || state.exporting;
  const on = Boolean(state.market || state.allIndia) && !locked;
  $("stateSelect").disabled = state.exporting || state.states.length === 0;
  $("districtSelect").disabled = state.exporting || !state.location.state || state.districts.length === 0;
  $("cropSearch").disabled = !(state.market || state.allIndia) || state.exporting;
  $("sortFilter").disabled = !on;
  $("clearFilters").disabled = !on;
  $("indiaBrowse").disabled = locked;
  $("indiaBrowse").setAttribute("aria-pressed", String(state.allIndia));
  $("indiaBrowse").textContent = t(
    state.allIndia ? "finder.browsingIndia" : "finder.browseIndia",
  );
  $("exportCsv").disabled = !(state.market || state.allIndia) || (state.loading && !state.exporting);
  $("refreshPrices").disabled = state.snapshotDate !== null || (!state.market && !state.allIndia);
  $("viewPresent").hidden = state.snapshotDate === null;
  $("viewPresent").disabled = locked;
  $("exportCsv").textContent = t(state.exporting ? "results.exportCancel" : "results.export");
  $("exportStatus").textContent = state.exportStatus
    ? t(state.exportStatus.key, state.exportStatus.vars)
    : "";
}

function buildContext(records) {
  const keyOf = (r) => [
    r.state, r.district, r.market, r.commodity, r.variety ?? "", r.grade ?? "", r.source_unit,
  ].map((value) => String(value ?? "").trim().toLocaleLowerCase()).join("|");
  const groups = new Map();
  for (const r of records) {
    if (!groups.has(keyOf(r))) groups.set(keyOf(r), []);
    groups.get(keyOf(r)).push(r);
  }
  const previous = buildPreviousObservationIndex(records);
  return {
    axis: (r) => {
      const list = groups.get(keyOf(r));
      return list.length > 1 ? axisFor(list) : spreadAxis(r);
    },
    previous,
  };
}

function cropBlock(record, showLocation = false) {
  const names = cropNames(record.commodity);
  const wrap = document.createElement("div");
  wrap.className = "crop-name";
  const strong = document.createElement("strong");
  strong.textContent = names.primary;
  wrap.append(strong);
  if (showLocation) {
    const locationLabel = document.createElement("small");
    locationLabel.className = "record-location";
    locationLabel.textContent = [record.market, record.district, record.state]
      .filter(Boolean)
      .join(" · ");
    wrap.append(locationLabel);
  }
  const second = [
    names.secondary,
    typeof record.variety === "string" ? record.variety.trim() : "",
    typeof record.grade === "string" ? record.grade.trim() : "",
    typeof record.display_unit === "string" && record.display_unit.trim()
      ? record.display_unit
      : typeof record.source_unit === "string" && record.source_unit.trim()
        ? record.source_unit
      : t("results.unitUnavailable"),
  ]
    .filter(Boolean)
    .join(" · ");
  if (second) {
    const small = document.createElement("small");
    small.textContent = second;
    wrap.append(small);
  }
  return wrap;
}

function modalBlock(record, tag = "div") {
  const wrap = document.createElement(tag);
  wrap.className = "modal-price";
  const strong = document.createElement("strong");
  strong.textContent = formatPrice(record.modal_price);
  wrap.append(strong);
  return wrap;
}

function tableRow(record, ctx, showLocation) {
  const tr = document.createElement("tr");
  const crop = document.createElement("td");
  crop.append(cropBlock(record, showLocation));
  const date = document.createElement("td");
  date.className = "date-cell";
  date.textContent = formatDate(record.arrival_date);
  const range = document.createElement("td");
  range.className = "range-cell";
  range.append(createRange(record, ctx.axis(record)));
  const modal = modalBlock(record, "td");
  const change = document.createElement("td");
  change.append(createDelta(record.modal_price, ctx.previous(record)?.modal_price));
  tr.append(crop, date, range, modal, change);
  return tr;
}

const commodityImageIndex = new Map();
let commodityImageManifestLoaded = false;
const commodityImageQueue = [];
const commodityImageRequests = new Map();
let activeCommodityImageRequest = null;

function findCommodityImage(commodity) {
  const id = resolveId(commodity);
  return id ? commodityImageIndex.get(id) || null : null;
}

fetch("/commodity-image-manifest.json", { cache: "no-cache" })
  .then((response) => {
    if (!response.ok) throw new Error("Commodity image manifest unavailable");
    return response.json();
  })
  .then((manifest) => {
    for (const item of manifest.commodities || []) {
      if (item.status !== "available" || !item.image) continue;
      const src = commodityImageUrl(manifest.imageBase, item.image);
      if (!src) continue;
      const image = {
        src,
        name: item.name || item.id,
      };
      commodityImageIndex.set(item.id, image);
    }
    commodityImageManifestLoaded = true;
    if (state.records.length) renderResults();
  })
  .catch(() => {
    commodityImageManifestLoaded = true;
    if (state.records.length) renderResults();
  });

function matchCommodityImageStage(image, artwork) {
  // Match clean studio-white image backgrounds to the image stage. Keep
  // photographic/colored backgrounds untouched so produce colors stay natural.
  try {
    if (!image.naturalWidth || !image.naturalHeight) return;
    const canvas = document.createElement("canvas");
    canvas.width = 8;
    canvas.height = 8;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, 0, 0, 8, 8);
    const pixels = context.getImageData(0, 0, 8, 8).data;
    const samples = [
      [0, 0], [7, 0], [0, 7], [7, 7], [3, 0], [4, 0],
      [3, 7], [4, 7], [0, 3], [0, 4], [7, 3], [7, 4],
    ].map(([x, y]) => {
      const offset = (y * 8 + x) * 4;
      return [pixels[offset], pixels[offset + 1], pixels[offset + 2], pixels[offset + 3]];
    }).filter((pixel) => pixel[3] > 220);
    if (samples.length < 8) return;
    const average = [0, 1, 2].map((channel) =>
      Math.round(samples.reduce((sum, pixel) => sum + pixel[channel], 0) / samples.length),
    );
    const channels = samples.flatMap((pixel) => pixel.slice(0, 3));
    const spread = Math.max(...channels) - Math.min(...channels);
    if (!average.every((channel) => channel >= 226) || spread > 34) return;
    artwork.classList.add("has-light-backdrop");
    artwork.style.setProperty("--crop-image-backdrop", `rgb(${average.join(", ")})`);
  } catch {
    // Canvas may be unavailable in constrained browsers; retain the default stage.
  }
}

function showCommodityImage(target, request) {
  if (request.status === "loaded") {
    target.image.src = request.objectUrl;
    matchCommodityImageStage(request.decodedImage, target.artwork);
    target.artwork.classList.add("has-photo");
    target.placeholder.hidden = true;
    return;
  }
  target.artwork.classList.add("has-photo");
  target.placeholder.hidden = true;
  showImageFallback(target.image);
}

async function startNextCommodityImage() {
  if (activeCommodityImageRequest) return;
  const request = commodityImageQueue.shift();
  if (!request) return;

  activeCommodityImageRequest = request;
  request.status = "loading";
  try {
    const response = await fetch(request.src, { cache: "force-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    if (!blob.type.toLowerCase().includes("image/webp")) {
      throw new Error(`Unexpected content type: ${blob.type || "unknown"}`);
    }
    const objectUrl = URL.createObjectURL(blob);
    try {
      const decodedImage = new Image();
      decodedImage.src = objectUrl;
      await decodedImage.decode();
      request.decodedImage = decodedImage;
    } catch (error) {
      URL.revokeObjectURL(objectUrl);
      throw error;
    }
    request.objectUrl = objectUrl;
    request.status = "loaded";
    for (const target of request.targets) showCommodityImage(target, request);
  } catch {
    request.status = "failed";
    for (const target of request.targets) showCommodityImage(target, request);
  } finally {
    activeCommodityImageRequest = null;
    startNextCommodityImage();
  }
}

function enqueueCommodityImage(target) {
  const cached = commodityImageRequests.get(target.src);
  if (cached) {
    if (cached.status === "loaded" || cached.status === "failed") showCommodityImage(target, cached);
    else cached.targets.add(target);
    return;
  }

  const request = { src: target.src, status: "queued", targets: new Set([target]) };
  commodityImageRequests.set(target.src, request);
  commodityImageQueue.push(request);
  startNextCommodityImage();
}

function pruneQueuedCommodityImages(records) {
  const wantedImages = new Set(
    records
      .map((record) => findCommodityImage(record.commodity)?.src)
      .filter(Boolean),
  );
  for (let index = commodityImageQueue.length - 1; index >= 0; index -= 1) {
    const request = commodityImageQueue[index];
    if (request.status === "queued" && !wantedImages.has(request.src)) {
      request.status = "cancelled";
      request.targets.clear();
      commodityImageRequests.delete(request.src);
      commodityImageQueue.splice(index, 1);
    }
  }
}

function commodityArtwork(record) {
  const artwork = document.createElement("div");
  artwork.className = "crop-art";
  const placeholder = document.createElement("span");
  placeholder.className = "crop-art-placeholder";
  artwork.append(placeholder);

  const photo = findCommodityImage(record.commodity);
  if (!photo && !commodityImageManifestLoaded) {
    placeholder.textContent = "Loading photo…";
    return artwork;
  }

  const image = document.createElement("img");
  image.className = "crop-photo";
  image.alt = photo ? `${photo.name} photograph` : "Neutral commodity illustration";
  image.decoding = "async";
  image.fetchPriority = "low";
  image.width = 320;
  image.height = 180;
  attachImageFallback(image, () => {
    artwork.classList.remove("has-photo");
    placeholder.textContent = "Photo unavailable";
    placeholder.classList.add("unavailable");
    placeholder.hidden = false;
  });
  artwork.append(image);

  if (!photo) {
    artwork.classList.add("has-photo");
    placeholder.hidden = true;
    showImageFallback(image);
    return artwork;
  }

  enqueueCommodityImage({ src: photo.src, image, artwork, placeholder });
  return artwork;
}

function cardFor(record, ctx, showLocation) {
  const card = document.createElement("article");
  card.className = "price-card";
  const top = document.createElement("div");
  top.className = "price-card-top";
  top.append(cropBlock(record, showLocation), modalBlock(record));
  const meta = document.createElement("div");
  meta.className = "price-card-meta";
  const date = document.createElement("span");
  date.textContent = formatDate(record.arrival_date);
  meta.append(date, createDelta(record.modal_price, ctx.previous(record)?.modal_price));
  card.append(commodityArtwork(record), top, createRange(record, ctx.axis(record)), meta);
  return card;
}

function messageRows(message, { actionLabel = "", onAction = null } = {}) {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = 5;
  td.className = "state-cell";
  td.setAttribute("role", "status");
  const rowMessage = document.createElement("p");
  rowMessage.className = "state-message-text";
  rowMessage.textContent = message;
  td.append(rowMessage);
  tr.append(td);

  const card = document.createElement("div");
  card.className = "state-message";
  card.setAttribute("role", "status");
  const cardMessage = document.createElement("p");
  cardMessage.className = "state-message-text";
  cardMessage.textContent = message;
  card.append(cardMessage);

  if (actionLabel && typeof onAction === "function") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = actionLabel;
    button.addEventListener("click", onAction);
    td.append(button);
    card.append(button.cloneNode(true));
    card.lastElementChild.addEventListener("click", onAction);
  }
  return { row: tr, card };
}

function skeletonRows() {
  const rows = [];
  const cards = [];
  for (let i = 0; i < 5; i += 1) {
    const tr = document.createElement("tr");
    for (let c = 0; c < 5; c += 1) {
      const td = document.createElement("td");
      const bar = document.createElement("div");
      bar.className = "skeleton";
      bar.style.height = "20px";
      bar.style.width = c === 2 ? "100%" : "70%";
      td.append(bar);
      tr.append(td);
    }
    rows.push(tr);
    const card = document.createElement("div");
    card.className = "price-card";
    const bar = document.createElement("div");
    bar.className = "skeleton";
    bar.style.height = "64px";
    card.append(bar);
    cards.push(card);
  }
  return { rows, cards };
}

function renderResults() {
  renderHistoricalNotice();
  const body = $("priceTableBody");
  const list = $("mobilePriceList");
  $("pricesHeading").textContent = state.allIndia
    ? t("results.titleAllIndia")
    : state.market
      ? t("results.titleSet", { market: state.market })
      : t("results.titleNone");
  document.querySelector(".price-table caption").textContent = t(
    state.allIndia ? "results.captionAllIndia" : "results.caption",
  );

  const busy = state.loading && state.records.length === 0;
  const unitControl = $("priceUnit");
  if (unitControl) {
    unitControl.disabled = busy || state.records.length === 0;
    unitControl.value = state.priceUnit;
  }
  let announcement = "";

  if (busy) {
    const { rows, cards } = skeletonRows();
    body.replaceChildren(...rows);
    list.replaceChildren(...cards);
    announcement = t("results.loading");
    $("resultCount").textContent = t("results.loading");
  } else if (!state.market && !state.allIndia) {
    const m = messageRows(t("results.pickMandi"));
    body.replaceChildren(m.row);
    list.replaceChildren(m.card);
    $("resultCount").textContent = "";
  } else if (state.records.length === 0 && state.error) {
    const message = t("results.unavailable");
    const m = messageRows(message);
    body.replaceChildren(m.row);
    list.replaceChildren(m.card);
    $("resultCount").textContent = "";
    announcement = message;
  } else if (state.records.length === 0) {
    const hasNarrowFilters = Boolean($("cropSearch").value.trim());
    const message = hasNarrowFilters
      ? t("results.noMatches")
      : t("results.none");
    const action = hasNarrowFilters
      ? { actionLabel: t("results.clearSearchFilters"), onAction: clearSearchFilter }
      : !state.allIndia
        ? { actionLabel: t("results.browseIndia"), onAction: toggleIndiaBrowse }
        : {};
    const m = messageRows(message, action);
    body.replaceChildren(m.row);
    list.replaceChildren(m.card);
    $("resultCount").textContent = tCount("results.count", 0);
    announcement = message;
  } else {
    const displayRecords = state.records.map((record) => {
      return {
        ...record,
        display_unit: displayUnitForSource(
          record.source_unit,
          state.priceUnit,
          t("results.unitUnavailable"),
        ),
        min_price: convertPriceForUnit(record.min_price, record.source_unit, state.priceUnit),
        max_price: convertPriceForUnit(record.max_price, record.source_unit, state.priceUnit),
        modal_price: convertPriceForUnit(record.modal_price, record.source_unit, state.priceUnit),
      };
    });
    const ctx = buildContext(displayRecords);
    body.replaceChildren(...displayRecords.map((r) => tableRow(r, ctx, state.allIndia)));
    list.replaceChildren(...displayRecords.map((r) => cardFor(r, ctx, state.allIndia)));
    renderMarketInsights(displayRecords);
    $("resultCount").textContent = tCount("results.count", state.records.length);
    announcement = state.allIndia
      ? t("results.allIndiaAnnouncement", { n: state.records.length.toLocaleString("en-IN") })
      : `${state.market}: ${$("resultCount").textContent}`;
  }
  if (state.records.length === 0) renderMarketInsights([]);

  $("showingText").textContent = state.records.length > 0
    ? state.meta.total === null
      ? t("results.showingUnknown", { a: state.records.length.toLocaleString("en-IN") })
      : t("results.showing", { a: state.records.length.toLocaleString("en-IN"), b: state.meta.total.toLocaleString("en-IN") })
    : "";
  const paginationNotice = $("paginationNotice");
  paginationNotice.hidden = !state.meta.truncated;
  paginationNotice.textContent = state.meta.truncated
    ? t("results.paginationLimit")
    : "";
  $("loadMore").hidden = !state.meta.hasNext;
  $("loadMore").disabled = state.loading || state.exporting;
  $("loadPrevious").hidden = state.pageOffsets.length < 2;
  $("loadPrevious").disabled = state.loading || state.exporting;
  $("priceMessage").textContent = announcement;
  // Keep the control label static; unit availability is represented by the selector state.
  $("exportStatus").textContent = state.exportStatus
    ? t(state.exportStatus.key, state.exportStatus.vars)
    : "";
  renderError();
}



function renderMarketInsights(records) {
  const container = $("marketInsights");
  if (!container) return;
  container.replaceChildren();
  if (!Array.isArray(records) || records.length < 2) {
    container.hidden = true;
    return;
  }

  const hi = getLang() === "hi";
  const summary = summarizeLoadedRecords(records);

  const heading = document.createElement("h3");
  heading.id = "marketInsightsTitle";
  heading.textContent = hi
    ? "लोड किए गए रिकॉर्ड से अवलोकन"
    : "Observations from loaded records";

  const lead = document.createElement("p");
  lead.className = "market-insights-lead";
  lead.textContent = hi
    ? "नीचे दिया गया सारांश केवल इस पृष्ठ पर लोड किए गए सरकारी रिकॉर्ड से निकाला गया है — इसमें कोई पूर्वानुमान या गारंटी नहीं है।"
    : "Calculated strictly from the government records currently loaded on this page — no estimates or price predictions.";

  const stats = document.createElement("dl");
  stats.className = "market-insights-stats";
  const addStat = (label, value) => {
    const item = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    item.append(dt, dd);
    stats.append(item);
  };
  addStat(hi ? "रिकॉर्ड" : "Loaded records", summary.observationCount.toLocaleString("en-IN"));
  addStat(hi ? "मंडियाँ" : "Markets", summary.marketCount.toLocaleString("en-IN"));
  addStat(hi ? "फसलें" : "Commodities", summary.commodityCount.toLocaleString("en-IN"));
  if (summary.earliestDate && summary.latestDate) {
    addStat(
      hi ? "आवक तारीख अवधि" : "Arrival date span",
      summary.earliestDate === summary.latestDate
        ? summary.earliestDate
        : `${summary.earliestDate} → ${summary.latestDate}`,
    );
  }

  container.append(heading, lead, stats);

  if (summary.unitComparisonSkipped) {
    const note = document.createElement("p");
    note.className = "market-insights-note";
    note.textContent = hi
      ? "स्रोत ने इन रिकॉर्ड की इकाई नहीं दी है, इसलिए क्रॉस-मंडी मॉडल भाव रैंकिंग और अंतर की गणना छोड़ी गई है।"
      : "The source omitted price units for these records, so cross-market modal price ranking and spread calculations are skipped to avoid misleading comparisons.";
    container.append(note);
  } else {
    if (summary.missingUnitCount > 0) {
      const partialNote = document.createElement("p");
      partialNote.className = "market-insights-note";
      partialNote.textContent = hi
        ? `${summary.missingUnitCount.toLocaleString("en-IN")} रिकॉर्ड में इकाई नहीं मिली; उन्हें रैंकिंग और अंतर से बाहर रखा गया है।`
        : `${summary.missingUnitCount.toLocaleString("en-IN")} loaded record(s) omitted a unit and were excluded from rankings and spreads.`;
      container.append(partialNote);
    }

    if (summary.incompatibleUnitCommodities.length > 0) {
      const unitNote = document.createElement("p");
      unitNote.className = "market-insights-note";
      unitNote.textContent = hi
        ? `अलग-अलग इकाइयों के कारण तुलना रोकी गई: ${summary.incompatibleUnitCommodities.join(", ")}।`
        : `Comparison skipped due to mixed units for: ${summary.incompatibleUnitCommodities.join(", ")}.`;
      container.append(unitNote);
    }

    if (summary.comparisons.length > 0) {
      const listHeading = document.createElement("h4");
      listHeading.textContent = hi
        ? "एक जैसी इकाई वाले रिकॉर्ड में सर्वाधिक दर्ज मॉडल भाव"
        : "Highest reported modal price among loaded records (same unit)";
      const ul = document.createElement("ul");
      ul.className = "market-insights-list";
      for (const comp of summary.comparisons.slice(0, 4)) {
        const li = document.createElement("li");
        const top = comp.highest[0];
        const label = comp.highest.length > 1
          ? (hi ? `${comp.highest.length} मंडियाँ बराबर` : `${comp.highest.length} markets tied`)
          : `${top.market}${top.district ? `, ${top.district}` : ""}`;
        const caveats = [];
        if (comp.mixedVariety) caveats.push(hi ? "अलग किस्में/ग्रेड शामिल" : "mixed varieties/grades");
        if (comp.mixedDates) caveats.push(hi ? "अलग आवक तारीखें" : "different arrival dates");
        const caveatText = caveats.length ? ` · ${caveats.join(", ")}` : "";
        li.textContent = `${comp.commodity}: ${formatPrice(top.modal_price)} (${comp.sourceUnit}) — ${label} · ${top.arrival_date}${caveatText}`;
        ul.append(li);
      }
      container.append(listHeading, ul);
    }

    if (summary.topSpreads.length > 0) {
      const spreadHeading = document.createElement("h4");
      spreadHeading.textContent = hi
        ? "सबसे बड़ा न्यूनतम–अधिकतम अंतर"
        : "Widest min–max price spreads";
      const ul = document.createElement("ul");
      ul.className = "market-insights-list";
      for (const item of summary.topSpreads) {
        const li = document.createElement("li");
        li.textContent = `${item.commodity} (${item.market}, ${item.arrival_date}): ${formatPrice(item.spread)} ${hi ? "अंतर" : "spread"} (${formatPrice(item.min_price)} – ${formatPrice(item.max_price)}, ${item.display_unit})`;
        ul.append(li);
      }
      container.append(spreadHeading, ul);
    }
  }

  const foot = document.createElement("p");
  foot.className = "market-insights-foot";
  foot.append(
    hi
      ? "ध्यान दें: तुलना में ढुलाई, गुणवत्ता, नमी, कमीशन या तौल शुल्क शामिल नहीं हैं। कोई भी निर्णय लेने से पहले स्थानीय मंडी से पुष्टि करें। "
      : "Caveat: comparisons exclude transport, quality, moisture, commission and weighing charges. Confirm actual rates with your local mandi. ",
  );
  const methodLink = document.createElement("a");
  methodLink.href = "/data-sources.html";
  methodLink.textContent = hi ? "पद्धति और स्रोत" : "Methodology & sources";
  const limitsLink = document.createElement("a");
  limitsLink.href = "/guide-understanding-market-arrivals-and-data-limits.html";
  limitsLink.textContent = hi ? "डेटा सीमाएँ" : "Data limits guide";
  foot.append(methodLink, " · ", limitsLink);
  container.append(foot);

  container.hidden = false;
}

function clearSearchFilter() {
  $("cropSearch").value = "";
  loadPrices();
}

function renderError() {
  const box = $("priceError");
  box.replaceChildren();
  box.hidden = !state.error;
  if (!state.error) return;
  const text = document.createElement("span");
  text.textContent = t("results.error", { reason: state.error });
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "btn";
  retry.textContent = t("results.retry");
  retry.addEventListener("click", () => loadPrices({ append: state.records.length > 0 }));
  box.append(text, retry);
}

function priceQueryParams() {
  const params = {
    limit: String(PAGE_SIZE),
    offset: "0",
    sort: state.sort,
  };
  if (state.snapshotDate) params.snapshotDate = state.snapshotDate;
  if (state.location.state) params.state = state.location.state;
  if (state.location.district) params.district = state.location.district;
  if (state.market) params.market = state.market;
  const search = $("cropSearch").value.trim();
  if (search) {
    if (state.snapshotDate) params.commodity = search;
    else params.search = search;
  }
  return params;
}

async function exportCsv() {
  if (state.exporting) {
    state.exportController?.abort();
    return;
  }
  if ((!state.market && !state.allIndia) || state.loading) return;

  const controller = new AbortController();
  state.exportController = controller;
  state.exporting = true;
  state.exportStatus = { key: "results.exportStarted", vars: {} };
  updateControls();

  try {
    const result = await fetchAllMatchingRecords({
      params: priceQueryParams(),
      fetchPage: state.snapshotDate ? fetchHistoricalPrices : fetchPrices,
      signal: controller.signal,
      onProgress: ({ records, pages }) => {
        state.exportStatus = {
          key: "results.exportProgress",
          vars: { records: records.toLocaleString("en-IN"), pages },
        };
        $("exportStatus").textContent = t(
          state.exportStatus.key,
          state.exportStatus.vars,
        );
      },
    });
    if (controller.signal.aborted) {
      state.exportStatus = { key: "results.exportCancelled", vars: {} };
      return;
    }
    if (result.records.length === 0) {
      state.exportStatus = { key: "results.exportEmpty", vars: {} };
      return;
    }

    const csv = recordsToCsv(result.records);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = createCsvFilename(
      state.allIndia ? "India" : state.market,
      state.snapshotDate || indiaTodayIsoDate(),
    );
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    state.exportStatus = {
      key: "results.exportSuccess",
      vars: {
        records: result.records.length.toLocaleString("en-IN"),
        pages: result.pages,
      },
    };
  } catch (error) {
    state.exportStatus = controller.signal.aborted
      ? { key: "results.exportCancelled", vars: {} }
      : {
          key: "results.exportError",
          vars: { reason: errorText(error, "Unable to export live records.") },
        };
  } finally {
    if (state.exportController === controller) {
      state.exportController = null;
      state.exporting = false;
      updateControls();
      renderResults();
    }
  }
}

function clearAlternativeMandis() {
  state.alternativeController?.abort();
  state.alternativeController = null;
  const container = $("alternativeMandis");
  if (container) {
    container.hidden = true;
    container.replaceChildren();
  }
}

async function loadAlternativeMandis() {
  const container = $("alternativeMandis");
  if (
    !container || !state.market || state.allIndia || state.snapshotDate ||
    !state.location.state || $("cropSearch").value.trim()
  ) return;

  state.alternativeController?.abort();
  const controller = new AbortController();
  state.alternativeController = controller;
  const selectedMarket = state.market;
  const selectedState = state.location.state;
  const selectedDistrict = state.location.district;

  try {
    const payload = await fetchPrices({
      state: selectedState,
      limit: "100",
      offset: "0",
      sort: "date_desc",
    }, { signal: controller.signal });

    if (
      controller.signal.aborted ||
      state.market !== selectedMarket ||
      state.location.state !== selectedState ||
      state.location.district !== selectedDistrict
    ) return;

    const groups = new Map();
    for (const record of payload.data) {
      if (!record.market || record.market === selectedMarket) continue;
      const key = `${record.district}|${record.market}`;
      const entry = groups.get(key) ?? {
        district: record.district,
        market: record.market,
        latestArrival: record.arrival_date,
        commodities: new Set(),
      };
      entry.commodities.add(record.commodity);
      if (record.arrival_date > entry.latestArrival) {
        entry.latestArrival = record.arrival_date;
      }
      groups.set(key, entry);
    }

    const alternatives = [...groups.values()]
      .sort((a, b) =>
        Number(b.district === selectedDistrict) - Number(a.district === selectedDistrict) ||
        b.latestArrival.localeCompare(a.latestArrival) ||
        a.market.localeCompare(b.market)
      )
      .slice(0, 4);

    container.replaceChildren();
    if (alternatives.length === 0) {
      container.hidden = true;
      return;
    }

    const heading = document.createElement("h3");
    heading.id = "alternativeMandisTitle";
    heading.textContent = t("alternatives.title");
    const description = document.createElement("p");
    description.textContent = t("alternatives.description");
    const list = document.createElement("div");
    list.className = "alternative-mandis-list";

    for (const item of alternatives) {
      const card = document.createElement("article");
      card.className = "alternative-market";
      const name = document.createElement("strong");
      name.textContent = item.market;
      const meta = document.createElement("p");
      meta.textContent = t("alternatives.meta", {
        district: item.district,
        crops: item.commodities.size.toLocaleString("en-IN"),
        date: formatDate(item.latestArrival),
      });
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn";
      button.textContent = t("alternatives.open");
      button.addEventListener("click", () => {
        clearAlternativeMandis();
        void chooseDistrict(item.district, { market: item.market });
      });
      card.append(name, meta, button);
      list.append(card);
    }

    container.append(heading, description, list);
    container.hidden = false;
  } catch (error) {
    if (!controller.signal.aborted) {
      // Suggestions are optional: keep the primary empty-state message intact.
      container.hidden = true;
      container.replaceChildren();
    }
  } finally {
    if (state.alternativeController === controller) {
      state.alternativeController = null;
    }
  }
}

async function loadPrices({ append = false, offset = 0, preserveHistory = false } = {}) {
  if (!state.market && !state.allIndia) return;
  clearAlternativeMandis();
  state.controller?.abort();
  const controller = new AbortController();
  state.controller = controller;
  if (!append) {
    state.records = [];
    state.meta = {
      limit: PAGE_SIZE, offset, nextOffset: offset, total: 0,
      hasNext: false, upstreamHasNext: false, truncated: false,
    };
  }
  state.loading = true;
  state.error = "";
  updateControls();
  renderResults();

  const params = {
    limit: String(PAGE_SIZE),
    offset: String(state.meta.offset),
    sort: state.sort,
  };
  if (state.location.state) params.state = state.location.state;
  if (state.location.district) params.district = state.location.district;
  if (state.market) params.market = state.market;
  const search = $("cropSearch").value.trim();
  if (search) {
    if (state.snapshotDate) params.commodity = search;
    else params.search = search;
  }
  if (state.snapshotDate) params.snapshotDate = state.snapshotDate;

  try {
    let payload;
    let aggregationWarning = false;
    if (state.snapshotDate) {
      payload = await fetchHistoricalPrices(params, { signal: controller.signal });
    } else {
      try {
        payload = await fetchAggregatedPrices(params, { signal: controller.signal });
      } catch (aggregateError) {
        if (controller.signal.aborted) return;
        // Keep the existing page usable during an aggregate-service outage.
        // The banner below makes this fallback visible instead of hiding it.
        payload = await fetchPrices(params, { signal: controller.signal });
        aggregationWarning = true;
      }
    }
    const meta = payload.meta;
    if (
      !meta || !Number.isInteger(meta.limit) || meta.limit < 1 || !Number.isInteger(meta.offset) ||
      meta.offset < 0 || (meta.total !== null && (!Number.isInteger(meta.total) || meta.total < 0)) ||
      !Number.isInteger(meta.nextOffset) || meta.nextOffset < meta.offset ||
      typeof meta.hasNext !== "boolean" ||
      typeof meta.upstreamHasNext !== "boolean" ||
      typeof meta.truncated !== "boolean" ||
      (meta.hasNext && meta.nextOffset <= meta.offset)
    ) {
      throw new Error("The mandi prices response has invalid pagination data.");
    }
    state.records = append
      ? [...state.records, ...payload.data.filter((record) => !state.records.some((seen) => seen.id === record.id))]
      : payload.data;
    pruneQueuedCommodityImages(state.records);
    state.meta = {
      limit: meta.limit,
      offset: meta.offset,
      nextOffset: meta.nextOffset,
      total: meta.total,
      hasNext: meta.hasNext,
      upstreamHasNext: meta.upstreamHasNext,
      truncated: meta.truncated,
    };
    if (append) {
      if (!state.pageOffsets.includes(meta.offset)) state.pageOffsets.push(meta.offset);
    } else if (!preserveHistory) {
      state.pageOffsets = [meta.offset];
    }
    state.sync = {
      ...(state.sync && state.sync !== "error" ? state.sync : {}),
      source: meta.source,
      fetchedAt: meta.fetchedAt,
      upstreamUpdatedAt: meta.upstreamUpdatedAt ?? null,
      cacheStatus: meta.cacheStatus,
      freshnessStatus: meta.freshnessStatus,
      mode: meta.mode ?? null,
      conflictCount: Number(meta.conflictCount ?? 0),
      independentFallbacks: Number(meta.independentFallbacks ?? 0),
      aggregationWarning,
    };
    renderSync();
  } catch (error) {
    if (controller.signal.aborted) return;
    state.error = errorText(error, "Unable to load mandi prices.");
    if (!append) state.meta = { limit: PAGE_SIZE, offset: 0, nextOffset: 0, total: 0, hasNext: false };
    pruneQueuedCommodityImages(append ? state.records : []);
  } finally {
    if (state.controller === controller) {
      state.loading = false;
      updateControls();
      renderResults();
      if (
        !state.snapshotDate && !state.error && state.records.length === 0 && state.market &&
        !state.allIndia && !$("cropSearch").value.trim()
      ) {
        void loadAlternativeMandis();
      }
    }
  }
}

/* ============================ data status ============================ */
function renderSync() {
  const text = $("syncText");
  const dot = $("syncDot");
  const next = $("nextSyncAt");
  if (state.snapshotDate) {
    const hindi = document.documentElement.lang === "hi";
    const date = new Intl.DateTimeFormat(hindi ? "hi-IN" : "en-IN", {
      day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    }).format(new Date(`${state.snapshotDate}T12:00:00.000Z`));
    text.textContent = hindi ? `सेव की गई हिस्ट्री: ${date}` : `Saved history selected: ${date}`;
    dot.dataset.state = "stale";
    next.textContent = hindi
      ? "यह चयनित तारीख का सेव किया हुआ डेटा है, लाइव फीड नहीं।"
      : "Stored snapshot for the selected date; not a live feed.";
    return;
  }
  const data = state.sync;
  if (!data) return;
  if (data === "error") {
    text.textContent = t("sync.none");
    dot.dataset.state = "none";
    next.textContent = "";
    return;
  }
  text.textContent = data.fetchedAt
    ? t("sync.fetched", { time: formatDateTime(data.fetchedAt) })
    : t("sync.noFetchYet");
  const sourceUpdatedDate = data.upstreamUpdatedAt
    ? new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
      }).format(new Date(data.upstreamUpdatedAt))
    : null;
  const todayInIndia = indiaTodayIsoDate();
  // Colour reflects the source dataset date, never the time this page fetched it.
  dot.dataset.state = sourceUpdatedDate === todayInIndia
    ? "fresh"
    : sourceUpdatedDate && sourceUpdatedDate < todayInIndia ? "stale" : "none";
  const transparency = data.fetchedAt
    ? t("sync.transparency", {
        source: data.source || "Government of India OGD / AGMARKNET",
        mode: data.cacheStatus === "temporary-cache" ? t("sync.temporaryCache") : t("sync.liveApi"),
        freshness: data.freshnessStatus || "",
      })
    : t("sync.noFetchYet");
  const upstreamUpdated = data.upstreamUpdatedAt
    ? t("sync.upstreamUpdated", { time: formatDateTime(data.upstreamUpdatedAt) })
    : "";
  const sourceMode = data.mode === "multi-source"
    ? t("sync.multiSource")
    : data.mode === "single-source"
      ? t("sync.singleSource")
      : "";
  const conflicts = data.conflictCount > 0
    ? t("sync.conflicts", { count: data.conflictCount })
    : "";
  const fallback = data.aggregationWarning ? t("sync.aggregationFallback") : "";
  next.textContent = [transparency, upstreamUpdated, sourceMode, conflicts, fallback]
    .filter(Boolean)
    .join(" · ");
}

async function loadSync() {
  try {
    // fetchSyncStatus() unwraps the API envelope and returns its `data` object.
    // Keep this response shape consistent; reading status.data here throws.
    const status = await fetchSyncStatus();
    state.lastFetchedAt = status.lastFetchedAt ?? null;
    state.upstreamUpdatedAt = status.upstreamUpdatedAt ?? null;
    state.sync = {
      ...(state.sync && state.sync !== "error" ? state.sync : {}),
      ...status,
      // A successful price request may have completed while this status
      // request was in flight. Never overwrite its newer fetch timestamp.
      fetchedAt: state.sync?.fetchedAt || status.lastFetchedAt || null,
    };
  } catch {
    state.sync = "error";
  }
  renderSync();
}

/* ============================ boot ============================ */
function bind() {
  $("priceUnit").addEventListener("change", (event) => {
    const selectedUnit = event.currentTarget.value;
    if (selectedUnit !== "kg" && selectedUnit !== "quintal") return;
    state.priceUnit = selectedUnit;
    renderResults();
  });
  $("stateSelect").addEventListener("change", (e) => chooseState(e.currentTarget.value));
  $("districtSelect").addEventListener("change", (e) => chooseDistrict(e.currentTarget.value));
  $("indiaBrowse").addEventListener("click", toggleIndiaBrowse);
  $("sortFilter").addEventListener("change", (e) => {
    state.sort = e.currentTarget.value;
    loadPrices();
  });
  $("clearFilters").addEventListener("click", () => {
    $("cropSearch").value = "";
    $("sortFilter").value = "date_desc";
    state.sort = "date_desc";
    loadPrices();
  });
  $("exportCsv").addEventListener("click", exportCsv);
  $("refreshPrices").addEventListener("click", () => {
    // loadPrices owns the loading state and aborts any older request.
    // Do not toggle state.loading around the async call.
    renderSync();
    void loadPrices();
  });
  $("historyDatePicker").addEventListener("change", (event) => {
    setSnapshotDate(event.currentTarget.value);
  });
  $("viewPresent").addEventListener("click", () => {
    setSnapshotDate(TODAY_SNAPSHOT_DATE);
  });
  $("loadMore").addEventListener("click", () => {
    state.meta.offset = state.meta.nextOffset;
    loadPrices({ append: true });
  });
  $("loadPrevious").addEventListener("click", () => {
    state.pageOffsets.pop();
    const previousOffset = state.pageOffsets[state.pageOffsets.length - 1] ?? 0;
    loadPrices({ offset: previousOffset, preserveHistory: true });
  });
  let timer;
  $("cropSearch").addEventListener("input", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => loadPrices(), 250);
  });
  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (!$("cropSearch").disabled) $("cropSearch").focus();
    }
  });
  // Refresh the selected market periodically while the page is visible.
  // The upstream source publishes daily observations, so this is a re-fetch,
  // not a promise that the government data itself changes every interval.
  let refreshInterval = null;

function startAutoRefresh() {
  if (refreshInterval) clearInterval(refreshInterval);

  refreshInterval = setInterval(() => {
    if (
      document.visibilityState === "visible" &&
      !state.loading &&
      !state.exporting
    ) {
      loadPrices();
    }
  }, 5 * 60 * 1000);
}

function stopAutoRefresh() {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
  }
}

// Refresh when returning to visible tab (pause while hidden, then refresh)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    startAutoRefresh();
    loadPrices(); // Fetch fresh data when user returns to tab
  } else {
    stopAutoRefresh();
  }
});

startAutoRefresh();
  onLangChange(() => {
    renderFinder();
    updateControls();
    renderResults();
    renderSync();
    hydrateIcons();
  });
}

async function init() {
  setupHistoryDatePicker();
  bind();
  renderFinder();
  renderResults();
  loadSync();

  // State options are already available locally. Fetch only the selected state's
  // districts, then the selected district's mandis; avoid an unnecessary full-catalog request.
  renderFinder();

  const params = new URLSearchParams(location.search);
  if (params.get("scope") === "india") {
    toggleIndiaBrowse();
    return;
  }
  const initial = params.get("state")
    ? { state: params.get("state"), district: params.get("district") || "", market: params.get("market") || "" }
    : loadLocation();
  if (initial && state.states.includes(initial.state)) {
    await chooseState(initial.state, initial);
    // Deep links must always finish with a direct live-price request after the
    // state → district → mandi directory hydration chain. This guards against
    // stale selector caches or a cancelled first request leaving a selected
    // mandi heading with an empty table even though the live API has records.
    if (state.market && !state.error) {
      await loadPrices();
    }
  }
}

init();
