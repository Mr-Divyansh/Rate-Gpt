import { t, onLangChange } from "./i18n.js?v=team-profiles-20261216";
import { hydrateIcons } from "./icons.js";
import { fetchPrices } from "./api.js";
import { displayUnitForSource } from "./price-units.js";
import { showFirstVisitWelcome } from "./onboarding.js";
import { attachImageFallback, showImageFallback } from "./crop-image-fallback.js";
import {
  spreadAxis, cropNames, createRange, createSparkline, formatDate, formatPrice, priceNumber,
} from "./rate-ui.js";

const $ = (id) => document.getElementById(id);
const BOARD_ROWS = 5;
const CROP_ARTWORK = [
  ["bengal gram", "pulses/chana.webp"],
  ["bottle gourd", "vegetables/bottle-gourd.webp"],
  ["bitter gourd", "vegetables/bitter-gourd.webp"],
  ["green chilli", "vegetables/green-chilli.webp"],
  ["ash gourd", "vegetables/ash-gourd.webp"],
  ["cauliflower", "vegetables/cauliflower.webp"],
  ["brinjal", "vegetables/brinjal.webp"],
  ["carrot", "vegetables/carrot.webp"],
  ["onion", "vegetables/onion.webp"],
  ["ginger", "vegetables/ginger.webp"],
  ["tomato", "vegetables/tomato.webp"],
  ["potato", "vegetables/potato.webp"],
  ["maize", "grains/maize.webp"],
  ["wheat", "grains/wheat.webp"],
  ["paddy", "grains/paddy.webp"],
  ["rice", "grains/rice.webp"],
];

const editorialReveals = document.querySelectorAll(
  ".home-editorial .editorial-heading, .home-editorial .editorial-grid, " +
  ".home-editorial .editorial-note, .home-editorial .editorial-source",
);
if (
  editorialReveals.length &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
  "IntersectionObserver" in window
) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -28px 0px" });

  editorialReveals.forEach((element) => {
    element.classList.add("rg-scroll-reveal");
    revealObserver.observe(element);
  });
}

/* ---------------- interactive product demo ---------------- */
const demoDialog = $("demoDialog");
const demoVideo = demoDialog?.querySelector(".demo-video-frame iframe");
const openDemoVideo = () => {
  if (demoVideo && !demoVideo.hasAttribute("src")) {
    demoVideo.setAttribute("src", demoVideo.dataset.src);
  }
};
const stopDemoVideo = () => {
  // Removing the iframe source unloads the YouTube player and stops both video and audio.
  demoVideo?.removeAttribute("src");
};
$("watchDemo")?.addEventListener("click", () => {
  openDemoVideo();
  demoDialog?.showModal();
});
demoDialog?.addEventListener("close", stopDemoVideo);
$("startQuickTour")?.addEventListener("click", () => showFirstVisitWelcome({ openImmediately: true }));
$("demoTutorialAgain")?.addEventListener("click", () => {
  // A replay is an explicit request, so open the introduction immediately.
  if (demoDialog?.open) demoDialog.close();
  showFirstVisitWelcome({ openImmediately: true });
});
$("demoClose")?.addEventListener("click", () => demoDialog?.close());
demoDialog?.addEventListener("click", (event) => {
  if (event.target === demoDialog) demoDialog.close();
});

/* ---------------- rate board ---------------- */
let board = null; // { latest, rows, history } | { error } | { empty: true }

function pickRows(records) {
  const hasPrice = (r) =>
    [r.min_price, r.max_price, r.modal_price].some((v) => priceNumber(v) !== null);
  const usable = records.filter(hasPrice);
  const latest = usable[0];
  if (!latest) return { latest: null, rows: [] };
  const seen = new Set();
  const rows = [];
  for (const record of usable) {
    const key = `${record.commodity}|${record.variety ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(record);
    if (rows.length === BOARD_ROWS) break;
  }
  return { latest, rows };
}

function cropArtwork(commodity) {
  const name = String(commodity || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z]+/g, " ")
    .trim();
  const match = CROP_ARTWORK.find(([alias]) => name === alias || name.startsWith(`${alias} `));
  const art = document.createElement("span");
  art.className = "board-crop-art";
  art.setAttribute("aria-hidden", "true");

  if (match) {
    const image = document.createElement("img");
    attachImageFallback(image);
    image.src = `/Images/Vegetables/${match[1]}`;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    art.append(image);
    return art;
  }

  const image = document.createElement("img");
  image.alt = "";
  attachImageFallback(image);
  showImageFallback(image);
  art.append(image);
  return art;
}

function addMarketSpotlight(row) {
  row.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const bounds = row.getBoundingClientRect();
    row.style.setProperty("--market-spot-x", `${event.clientX - bounds.left}px`);
    row.style.setProperty("--market-spot-y", `${event.clientY - bounds.top}px`);
  });
  row.addEventListener("pointerleave", () => {
    row.style.removeProperty("--market-spot-x");
    row.style.removeProperty("--market-spot-y");
  });
}

function boardRow(record, axis) {
  const li = document.createElement("li");
  li.className = "board-row";
  addMarketSpotlight(li);

  const names = cropNames(record.commodity);
  const crop = document.createElement("div");
  crop.className = "crop-name";
  const strong = document.createElement("strong");
  strong.textContent = names.primary;
  crop.append(strong);
  const second = [
    names.secondary,
    typeof record.variety === "string" && record.variety.trim() && !/^other$/i.test(record.variety.trim()) ? record.variety.trim() : "",
    record.market,
    record.district,
    displayUnitForSource(record.source_unit, "quintal", t("results.unitUnavailable")),
  ].filter(Boolean).join(" · ");
  if (second) {
    const small = document.createElement("small");
    small.textContent = second;
    crop.append(small);
  }

  const cropCell = document.createElement("div");
  cropCell.className = "board-crop";
  cropCell.append(cropArtwork(record.commodity), crop);

  const modal = document.createElement("div");
  modal.className = "board-modal";
  const price = document.createElement("strong");
  price.textContent = formatPrice(record.modal_price);
  const label = document.createElement("small");
  label.textContent = t("board.modal");
  modal.append(price, label);

  li.append(cropCell, createRange(record, axis), modal);
  return li;
}

function renderBoard() {
  const root = $("rateBoard");
  const rows = $("boardRows");
  const status = $("boardStatus");
  const trend = $("boardTrend");
  const title = $("boardTitleText") || $("boardTitle");
  root.setAttribute("aria-busy", "false");
  status.hidden = true;
  status.replaceChildren();
  trend.hidden = true;

  if (!board) return;

  if (board.error || board.empty) {
    title.textContent = t("board.titleNone");
    $("boardLink").hidden = true;
    $("boardMeta").textContent = "";
    rows.replaceChildren();
    status.hidden = false;
    status.textContent = board.error
      ? t("board.error", { reason: board.error })
      : t("board.empty");
    if (board.error) {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "btn";
      retry.textContent = t("board.retry");
      retry.addEventListener("click", () => {
        board = null;
        root.setAttribute("aria-busy", "true");
        loadBoard();
      });
      status.append(document.createElement("br"), retry);
    }
    return;
  }

  $("boardLink").hidden = false;
  const { latest, rows: records, history } = board;
  title.textContent = t("board.titleIndia");
  $("boardMeta").textContent = t("board.meta", {
    district: latest.district,
    state: latest.state,
    date: formatDate(latest.arrival_date),
  });
  rows.replaceChildren(...records.map((r) => boardRow(r, spreadAxis(r))));

  const params = new URLSearchParams({
    state: latest.state, district: latest.district, market: latest.market,
  });
  $("boardLink").href = `mandi-prices.html?${params}`;

  const hasComparableHistory = Array.isArray(history) && history.length >= 2;
  trend.hidden = !hasComparableHistory;
  if (hasComparableHistory) {
    const spark = $("boardSpark");
    $("boardTrendTitle").textContent = t("board.trend", {
      n: history.length,
      crop: cropNames(latest.commodity).primary,
    });
    spark.replaceChildren(createSparkline(history));
    $("boardTrendFrom").textContent = `${formatDate(history[0].date, { day: "numeric", month: "short" })} · ${formatPrice(history[0].value)}`;
    $("boardTrendTo").textContent = `${formatDate(history.at(-1).date, { day: "numeric", month: "short" })} · ${formatPrice(history.at(-1).value)}`;
  }
}

async function loadBoard() {
  try {
    const { data } = await fetchPrices({ limit: "40", sort: "date_desc" });
    const { latest, rows } = pickRows(data);
    if (!latest) {
      board = { empty: true };
      renderBoard();
      return;
    }
    // Historical price series are intentionally not fetched or retained.
    // The home board displays only the current live response.
    board = { latest, rows, history: null };
    renderBoard();
  } catch (error) {
    board = {
      error: error instanceof Error
        ? error.message
        : "Unable to load current mandi prices.",
    };
    renderBoard();
  }
}

onLangChange(() => {
  renderBoard();
  hydrateIcons();
});

// Start the existing live-price preview as soon as this deferred module executes.
// The request is asynchronous, so it does not block the first page paint.
loadBoard();

