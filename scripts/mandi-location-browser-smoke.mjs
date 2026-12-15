/**
 * Browser smoke test for "Find mandi near me" on the Mandi Prices page.
 *
 *   npm run build && npm run preview &        (or any server that serves the built site)
 *   RATE_GPT_BASE_URL=http://127.0.0.1:4173 node scripts/mandi-location-browser-smoke.mjs
 *
 * The device position, the place-name lookup and the price/directory API are scripted, so the
 * test is deterministic and needs no network. It proves that:
 *  - the most accurate fix wins over an earlier coarse one,
 *  - a place is matched to the right state > district > mandi by name,
 *  - a same-named mandi in another state is never chosen,
 *  - approximate fixes and unmatched villages never auto-select a mandi,
 *  - failures are reported honestly instead of guessing.
 */
import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = (process.env.RATE_GPT_BASE_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
const browser = await chromium.launch({ headless: true });
let passed = 0;
const pass = (name) => { passed += 1; console.log("PASS " + name); };

const DIRECTORY = {
  districts: { "Himachal Pradesh": ["Kangra", "Mandi"], Uttarakhand: ["Bageshwar"] },
  markets: {
    "Himachal Pradesh|Kangra": ["Baijnath", "Dharamshala", "Kangra", "Palampur"],
    "Himachal Pradesh|Mandi": ["Mandi", "Sundernagar"],
    "Uttarakhand|Bageshwar": ["Baijnath (Bageshwar)", "Bageshwar"],
  },
};
const place = (extra) => ({
  latitude: 31.0561, longitude: 76.6532, locality: "Baijnath", subLocality: "Baijnath Bazaar", subdistrict: "Baijnath",
  district: "Kangra", state: "Himachal Pradesh", postcode: "176125", country: "India", countryCode: "IN",
  displayName: "Baijnath Bazaar, Baijnath, Kangra, Himachal Pradesh", source: "OpenStreetMap Nominatim",
  attribution: "© OpenStreetMap contributors", fetchedAt: "2026-12-13T05:00:00Z", ...extra,
});
const aggregateRow = (market, state, district) => ({
  aggregateId: "agg-" + market, eventDate: "2026-12-12", priceBasis: "daily-market-report", comparisonStatus: "single-source",
  sourceCount: 1, independentSourceCount: 1,
  selectedObservation: {
    sourceId: "ogd-agmarknet", sourceName: "Government of India OGD / AGMARKNET", lineageId: "lin-" + market, freshnessStatus: "current", freshnessAgeDays: 1,
    observation: {
      sourceId: "ogd-agmarknet", sourceRecordId: "rec-" + market, fetchedAt: "2026-12-13T05:00:00.000Z", sourceUpdatedAt: "2026-12-12T11:00:00.000Z",
      location: { state, district, market }, crop: { commodity: "Wheat", variety: "Other", grade: "FAQ" }, unit: "Rs/Quintal",
      minPrice: 2300, maxPrice: 2550, modalPrice: 2425,
    },
  },
});

async function openFinder({ reverse, fixes, errorCode = 0 }) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "en-IN" });
  const page = await context.newPage();
  const priceMarkets = [];
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await context.addInitScript(({ fixes, errorCode }) => {
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
      watchPosition(success, error) {
        for (const fix of fixes) setTimeout(() => success({ coords: { latitude: fix.lat, longitude: fix.lon, accuracy: fix.acc }, timestamp: Date.now() }), fix.at);
        if (errorCode) setTimeout(() => error({ code: errorCode, message: "scripted" }), 40);
        return 1;
      },
      clearWatch() {},
      getCurrentPosition() { throw new Error("getCurrentPosition must not be used"); },
    } });
    Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: async () => ({ state: "granted" }) } });
    try { localStorage.clear(); } catch { /* ignore */ }
  }, { fixes, errorCode });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(baseUrl).origin) return route.abort();
    if (url.pathname === "/api/v1/meta/filters") {
      const state = url.searchParams.get("state") || "";
      const district = url.searchParams.get("district") || "";
      const data = {
        states: [], districts: state ? DIRECTORY.districts[state] || [] : [], markets: state && district ? DIRECTORY.markets[state + "|" + district] || [] : [],
        coverage: { status: "complete", pagesScanned: 1, recordsScanned: 5, maxOffset: 0, total: null },
      };
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data, meta: {} }) });
    }
    if (url.pathname === "/api/v1/prices/aggregate" || url.pathname === "/api/v1/prices") {
      const market = url.searchParams.get("market") || "";
      priceMarkets.push(market);
      const rows = url.pathname.endsWith("aggregate") ? [aggregateRow(market, url.searchParams.get("state") || "", url.searchParams.get("district") || "")] : [];
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: rows, meta: { limit: 6, offset: 0, nextOffset: rows.length, hasNext: false, upstreamHasNext: false, truncated: false } }) });
    }
    if (url.pathname === "/api/v1/geo/reverse") {
      if (reverse === "down") return route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "GEOCODER_UNAVAILABLE", message: "down" } }) });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: reverse, meta: {} }) });
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ success: false, error: { code: "NOT_FOUND", message: "not mocked" } }) });
    return route.continue();
  });
  await page.goto(baseUrl + "/mandi-prices.html", { waitUntil: "domcontentloaded" });
  return { context, page, priceMarkets, pageErrors };
}
const selectedMandis = (page) => page.$$eval('#mandiGrid .chip[aria-pressed="true"]', (nodes) => nodes.map((node) => node.textContent.trim()));
const waitForResult = (page, pattern) => page.waitForFunction((source) => new RegExp(source).test(document.querySelector("#locateResult")?.textContent || ""), pattern, { timeout: 25000 });

try {
  {
    const { context, page, priceMarkets, pageErrors } = await openFinder({
      reverse: place(),
      fixes: [{ at: 40, lat: 31.5, lon: 76.0, acc: 7000 }, { at: 600, lat: 31.0561, lon: 76.6532, acc: 22 }],
    });
    await page.click("#locateMandi");
    await waitForResult(page, "Showing the Baijnath mandi");
    assert.equal(await page.inputValue("#stateSelect"), "Himachal Pradesh");
    assert.equal(await page.inputValue("#districtSelect"), "Kangra");
    assert.deepEqual(await selectedMandis(page), ["Baijnath"]);
    assert.match(await page.textContent("#locateResult"), /±22 m/, "the accurate fix is the one reported");
    await page.waitForFunction(() => document.body.innerText.includes("Baijnath"));
    assert.ok(priceMarkets.includes("Baijnath") && priceMarkets.every((market) => !market || market === "Baijnath"), "only the matched mandi is queried");
    assert.deepEqual(pageErrors, []);
    pass("standing in Baijnath Bazaar selects Himachal Pradesh > Kangra > Baijnath using the precise fix");
    await context.close();
  }
  {
    const { context, page } = await openFinder({
      reverse: place({ locality: "Baijnath", subLocality: "", subdistrict: "Garur", district: "Bageshwar", state: "Uttarakhand", displayName: "Baijnath, Bageshwar, Uttarakhand" }),
      fixes: [{ at: 40, lat: 29.9, lon: 79.6, acc: 30 }],
    });
    await page.click("#locateMandi");
    await waitForResult(page, "Showing the");
    assert.equal(await page.inputValue("#stateSelect"), "Uttarakhand");
    assert.deepEqual(await selectedMandis(page), ["Baijnath (Bageshwar)"]);
    pass("a same-named mandi in another state resolves inside its own state");
    await context.close();
  }
  {
    const { context, page, priceMarkets } = await openFinder({
      reverse: place({ locality: "Rajol", subLocality: "", subdistrict: "Rait", displayName: "Rajol, Kangra, Himachal Pradesh" }),
      fixes: [{ at: 40, lat: 31.9, lon: 76.5, acc: 40 }],
    });
    await page.click("#locateMandi");
    await waitForResult(page, "No mandi named");
    assert.equal(await page.inputValue("#districtSelect"), "Kangra");
    assert.deepEqual(await selectedMandis(page), []);
    assert.deepEqual(priceMarkets.filter(Boolean), [], "no prices are requested for a guessed mandi");
    pass("a village without a mandi of its name selects only the district and never guesses");
    await context.close();
  }
  {
    const { context, page, priceMarkets } = await openFinder({ reverse: place(), fixes: [{ at: 40, lat: 31.05, lon: 76.65, acc: 4200 }] });
    await page.click("#locateMandi");
    await waitForResult(page, "only approximate");
    assert.deepEqual(await selectedMandis(page), []);
    assert.deepEqual(priceMarkets.filter(Boolean), []);
    assert.ok((await page.$$eval("#locateResult .chip", (nodes) => nodes.map((node) => node.textContent.trim()))).includes("Baijnath"), "the matching name is offered as a suggestion");
    pass("an approximate (4.2 km) fix never auto-selects a mandi but suggests the matching one");
    await context.close();
  }
  {
    const { context, page } = await openFinder({ reverse: place(), fixes: [], errorCode: 1 });
    await page.click("#locateMandi");
    await waitForResult(page, "blocked|permission|Allow");
    assert.equal(await page.getAttribute("#locateResult", "data-kind"), "error");
    assert.equal(await page.isEnabled("#locateMandi"), true);
    pass("a blocked location permission is explained and the button recovers");
    await context.close();
  }
  {
    const { context, page } = await openFinder({ reverse: "down", fixes: [{ at: 40, lat: 31.0561, lon: 76.6532, acc: 20 }] });
    await page.click("#locateMandi");
    await waitForResult(page, "could not look up");
    assert.equal(await page.inputValue("#stateSelect"), "");
    pass("a place-name outage selects nothing instead of guessing");
    await context.close();
  }
  console.log(`\nMandi location browser checks: ${passed} passed, 0 failed`);
} finally {
  await browser.close();
}
