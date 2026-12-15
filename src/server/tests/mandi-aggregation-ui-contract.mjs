import { normalizeAggregatedPricePayload } from "../../../script/api.js";

function assert(condition, message) {
  if (!condition) throw new Error("FAIL " + message);
  console.log("PASS " + message);
}

function makeGroup(overrides = {}) {
  return {
    aggregateId: "daily|2026-12-11|market-1|brinjal",
    priceBasis: "daily-market-report",
    eventDate: "2026-12-11",
    location: { state: "Himachal Pradesh", district: "Kangra", market: "SMY Baijnath" },
    crop: { commodity: "Brinjal", variety: "Local", grade: null },
    selectedObservation: {
      sourceId: "ogd-agmarknet-current-daily",
      sourceName: "OGD current daily mandi prices",
      lineageId: "agmarknet-current-daily-feed",
      sourceOperational: true,
      eventDate: "2026-12-11",
      priceValue: 150,
      unit: null,
      freshnessStatus: "fresh",
      freshnessAgeDays: 1,
      duplicateSourceIds: [],
      observation: {
        sourceId: "ogd-agmarknet-current-daily",
        sourceRecordId: "ogd-row-1",
        sourceUrl: "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070",
        sourceUpdatedAt: "2026-12-12T00:00:00.000Z",
        fetchedAt: "2026-12-12T12:00:00.000Z",
        unit: null,
        priceBasis: "daily-market-report",
        arrivalDate: "2026-12-11",
        minPrice: 100,
        maxPrice: 200,
        modalPrice: 150,
        location: {
          state: "Himachal Pradesh",
          district: "Kangra",
          market: "SMY Baijnath",
        },
        crop: { commodity: "Brinjal", variety: "Local", grade: null },
      },
    },
    observations: [],
    sourceCount: 1,
    independentSourceCount: 1,
    comparisonStatus: "single-source",
    comparableUnit: null,
    observedPriceRange: null,
    ...overrides,
  };
}

function main() {
  const response = normalizeAggregatedPricePayload({
    success: true,
    data: [
      makeGroup(),
      makeGroup({ aggregateId: "weekly-1", priceBasis: "weekly-wholesale-market-report" }),
      makeGroup({ aggregateId: "no-selection", selectedObservation: null }),
    ],
    meta: {
      limit: 6,
      offset: 0,
      nextOffset: 6,
      total: 24,
      hasNext: true,
      upstreamHasNext: true,
      truncated: false,
      source: "Government of India OGD / AGMARKNET",
      sourceId: "ogd-agmarknet-current-daily",
      fetchedAt: "2026-12-12T12:00:00.000Z",
      upstreamUpdatedAt: "2026-12-12T00:00:00.000Z",
      cacheStatus: "live",
      freshnessStatus: "fresh",
      mode: "single-source",
      conflictCount: 0,
      independentFallbacks: 0,
    },
  });

  assert(response.data.length === 1, "the current mandi table receives only selected daily market-report observations");
  const record = response.data[0];
  assert(record?.market === "SMY Baijnath" && record?.commodity === "Brinjal", "aggregate location and crop map to the existing page row shape");
  assert(record?.arrival_date === "2026-12-11", "the published event date is kept as the row arrival date");
  assert(record?.min_price === 100 && record?.max_price === 200 && record?.modal_price === 150, "min/max/modal prices are preserved without recalculation");
  assert(record?.source_unit === "Not provided by source", "unknown units remain explicitly unknown");
  assert(record?.price_freshness_status === "fresh" && record?.price_comparison_status === "single-source", "freshness and cross-source comparison status survive normalization");
  assert(record?.price_independent_source_count === 1 && record?.price_source_count === 1, "source counts are retained for transparency");
  assert(response.meta.hasNext && response.meta.nextOffset === 6 && response.meta.total === 24, "the aggregate response keeps upstream pagination for load-more");
  assert(response.meta.sourceId === "ogd-agmarknet-current-daily", "source provenance is retained in the page metadata");

  let invalidRejected = false;
  try {
    normalizeAggregatedPricePayload({
      data: [],
      meta: { limit: 6, offset: 0, nextOffset: 0, hasNext: false, upstreamHasNext: false, truncated: false, upstreamUpdatedAt: "invalid-date" },
    });
  } catch {
    invalidRejected = true;
  }
  assert(invalidRejected, "malformed upstream update timestamps are rejected");
  console.log("Mandi aggregation UI contract tests passed.");
}

main();
