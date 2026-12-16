// Initialize configured AdSense units without inline JavaScript so the site can
// keep a strict Content-Security-Policy (script-src does not allow unsafe-inline).
const adUnits = document.querySelectorAll("ins.adsbygoogle");
const adQueue = (window.adsbygoogle = window.adsbygoogle || []);

for (const unit of adUnits) {
  // Google may auto-process a slot before this module runs. Never push an
  // already-processed <ins>; AdSense throws a TagError for duplicate requests.
  if (
    unit.dataset.rateGptAdInitialized === "true" ||
    unit.hasAttribute("data-adsbygoogle-status")
  ) continue;

  unit.dataset.rateGptAdInitialized = "true";
  adQueue.push({});
}
