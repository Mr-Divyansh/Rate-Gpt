import {
  MANDI_SOURCES,
  type DailyMarketPriceObservation,
  type MandiSourceDefinition,
  type WeeklyWholesalePriceObservation,
} from "../services/mandiSourceContract.js";
import {
  aggregateMandiObservations,
  collectAggregatedMandiPrices,
  type MandiPriceProviderAdapter,
} from "../services/mandiAggregation.js";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error("FAIL " + message);
  console.log("PASS " + message);
}

const now = new Date("2026-12-12T12:00:00.000Z");
const base: DailyMarketPriceObservation = {
  sourceId: MANDI_SOURCES.ogdCurrentDaily.id,
  sourceRecordId: "ogd-row-1",
  sourceUrl: "https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi",
  sourceUpdatedAt: "2026-12-12T00:00:00.000Z",
  fetchedAt: "2026-12-12T11:59:00.000Z",
  unit: "Rs/Quintal",
  priceBasis: "daily-market-report",
  arrivalDate: "2026-12-11",
  minPrice: 100,
  maxPrice: 200,
  modalPrice: 150,
  location: {
    state: "Meghalaya",
    district: "East Khasi Hills",
    market: "Shillong",
    canonicalMarketId: "in-ml-east-khasi-shillong",
  },
  crop: {
    commodity: "Brinjal",
    variety: "Local",
    canonicalCommodityId: "brinjal",
  },
};

const independentSource: MandiSourceDefinition = {
  ...MANDI_SOURCES.meghalayaMarketPrices,
  integrationStatus: "integrated",
  runtimeVerification: "verified",
  lineageId: "megamb-inspector-reported-market-data",
  lineageStatus: "confirmed",
};

async function main(): Promise<void> {
  const mirrored: DailyMarketPriceObservation = {
    ...base,
    sourceId: MANDI_SOURCES.cedaAgmarknetMirror.id,
    sourceRecordId: "ceda-row-987",
    fetchedAt: "2026-12-12T11:58:00.000Z",
  };
  const mirrorResult = aggregateMandiObservations([base, mirrored], { now });
  assert(mirrorResult.length === 1, "same market/crop/date observations from a confirmed mirror are grouped");
  assert(
    mirrorResult[0]?.observations.length === 1 &&
      Boolean(mirrorResult[0]?.observations[0]?.duplicateSourceIds.includes(MANDI_SOURCES.cedaAgmarknetMirror.id)),
    "identical values from a confirmed shared lineage are collapsed and mirror provenance is retained",
  );
  assert(
    mirrorResult[0]?.comparisonStatus === "single-source" &&
      mirrorResult[0]?.independentSourceCount === 1,
    "a mirror never increases the independent source count",
  );

  const megambObservation: DailyMarketPriceObservation = {
    ...base,
    sourceId: MANDI_SOURCES.meghalayaMarketPrices.id,
    sourceRecordId: "megamb-row-1",
    fetchedAt: "2026-12-12T11:57:00.000Z",
    modalPrice: 170,
    minPrice: 120,
    maxPrice: 210,
  };
  const registry = Object.values(MANDI_SOURCES).map((source) =>
    source.id === independentSource.id ? independentSource : source,
  );
  const conflictResult = aggregateMandiObservations(
    [base, megambObservation],
    { now, sources: registry },
  );
  const conflict = conflictResult[0];
  assert(conflict?.comparisonStatus === "conflict", "different prices from verified independent sources are flagged as a conflict");
  assert(conflict?.independentSourceCount === 2, "only confirmed, distinct lineages count as independent sources");
  const selectedObservation = conflict?.selectedObservation?.observation;
  const selectedPrice = selectedObservation && "modalPrice" in selectedObservation
    ? selectedObservation.modalPrice
    : null;
  assert(
    Boolean(selectedObservation && [150, 170].includes(selectedPrice ?? -1)),
    "conflicting observations are preserved and no arithmetic average is invented",
  );

  const closeObservation: DailyMarketPriceObservation = {
    ...megambObservation,
    modalPrice: 151,
  };
  const corroborated = aggregateMandiObservations(
    [base, closeObservation],
    { now, sources: registry },
  )[0];
  assert(corroborated?.comparisonStatus === "corroborated", "independent prices within the documented one-percent tolerance are marked corroborated");

  const unitMismatch = aggregateMandiObservations(
    [base, { ...megambObservation, unit: "Rs/Kg" }],
    { now, sources: registry },
  )[0];
  assert(unitMismatch?.comparisonStatus === "not-comparable", "different units are never compared without a verified conversion");

  const unknownUnit = aggregateMandiObservations(
    [base, { ...megambObservation, unit: null }],
    { now, sources: registry },
  )[0];
  assert(unknownUnit?.comparisonStatus === "not-comparable", "unknown source units block price corroboration");

  const stale = aggregateMandiObservations(
    [{ ...base, arrivalDate: "2026-11-01" }],
    { now },
  )[0];
  assert(
    stale?.selectedObservation?.freshnessStatus === "stale",
    "old source observations remain visible with an explicit stale state",
  );

  const future = aggregateMandiObservations(
    [{ ...base, arrivalDate: "2026-12-13" }],
    { now },
  )[0];
  assert(
    future?.selectedObservation === null &&
      future?.observations[0]?.freshnessStatus === "future",
    "future-dated observations are never selected as a current price",
  );

  const invalid = aggregateMandiObservations(
    [
      { ...base, arrivalDate: "2026-02-30" },
      { ...base, sourceRecordId: "negative-price", modalPrice: -1 },
    ],
    { now },
  );
  assert(invalid.length === 0, "invalid dates and negative prices are rejected");

  const weekly: WeeklyWholesalePriceObservation = {
    sourceId: MANDI_SOURCES.desWeeklyWholesale.id,
    sourceRecordId: "des-weekly-1",
    sourceUrl: "https://desagri.gov.in/divisions-cell/prices-markets-pm/",
    fetchedAt: "2026-12-12T10:00:00.000Z",
    unit: "Rs/Quintal",
    priceBasis: "weekly-wholesale-market-report",
    observationDate: "2026-12-11",
    minPrice: 110,
    maxPrice: 190,
    modalPrice: 150,
    location: base.location,
    crop: base.crop,
  };
  const separateBasis = aggregateMandiObservations([base, weekly], { now });
  assert(
    separateBasis.length === 2 &&
      new Set(separateBasis.map((item) => item.priceBasis)).size === 2,
    "weekly wholesale observations are not merged with daily mandi reports",
  );

  let unavailableWasCalled = false;
  const healthyProvider: MandiPriceProviderAdapter = {
    source: MANDI_SOURCES.ogdCurrentDaily,
    async fetch() {
      return { observations: [base], metadata: { fetchedAt: base.fetchedAt } };
    },
  };
  const unavailableProvider: MandiPriceProviderAdapter = {
    source: independentSource,
    async fetch() {
      unavailableWasCalled = true;
      throw new Error("simulated upstream outage");
    },
  };
  const partial = await collectAggregatedMandiPrices(
    [healthyProvider, unavailableProvider],
    { state: "Meghalaya" },
    now,
  );
  assert(partial.aggregates.length === 1, "a failed provider does not block healthy-source observations");
  assert(
    partial.providers.length === 2 &&
      partial.providers.some((item) => item.sourceId === independentSource.id && item.status === "unavailable"),
    "provider health is reported independently for each adapter",
  );
  assert(unavailableWasCalled, "verified adapter fetchers are invoked independently");

  let discoveryWasCalled = false;
  const discoveryProvider: MandiPriceProviderAdapter = {
    source: MANDI_SOURCES.nhbHorticultureDaily,
    async fetch() {
      discoveryWasCalled = true;
      return { observations: [] };
    },
  };
  const discoveryOnly = await collectAggregatedMandiPrices(
    [healthyProvider, discoveryProvider],
    {},
    now,
  );
  assert(
    !discoveryWasCalled &&
      discoveryOnly.providers.every((item) => item.sourceId !== MANDI_SOURCES.nhbHorticultureDaily.id),
    "discovery-only providers cannot be called by the production provider collector",
  );

  console.log("Mandi aggregation contract tests passed.");
}

main().catch((error) => {
  console.error("Mandi aggregation contract tests failed:", error);
  process.exitCode = 1;
});
