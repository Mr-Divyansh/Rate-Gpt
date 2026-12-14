/**
 * Canonical contracts for source-aware mandi price ingestion.
 *
 * This module deliberately separates provider discovery from provider
 * activation. A public page is not an integration, and a directory is not
 * a price-observation feed.
 */

export type MandiSourceRole = "price-observation" | "administrative-directory";
export type MandiPriceBasis =
  | "daily-market-report"
  | "electronic-trade"
  | "weekly-wholesale-market-report"
  | "essential-commodity-price-reference"
  | "horticulture-daily-market-report";
export type MandiIntegrationStatus = "integrated" | "discovery-only";
export type MandiLineageStatus =
  | "confirmed"
  | "possible-shared"
  | "unknown"
  | "not-applicable";

export interface MandiSourceDefinition {
  readonly id: string;
  readonly name: string;
  readonly publisher: string;
  readonly role: MandiSourceRole;
  readonly integrationStatus: MandiIntegrationStatus;
  readonly runtimeVerification: "verified" | "not-verified";
  readonly endpoint: string;
  readonly priceBasis: MandiPriceBasis | null;
  readonly lineageId: string | null;
  readonly lineageStatus: MandiLineageStatus;
  readonly notes: string;
}

export const MANDI_SOURCES = {
  ogdCurrentDaily: {
    id: "ogd-agmarknet-current-daily",
    name: "OGD current daily mandi prices",
    publisher: "Ministry of Agriculture and Farmers Welfare / Directorate of Marketing and Inspection",
    role: "price-observation",
    integrationStatus: "integrated",
    runtimeVerification: "verified",
    endpoint: "https://api.data.gov.in/resource",
    priceBasis: "daily-market-report",
    lineageId: "agmarknet-current-daily-feed",
    lineageStatus: "confirmed",
    notes: "Existing server-side price adapter. Runtime availability, market coverage and source unit must be checked from actual responses.",
  },
  agmarknet2Directory: {
    id: "agmarknet2-administrative-directory",
    name: "AGMARKNET 2.0 administrative filters",
    publisher: "Government of India / AGMARKNET",
    role: "administrative-directory",
    integrationStatus: "integrated",
    runtimeVerification: "not-verified",
    endpoint: "https://api.agmarknet.gov.in/v1/daily-price-arrival/filters",
    priceBasis: null,
    lineageId: null,
    lineageStatus: "not-applicable",
    notes: "Directory of states, districts, markets and commodities. It is not a price feed.",
  },
  ogdVarietyWise: {
    id: "ogd-variety-wise-daily-market-prices",
    name: "OGD variety-wise daily market prices",
    publisher: "Ministry of Agriculture and Farmers Welfare / Directorate of Marketing and Inspection",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://data.gov.in/resource/variety-wise-daily-market-prices-data-commodity",
    priceBasis: "daily-market-report",
    lineageId: "agmarknet-current-daily-feed",
    lineageStatus: "possible-shared",
    notes: "A gated diagnostic adapter exists but is not wired into public prices or aggregation. Compare record-level coverage and lineage before enabling; do not count as independent confirmation while shared lineage remains possible.",
  },
  enamTradingDetails: {
    id: "enam-trading-details",
    name: "e-NAM trading details",
    publisher: "National Agriculture Market (e-NAM), Government of India",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://www.enam.gov.in/web/trading-details",
    priceBasis: "electronic-trade",
    lineageId: null,
    lineageStatus: "unknown",
    notes: "Potential transaction/trade-price dataset. No unattended documented API, reuse permission or independent lineage has been verified for production ingestion.",
  },
  cedaAgmarknetMirror: {
    id: "ceda-agmarknet-mirror",
    name: "CEDA Agri-Market API (AGMARKNET mirror)",
    publisher: "Centre for Economic Data and Analysis, Ashoka University",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://api.ceda.ashoka.edu.in/documentation/",
    priceBasis: "daily-market-report",
    lineageId: "agmarknet-current-daily-feed",
    lineageStatus: "confirmed",
    notes: "CEDA's published API documentation says it currently serves only AGMARKNET data. It may offer an alternate transport, but it is a mirror of the same underlying feed and cannot count as independent confirmation.",
  },
  desWeeklyWholesale: {
    id: "des-weekly-wholesale-prices",
    name: "DES Agricultural Prices — weekly wholesale quotations",
    publisher: "Directorate of Economics and Statistics, Department of Agriculture and Farmers Welfare, Government of India",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://desagri.gov.in/divisions-cell/prices-markets-pm/",
    priceBasis: "weekly-wholesale-market-report",
    lineageId: null,
    lineageStatus: "unknown",
    notes: "The official methodology describes weekly market-visit quotations and use of market-committee records where regulated markets exist. The current machine-readable feed, state/market coverage, reuse terms and record-level lineage are not verified; treat as a weekly research/reference candidate, not a live daily fallback.",
  },
  consumerAffairsPriceMonitoring: {
    id: "consumer-affairs-essential-price-monitor",
    name: "Consumer Affairs Price Monitoring Division",
    publisher: "Department of Consumer Affairs, Government of India",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://fcainfoweb.nic.in/Default.aspx",
    priceBasis: "essential-commodity-price-reference",
    lineageId: null,
    lineageStatus: "unknown",
    notes: "Official PMD describes daily retail/wholesale monitoring of 22 essential commodities across 555 centres. The interactive system requires account/CAPTCHA and no permitted unattended API has been verified; the published all-India averages are not mandi-level quotes.",
  },
  nhbHorticultureDaily: {
    id: "nhb-horticulture-price-arrival",
    name: "National Horticulture Board Daily Price-Arrival Bulletin",
    publisher: "National Horticulture Board, Government of India",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://nhb.gov.in/OnlineClient/categorywiseallvarietyreport.aspx",
    priceBasis: "horticulture-daily-market-report",
    lineageId: null,
    lineageStatus: "unknown",
    notes: "Public daily price-arrival reports cover a limited horticulture crop/market-centre scope. No documented unattended API or independent record lineage has been verified. NHB's website policy limits unauthorised reuse to non-commercial purposes; obtain written permission before commercial ingestion or republication.",
  },
  meghalayaMarketPrices: {
    id: "meghalaya-megamb-market-prices",
    name: "Meghalaya State Agricultural Marketing Board market prices",
    publisher: "Meghalaya State Agricultural Marketing Board / Government of Meghalaya",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://megamb.gov.in/Public/MegambDaily.aspx",
    priceBasis: "daily-market-report",
    lineageId: null,
    lineageStatus: "unknown",
    notes: "Official state portal publishes daily and weekly market reports and its copyright notice permits accurate reproduction with prominent attribution. A documented unattended machine interface, response schema and record-level overlap with AGMARKNET have not yet been verified; keep disabled until those checks pass.",
  },
  msambApmcDailyPrices: {
    id: "maharashtra-msamb-apmc-daily-prices",
    name: "Maharashtra State Agricultural Marketing Board APMC daily prices",
    publisher: "Maharashtra State Agricultural Marketing Board / Government of Maharashtra",
    role: "price-observation",
    integrationStatus: "discovery-only",
    runtimeVerification: "not-verified",
    endpoint: "https://www.msamb.com/ApmcDetail/APMCPriceInformation",
    priceBasis: "daily-market-report",
    lineageId: null,
    lineageStatus: "unknown",
    notes: "The public page says APMC committees upload daily arrivals and market prices directly. Current site terms limit use to personal informational viewing and prohibit reproduction, republication and distribution without express permission. No documented unattended API/export contract or record-level overlap with AGMARKNET has been verified; obtain written commercial reuse permission before ingestion.",
  },
} as const satisfies Record<string, MandiSourceDefinition>;

export type MandiSourceId = typeof MANDI_SOURCES[keyof typeof MANDI_SOURCES]["id"];

export interface MandiObservationLocation {
  state: string;
  district: string;
  market: string;
  sourceStateId?: string | null;
  sourceDistrictId?: string | null;
  sourceMarketId?: string | null;
  canonicalMarketId?: string | null;
}

export interface MandiObservationCommodity {
  commodity: string;
  variety?: string | null;
  grade?: string | null;
  sourceCommodityId?: string | null;
  canonicalCommodityId?: string | null;
}

export interface MandiObservationBase {
  sourceId: MandiSourceId;
  sourceRecordId?: string | null;
  sourceUrl: string;
  sourceUpdatedAt?: string | null;
  fetchedAt: string;
  unit: string | null;
  location: MandiObservationLocation;
  crop: MandiObservationCommodity;
  rawPayloadHash?: string | null;
}

export interface DailyMarketPriceObservation extends MandiObservationBase {
  priceBasis: "daily-market-report";
  arrivalDate: string;
  minPrice: number | null;
  maxPrice: number | null;
  modalPrice: number | null;
}

export interface WeeklyWholesalePriceObservation extends MandiObservationBase {
  priceBasis: "weekly-wholesale-market-report";
  observationDate: string;
  minPrice: number | null;
  maxPrice: number | null;
  modalPrice: number | null;
}

export interface HorticultureDailyPriceObservation extends Omit<DailyMarketPriceObservation, "priceBasis"> {
  priceBasis: "horticulture-daily-market-report";
}

export interface EssentialCommodityPriceObservation extends MandiObservationBase {
  priceBasis: "essential-commodity-price-reference";
  observationDate: string;
  priceType: "wholesale" | "retail";
  price: number | null;
}

export interface ElectronicTradeObservation extends MandiObservationBase {
  priceBasis: "electronic-trade";
  tradeDate: string;
  tradePrice: number | null;
  quantityTraded: number | null;
}

export type MandiPriceObservation =
  | DailyMarketPriceObservation
  | HorticultureDailyPriceObservation
  | WeeklyWholesalePriceObservation
  | EssentialCommodityPriceObservation
  | ElectronicTradeObservation;

export function mandiObservationEventDate(observation: MandiPriceObservation): string {
  switch (observation.priceBasis) {
    case "daily-market-report":
    case "horticulture-daily-market-report":
      return observation.arrivalDate;
    case "electronic-trade":
      return observation.tradeDate;
    case "weekly-wholesale-market-report":
    case "essential-commodity-price-reference":
      return observation.observationDate;
    default: {
      const exhaustive: never = observation;
      return exhaustive;
    }
  }
}

function identityPart(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("en-IN");
}

/**
 * Identity is provider-scoped. Two sources reporting the same market/date
 * remain separate observations until explicit lineage-aware reconciliation.
 */
export function buildMandiObservationIdentity(
  observation: MandiPriceObservation,
): string {
  if (observation.sourceRecordId?.trim()) {
    return [
      observation.sourceId,
      observation.priceBasis,
      "record",
      identityPart(observation.sourceRecordId),
    ].join("|");
  }

  const eventDate = mandiObservationEventDate(observation);

  return [
    observation.sourceId,
    observation.priceBasis,
    identityPart(observation.location.canonicalMarketId) ||
      identityPart(observation.location.sourceMarketId) ||
      identityPart(observation.location.state),
    identityPart(observation.location.district),
    identityPart(observation.location.market),
    identityPart(observation.crop.canonicalCommodityId) ||
      identityPart(observation.crop.sourceCommodityId) ||
      identityPart(observation.crop.commodity),
    identityPart(observation.crop.variety),
    identityPart(observation.crop.grade),
    identityPart(eventDate),
    identityPart(observation.unit),
  ].join("|");
}

export function haveConfirmedSharedLineage(
  left: MandiSourceDefinition,
  right: MandiSourceDefinition,
): boolean {
  return Boolean(
    left.lineageId &&
    right.lineageId &&
    left.lineageId === right.lineageId &&
    left.lineageStatus === "confirmed" &&
    right.lineageStatus === "confirmed",
  );
}

/**
 * Be conservative: unknown or possible-shared lineage is never treated as
 * proof that two providers are independent.
 */
export function areVerifiedIndependentSources(
  left: MandiSourceDefinition,
  right: MandiSourceDefinition,
): boolean {
  if (left.id === right.id || !left.lineageId || !right.lineageId) return false;
  if (
    left.lineageStatus !== "confirmed" ||
    right.lineageStatus !== "confirmed"
  ) return false;
  return left.lineageId !== right.lineageId;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidNonNegativePrice(value: number | null): boolean {
  return value === null || (Number.isFinite(value) && value >= 0);
}


export interface MandiSourceSummary {
  sourceId: string;
  name: string;
  publisher: string;
  role: MandiSourceRole;
  integrationStatus: MandiIntegrationStatus;
  runtimeVerification: "verified" | "not-verified";
  endpoint: string;
  priceBasis: MandiPriceBasis | null;
  lineageId: string | null;
  lineageStatus: MandiLineageStatus;
  enabledForPrices: boolean;
  enabledForFilters: boolean;
  independentFallbackEligible: boolean;
}

/** Public, credential-free registry. Discovery candidates are never activated automatically. */
export function listMandiSourceSummaries(): MandiSourceSummary[] {
  return Object.values(MANDI_SOURCES).map((source) => {
    // Widen the literal union so future verified providers can be evaluated
    // without TypeScript narrowing the only currently enabled source to never.
    const candidate: MandiSourceDefinition = source;
    const enabledForPrices = candidate.role === "price-observation" &&
      candidate.integrationStatus === "integrated" &&
      candidate.runtimeVerification === "verified";
    const enabledForFilters = candidate.role === "administrative-directory" &&
      candidate.integrationStatus === "integrated";
    return {
      sourceId: candidate.id,
      name: candidate.name,
      publisher: candidate.publisher,
      role: candidate.role,
      integrationStatus: candidate.integrationStatus,
      runtimeVerification: candidate.runtimeVerification,
      endpoint: candidate.endpoint,
      priceBasis: candidate.priceBasis,
      lineageId: candidate.lineageId,
      lineageStatus: candidate.lineageStatus,
      enabledForPrices,
      enabledForFilters,
      independentFallbackEligible: enabledForPrices &&
        candidate.id !== MANDI_SOURCES.ogdCurrentDaily.id &&
        candidate.lineageStatus === "confirmed" && Boolean(candidate.lineageId),
    };
  });
}
