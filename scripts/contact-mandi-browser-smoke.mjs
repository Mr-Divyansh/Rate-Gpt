import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = (process.env.RATE_GPT_BASE_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
const viewports = [
  { name: "small mobile", width: 320, height: 800 },
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
];

const browser = await chromium.launch({ headless: true });
let passed = 0;
const pass = (label) => {
  passed += 1;
  console.log("PASS " + label);
};
const hasGreenActivePill = (style) =>
  style.backgroundColor === "rgb(23, 107, 73)" ||
  (style.backgroundImage.includes("linear-gradient") &&
    style.backgroundImage.includes("rgb(23, 107, 73)") &&
    style.backgroundImage.includes("rgb(33, 130, 85)"));

async function assertNoHorizontalOverflow(page, label) {
  const size = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
    offenders: [...document.querySelectorAll("body *")]
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName.toLowerCase(),
          id: element.id,
          className: typeof element.className === "string" ? element.className : "",
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width),
          visibility: getComputedStyle(element).visibility,
        };
      })
      .filter((element) => element.visibility !== "hidden" && element.width > 0 &&
        (element.left < -2 || element.right > document.documentElement.clientWidth + 2))
      .slice(0, 10),
  }));
  assert.ok(size.document <= size.viewport + 2,
    label + ": horizontal overflow found: " + JSON.stringify(size.offenders));
}

try {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    });
    // Keep the optional analytics prompt out of interaction tests by explicitly
    // choosing the privacy-preserving "reject" option for this isolated test context.
    await context.addInitScript(() => {
      try {
        localStorage.setItem("rategpt-optional-analytics-consent-v1", "denied");
      } catch {
        // The app still needs to remain testable when browser storage is unavailable.
      }
    });
    const page = await context.newPage();
    const pageErrors = [];
    await page.addInitScript(() => {
      const record = (details) => {
        window.__rateGptBrowserErrorDetails = window.__rateGptBrowserErrorDetails || [];
        window.__rateGptBrowserErrorDetails.push(details);
      };
      window.addEventListener("error", (event) => {
        record({
          type: "error",
          message: event.message || "",
          filename: event.filename || "",
          line: event.lineno || 0,
          column: event.colno || 0,
          stack: event.error && event.error.stack ? event.error.stack : "",
        });
      }, true);
      window.addEventListener("unhandledrejection", (event) => {
        const reason = event.reason;
        record({
          type: "unhandledrejection",
          message: reason && reason.message ? reason.message : String(reason),
          stack: reason && reason.stack ? reason.stack : "",
        });
      }, true);
    });
    page.on("pageerror", (error) => pageErrors.push({
      message: error.message,
      stack: error.stack || "",
      page: page.url(),
    }));

    const homeResponse = await page.goto(baseUrl + "/", {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    assert.equal(homeResponse?.status(), 200, viewport.name + ": homepage must load");

    // Every top-level page must mark exactly one active tab, including production clean URLs.
    const activeNavCases = [
      { path: "/", href: "index.html" },
      { path: "/mandi-prices", href: "mandi-prices.html" },
      { path: "/weather", href: "weather.html" },
      { path: "/guides", href: "guides.html" },
      { path: "/about", href: "about.html" },
      { path: "/contact", href: "contact.html" },
    ];
    for (const navCase of activeNavCases) {
      const response = await page.goto(baseUrl + navCase.path, {
        waitUntil: "domcontentloaded",
        timeout: 30_000,
      });
      assert.equal(response?.status(), 200, viewport.name + ": " + navCase.path + " must load");
      const currentLinks = page.locator('header.site-header .site-nav a[aria-current="page"]');
      await currentLinks.waitFor({ state: "attached", timeout: 15_000 });
      assert.equal(await currentLinks.count(), 1,
        viewport.name + ": " + navCase.path + " must have exactly one active navigation link");
      assert.ok((await currentLinks.getAttribute("href"))?.endsWith(navCase.href),
        viewport.name + ": " + navCase.path + " should activate " + navCase.href);
      // On mobile the navigation is a closed drawer until the menu is opened.
      // Check the active-tab styling in its visible state, not while it is off-canvas.
      const menuToggleForActiveTab = page.locator("header.site-header .menu-toggle");
      if (await menuToggleForActiveTab.isVisible()) {
        await menuToggleForActiveTab.click();
        await page.waitForFunction(() =>
          document.querySelector("header.site-header .site-nav")?.classList.contains("is-open") === true,
          undefined,
          { timeout: 5_000 },
        );
      }
      await page.waitForFunction(() => {
        const activeLink = document.querySelector('header.site-header .site-nav a[aria-current="page"]');
        if (!activeLink) return false;
        const styles = getComputedStyle(activeLink);
        return styles.color === "rgb(255, 255, 255)" &&
          (styles.backgroundColor === "rgb(23, 107, 73)" ||
            (styles.backgroundImage.includes("linear-gradient") &&
              styles.backgroundImage.includes("rgb(23, 107, 73)") &&
              styles.backgroundImage.includes("rgb(33, 130, 85)")));
      }, undefined, { timeout: 10_000 });
      const activeColors = await currentLinks.evaluate((link) => {
        const style = getComputedStyle(link);
        return {
          backgroundColor: style.backgroundColor,
          backgroundImage: style.backgroundImage,
          color: style.color,
        };
      });
      assert.ok(hasGreenActivePill(activeColors),
        viewport.name + ": " + navCase.path + " active tab should use the green pill");
      assert.equal(activeColors.color, "rgb(255, 255, 255)",
        viewport.name + ": " + navCase.path + " active tab text should be white");
    }
    pass(viewport.name + ": all six clean page URLs show one green active tab with white text");

    await page.goto(baseUrl + "/", { waitUntil: "domcontentloaded", timeout: 30_000 });
    const contactNavLink = page.locator("header.site-header .site-nav a[href='contact.html']");
    await contactNavLink.waitFor({ state: "attached", timeout: 15_000 });
    const menuToggle = page.locator("header.site-header .menu-toggle");
    if (await menuToggle.isVisible()) {
      await menuToggle.click();
      assert.equal(await menuToggle.getAttribute("aria-expanded"), "true",
        viewport.name + ": menu should open before selecting Contact");
    }
    await contactNavLink.waitFor({ state: "visible", timeout: 5_000 });
    await contactNavLink.click();
    await page.waitForURL((url) => url.pathname.endsWith("/contact.html"), { timeout: 15_000 });
    await page.waitForSelector("#contactForm", { timeout: 10_000 });
    assert.equal(
      await contactNavLink.getAttribute("aria-current"),
      "page",
      viewport.name + ": Contact navigation should mark the current page",
    );
    await assertNoHorizontalOverflow(page, viewport.name + " Contact");
    pass(viewport.name + ": navigation opens Contact and the layout fits the viewport");

    let formRequests = 0;
    await page.route("https://api.web3forms.com/submit", async (route) => {
      formRequests += 1;
      const body = route.request().postData() || "";
      assert.ok(body.includes("ci-public-test-key"), "Contact request must include the build-time public form key");
      assert.ok(body.includes("Browser regression test"), "Contact request must include the submitted message");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "Submitted" }),
      });
    });

    await page.locator("#contactName").fill("Rate-GPT browser test");
    await page.locator("#contactEmail").fill("browser-test@example.com");
    await page.locator("#contactMessage").fill("Browser regression test");
    await page.locator("#contactConsent").check();
    await page.locator("#contactSubmit").click();
    await page.waitForFunction(
      () => document.querySelector("#formStatus")?.textContent?.includes("Your message has been sent") === true,
      undefined,
      { timeout: 10_000 },
    );
    assert.equal(formRequests, 1, viewport.name + ": Contact form should submit exactly once");
    assert.equal(await page.locator("#contactMessage").inputValue(), "",
      viewport.name + ": successful submission should clear the form");
    pass(viewport.name + ": Contact submit button completes the browser-side form flow");

    await page.locator('[data-lang="hi"]').click();
    await page.waitForFunction(() => document.documentElement.lang === "hi");
    assert.equal((await page.locator("#contactSubmit").innerText()).trim(), "संदेश भेजें",
      viewport.name + ": Contact action remains available in Hindi");
    pass(viewport.name + ": Contact action switches language correctly");

    const mandiResponse = await page.goto(baseUrl + "/mandi-prices.html", {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });
    assert.equal(mandiResponse?.status(), 200, viewport.name + ": mandi page must load");
    await page.waitForSelector("#stateSelect", { timeout: 15_000 });
    assert.equal(await page.locator("#locateMandi, #locateResult").count(), 0,
      viewport.name + ": removed mandi location control must not return");
    assert.ok(await page.locator("#stateSelect").isVisible(), viewport.name + ": state selector must be visible");
    assert.ok(await page.locator("#districtSelect").isVisible(), viewport.name + ": district selector must be visible");
    await assertNoHorizontalOverflow(page, viewport.name + " Mandi");
    pass(viewport.name + ": Mandi selectors fit the viewport without location controls");

    const browserErrorDetails = await page.evaluate(() => window.__rateGptBrowserErrorDetails || []);
    assert.deepEqual(
      pageErrors,
      [],
      viewport.name + ": no uncaught browser errors; source details=" + JSON.stringify(browserErrorDetails),
    );
    await context.close();
  }

  console.log("\nContact + mandi browser checks: " + passed + " passed, 0 failed");
} finally {
  await browser.close();
}
