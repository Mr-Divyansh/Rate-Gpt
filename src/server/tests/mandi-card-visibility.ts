/**
 * Regression tests guarding Mandi price card text visibility, required fields,
 * Hindi/English names, unit fallback, wrapping, and non-overlapping CSS grid rows.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { cropNames, formatDate, formatPrice } from "../../../script/rate-ui.js";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

async function main() {
  const [pricesCss, mobileCss, themeCss, pricesJs] = await Promise.all([
    readFile("style/mandi-prices.css", "utf8"),
    readFile("style/mandi-mobile.css", "utf8"),
    readFile("style/theme.css", "utf8"),
    readFile("script/mandi-prices.js", "utf8"),
  ]);

  check("price-card never uses a fixed 112px first grid row that clips crop art over card text", () => {
    assert.equal(
      /\.page-prices\s+\.price-card\s*\{[^}]*grid-template-rows:\s*112px/s.test(pricesCss),
      false,
      "Found fixed 112px grid-template-rows on .page-prices .price-card",
    );
    assert.ok(
      /\.page-prices\s+\.price-card\s*\{[^}]*grid-template-rows:\s*auto\s+minmax\(54px,\s*auto\)\s+auto\s+auto/s.test(pricesCss),
      "Expected auto first grid row on .page-prices .price-card",
    );
  });

  check("crop-art image sits below card text layers and clips cleanly within its own frame", () => {
    assert.ok(
      /\.page-prices\s+\.price-card\s+\.crop-art\s*\{[^}]*overflow:\s*hidden;[^}]*z-index:\s*0;/s.test(pricesCss),
      "Expected .crop-art to have overflow: hidden and z-index: 0",
    );
    assert.ok(
      /\.page-prices\s+\.price-card-top,\s*\.page-prices\s+\.price-card\s+\.range,\s*\.page-prices\s+\.price-card-meta\s*\{[^}]*position:\s*relative;[^}]*z-index:\s*1;[^}]*opacity:\s*1;[^}]*visibility:\s*visible;/s.test(pricesCss),
      "Expected card text regions to stay stacked above images and visible",
    );
  });

  check("long commodity names and metadata wrap safely without 24ch truncation", () => {
    assert.equal(
      /\.page-prices\s+\.price-card\s+\.crop-name\s+small\s*\{[^}]*max-width:\s*24ch/s.test(pricesCss),
      false,
      "Found narrow 24ch max-width cap on .crop-name small",
    );
    assert.ok(
      /\.page-prices\s+\.price-card\s+\.crop-name\s+strong,\s*\.page-prices\s+\.price-card\s+\.crop-name\s+small\s*\{[^}]*max-width:\s*100%;[^}]*overflow-wrap:\s*anywhere;/s.test(pricesCss),
      "Expected full-width wrapping on card names and metadata",
    );
  });

  check("mobile card rules keep compact image box and readable text wrapping", () => {
    assert.ok(mobileCss.includes(".page-prices .price-card .crop-name strong"));
    assert.ok(mobileCss.includes("overflow-wrap: anywhere;"));
    assert.ok(mobileCss.includes("grid-template-rows: auto auto auto;"));
  });

  check("dark mode preserves high-contrast card text colors", () => {
    assert.ok(themeCss.includes('html[data-theme="dark"] .page-prices .price-card'));
    assert.ok(pricesCss.includes('html[data-theme="dark"] .page-prices .price-card .crop-name small'));
  });

  check("card renderer outputs image, crop name, Hindi/variety/grade/unit, modal, range, date, and delta", () => {
    assert.ok(pricesJs.includes("card.append(commodityArtwork(record), top, createRange(record, ctx.axis(record)), meta)"));
    assert.ok(pricesJs.includes('t("results.unitUnavailable")'));
    assert.ok(pricesJs.includes("formatDate(record.arrival_date)"));
    assert.ok(pricesJs.includes("createDelta(record.modal_price, ctx.previous(record)?.modal_price)"));
    assert.ok(pricesJs.includes("cropBlock(record, showLocation), modalBlock(record)"));
  });

  check("cropNames returns English and Hindi names when available and tolerates unknown commodities", () => {
    const apple = cropNames("Apple");
    assert.equal(apple.primary, "Apple");
    assert.equal(apple.secondary, "सेब");

    const bhindi = cropNames("Bhindi(Ladies Finger)");
    assert.equal(bhindi.primary, "Bhindi(Ladies Finger)");
    assert.equal(bhindi.secondary, "भिंडी");

    const unknown = cropNames("Exotic Custom Crop");
    assert.equal(unknown.primary, "Exotic Custom Crop");
    assert.equal(unknown.secondary, null);

    const missing = cropNames("");
    assert.equal(missing.primary, "—");
  });

  check("price and date formatters tolerate missing optional fields without breaking cards", () => {
    assert.equal(formatPrice(null), "—");
    assert.equal(formatPrice(undefined), "—");
    assert.equal(formatPrice(4250), "₹4,250");
    assert.equal(formatDate(""), "—");
    assert.equal(formatDate("2026-02-30"), "—");
    assert.ok(formatDate("2026-12-23").includes("2026"));
  });

  console.log(`\nMandi card visibility tests: ${passed} passed, 0 failed`);
}

main().catch((error) => {
  console.error("Card visibility test failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
