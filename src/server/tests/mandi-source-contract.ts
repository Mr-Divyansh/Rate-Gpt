import {
  MANDI_SOURCES,
  areVerifiedIndependentSources,
  buildMandiObservationIdentity,
  haveConfirmedSharedLineage,
  isValidIsoDate,
  isValidNonNegativePrice,
  listMandiSourceSummaries,
  type DailyMarketPriceObservation,
  type MandiSourceDefinition,
} from "../services/mandiSourceContract.js";

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`FAIL ${message}`);
  console.log(`PASS ${message}`);
}

const baseObservation: DailyMarketPriceObservation = {
  sourceId: MANDI_SOURCES.ogdCurrentDaily.id,
  sourceRecordId: null,
  sourceUrl: "https://api.data.gov.in/resource",
  sourceUpdatedAt: null,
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
    market: "Baijnath",
    sourceMarketId: "market-1",
    canonicalMarketId: "in-hp-kangra-baijnath",
  },
  crop: {
    commodity: "Brinjal",
    variety: "Local",
    grade: null,
    sourceCommodityId: "crop-1",
    canonicalCommodityId: "brinjal",
  },
};

function main(): void {
  check(
    MANDI_SOURCES.ogdCurrentDaily.integrationStatus === "integrated" &&
      MANDI_SOURCES.ogdCurrentDaily.role === "price-observation" &&
      MANDI_SOURCES.ogdCurrentDaily.runtimeVerification === "verified",
    "OGD current mandi resource is registered as the verified live price adapter",
  );
  const registry = listMandiSourceSummaries();
  const livePriceSources = registry.filter((source) => source.enabledForPrices);
  const filterDirectories = registry.filter((source) => source.enabledForFilters);
  check(
    livePriceSources.length === 1 && livePriceSources[0]?.sourceId === MANDI_SOURCES.ogdCurrentDaily.id,
    "only the verified OGD daily report is enabled for current price results",
  );
  check(
    filterDirectories.length === 1 && filterDirectories[0]?.sourceId === MANDI_SOURCES.agmarknet2Directory.id,
    "AGMARKNET 2.0 is enabled for selectors but not price observations",
  );
  check(
    registry.find((source) => source.sourceId === MANDI_SOURCES.enamTradingDetails.id)?.enabledForPrices === false &&
      registry.every((source) => !source.independentFallbackEligible),
    "unverified and non-independent candidates cannot be selected as automatic price fallbacks",
  );
  check(
    MANDI_SOURCES.agmarknet2Directory.role === "administrative-directory" &&
      MANDI_SOURCES.agmarknet2Directory.priceBasis === null,
    "AGMARKNET 2.0 catalogue cannot be mistaken for a price observation source",
  );
  check(
    MANDI_SOURCES.enamTradingDetails.integrationStatus === "discovery-only" &&
      MANDI_SOURCES.enamTradingDetails.priceBasis === "electronic-trade",
    "e-NAM trade prices remain a separate discovery-only price basis",
  );
  check(
    MANDI_SOURCES.cedaAgmarknetMirror.lineageId === MANDI_SOURCES.ogdCurrentDaily.lineageId &&
      !areVerifiedIndependentSources(MANDI_SOURCES.ogdCurrentDaily, MANDI_SOURCES.cedaAgmarknetMirror),
    "CEDA's AGMARKNET API mirror is not counted as an independent provider",
  );
  check(
    MANDI_SOURCES.desWeeklyWholesale.integrationStatus === "discovery-only" &&
      MANDI_SOURCES.desWeeklyWholesale.priceBasis === "weekly-wholesale-market-report" &&
      MANDI_SOURCES.desWeeklyWholesale.runtimeVerification === "not-verified",
    "DES weekly wholesale quotations remain disabled until machine access and lineage are verified",
  );
  check(
    MANDI_SOURCES.consumerAffairsPriceMonitoring.integrationStatus === "discovery-only" &&
      MANDI_SOURCES.consumerAffairsPriceMonitoring.priceBasis === "essential-commodity-price-reference",
    "Consumer Affairs essential-commodity averages are not treated as mandi-level prices",
  );
  check(
    MANDI_SOURCES.nhbHorticultureDaily.integrationStatus === "discovery-only" &&
      MANDI_SOURCES.nhbHorticultureDaily.priceBasis === "horticulture-daily-market-report" &&
      registry.find((source) => source.sourceId === MANDI_SOURCES.nhbHorticultureDaily.id)?.enabledForPrices === false,
    "NHB horticulture prices stay disabled pending machine-access and reuse permission",
  );
  check(
    MANDI_SOURCES.meghalayaMarketPrices.integrationStatus === "discovery-only" &&
      MANDI_SOURCES.meghalayaMarketPrices.runtimeVerification === "not-verified" &&
      MANDI_SOURCES.meghalayaMarketPrices.lineageStatus === "unknown",
    "MEGAMB is registered as a distinct state-board candidate but remains disabled until machine access and row lineage are verified",
  );
  check(
    MANDI_SOURCES.msambApmcDailyPrices.integrationStatus === "discovery-only" &&
      MANDI_SOURCES.msambApmcDailyPrices.runtimeVerification === "not-verified" &&
      MANDI_SOURCES.msambApmcDailyPrices.lineageStatus === "unknown" &&
      MANDI_SOURCES.msambApmcDailyPrices.notes.includes("written commercial reuse permission"),
    "MSAMB's APMC price feed remains disabled until written reuse permission, unattended access and record lineage are verified",
  );
  check(
    MANDI_SOURCES.ogdVarietyWise.lineageStatus === "possible-shared" &&
      !areVerifiedIndependentSources(
        MANDI_SOURCES.ogdCurrentDaily,
        MANDI_SOURCES.ogdVarietyWise,
      ),
    "possible shared OGD lineage is not counted as an independent source",
  );
  check(
    haveConfirmedSharedLineage(
      MANDI_SOURCES.ogdCurrentDaily,
      {
        ...MANDI_SOURCES.ogdCurrentDaily,
        id: "ogd-current-daily-mirror",
      },
    ),
    "confirmed matching upstream lineage is detectable",
  );

  const fallbackIdentity = buildMandiObservationIdentity(baseObservation);
  check(
    fallbackIdentity.includes("ogd-agmarknet-current-daily") &&
      fallbackIdentity.includes("daily-market-report") &&
      fallbackIdentity.includes("2026-12-11"),
    "fallback identity is source-scoped and includes price basis and event date",
  );

  const aliasObservation: DailyMarketPriceObservation = {
    ...baseObservation,
    location: {
      ...baseObservation.location,
      market: "SMY Baijnath",
    },
  };
  check(
    buildMandiObservationIdentity(aliasObservation) !== fallbackIdentity,
    "display-name variations remain visible until canonical alias reconciliation is explicit",
  );

  const sourceRecordObservation = {
    ...baseObservation,
    sourceRecordId: "official-record-123",
  };
  check(
    buildMandiObservationIdentity(sourceRecordObservation).endsWith("record|official-record-123"),
    "source record IDs produce stable provider-scoped identities",
  );

  const otherSourceObservation: DailyMarketPriceObservation = {
    ...baseObservation,
    sourceId: MANDI_SOURCES.ogdVarietyWise.id,
  };
  check(
    buildMandiObservationIdentity(otherSourceObservation) !== fallbackIdentity,
    "matching market and date from a different source do not overwrite the original observation",
  );

  check(
    isValidIsoDate("2026-12-12") &&
      !isValidIsoDate("2026-02-30") &&
      !isValidIsoDate("12/12/2026"),
    "event dates require an exact valid ISO calendar date",
  );
  check(
    isValidNonNegativePrice(null) &&
      isValidNonNegativePrice(0) &&
      isValidNonNegativePrice(25.5) &&
      !isValidNonNegativePrice(-1) &&
      !isValidNonNegativePrice(Number.NaN),
    "missing prices remain null and invalid negative/non-finite values are rejected",
  );

  const separateTrade = MANDI_SOURCES.enamTradingDetails.priceBasis;
  check(
    separateTrade === "electronic-trade" &&
      baseObservation.priceBasis === "daily-market-report",
    "daily mandi observations and electronic trades use distinct contracts",
  );

  const unverifiedSource: MandiSourceDefinition = {
    id: "provider-with-unknown-lineage",
    name: "Unverified provider",
    publisher: "Unknown",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://example.invalid",
    priceBasis: "daily-market-report",
    lineageId: "some-feed",
    lineageStatus: "unknown",
    notes: "Test fixture only.",
  };
  check(
    !areVerifiedIndependentSources(MANDI_SOURCES.ogdCurrentDaily, unverifiedSource),
    "unknown lineage is never asserted to prove independent confirmation",
  );

  console.log("Mandi source contract tests passed.");
}

main();
