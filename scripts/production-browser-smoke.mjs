import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = (process.env.RATE_GPT_BASE_URL || "https://rate-gpt.vercel.app").replace(/\/+$/, "");
const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
];

const browser = await chromium.launch({ headless: true });
let passed = 0;

function pass(label) {
  passed += 1;
  console.log("PASS " + label);
}

function ignoreRecordedAdSenseProviderErrors(errors, providerFailureCount) {
  const remainingErrors = [...errors];
  let remainingProviderFailures = providerFailureCount;
  for (let index = remainingErrors.length - 1; index >= 0 && remainingProviderFailures > 0; index -= 1) {
    if (/Failed to load resource: the server responded with a status of 5[0-9]{2}/.test(remainingErrors[index])) {
      remainingErrors.splice(index, 1);
      remainingProviderFailures -= 1;
    }
  }
  return remainingErrors;
}

try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
    const pageErrors = [];
    const consoleErrors = [];
    const failedRequests = [];
    const filterResponses = [];
    let adSenseProviderFailures = 0;
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("requestfailed", (request) => {
      failedRequests.push({ url: request.url(), error: request.failure()?.errorText || "unknown" });
    });
    page.on("response", (candidate) => {
      const url = new URL(candidate.url());
      if (url.hostname === "pagead2.googlesyndication.com" && candidate.status() >= 500) {
        adSenseProviderFailures += 1;
      }
      if (url.pathname === "/api/v1/meta/filters") {
        filterResponses.push({ status: candidate.status(), state: url.searchParams.get("state") });
      }
    });
    page.setDefaultTimeout(45_000);

    const response = await page.goto(baseUrl + "/mandi-prices.html", {
      waitUntil: "domcontentloaded",
      timeout: 45_000,
    });
    assert.equal(response?.status(), 200, viewport.name + ": mandi page must return HTTP 200");
    pass(viewport.name + ": mandi page opens");

    try {
      await page.waitForFunction(() => {
        const state = document.querySelector("#stateSelect");
        return state &&
          !state.disabled &&
          Array.from(state.options).some((option) => option.value === "Himachal Pradesh");
      }, null, { timeout: 45_000 });
    } catch (error) {
      throw new Error(
        viewport.name + ": state selector did not initialize; diagnostics=" +
          JSON.stringify({
            pageErrors,
            consoleErrors,
            failedRequests,
            filterResponses,
            stateSelect: await page.locator("#stateSelect").evaluate((element) => ({
              disabled: element.disabled,
              options: Array.from(element.options).map((option) => ({
                value: option.value,
                text: option.textContent,
              })),
            })),
          }) + "; cause=" + error.message,
      );
    }
    pass(viewport.name + ": government state options load");

    const stateFiltersResponsePromise = page.waitForResponse((candidate) => {
      const url = new URL(candidate.url());
      return url.pathname === "/api/v1/meta/filters" &&
        url.searchParams.get("state") === "Himachal Pradesh";
    }, { timeout: 45_000 });
    await page.selectOption("#stateSelect", "Himachal Pradesh");
    let stateFiltersResponse;
    try {
      stateFiltersResponse = await stateFiltersResponsePromise;
    } catch (error) {
      throw new Error(
        viewport.name + ": selecting the state did not trigger its directory request; diagnostics=" +
          JSON.stringify({
            filterResponses,
            pageErrors,
            consoleErrors,
            failedRequests,
            stateValue: await page.locator("#stateSelect").inputValue(),
            districtState: await page.locator("#districtSelect").evaluate((element) => ({
              disabled: element.disabled,
              options: Array.from(element.options).map((option) => option.value),
            })),
          }) + "; cause=" + error.message,
      );
    }
    assert.equal(stateFiltersResponse.status(), 200, viewport.name + ": state directory request must succeed");
    const stateFiltersBody = await stateFiltersResponse.json();
    assert.ok(
      Array.isArray(stateFiltersBody.data?.districts) && stateFiltersBody.data.districts.length > 0,
      viewport.name + ": state directory response must contain districts",
    );

    await page.waitForFunction(() => {
      const district = document.querySelector("#districtSelect");
      return district && !district.disabled && district.options.length > 1;
    }, null, { timeout: 45_000 });

    const districtState = await page.evaluate(() => {
      const district = document.querySelector("#districtSelect");
      return { disabled: district?.disabled ?? true, optionCount: district?.options.length ?? 0 };
    });
    assert.ok(
      districtState.optionCount > 1 && !districtState.disabled,
      viewport.name + ": state selection must load district options; diagnostics=" +
        JSON.stringify({ districtState, filterResponses, consoleErrors, failedRequests }),
    );
    pass(viewport.name + ": state selection loads district options");

    const districtValue = await page.locator("#districtSelect option").nth(1).getAttribute("value");
    assert.ok(districtValue, viewport.name + ": first district option must have a value");
    await page.selectOption("#districtSelect", districtValue);

    await page.waitForFunction(() => document.querySelectorAll("#mandiGrid button").length > 0, null, {
      timeout: 45_000,
    });
    pass(viewport.name + ": district selection loads mandi choices");

    const firstMandi = page.locator("#mandiGrid button").first();
    const mandiName = (await firstMandi.innerText()).trim();
    assert.ok(mandiName, viewport.name + ": mandi choice must have a readable label");

    const pricesResponsePromise = page.waitForResponse((candidate) => {
      const url = new URL(candidate.url());
      return (
        (url.pathname === "/api/v1/prices/aggregate" || url.pathname === "/api/v1/prices") &&
        candidate.request().method() === "GET"
      );
    }, { timeout: 45_000 });

    await firstMandi.click();
    const pricesResponse = await pricesResponsePromise;
    const priceEndpoint = new URL(pricesResponse.url()).pathname;
    assert.equal(pricesResponse.status(), 200, viewport.name + ": selecting a mandi must fetch prices successfully");
    const pricesBody = await pricesResponse.json();
    assert.equal(pricesBody.success, true, viewport.name + ": prices API must return the documented success envelope");
    assert.ok(Array.isArray(pricesBody.data), viewport.name + ": prices API must return a records array");
    pass(
      viewport.name + ": selecting a mandi fetches prices through " +
        (priceEndpoint === "/api/v1/prices/aggregate" ? "source-aware aggregation" : "the legacy fallback"),
    );

    await page.waitForFunction(() => {
      const tableRows = document.querySelector("#priceTableBody")?.children.length ?? 0;
      const mobileCards = document.querySelector("#mobilePriceList")?.children.length ?? 0;
      return tableRows > 0 || mobileCards > 0;
    }, null, { timeout: 30_000 });
    pass(viewport.name + ": price or honest empty-state UI renders");

    const dimensions = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    }));
    assert.ok(
      dimensions.documentWidth <= dimensions.viewportWidth + 2,
      viewport.name + ": page must not create horizontal viewport overflow (" +
        dimensions.documentWidth + " > " + dimensions.viewportWidth + ")",
    );
    pass(viewport.name + ": layout fits the viewport without horizontal overflow");

    assert.deepEqual(pageErrors, [], viewport.name + ": page must not emit uncaught browser JavaScript errors");
    assert.deepEqual(ignoreRecordedAdSenseProviderErrors(consoleErrors, adSenseProviderFailures), [], viewport.name + ": Mandi page must not emit app or CSP console errors");
    pass(viewport.name + ": no uncaught browser JavaScript errors");

    await page.close();

    // Audit the homepage polish and theme toggle at the same viewport sizes.
    const homePage = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const homePageErrors = [];
    const homeConsoleErrors = [];
    let homeAdSenseProviderFailures = 0;
    homePage.on("pageerror", (error) => homePageErrors.push(error.message));
    homePage.on("response", (response) => {
      const url = new URL(response.url());
      if (url.hostname === "pagead2.googlesyndication.com" && response.status() >= 500) {
        homeAdSenseProviderFailures += 1;
      }
    });
    homePage.on("console", (message) => {
      if (message.type() === "error") homeConsoleErrors.push(message.text());
    });
    await homePage.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 45_000 });
    await homePage.waitForSelector("[data-theme-toggle]", { timeout: 15_000 });
    await homePage.waitForSelector("footer.site-footer", { timeout: 15_000 });

    const homeVisuals = await homePage.evaluate(() => {
      const hero = document.querySelector(".hero-copy");
      const board = document.querySelector(".page-home .board");
      const heading = document.querySelector(".page-home .board-head h2");
      const footer = document.querySelector("footer.site-footer");
      const placeholderAds = Array.from(document.querySelectorAll(".ad-unit")).filter((unit) =>
        unit.querySelector('.adsbygoogle[data-ad-slot^="placeholder-"]') &&
        getComputedStyle(unit).display !== "none"
      );
      return {
        heroBorderWidth: parseFloat(getComputedStyle(hero).borderTopWidth),
        boardBorderWidth: parseFloat(getComputedStyle(board).borderTopWidth),
        headingGap: parseFloat(getComputedStyle(heading).columnGap),
        footerBackground: getComputedStyle(footer).backgroundImage,
        boardBackground: getComputedStyle(board).backgroundImage,
        boardHeadingColor: getComputedStyle(heading).color,
        boardMetaColor: getComputedStyle(document.querySelector(".page-home #rateBoard .board-meta")).color,
        visiblePlaceholderAds: placeholderAds.length,
        horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
        theme: document.documentElement.dataset.theme,
      };
    });
    assert.equal(homeVisuals.heroBorderWidth, 0, viewport.name + ": hero copy must not retain a border");
    assert.equal(homeVisuals.boardBorderWidth, 0, viewport.name + ": latest mandi dashboard must not retain a border");
    assert.ok(homeVisuals.headingGap >= 12, viewport.name + ": dashboard icon and title must have breathing room");
    assert.ok(homeVisuals.footerBackground.includes("linear-gradient"), viewport.name + ": footer must use the branded gradient");
    assert.equal(homeVisuals.visiblePlaceholderAds, 0, viewport.name + ": unconfigured ad placeholders must stay hidden");
    assert.ok(homeVisuals.boardBackground.includes("linear-gradient"), viewport.name + ": latest mandi panel must retain its forest surface");
    assert.equal(homeVisuals.boardHeadingColor, "rgb(255, 255, 255)", viewport.name + ": latest mandi heading must use pure white");
    assert.equal(homeVisuals.boardMetaColor, "rgb(255, 255, 255)", viewport.name + ": latest mandi metadata must use pure white");
    assert.equal(homeVisuals.horizontalOverflow, false, viewport.name + ": homepage must fit the viewport");
    pass(viewport.name + ": homepage dashboard, footer and ad-placeholder styles");

    const initialTheme = homeVisuals.theme;
    await homePage.locator("[data-theme-toggle]").click();
    await homePage.waitForFunction((theme) =>
      document.documentElement.dataset.theme !== theme, initialTheme, { timeout: 5_000 });
    const switchedFooterBackground = await homePage.locator("footer.site-footer").evaluate((element) =>
      getComputedStyle(element).backgroundImage
    );
    assert.notEqual(
      switchedFooterBackground,
      homeVisuals.footerBackground,
      viewport.name + ": footer theme must update when the animated theme toggle is used",
    );
    pass(viewport.name + ": animated theme toggle switches the homepage footer theme");
    assert.deepEqual(homePageErrors, [], viewport.name + ": homepage must not emit uncaught browser JavaScript errors");
    assert.deepEqual(ignoreRecordedAdSenseProviderErrors(homeConsoleErrors, homeAdSenseProviderFailures), [], viewport.name + ": homepage must not emit app or CSP console errors");
    await homePage.close();

    // Verify animated entrances on both the guide hub and an individual article.
    const guideHubPage = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const guideHubErrors = [];
    let guideHubAdSenseProviderFailures = 0;
    guideHubPage.on("pageerror", (error) => guideHubErrors.push(error.message));
    guideHubPage.on("response", (response) => {
      const url = new URL(response.url());
      if (url.hostname === "pagead2.googlesyndication.com" && response.status() >= 500) {
        guideHubAdSenseProviderFailures += 1;
      }
    });
    guideHubPage.on("console", (message) => {
      if (message.type() === "error") guideHubErrors.push(message.text());
    });
    const guideHubResponse = await guideHubPage.goto(baseUrl + "/guides.html", {
      waitUntil: "domcontentloaded",
      timeout: 45_000,
    });
    assert.equal(guideHubResponse?.status(), 200, viewport.name + ": guide hub must return HTTP 200");
    const hubMotion = await guideHubPage.evaluate(() => ({
      intro: getComputedStyle(document.querySelector(".guide-hub .page-intro")).animationName,
      firstCard: getComputedStyle(document.querySelector(".guide-hub .guide-grid > .guide-card")).animationName,
    }));
    assert.equal(hubMotion.intro, "rg-guide-enter", viewport.name + ": guide hub intro must animate");
    assert.equal(hubMotion.firstCard, "rg-guide-enter", viewport.name + ": guide cards must animate");
    await guideHubPage.close();

    const guideArticlePage = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const guideArticleErrors = [];
    let guideArticleAdSenseProviderFailures = 0;
    guideArticlePage.on("pageerror", (error) => guideArticleErrors.push(error.message));
    guideArticlePage.on("response", (response) => {
      const url = new URL(response.url());
      if (url.hostname === "pagead2.googlesyndication.com" && response.status() >= 500) {
        guideArticleAdSenseProviderFailures += 1;
      }
    });
    guideArticlePage.on("console", (message) => {
      if (message.type() === "error") guideArticleErrors.push(message.text());
    });
    const guideArticleResponse = await guideArticlePage.goto(baseUrl + "/guide-reading-mandi-price-reports.html", {
      waitUntil: "domcontentloaded",
      timeout: 45_000,
    });
    assert.equal(guideArticleResponse?.status(), 200, viewport.name + ": guide article must return HTTP 200");
    const articleMotion = await guideArticlePage.evaluate(() => ({
      header: getComputedStyle(document.querySelector(".guide-article .guide-header")).animationName,
      section: getComputedStyle(document.querySelector(".guide-article .guide-section")).animationName,
    }));
    assert.equal(articleMotion.header, "rg-guide-enter", viewport.name + ": guide article header must animate");
    assert.equal(articleMotion.section, "rg-guide-enter", viewport.name + ": guide article sections must animate");
    assert.deepEqual(ignoreRecordedAdSenseProviderErrors(guideHubErrors, guideHubAdSenseProviderFailures), [], viewport.name + ": guide hub must not emit app or CSP console errors");
    assert.deepEqual(ignoreRecordedAdSenseProviderErrors(guideArticleErrors, guideArticleAdSenseProviderFailures), [], viewport.name + ": guide article must not emit app or CSP console errors");
    await guideArticlePage.close();

    // Verify the interactive UI field guide is shipped, animated and keyboard-operable.
    const uiFieldGuidePage = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const uiFieldGuideErrors = [];
    let uiFieldGuideAdSenseFailures = 0;
    uiFieldGuidePage.on("pageerror", (error) => uiFieldGuideErrors.push(error.message));
    uiFieldGuidePage.on("console", (message) => {
      if (message.type() === "error") uiFieldGuideErrors.push(message.text());
    });
    uiFieldGuidePage.on("response", (response) => {
      const url = new URL(response.url());
      if (url.hostname === "pagead2.googlesyndication.com" && response.status() >= 500) {
        uiFieldGuideAdSenseFailures += 1;
      }
    });
    const uiFieldGuideResponse = await uiFieldGuidePage.goto(baseUrl + "/ui-field-guide.html", {
      waitUntil: "domcontentloaded",
      timeout: 45_000,
    });
    assert.equal(uiFieldGuideResponse?.status(), 200, viewport.name + ": UI field guide must return HTTP 200");
    const fieldGuideMotion = await uiFieldGuidePage.locator(".ui-lab-intro").evaluate((element) => getComputedStyle(element).animationName);
    assert.equal(fieldGuideMotion, "ui-panel-in", viewport.name + ": UI field guide intro must animate");
    await uiFieldGuidePage.locator('[data-snapshot-tab="analytics"]').click();
    assert.equal(await uiFieldGuidePage.locator('[data-snapshot-panel="analytics"]').isVisible(), true, viewport.name + ": analytics snapshot tab must reveal its panel");
    await uiFieldGuidePage.locator('[data-snapshot-tab="overview"]').click();
    await uiFieldGuidePage.locator(".ui-menu-trigger").click();
    assert.equal(await uiFieldGuidePage.locator(".ui-menu-trigger").getAttribute("aria-expanded"), "true", viewport.name + ": menu demo must open");
    await uiFieldGuidePage.keyboard.press("Escape");
    assert.equal(await uiFieldGuidePage.locator(".ui-menu-trigger").getAttribute("aria-expanded"), "false", viewport.name + ": Escape must close menu demo");
    assert.equal(await uiFieldGuidePage.evaluate(() => document.activeElement?.classList.contains("ui-menu-trigger")), true, viewport.name + ": Escape must restore menu trigger focus");
    await uiFieldGuidePage.locator(".ui-switch").click();
    assert.equal(await uiFieldGuidePage.locator(".ui-switch").getAttribute("aria-checked"), "true", viewport.name + ": switch demo must update semantic state");
    await uiFieldGuidePage.locator(".ui-tap-button").click();
    assert.equal(await uiFieldGuidePage.locator(".ui-tap-count strong").textContent(), "1", viewport.name + ": button demo must count an activation");
    await uiFieldGuidePage.locator("#ui-arrival-range").press("ArrowRight");
    assert.notEqual(await uiFieldGuidePage.locator("#ui-arrival-output").textContent(), "50%", viewport.name + ": range demo must update its displayed value");
    await uiFieldGuidePage.locator(".ui-accordion-trigger").click();
    assert.equal(await uiFieldGuidePage.locator(".ui-accordion-trigger").getAttribute("aria-expanded"), "true", viewport.name + ": accordion must expand");
    await uiFieldGuidePage.locator(".ui-tooltip-trigger").click();
    assert.equal(await uiFieldGuidePage.locator("#ui-tooltip-copy").isVisible(), true, viewport.name + ": tooltip must open");
    await uiFieldGuidePage.keyboard.press("Escape");
    assert.equal(await uiFieldGuidePage.locator("#ui-tooltip-copy").isVisible(), false, viewport.name + ": Escape must close tooltip");
    await uiFieldGuidePage.locator("#ui-validate-market").click();
    assert.equal(await uiFieldGuidePage.locator("#ui-market-name").getAttribute("aria-invalid"), "true", viewport.name + ": invalid form value must be announced");
    await uiFieldGuidePage.locator("#ui-market-name").fill("Baijnath");
    await uiFieldGuidePage.locator("#ui-validate-market").click();
    assert.equal(await uiFieldGuidePage.locator("#ui-market-name").getAttribute("aria-invalid"), "false", viewport.name + ": valid form value must clear validation state");
    await uiFieldGuidePage.locator("#ui-crop-query").fill("ap");
    assert.equal(await uiFieldGuidePage.locator("#ui-crop-suggestions").isVisible(), true, viewport.name + ": autocomplete must reveal matching options");
    await uiFieldGuidePage.locator('#ui-crop-suggestions [data-crop="Apple"]').click();
    assert.equal(await uiFieldGuidePage.locator("#ui-crop-query").inputValue(), "Apple", viewport.name + ": autocomplete selection must populate the field");
    await uiFieldGuidePage.locator("#ui-loading-button").click();
    await uiFieldGuidePage.waitForFunction(() => document.querySelector("#ui-loading-button")?.disabled === false && document.querySelector("#ui-loading-feedback")?.dataset.done === "true", null, { timeout: 5_000 });
    await uiFieldGuidePage.locator("#ui-toast-button").click();
    assert.equal(await uiFieldGuidePage.locator("#ui-toast-message").isVisible(), true, viewport.name + ": toast must appear after the action");
    await uiFieldGuidePage.locator("#ui-toast-close").click();
    assert.equal(await uiFieldGuidePage.locator("#ui-toast-message").isVisible(), false, viewport.name + ": toast must support manual dismissal");
    await uiFieldGuidePage.locator("#ui-skeleton-button").click();
    await uiFieldGuidePage.waitForFunction(() => document.querySelector("#ui-skeleton-demo")?.getAttribute("aria-busy") === "false" && document.querySelector("#ui-skeleton-result")?.hidden === false, null, { timeout: 5_000 });
    await uiFieldGuidePage.locator("#ui-progress-next").click();
    assert.equal(await uiFieldGuidePage.locator("#ui-progress-track").getAttribute("aria-valuenow"), "2", viewport.name + ": progress text and semantic value must advance together");
    await uiFieldGuidePage.locator('[data-lang="hi"]').click();
    assert.equal(await uiFieldGuidePage.locator(".ui-lab-intro h1").textContent(), "छोटे इंटरैक्शन, अब साफ़ दिखाई देंगे।", viewport.name + ": UI field guide must translate to Hindi");
    await uiFieldGuidePage.locator('[data-lang="en"]').click();
    assert.deepEqual(ignoreRecordedAdSenseProviderErrors(uiFieldGuideErrors, uiFieldGuideAdSenseFailures), [], viewport.name + ": UI field guide must not emit app or CSP console errors");
    pass(viewport.name + ": UI field guide tabs, menu, switch, button, slider and bilingual UI work");
    await uiFieldGuidePage.close();

    if (viewport.name === "desktop") {
      const reducedMotionPage = await browser.newPage({
        viewport: { width: viewport.width, height: viewport.height },
        reducedMotion: "reduce",
      });
      const reducedResponse = await reducedMotionPage.goto(baseUrl + "/guides.html", {
        waitUntil: "domcontentloaded",
        timeout: 45_000,
      });
      assert.equal(reducedResponse?.status(), 200, "reduced-motion guide hub must return HTTP 200");
      const reducedAnimations = await reducedMotionPage.evaluate(() => [
        getComputedStyle(document.querySelector(".guide-hub .page-intro")).animationName,
        getComputedStyle(document.querySelector(".guide-hub .guide-card")).animationName,
      ]);
      assert.deepEqual(reducedAnimations, ["none", "none"], "guide animations must be disabled for reduced-motion users");
      await reducedMotionPage.close();
    }
  }

  // Verify every locally managed commodity photograph is publicly served by the preview.
  const imagePage = await browser.newPage();
  try {
    await imagePage.goto(baseUrl + "/mandi-prices.html", { waitUntil: "domcontentloaded" });
    const imageAudit = await imagePage.evaluate(async () => {
      const manifestResponse = await fetch("/commodity-image-manifest.json", { cache: "no-store" });
      if (!manifestResponse.ok) {
        return { manifestStatus: manifestResponse.status, total: 0, checked: 0, failures: ["manifest HTTP " + manifestResponse.status] };
      }
      const manifest = await manifestResponse.json();
      const entries = (manifest.commodities || []).filter((item) => item.status === "available" && item.image);
      const failures = [];
      let checked = 0;
      for (let offset = 0; offset < entries.length; offset += 12) {
        const batch = entries.slice(offset, offset + 12);
        const results = await Promise.all(batch.map(async (item) => {
          const base = String(manifest.imageBase || "/Images").replace(/\/+$/, "");
          const relative = String(item.image).replace(/^\/+/, "");
          const url = relative.startsWith("Images/") ? "/" + relative : base + "/" + relative;
          try {
            const response = await fetch(url, { method: "HEAD", cache: "no-store" });
            const type = response.headers.get("content-type") || "";
            return { id: item.id, ok: response.ok && type.includes("image/"), status: response.status, type };
          } catch (error) {
            return { id: item.id, ok: false, status: 0, type: String(error) };
          }
        }));
        checked += results.length;
        failures.push(...results.filter((result) => !result.ok));
      }
      return { manifestStatus: manifestResponse.status, total: entries.length, checked, failures };
    });
    assert.equal(imageAudit.manifestStatus, 200, "commodity image manifest must be public");
    assert.ok(imageAudit.total >= 147, "the commodity image manifest must retain the known baseline of at least 147 available photographs");
    assert.equal(imageAudit.checked, imageAudit.total, "every available commodity image listed in the manifest must be checked");
    assert.deepEqual(imageAudit.failures, [], "all commodity image URLs must return successful image responses");
    pass(`all ${imageAudit.checked} deployed commodity photo URLs return HTTP 200 image content`);
  } finally {
    await imagePage.close();
  }

  console.log("\nProduction browser smoke checks: " + passed + " passed, 0 failed");
} finally {
  await browser.close();
}
