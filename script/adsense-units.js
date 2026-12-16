// Initialize configured AdSense units without inline JavaScript so the site can
// keep a strict Content-Security-Policy (script-src does not allow unsafe-inline).
const adUnits = document.querySelectorAll("ins.adsbygoogle");
const adQueue = (window.adsbygoogle = window.adsbygoogle || []);

for (const unit of adUnits) {
  if (unit.dataset.rateGptAdInitialized === "true") continue;
  unit.dataset.rateGptAdInitialized = "true";
  adQueue.push({});
}
