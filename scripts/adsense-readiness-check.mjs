import { readFile } from "node:fs/promises";

const publicPages = [
  "index.html",
  "mandi-prices.html",
  "about.html",
  "contact.html",
  "weather.html",
  "privacy.html",
  "terms.html",
  "guides.html",
  "data-sources.html",
  "guide-reading-mandi-price-reports.html",
  "guide-quintal-kg-tonne-price-conversion.html",
  "guide-why-mandi-prices-differ.html",
  "guide-msp-and-mandi-prices.html",
  "guide-reading-weather-before-farm-work.html",
  "guide-keep-your-own-price-record.html",
  "guide-how-rate-gpt-gets-its-data.html",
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

const homepage = pageContents.get("index.html") ?? "";
check(
  homepage.includes("https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8974289498807134"),
  "AdSense site-verification publisher tag remains in the homepage head",
);

const adsenseScript = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8974289498807134";
const monetizedContentPages = new Set(["index.html", "mandi-prices.html", "weather.html"]);
for (const [page, html] of pageContents) {
  const shouldLoadAdsense = monetizedContentPages.has(page);
  const publisherTagCount = html.split(adsenseScript).length - 1;
  check(
    shouldLoadAdsense ? publisherTagCount === 1 : publisherTagCount === 0,
    page + (shouldLoadAdsense
      ? " includes exactly one account-provided AdSense publisher tag on a planned content/ad-placement page"
      : " does not load the AdSense code on a utility, legal or non-monetized page"),
  );
  check(
    !/<ins\b[^>]*class=["'][^"']*\badsbygoogle\b/i.test(html),
    page + " has no unconfigured or placeholder display ad unit",
  );
}
for (const [page, html] of pageContents) {
  check(!html.includes('data-ad-slot="placeholder-'), page + " has no placeholder ad slot");
  check(html.includes('/script/clarity.js'), page + " exposes the optional analytics privacy control");
}

const privacy = pageContents.get("privacy.html") ?? "";
for (const required of [
  "The Weather page uses Open-Meteo geocoding for India-limited place suggestions",
  "requests current conditions and a three-day forecast from WeatherAPI.com",
  "WeatherAPI.com as its primary weather forecast provider",
  "Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits",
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
  guideGenerator.includes('<script type="module" src="/script/clarity.js"></script>') &&
    !guideGenerator.includes("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"),
  "generated guide pages retain optional Clarity controls without injecting the AdSense tag",
);

const sharedNavigation = await readFile("script/global-nav.js", "utf8");
check(
  sharedNavigation.includes('["nav.sources", "/data-sources.html", "database"]') &&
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
  privacy.split("Last updated: 16 December 2026").length - 1 === 2 && privacy.includes('data-hi="अंतिम अपडेट: 16 दिसंबर 2026"'),
  "Privacy Policy's visible fallback date matches its English and Hindi date attributes",
);

const terms = pageContents.get("terms.html") ?? "";
check(
  terms.includes("resource ID 9ef84268-d588-465a-a308-a864a43d0070") &&
    terms.includes("AGMARKNET 2.0 supplies state, district, market and commodity directory filters only") &&
    terms.includes("AGMARKNET 2.0 केवल राज्य, ज़िला, मंडी और फसल की directory filters देता है"),
  "Terms identify the exact OGD price resource and distinguish the AGMARKNET 2.0 directory from a price feed",
);
check(
  terms.split("Last updated: 16 December 2026").length - 1 === 2 && terms.includes('data-hi="अंतिम अपडेट: 16 दिसंबर 2026"'),
  "Terms visible fallback date is current and matches its data attributes",
);

const sourcePage = pageContents.get("data-sources.html") ?? "";
check(sourcePage.includes("WeatherAPI.com is Rate-GPT’s primary provider for current weather and three-day forecasts"), "Data Sources page identifies WeatherAPI.com as the primary weather provider");
check(sourcePage.includes("Open-Meteo provides India-limited place-search suggestions and may serve as a fallback weather provider"), "Data Sources page identifies Open-Meteo geocoding and fallback roles");
check(sourcePage.includes("9ef84268-d588-465a-a308-a864a43d0070"), "Data Sources page identifies the exact OGD resource");
check(sourcePage.includes("Government Open Data License - India"), "Data Sources page identifies GODL-India");
check(sourcePage.includes("not operated, approved, endorsed or certified"), "Data Sources page includes a non-endorsement statement");

const ads = (await readFile("ads.txt", "utf8")).trim();
const publicAds = (await readFile("public/ads.txt", "utf8")).trim();
check(ads === "google.com, pub-8974289498807134, DIRECT, f08c47fec0942fa0", "Root ads.txt uses Google's pub- publisher ID format");
check(publicAds === ads, "Public ads.txt is identical to root ads.txt");

const sitemap = await readFile("sitemap.xml", "utf8");
const publicSitemap = await readFile("public/sitemap.xml", "utf8");
check(sitemap.includes("<loc>https://rategpt.cv/data-sources.html</loc>"), "Sitemap includes the Data Sources page");
check(publicSitemap === sitemap, "Public sitemap matches the root sitemap");

console.log("\nAdSense readiness checks: " + passed + " passed, " + failed + " failed");
if (failed > 0) process.exitCode = 1;
