import { readFile } from "node:fs/promises";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  const [priceScript, historyScript, homeScript, page, translations, mobileCss] = await Promise.all([
    readFile("script/mandi-prices.js", "utf8"),
    readFile("script/mandi-history.js", "utf8"),
    readFile("script/home-market-preview.js", "utf8"),
    readFile("mandi-prices.html", "utf8"),
    readFile("script/i18n.js", "utf8"),
    readFile("style/mandi-mobile.css", "utf8"),
  ]);

  assert(
    priceScript.includes("fetchAggregatedPrices") && priceScript.includes("aggregationWarning") &&
      priceScript.includes("sync.singleSource") && priceScript.includes("sync.conflicts"),
    "the mandi page loads source-aware daily aggregates and visibly reports single-source, fallback and conflict states",
  );
  assert(
    priceScript.includes('convertPriceForUnit') &&
      priceScript.includes('displayUnitForSource'),
    "the mandi results page uses the tested source-unit helpers",
  );
  assert(
    !/typeof unit !== "string"\s*\|\|/.test(priceScript),
    "missing source units are never assumed to be quintal",
  );
  assert(
    /displayUnitForSource\(\r?\n\s+record\.source_unit,/.test(priceScript) &&
      priceScript.includes("convertPriceForUnit(record.min_price, record.source_unit, state.priceUnit)") &&
      priceScript.includes("convertPriceForUnit(record.modal_price, record.source_unit, state.priceUnit)"),
    "price labels and kilogram conversions both use each record's reported source unit",
  );
  assert(
    page.includes('<option value="quintal">₹ / Quintal (क्विंटल)</option>') &&
      page.includes('<option value="kg">₹ / Kg (किलो)</option>') &&
      !page.includes('<option value="source"') &&
      page.includes('id="alternativeMandis"'),
    "the page offers quintal and kilogram units and a dedicated alternate-market region",
  );
  assert(
    priceScript.includes('record.market === selectedMarket') &&
      priceScript.includes('state.records.length === 0 && state.market'),
    "alternative suggestions are shown only for empty selected markets and exclude the selected market itself",
  );
  assert(
    translations.includes('"alternatives.title": "Other mandis with reported prices"') &&
      translations.includes('"alternatives.title": "दूसरी मंडियाँ जहाँ भाव उपलब्ध हैं"') &&
      translations.includes('"sync.singleSource": "अभी केवल एक सत्यापित मूल्य स्रोत सक्रिय है; अलग स्रोत से भाव का मिलान नहीं हुआ है।"') &&
      translations.includes('"sync.aggregationFallback": "एग्रीगेशन सेवा उपलब्ध नहीं; सामान्य सरकारी डेटा दिखाया गया है।"'),
    "alternative mandi UI has English and Hindi translations",
  );
  assert(
    homeScript.includes('displayUnitForSource(record.source_unit, "quintal", t("results.unitUnavailable"))'),
    "the home preview never hides a missing source unit",
  );
  assert(
    historyScript.includes("indiaDateWindow(15)") &&
      historyScript.includes('timeZone: "UTC"') &&
      historyScript.includes("requestController?.abort()") &&
      !historyScript.includes("requestInFlight"),
    "history uses the India date window and prevents stale requests overwriting newer selections",
  );
  assert(
    historyScript.includes("No saved price records match this selection and date.") &&
      !historyScript.includes("No saved snapshot exists for this date yet."),
    "the empty state does not falsely claim a whole-day snapshot is missing when filtered records are empty",
  );

  assert(
    page.includes('style/mandi-mobile.css?v=20261216-mobile-v1') &&
      /@media \(max-width: 760px\)[\s\S]*?\.page-prices \.mobile-list\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s.test(mobileCss) &&
      /\.page-prices \.price-card\s*\{[^}]*grid-template-columns:\s*84px minmax\(0,\s*1fr\)/s.test(mobileCss) &&
      /\.page-prices \.results-head\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto/s.test(mobileCss) &&
      /\.page-prices \.history-date-chips\s*\{[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/s.test(mobileCss) &&
      /@media \(max-width: 360px\)[\s\S]*?\.page-prices \.results-actions\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s.test(mobileCss) &&
      mobileCss.includes("min-height: 44px") &&
      mobileCss.includes("overflow-wrap: anywhere") &&
      mobileCss.includes("overscroll-behavior-inline: contain"),
    "Mandi page loads the mobile hardening stylesheet with single-column phone cards, safe result controls, wrapped content, touch targets and contained history scrolling",
  );

  console.log("Mandi UI contract tests passed.");
}

main().catch((error) => {
  console.error("Mandi UI contract tests failed:", error);
  process.exitCode = 1;
});
