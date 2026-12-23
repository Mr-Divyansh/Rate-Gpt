/**
 * Playwright real-browser smoke check verifying Mandi price card text visibility,
 * image/text non-overlap geometry, light/dark themes, Hindi names, missing fields,
 * and long name wrapping across 1440px, 1280px, 768px, 390px, and 360px viewports.
 *
 * Uses deterministic mocked API routes so CI never depends on live OGD uptime.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const baseUrl = (process.env.RATE_GPT_BASE_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
const screenshotDir = process.env.MANDI_CARD_SCREENSHOT_DIR || "/tmp/mandi-card-shots";
mkdirSync(screenshotDir, { recursive: true });

const viewports = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-360", width: 360, height: 800 },
];

const sampleRecords = [
  {
    id: "fixture-apple",
    state: "Himachal Pradesh",
    district: "Kangra",
    market: "SMY Baijnath",
    commodity: "Apple",
    variety: "Royal Delicious",
    grade: "FAQ",
    arrival_date: "2026-12-23",
    min_price: 4200,
    max_price: 6800,
    modal_price: 5500,
    source_unit: "Rs./Quintal",
    display_unit: "Rs./Quintal",
  },
  {
    id: "fixture-long-hindi",
    state: "Himachal Pradesh",
    district: "Kangra",
    market: "SMY Baijnath",
    commodity: "Bhindi(Ladies Finger) Extra Long Variety Name For Wrapping Check",
    variety: "Desi Local Hybrid",
    grade: "Large",
    arrival_date: "2026-12-23",
    min_price: 2100,
    max_price: 3400,
    modal_price: 2800,
    source_unit: "Rs./Quintal",
    display_unit: "Rs./Quintal",
  },
  {
    id: "fixture-missing-optional",
    state: "Himachal Pradesh",
    district: "Kangra",
    market: "SMY Baijnath",
    commodity: "Cabbage",
    variety: null,
    grade: null,
    arrival_date: "2026-12-23",
    min_price: 800,
    max_price: 1500,
    modal_price: null,
    source_unit: "Unit not provided by source",
    display_unit: "",
  },
];

function rectsOverlap(a, b) {
  return !(
    a.right <= b.left + 1 ||
    a.left >= b.right - 1 ||
    a.bottom <= b.top + 1 ||
    a.top >= b.bottom - 1
  );
}

const browser = await chromium.launch({ headless: true });
let passed = 0;
const pass = (label) => {
  passed += 1;
  console.log("PASS " + label);
};

try {
  for (const theme of ["light", "dark"]) {
    for (const viewport of viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      });
      await context.addInitScript((selectedTheme) => {
        try {
          localStorage.setItem("rategpt-optional-analytics-consent-v1", "denied");
          localStorage.setItem("rategpt-theme", selectedTheme);
        } catch {
          // Storage may be restricted in isolated environments.
        }
      }, theme);

      const page = await context.newPage();

      await page.route("**/api/v1/meta/filters**", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              states: ["Himachal Pradesh"],
              districts: ["Kangra"],
              markets: ["SMY Baijnath"],
              commodities: ["Apple", "Cabbage"],
              coverage: {
                status: "catalogue",
                pagesScanned: 1,
                recordsScanned: 1,
                maxOffset: 0,
                total: 1,
                message: "CI fixture directory",
              },
            },
            meta: { source: "CI fixture" },
          }),
        });
      });

      await page.route("**/api/v1/prices?**", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: sampleRecords,
            meta: {
              limit: 10,
              offset: 0,
              nextOffset: sampleRecords.length,
              total: sampleRecords.length,
              hasNext: false,
              upstreamHasNext: false,
              truncated: false,
              source: "CI fixture",
              sourceId: "ogd-agmarknet-current-daily",
              fetchedAt: "2026-12-23T06:00:00.000Z",
              upstreamUpdatedAt: null,
            },
          }),
        });
      });

      await page.route("**/api/v1/sync-status", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            success: true,
            data: {
              mode: "live-only",
              storageConfigured: false,
              storageAvailable: false,
              schedulerEnabled: false,
              latestSync: null,
            },
          }),
        });
      });

      const url = `${baseUrl}/mandi-prices.html?state=Himachal+Pradesh&district=Kangra&market=SMY+Baijnath`;
      const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      assert.equal(res?.status(), 200, `${theme}/${viewport.name}: page must return 200`);
      await page.evaluate((t) => {
        document.documentElement.setAttribute("data-theme", t);
      }, theme);

      await page.waitForSelector(".price-card .crop-name strong", { timeout: 15_000 });
      await page.waitForTimeout(300);

      const analysis = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
        const cards = [...document.querySelectorAll("#mobilePriceList .price-card")].map((card) => {
          const art = card.querySelector(".crop-art");
          const top = card.querySelector(".price-card-top");
          const name = card.querySelector(".crop-name strong");
          const details = card.querySelector(".crop-name small");
          const modal = card.querySelector(".modal-price strong");
          const range = card.querySelector(".range");
          const rangeLabels = card.querySelector(".range-labels");
          const meta = card.querySelector(".price-card-meta");
          const box = (el) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
              left: r.left,
              right: r.right,
              top: r.top,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
              visibility: cs.visibility,
              opacity: Number(cs.opacity),
              display: cs.display,
              text: (el.textContent || "").trim(),
            };
          };
          return {
            art: box(art),
            top: box(top),
            name: box(name),
            details: box(details),
            modal: box(modal),
            range: box(range),
            rangeLabels: box(rangeLabels),
            meta: box(meta),
          };
        });
        return { overflow, cards };
      });

      assert.equal(analysis.overflow, false, `${theme}/${viewport.name}: horizontal overflow detected`);
      assert.equal(analysis.cards.length, sampleRecords.length, `${theme}/${viewport.name}: all fixture cards rendered`);

      for (const [idx, c] of analysis.cards.entries()) {
        for (const [key, item] of Object.entries(c)) {
          assert.ok(item, `${theme}/${viewport.name} card #${idx}: missing ${key}`);
          assert.notEqual(item.display, "none", `${theme}/${viewport.name} card #${idx}: ${key} is display:none`);
          assert.notEqual(item.visibility, "hidden", `${theme}/${viewport.name} card #${idx}: ${key} is hidden`);
          assert.ok(item.opacity > 0, `${theme}/${viewport.name} card #${idx}: ${key} has opacity 0`);
          assert.ok(item.width > 0 && item.height > 0, `${theme}/${viewport.name} card #${idx}: ${key} has zero box`);
        }
        assert.ok(c.name.text.length > 0, `${theme}/${viewport.name} card #${idx}: empty commodity name`);
        assert.ok(c.modal.text.length > 0, `${theme}/${viewport.name} card #${idx}: empty modal price`);
        assert.ok(c.rangeLabels.text.length > 0, `${theme}/${viewport.name} card #${idx}: empty min/modal/max labels`);
        assert.ok(c.meta.text.length > 0, `${theme}/${viewport.name} card #${idx}: empty date/delta metadata`);
        assert.equal(rectsOverlap(c.art, c.top), false, `${theme}/${viewport.name} card #${idx}: image overlaps name/modal row`);
        assert.equal(rectsOverlap(c.art, c.range), false, `${theme}/${viewport.name} card #${idx}: image overlaps range row`);
        assert.equal(rectsOverlap(c.art, c.meta), false, `${theme}/${viewport.name} card #${idx}: image overlaps date/delta row`);
      }

      assert.ok(analysis.cards[0].details.text.includes("सेब"), `${theme}/${viewport.name}: Hindi name rendered for Apple`);
      assert.ok(analysis.cards[0].details.text.includes("Royal Delicious"), `${theme}/${viewport.name}: variety rendered`);
      assert.ok(analysis.cards[0].details.text.includes("FAQ"), `${theme}/${viewport.name}: grade rendered`);
      assert.ok(analysis.cards[1].details.text.includes("भिंडी"), `${theme}/${viewport.name}: Hindi name rendered for long crop`);
      assert.ok(
        analysis.cards[2].details.text.includes("Unit not provided by source"),
        `${theme}/${viewport.name}: honest unit fallback rendered when missing`,
      );
      assert.equal(analysis.cards[2].modal.text, "—", `${theme}/${viewport.name}: missing modal price stays —`);

      await page.screenshot({
        path: path.join(screenshotDir, `mandi-cards-${theme}-${viewport.name}.png`),
        fullPage: false,
      });
      pass(`${theme}/${viewport.name}: all 3 commodity cards visible with zero image/text overlap`);
      await context.close();
    }
  }
  console.log(`\nMandi card visibility browser checks: ${passed} passed, 0 failed`);
} finally {
  await browser.close();
}
