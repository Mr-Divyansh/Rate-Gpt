// Initialize configured AdSense units without inline JavaScript so the site can
// keep a strict Content-Security-Policy (script-src does not allow unsafe-inline).
const adUnits = document.querySelectorAll("ins.adsbygoogle");
const adQueue = (window.adsbygoogle = window.adsbygoogle || []);

// Responsive AdSense units throw TagError ("No slot size for availableWidth=0")
// whenever push() runs before layout completes or inside a hidden / zero-width
// container (for example, a collapsed preview iframe or background tab).
const MIN_AD_WIDTH_PX = 120;

function isReadyToPush(unit) {
  if (
    unit.dataset.rateGptAdInitialized === "true" ||
    unit.hasAttribute("data-adsbygoogle-status")
  ) {
    return false;
  }
  if (document.readyState !== "complete") return false;
  if (document.visibilityState !== "visible") return false;
  if (unit.closest("[hidden]")) return false;
  if (unit.offsetParent === null) return false;

  const unitStyle = window.getComputedStyle(unit);
  if (unitStyle.display === "none" || unitStyle.visibility === "hidden") {
    return false;
  }

  const parent = unit.parentElement;
  if (parent) {
    const parentStyle = window.getComputedStyle(parent);
    if (parentStyle.display === "none" || parentStyle.visibility === "hidden") {
      return false;
    }
    if (parent.getBoundingClientRect().width < MIN_AD_WIDTH_PX) return false;
  }

  return unit.getBoundingClientRect().width >= MIN_AD_WIDTH_PX;
}

function tryInitializeUnit(unit) {
  if (!isReadyToPush(unit)) return false;

  unit.dataset.rateGptAdInitialized = "true";
  try {
    adQueue.push({});
    return true;
  } catch {
    if (!unit.hasAttribute("data-adsbygoogle-status")) {
      delete unit.dataset.rateGptAdInitialized;
    }
    return false;
  }
}

const pendingUnits = new Set();
const inViewUnits = new Set();
let resizeObserver = null;
let intersectionObserver = null;

function cleanupObservers() {
  if (pendingUnits.size > 0) return;
  resizeObserver?.disconnect();
  intersectionObserver?.disconnect();
  window.removeEventListener("load", scheduleFlush);
  window.removeEventListener("resize", scheduleFlush);
  document.removeEventListener("visibilitychange", scheduleFlush);
}

let flushQueued = false;
function scheduleFlush() {
  if (flushQueued || pendingUnits.size === 0) return;
  flushQueued = true;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      flushQueued = false;
      for (const unit of pendingUnits) {
        if (
          unit.dataset.rateGptAdInitialized === "true" ||
          unit.hasAttribute("data-adsbygoogle-status")
        ) {
          pendingUnits.delete(unit);
          inViewUnits.delete(unit);
          continue;
        }
        if (intersectionObserver && !inViewUnits.has(unit)) continue;
        if (tryInitializeUnit(unit)) {
          pendingUnits.delete(unit);
          inViewUnits.delete(unit);
        }
      }
      cleanupObservers();
    });
  });
}

for (const unit of adUnits) {
  // Google may auto-process a slot before this module runs. Never push an
  // already-processed <ins>; AdSense throws a TagError for duplicate requests.
  if (
    unit.dataset.rateGptAdInitialized === "true" ||
    unit.hasAttribute("data-adsbygoogle-status")
  ) continue;

  pendingUnits.add(unit);
}

if (pendingUnits.size > 0) {
  if (typeof IntersectionObserver === "function") {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            inViewUnits.add(entry.target);
          }
        }
        scheduleFlush();
      },
      { rootMargin: "200px 0px" },
    );
    for (const unit of pendingUnits) {
      intersectionObserver.observe(unit);
    }
  } else {
    for (const unit of pendingUnits) inViewUnits.add(unit);
  }

  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(scheduleFlush);
    for (const unit of pendingUnits) {
      resizeObserver.observe(unit.parentElement || unit);
    }
  }

  window.addEventListener("load", scheduleFlush);
  window.addEventListener("resize", scheduleFlush, { passive: true });
  document.addEventListener("visibilitychange", scheduleFlush);
  scheduleFlush();
}


