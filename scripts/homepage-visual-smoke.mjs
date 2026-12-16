import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = (process.env.RATE_GPT_BASE_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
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
    const page = await browser.newPage({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const pageErrors = [];
    const consoleErrors = [];
    const externalServerFailures = [];
    let adSenseProviderFailures = 0;
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (response.status() >= 500) {
        externalServerFailures.push({ url: response.url(), status: response.status() });
      }
      if (url.hostname === "pagead2.googlesyndication.com" && response.status() >= 500) {
        adSenseProviderFailures += 1;
      }
    });

    const base = new URL(baseUrl);
    const isLocalVisualSmoke = ["localhost", "127.0.0.1"].includes(base.hostname);
    let localPriceFixtureServed = false;
    if (isLocalVisualSmoke) {
      // The CI preview server deliberately has no DATA_GOV_API_KEY. Keep this
      // visual-only test deterministic without weakening production API checks.
      // An empty success envelope exercises the honest no-records UI and avoids
      // logging a predictable upstream 503 as a browser console error.
      await page.route((url) =>
        url.origin === base.origin &&
        url.pathname === "/api/v1/prices" &&
        url.searchParams.get("limit") === "40" &&
        url.searchParams.get("sort") === "date_desc",
      async (route) => {
        localPriceFixtureServed = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: [],
            meta: {
              count: 0,
              limit: 40,
              offset: 0,
              total: 0,
              nextOffset: 40,
              hasNext: false,
              upstreamUpdatedAt: null,
            },
            message: "No live records in the local visual-test fixture.",
          }),
        });
      });
    }

    const response = await page.goto(baseUrl + "/", {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    assert.equal(response?.status(), 200, viewport.name + ": homepage must return HTTP 200");
    if (isLocalVisualSmoke) {
      await page.waitForFunction(
        () => document.querySelector("#rateBoard")?.getAttribute("aria-busy") === "false",
        null,
        { timeout: 10_000 },
      );
      assert.equal(localPriceFixtureServed, true, viewport.name + ": local homepage price fixture must be served");
    }
    await page.waitForSelector("[data-theme-toggle]", { timeout: 15_000 });
    await page.waitForSelector("footer.site-footer", { timeout: 15_000 });
    const quickTourButton = page.locator("#startQuickTour");
    await quickTourButton.waitFor({ state: "visible", timeout: 5_000 });
    assert.equal(
      await page.locator(".onboarding-dialog[open]").count(),
      0,
      viewport.name + ": first-visit onboarding must not open a blocking dialog automatically",
    );
    await quickTourButton.click();
    await page.locator(".onboarding-dialog[open]").waitFor({ state: "visible", timeout: 5_000 });
    await page.locator(".onboarding-skip").click();
    await page.locator(".onboarding-dialog").waitFor({ state: "detached", timeout: 5_000 });
    pass(viewport.name + ": hero quick-tour action opens the optional introduction and can be skipped");

    const visual = await page.evaluate(() => {
      const hero = document.querySelector(".hero-copy");
      const board = document.querySelector(".page-home .board");
      const heading = document.querySelector(".page-home .board-head h2");
      const footer = document.querySelector("footer.site-footer");
      const placeholders = Array.from(document.querySelectorAll(".ad-unit")).filter((unit) =>
        unit.querySelector('.adsbygoogle[data-ad-slot^="placeholder-"]') &&
        getComputedStyle(unit).display !== "none"
      );
      return {
        heroBorder: parseFloat(getComputedStyle(hero).borderTopWidth),
        boardBorder: parseFloat(getComputedStyle(board).borderTopWidth),
        headingGap: parseFloat(getComputedStyle(heading).columnGap),
        footerBackground: getComputedStyle(footer).backgroundImage,
        visiblePlaceholderAds: placeholders.length,
        documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        viewportWidth: document.documentElement.clientWidth,
        theme: document.documentElement.dataset.theme,
      };
    });

    assert.equal(visual.heroBorder, 0, viewport.name + ": hero copy must have no residual border");
    assert.equal(visual.boardBorder, 0, viewport.name + ": dashboard must have no visible outer border");
    assert.ok(visual.headingGap >= 12, viewport.name + ": dashboard icon and title must have clear spacing");
    assert.ok(visual.footerBackground.includes("linear-gradient"), viewport.name + ": footer must use the branded gradient");
    assert.equal(visual.visiblePlaceholderAds, 0, viewport.name + ": unconfigured AdSense placeholders must be hidden");
    assert.ok(
      visual.documentWidth <= visual.viewportWidth + 2,
      viewport.name + ": homepage must not overflow horizontally",
    );
    pass(viewport.name + ": homepage borders, heading spacing, footer, ads and responsive width");

    const initialTheme = visual.theme;
    await page.locator("[data-theme-toggle]").click();
    await page.waitForFunction(
      (theme) => document.documentElement.dataset.theme !== theme,
      initialTheme,
      { timeout: 5_000 },
    );
    const switchedFooter = await page.locator("footer.site-footer").evaluate((element) =>
      getComputedStyle(element).backgroundImage
    );
    assert.notEqual(
      switchedFooter,
      visual.footerBackground,
      viewport.name + ": footer surface must update with the animated theme toggle",
    );
    pass(viewport.name + ": theme toggle updates the footer surface");
    assert.deepEqual(pageErrors, [], viewport.name + ": homepage must not emit uncaught JavaScript errors");
    const appConsoleErrors = ignoreRecordedAdSenseProviderErrors(consoleErrors, adSenseProviderFailures);
    assert.deepEqual(
      appConsoleErrors,
      [],
      viewport.name + ": homepage must not emit app or CSP console errors; 5xx response URLs=" + JSON.stringify(externalServerFailures),
    );
    if (adSenseProviderFailures > 0) {
      console.log("INFO " + viewport.name + ": ignored " + adSenseProviderFailures + " recorded Google AdSense provider 5xx response(s); first-party and CSP errors remain fatal");
    }
    await page.close();
  }

  console.log("\nHomepage visual smoke checks: " + passed + " passed, 0 failed");
} finally {
  await browser.close();
}
