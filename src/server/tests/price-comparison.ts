import assert from "node:assert/strict";
import {
  summarizeLoadedRecords,
  summarizeModalComparison,
} from "../../../script/price-comparison.js";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS ${name}`);
}

check("empty input produces zero counts without fabricated insights", () => {
  const summary = summarizeLoadedRecords([]);
  assert.equal(summary.observationCount, 0);
  assert.equal(summary.marketCount, 0);
  assert.equal(summary.commodityCount, 0);
  assert.equal(summary.unitComparisonSkipped, false);
  assert.equal(summary.comparisons.length, 0);
  assert.equal(summary.topSpreads.length, 0);
  assert.deepEqual(summary.incompatibleUnitCommodities, []);
});

check("records without units skip ranking and spreads honestly", () => {
  const summary = summarizeLoadedRecords([
    {
      state: "Punjab",
      district: "Ludhiana",
      market: "Ludhiana",
      commodity: "Wheat",
      arrival_date: "2026-12-22",
      min_price: 2200,
      max_price: 2500,
      modal_price: 2400,
      source_unit: "Not provided by source",
    },
    {
      state: "Punjab",
      district: "Khanna",
      market: "Khanna",
      commodity: "Wheat",
      arrival_date: "2026-12-22",
      min_price: 2300,
      max_price: 2600,
      modal_price: 2450,
      source_unit: "Not provided by source",
    },
  ]);
  assert.equal(summary.observationCount, 2);
  assert.equal(summary.missingUnitCount, 2);
  assert.equal(summary.unitComparisonSkipped, true);
  assert.equal(summary.comparisons.length, 0);
  assert.equal(summary.topSpreads.length, 0);
});

check("mixed units refuse cross-market comparison", () => {
  const summary = summarizeLoadedRecords([
    {
      state: "Maharashtra",
      district: "Nashik",
      market: "Lasalgaon",
      commodity: "Onion",
      arrival_date: "2026-12-22",
      min_price: 1500,
      max_price: 2100,
      modal_price: 1800,
      source_unit: "Rs./Quintal",
    },
    {
      state: "Maharashtra",
      district: "Pune",
      market: "Pune",
      commodity: "Onion",
      arrival_date: "2026-12-22",
      min_price: 18,
      max_price: 24,
      modal_price: 21,
      source_unit: "Rs./Kg",
    },
  ]);
  assert.equal(summary.comparisons.length, 0);
  assert.deepEqual(summary.incompatibleUnitCommodities, ["Onion"]);
});

check("comparable same-unit records flag mixed dates, mixed varieties, and price spread", () => {
  const result = summarizeModalComparison([
    {
      state: "Uttar Pradesh",
      district: "Agra",
      market: "Agra",
      commodity: "Potato",
      variety: "Desi",
      grade: "FAQ",
      arrival_date: "2026-12-20",
      min_price: 1000,
      max_price: 1400,
      modal_price: 1200,
      source_unit: "Rs./Quintal",
    },
    {
      state: "Uttar Pradesh",
      district: "Kanpur",
      market: "Kanpur",
      commodity: "Potato",
      variety: "Red",
      grade: "Medium",
      arrival_date: "2026-12-22",
      min_price: 1100,
      max_price: 1600,
      modal_price: 1450,
      source_unit: "Rs./Quintal",
    },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].comparable, true);
  assert.equal(result[0].mixedDates, true);
  assert.deepEqual(result[0].distinctDates, ["2026-12-20", "2026-12-22"]);
  assert.equal(result[0].mixedVariety, true);
  assert.equal(result[0].priceSpread, 250);
  assert.equal(result[0].highest[0].market, "Kanpur");
  assert.equal(result[0].lowest[0].market, "Agra");
});

check("ties return all tied markets instead of picking arbitrarily", () => {
  const result = summarizeModalComparison([
    {
      state: "Gujarat",
      district: "Rajkot",
      market: "Rajkot",
      commodity: "Cotton",
      arrival_date: "2026-12-22",
      modal_price: 7100,
      source_unit: "Rs./Quintal",
    },
    {
      state: "Gujarat",
      district: "Amreli",
      market: "Amreli",
      commodity: "Cotton",
      arrival_date: "2026-12-22",
      modal_price: 7100,
      source_unit: "Rs./Quintal",
    },
  ]);
  assert.equal(result[0].reason, "tie");
  assert.equal(result[0].highest.length, 2);
});

console.log(`Price comparison tests: ${passed} passed, 0 failed`);
