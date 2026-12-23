import { readFile } from "node:fs/promises";

const publicPages = [
  "index.html",
  "mandi-prices.html",
  "about.html",
  "contact.html",
  "weather.html",
  "privacy.html",
  "disclaimer.html",
  "editorial-policy.html",
  "terms.html",
  "guides.html",
  "data-sources.html",
  "team-divyansh.html",
  "team-abhay-gautam.html",
  "guide-reading-mandi-price-reports.html",
  "guide-quintal-kg-tonne-price-conversion.html",
  "guide-why-mandi-prices-differ.html",
  "guide-msp-and-mandi-prices.html",
  "guide-reading-weather-before-farm-work.html",
  "guide-keep-your-own-price-record.html",
  "guide-how-rate-gpt-gets-its-data.html",
  "guide-how-indian-mandi-prices-are-collected.html",
  "guide-understanding-mandi-price-fluctuations.html",
  "guide-reading-historical-price-trends.html",
  "guide-understanding-agmarknet-data.html",
  "guide-understanding-market-arrivals-and-data-limits.html",
];

let passed = 0;
let failed = 0;
function check(condition, message) {
  if (condition) {
    console.log("PASS " + message);
    passed++;
  } else {
    console.error("FAIL " + message);
    failed++;
  }
}

const pageContents = new Map();
for (const page of publicPages) {
  try {
    pageContents.set(page, await readFile(page, "utf8"));
    check(true, page + " exists");
  } catch {
    check(false, page + " exists");
  }
}

const publisherTag = "<script async src=\"https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8974289498807134\" crossorigin=\"anonymous\"></script>";
const adPages = [
  "index.html",
  "mandi-prices.html",
  "weather.html",
  "about.html",
  "contact.html",
  "privacy.html",
  "disclaimer.html",
  "editorial-policy.html",
  "terms.html",
  "data-sources.html",
  "team-divyansh.html",
  "team-abhay-gautam.html",
  "guides.html",
  "guide-reading-mandi-price-reports.html",
  "guide-quintal-kg-tonne-price-conversion.html",
  "guide-why-mandi-prices-differ.html",
  "guide-msp-and-mandi-prices.html",
  "guide-reading-weather-before-farm-work.html",
  "guide-keep-your-own-price-record.html",
  "guide-how-rate-gpt-gets-its-data.html",
  "guide-how-indian-mandi-prices-are-collected.html",
  "guide-understanding-mandi-price-fluctuations.html",
  "guide-reading-historical-price-trends.html",
  "guide-understanding-agmarknet-data.html",
  "guide-understanding-market-arrivals-and-data-limits.html",
];

for (const page of adPages) {
  const html = pageContents.get(page) ?? "";
  const headEnd = html.toLowerCase().indexOf("</head>");
  const head = headEnd >= 0 ? html.slice(0, headEnd) : "";
  check(head.includes("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8974289498807134") && head.includes('crossorigin="anonymous"'), page + " includes the AdSense publisher tag inside its head");
  check(head.split("adsbygoogle.js").length - 1 === 1, page + " loads exactly one AdSense publisher tag");
}

for (const page of ["index.html", "mandi-prices.html"]) {
  const html = pageContents.get(page) ?? "";
  check(
    html.includes('data-ad-client="ca-pub-8974289498807134"') &&
      html.includes('data-ad-slot="1404886788"') &&
      html.includes('data-ad-format="auto"') &&
      html.includes('data-full-width-responsive="true"'),
    page + " contains the configured responsive Display ad unit",
  );
}

for (const page of ["404.html", "public/offline.html"]) {
  const html = await readFile(page, "utf8");
  check(!html.includes("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"), page + " remains outside the AdSense site-connection pages");
}
for (const [page, html] of pageContents) {
  check(!html.includes('data-ad-slot="placeholder-'), page + " has no placeholder ad slot");
  check(html.includes('/script/clarity.js'), page + " exposes the optional analytics privacy control");
}

const privacy = pageContents.get("privacy.html") ?? "";
for (const required of [
  "Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits",
  "WeatherAPI.com",
  "Open-Meteo’s geocoding service",
  "The AdSense publisher tag is included in the head of public Rate-GPT pages for site ownership and review",
  "Google Ads Settings",
  "www.aboutads.info/choices/",
  "Google-certified CMP",
  "Transparency and Consent Framework (TCF)",
  "The privacy choice labelled “Privacy settings” on Rate-GPT controls Microsoft Clarity analytics only",
]) {
  check(privacy.includes(required), "Privacy Policy contains: " + required);
}

const guideGenerator = await readFile("scripts/generate-guides.mjs", "utf8");
check(
  guideGenerator.includes(publisherTag) &&
    guideGenerator.includes('<script type="module" src="/script/clarity.js"></script>'),
  "generated guide pages include the AdSense publisher tag and retain optional Clarity controls",
);

const sharedNavigation = await readFile("script/global-nav.js", "utf8");
check(
  sharedNavigation.includes('["nav.sources", "/data-sources", "database"]') &&
    sharedNavigation.includes('"nav.sources": hi ? "डेटा स्रोत" : "Data sources"'),
  "shared footer exposes the Data Sources page in English and Hindi",
);

const clarity = await readFile("script/clarity.js", "utf8");
check(clarity.includes("rategpt-optional-analytics-consent-v1"), "Clarity consent preference has a versioned local key");
check(clarity.includes('choice === "granted" && !privacySignal'), "Clarity loads only after explicit opt-in and no DNT/GPC signal");
check(clarity.includes('clarity("consentv2"'), "Clarity Consent API v2 is used");
check(clarity.includes('ad_Storage: "denied"'), "Clarity ad storage stays denied");
check(clarity.includes('analytics_Storage: "granted"'), "Clarity analytics storage is granted only after opt-in");
check(
  clarity.split('settings.setAttribute("aria-expanded", "false");').length - 1 === 2,
  "accepting or rejecting analytics collapses the privacy panel's accessible expanded state",
);

check(
  privacy.split("Last updated: 23 December 2026").length - 1 === 2 && privacy.includes('data-hi="अंतिम अपडेट: 23 दिसंबर 2026"'),
  "Privacy Policy's visible fallback date matches its English and Hindi date attributes",
);

check(privacy.split("A responsive manual Display ad unit is placed on the homepage and Mandi Prices page.").length - 1 === 2 && !privacy.includes("No manually configured display ad-slot IDs are present"), "Privacy Policy English language attribute and fallback both accurately describe the configured homepage and Mandi Prices display ad unit");

const terms = pageContents.get("terms.html") ?? "";
check(
  terms.includes("resource ID 9ef84268-d588-465a-a308-a864a43d0070") &&
    terms.includes("AGMARKNET 2.0 supplies state, district, market and commodity directory filters only") &&
    terms.includes("AGMARKNET 2.0 केवल राज्य, ज़िला, मंडी और फसल की directory filters देता है"),
  "Terms identify the exact OGD price resource and distinguish the AGMARKNET 2.0 directory from a price feed",
);
check(
  terms.split("Last updated: 23 December 2026").length - 1 === 2 && terms.includes('data-hi="अंतिम अपडेट: 23 दिसंबर 2026"'),
  "Terms visible fallback date is current and matches its data attributes",
);

const sourcePage = pageContents.get("data-sources.html") ?? "";
check(sourcePage.includes("9ef84268-d588-465a-a308-a864a43d0070"), "Data Sources page identifies the exact OGD resource");
check(sourcePage.includes("WeatherAPI.com is the primary provider") && sourcePage.includes("Open-Meteo provides Indian place search") && sourcePage.includes("WeatherAPI.com documentation"), "Data Sources page identifies the primary and fallback weather providers");
check(sourcePage.includes("Government Open Data License - India"), "Data Sources page identifies GODL-India");
check(sourcePage.includes("not operated, approved, endorsed or certified"), "Data Sources page includes a non-endorsement statement");

const ads = (await readFile("ads.txt", "utf8")).trim();
const publicAds = (await readFile("public/ads.txt", "utf8")).trim();
check(ads === "google.com, pub-8974289498807134, DIRECT, f08c47fec0942fa0", "Root ads.txt uses Google's pub- publisher ID format");
check(publicAds === ads, "Public ads.txt is identical to root ads.txt");

const sitemap = await readFile("sitemap.xml", "utf8");
const publicSitemap = await readFile("public/sitemap.xml", "utf8");
check(sitemap.includes("<loc>https://rategpt.cv/data-sources</loc>"), "Sitemap includes the Data Sources page");
check(sitemap.includes("<loc>https://rategpt.cv/disclaimer</loc>"), "Sitemap includes the Disclaimer page");
check(sitemap.includes("<loc>https://rategpt.cv/editorial-policy</loc>"), "Sitemap includes the Editorial Policy page");
check(!sitemap.includes("ui-field-guide"), "Sitemap excludes the unrelated UI Field Guide");
const uiFieldGuide = await readFile("ui-field-guide.html", "utf8");
const guidesHub = pageContents.get("guides.html") ?? await readFile("guides.html", "utf8");
const viteCfg = await readFile("vite.config.ts", "utf8");
check(
  !uiFieldGuide.includes("pagead2.googlesyndication.com") &&
    uiFieldGuide.includes('content="noindex,nofollow"') &&
    !guidesHub.includes("ui-field-guide") &&
    !viteCfg.includes("ui-field-guide.html"),
  "UI Field Guide has no AdSense script, is noindexed, and is excluded from public guides and production build",
);
check(
  guidesHub.includes("Research &amp; Verification Standards") &&
    !guidesHub.includes("&amp;amp;") &&
    !guidesHub.includes("not yet populated"),
  "Guides hub displays the finalized Research & Verification Standards heading without double-escaping",
);
check(publicSitemap === sitemap, "Public sitemap matches the root sitemap");

const adUnitsScript = await readFile("script/adsense-units.js", "utf8");
check(
  adUnitsScript.includes('document.querySelectorAll("ins.adsbygoogle")') &&
    adUnitsScript.includes("window.adsbygoogle") &&
    adUnitsScript.includes('unit.hasAttribute("data-adsbygoogle-status")') &&
    adUnitsScript.includes(".push({})"),
  "AdSense ad units initialize from a same-origin external script",
);
for (const page of ["index.html", "mandi-prices.html"]) {
  const html = pageContents.get(page) ?? "";
  check(
    html.includes('<script type="module" src="/script/adsense-units.js"></script>') &&
      !/\(adsbygoogle\s*=\s*window\.adsbygoogle/.test(html),
    page + " uses the CSP-compatible AdSense module without inline bootstrap JavaScript",
  );
}

for (const page of ["index.html", "mandi-prices.html"]) {
  const html = pageContents.get(page) ?? "";
  check(
    (html.match(/<ins\s+class="adsbygoogle"/g) ?? []).length === 1,
    page + " contains exactly one configured manual AdSense display slot",
  );
}

console.log("\nAdSense readiness checks: " + passed + " passed, " + failed + " failed");
if (failed > 0) process.exitCode = 1;
