import {
  MANDI_SOURCES,
  isValidIsoDate,
  isValidNonNegativePrice,
  mandiObservationEventDate,
  type MandiPriceObservation,
  type MandiPriceBasis,
  type MandiSourceDefinition,
} from "./mandiSourceContract.js";

export interface MandiProviderQuery {
  state?: string;
  district?: string;
  market?: string;
  commodity?: string;
  search?: string;
  sort?: string;
  limit?: number;
  offset?: number;
}

export interface MandiPriceProviderResult {
  observations: MandiPriceObservation[];
  metadata?: Record<string, unknown>;
}

export interface MandiPriceProviderAdapter {
  source: MandiSourceDefinition;
  fetch(query: MandiProviderQuery): Promise<MandiPriceProviderResult>;
}

export interface MandiProviderStatus {
  sourceId: string;
  status: "available" | "unavailable";
  recordCount: number;
  metadata: Record<string, unknown> | null;
  errorCode: "SOURCE_UNAVAILABLE" | null;
}

export type MandiFreshnessStatus = "fresh" | "stale" | "future";

export interface MandiObservationEvaluation {
  observation: MandiPriceObservation;
  sourceId: string;
  sourceName: string;
  publisher: string;
  lineageId: string | null;
  lineageVerified: boolean;
  sourceOperational: boolean;
  eventDate: string;
  priceValue: number | null;
  unit: string | null;
  freshnessStatus: MandiFreshnessStatus;
  freshnessAgeDays: number;
  duplicateSourceIds: string[];
}

export type MandiComparisonStatus =
  | "unverified-only"
  | "single-source"
  | "not-comparable"
  | "corroborated"
  | "conflict";

export interface AggregatedMandiPrice {
  aggregateId: string;
  priceBasis: MandiPriceBasis;
  eventDate: string;
  location: MandiPriceObservation["location"];
  crop: MandiPriceObservation["crop"];
  selectedObservation: MandiObservationEvaluation | null;
  observations: MandiObservationEvaluation[];
  sourceCount: number;
  independentSourceCount: number;
  comparisonStatus: MandiComparisonStatus;
  comparableUnit: string | null;
  observedPriceRange: { min: number; max: number } | null;
}

const MAX_AGE_DAYS: Record<MandiPriceBasis, number> = {
  "daily-market-report": 3,
  "electronic-trade": 1,
  "weekly-wholesale-market-report": 14,
  "essential-commodity-price-reference": 3,
  "horticulture-daily-market-report": 3,
};

function normalizeIdentity(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("en-IN");
}

function indiaDateKey(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function ageInDays(eventDate: string, now: Date): number {
  const today = Date.parse(indiaDateKey(now) + "T00:00:00.000Z");
  const event = Date.parse(eventDate + "T00:00:00.000Z");
  return Math.round((today - event) / 86_400_000);
}

function priceValueOf(observation: MandiPriceObservation): number | null {
  if ("modalPrice" in observation) return observation.modalPrice;
  if ("tradePrice" in observation) return observation.tradePrice;
  return observation.price;
}

function priceFingerprint(observation: MandiPriceObservation): string {
  if ("modalPrice" in observation) {
    return [
      observation.minPrice,
      observation.maxPrice,
      observation.modalPrice,
    ].join("|");
  }
  if ("tradePrice" in observation) {
    return [observation.tradePrice, observation.quantityTraded].join("|");
  }
  return observation.priceType + "|" + observation.price;
}

function locationKey(observation: MandiPriceObservation): string {
  const location = observation.location;
  if (location.canonicalMarketId) {
    return "market:" + normalizeIdentity(location.canonicalMarketId);
  }
  return [
    normalizeIdentity(location.state),
    normalizeIdentity(location.district),
    normalizeIdentity(location.market),
  ].join("|");
}

function cropKey(observation: MandiPriceObservation): string {
  const crop = observation.crop;
  return [
    normalizeIdentity(crop.canonicalCommodityId || crop.commodity),
    normalizeIdentity(crop.variety),
    normalizeIdentity(crop.grade),
  ].join("|");
}

function groupKey(observation: MandiPriceObservation): string {
  return [
    observation.priceBasis,
    mandiObservationEventDate(observation),
    locationKey(observation),
    cropKey(observation),
  ].join("::");
}

function dedupeKey(
  observation: MandiPriceObservation,
  source: MandiSourceDefinition,
): string {
  const sharedLineage = source.lineageStatus === "confirmed" && Boolean(source.lineageId);
  const namespace = sharedLineage
    ? "lineage:" + source.lineageId
    : "source:" + source.id;
  const recordIdentity = !sharedLineage && observation.sourceRecordId
    ? "record:" + normalizeIdentity(observation.sourceRecordId)
    : "";
  return [
    namespace,
    groupKey(observation),
    recordIdentity,
    normalizeIdentity(observation.unit),
    priceFingerprint(observation),
  ].join("::");
}

function freshnessFor(
  eventDate: string,
  basis: MandiPriceBasis,
  now: Date,
): { status: MandiFreshnessStatus; ageDays: number } {
  const ageDays = ageInDays(eventDate, now);
  if (ageDays < 0) return { status: "future", ageDays };
  return {
    status: ageDays <= MAX_AGE_DAYS[basis] ? "fresh" : "stale",
    ageDays,
  };
}

function isOperational(source: MandiSourceDefinition): boolean {
  return source.role === "price-observation" &&
    source.integrationStatus === "integrated" &&
    source.runtimeVerification === "verified";
}

function evaluationFor(
  observation: MandiPriceObservation,
  source: MandiSourceDefinition,
  now: Date,
): MandiObservationEvaluation {
  const eventDate = mandiObservationEventDate(observation);
  const freshness = freshnessFor(eventDate, observation.priceBasis, now);
  return {
    observation,
    sourceId: source.id,
    sourceName: source.name,
    publisher: source.publisher,
    lineageId: source.lineageId,
    lineageVerified: source.lineageStatus === "confirmed" && Boolean(source.lineageId),
    sourceOperational: isOperational(source),
    eventDate,
    priceValue: priceValueOf(observation),
    unit: observation.unit,
    freshnessStatus: freshness.status,
    freshnessAgeDays: freshness.ageDays,
    duplicateSourceIds: [],
  };
}

function comparisonFor(
  observations: MandiObservationEvaluation[],
): {
  sourceCount: number;
  independentSourceCount: number;
  comparisonStatus: MandiComparisonStatus;
  comparableUnit: string | null;
  observedPriceRange: { min: number; max: number } | null;
} {
  const sourceIds = new Set<string>();
  for (const item of observations) {
    sourceIds.add(item.sourceId);
    for (const duplicateId of item.duplicateSourceIds) sourceIds.add(duplicateId);
  }

  const usable = observations.filter((item) =>
    item.sourceOperational && item.freshnessStatus !== "future",
  );
  if (usable.length === 0) {
    return {
      sourceCount: sourceIds.size,
      independentSourceCount: 0,
      comparisonStatus: "unverified-only",
      comparableUnit: null,
      observedPriceRange: null,
    };
  }

  const independent = usable.filter((item) => item.lineageVerified && item.lineageId);
  const lineages = new Set(independent.map((item) => item.lineageId as string));
  const independentSourceCount = lineages.size;
  if (independentSourceCount < 2) {
    return {
      sourceCount: sourceIds.size,
      independentSourceCount,
      comparisonStatus: "single-source",
      comparableUnit: null,
      observedPriceRange: null,
    };
  }

  const priced = independent.filter((item) => item.priceValue !== null);
  const units = new Set(
    priced.map((item) => normalizeIdentity(item.unit)).filter(Boolean),
  );
  if (priced.length < 2 || units.size !== 1 || priced.some((item) => !item.unit)) {
    return {
      sourceCount: sourceIds.size,
      independentSourceCount,
      comparisonStatus: "not-comparable",
      comparableUnit: null,
      observedPriceRange: null,
    };
  }

  const values = priced.map((item) => item.priceValue as number);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const tolerance = Math.max(1, Math.max(Math.abs(min), Math.abs(max)) * 0.01);
  return {
    sourceCount: sourceIds.size,
    independentSourceCount,
    comparisonStatus: max - min > tolerance ? "conflict" : "corroborated",
    comparableUnit: priced[0]?.unit ?? null,
    observedPriceRange: { min, max },
  };
}

/**
 * Groups observations only when their event date, price basis, crop and
 * market identity match. Mirrors are collapsed only when shared lineage is
 * confirmed and the normalized values are identical. Conflicts are reported,
 * never averaged.
 */
export function aggregateMandiObservations(
  observations: readonly MandiPriceObservation[],
  options: {
    now?: Date;
    sources?: readonly MandiSourceDefinition[];
  } = {},
): AggregatedMandiPrice[] {
  const now = options.now ?? new Date();
  const sources = options.sources ?? Object.values(MANDI_SOURCES);
  const sourceMap = new Map<string, MandiSourceDefinition>(
    sources.map((source) => [source.id, source]),
  );
  const groups = new Map<string, Map<string, MandiObservationEvaluation>>();

  for (const observation of observations) {
    const source = sourceMap.get(observation.sourceId);
    const eventDate = mandiObservationEventDate(observation);
    const prices = "modalPrice" in observation
      ? [observation.minPrice, observation.maxPrice, observation.modalPrice]
      : "tradePrice" in observation
        ? [observation.tradePrice]
        : [observation.price];

    if (
      !source ||
      source.role !== "price-observation" ||
      !isValidIsoDate(eventDate) ||
      prices.some((value) => !isValidNonNegativePrice(value))
    ) continue;

    const key = groupKey(observation);
    const fingerprint = dedupeKey(observation, source);
    let group = groups.get(key);
    if (!group) {
      group = new Map<string, MandiObservationEvaluation>();
      groups.set(key, group);
    }
    const existing = group.get(fingerprint);
    if (existing) {
      if (existing.sourceId !== source.id &&
          !existing.duplicateSourceIds.includes(source.id)) {
        existing.duplicateSourceIds.push(source.id);
      }
      continue;
    }
    group.set(fingerprint, evaluationFor(observation, source, now));
  }

  const aggregates: AggregatedMandiPrice[] = [];
  for (const [key, evaluationMap] of groups) {
    const evaluated = [...evaluationMap.values()];
    const observationsForGroup = evaluated.sort((left, right) =>
      Number(right.sourceOperational) - Number(left.sourceOperational) ||
      Number(right.freshnessStatus === "fresh") - Number(left.freshnessStatus === "fresh") ||
      Number(right.priceValue !== null) - Number(left.priceValue !== null) ||
      right.observation.fetchedAt.localeCompare(left.observation.fetchedAt),
    );
    const eligible = observationsForGroup.filter((item) =>
      item.sourceOperational && item.freshnessStatus !== "future",
    );
    const selectedObservation = eligible[0] ?? null;
    const comparison = comparisonFor(observationsForGroup);
    const first = observationsForGroup[0]?.observation;

    if (!first) continue;
    aggregates.push({
      aggregateId: key,
      priceBasis: first.priceBasis,
      eventDate: mandiObservationEventDate(first),
      location: first.location,
      crop: first.crop,
      selectedObservation,
      observations: observationsForGroup,
      ...comparison,
    });
  }

  return aggregates.sort((left, right) =>
    right.eventDate.localeCompare(left.eventDate) ||
    left.location.state.localeCompare(right.location.state) ||
    left.location.market.localeCompare(right.location.market) ||
    left.crop.commodity.localeCompare(right.crop.commodity),
  );
}

/** Query every configured, verified provider independently; one failure does not stop healthy providers. */
export async function collectAggregatedMandiPrices(
  providers: readonly MandiPriceProviderAdapter[],
  query: MandiProviderQuery = {},
  now = new Date(),
): Promise<{
  aggregates: AggregatedMandiPrice[];
  providers: MandiProviderStatus[];
}> {
  const eligibleProviders = providers.filter((provider) => isOperational(provider.source));
  const results = await Promise.all(eligibleProviders.map(async (provider): Promise<{
    status: MandiProviderStatus;
    observations: MandiPriceObservation[];
  }> => {
    try {
      const result = await provider.fetch(query);
      const ownObservations = result.observations.filter(
        (observation) => observation.sourceId === provider.source.id,
      );
      return {
        status: {
          sourceId: provider.source.id,
          status: "available",
          recordCount: ownObservations.length,
          metadata: result.metadata ?? null,
          errorCode: null,
        },
        observations: ownObservations,
      };
    } catch {
      return {
        status: {
          sourceId: provider.source.id,
          status: "unavailable",
          recordCount: 0,
          metadata: null,
          errorCode: "SOURCE_UNAVAILABLE",
        },
        observations: [],
      };
    }
  }));

  const sourceMap = new Map<string, MandiSourceDefinition>(
    Object.values(MANDI_SOURCES).map((source) => [source.id, source]),
  );
  for (const provider of eligibleProviders) sourceMap.set(provider.source.id, provider.source);
  const aggregates = aggregateMandiObservations(
    results.flatMap((result) => result.observations),
    { now, sources: [...sourceMap.values()] },
  );
  const sort = query.sort ?? "date_desc";
  const compareText = (left: string, right: string) => left.localeCompare(right, "en-IN");
  const comparePrice = (left: AggregatedMandiPrice, right: AggregatedMandiPrice) => {
    const a = left.selectedObservation?.priceValue;
    const b = right.selectedObservation?.priceValue;
    if (a === null || a === undefined) return b === null || b === undefined ? 0 : 1;
    if (b === null || b === undefined) return -1;
    return a - b;
  };
  aggregates.sort((left, right) => {
    switch (sort) {
      case "modal_price_asc": return comparePrice(left, right);
      case "modal_price_desc": return comparePrice(right, left);
      case "market_asc": return compareText(left.location.market, right.location.market);
      case "market_desc": return compareText(right.location.market, left.location.market);
      case "date_asc": return left.eventDate.localeCompare(right.eventDate);
      case "commodity_asc": return compareText(left.crop.commodity, right.crop.commodity);
      case "commodity_desc": return compareText(right.crop.commodity, left.crop.commodity);
      case "date_desc":
      default: return right.eventDate.localeCompare(left.eventDate);
    }
  });
  return {
    aggregates,
    providers: results.map((result) => result.status),
  };
}
