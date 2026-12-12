import {
  fetchLivePrices,
  type LiveQueryOptions,
} from "./mandiDataService.js";
import {
  MANDI_SOURCES,
  type DailyMarketPriceObservation,
} from "./mandiSourceContract.js";
import {
  collectAggregatedMandiPrices,
  type MandiPriceProviderAdapter,
  type MandiProviderQuery,
} from "./mandiAggregation.js";

const ogdProvider: MandiPriceProviderAdapter = {
  source: MANDI_SOURCES.ogdCurrentDaily,
  async fetch(query: MandiProviderQuery) {
    const result = await fetchLivePrices(query as LiveQueryOptions);
    const observations: DailyMarketPriceObservation[] = result.records.map((record) => ({
      sourceId: MANDI_SOURCES.ogdCurrentDaily.id,
      sourceRecordId: record.id || null,
      sourceUrl: "https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi",
      sourceUpdatedAt: result.meta.upstreamUpdatedAt,
      fetchedAt: result.meta.fetchedAt,
      unit: record.source_unit === "Not provided by source" ? null : record.source_unit,
      priceBasis: "daily-market-report",
      arrivalDate: record.arrival_date,
      minPrice: record.min_price,
      maxPrice: record.max_price,
      modalPrice: record.modal_price,
      location: {
        state: record.state,
        district: record.district,
        market: record.market,
      },
      crop: {
        commodity: record.commodity,
        variety: record.variety,
        grade: record.grade,
      },
    }));
    return {
      observations,
      metadata: {
        source: result.meta.source,
        sourceUpdatedAt: result.meta.upstreamUpdatedAt,
        fetchedAt: result.meta.fetchedAt,
        limit: result.meta.limit,
        offset: result.meta.offset,
        nextOffset: result.meta.nextOffset,
        total: result.meta.total,
        hasNext: result.meta.hasNext,
        upstreamHasNext: result.meta.upstreamHasNext,
        truncated: result.meta.truncated,
        cacheStatus: result.meta.cacheStatus,
        freshnessStatus: result.meta.freshnessStatus,
      },
    };
  },
};

/**
 * Active providers are deliberately explicit. Discovery-only providers are
 * not callable here until access, licence, schema and lineage are verified.
 */
const ACTIVE_MANDI_PRICE_PROVIDERS: readonly MandiPriceProviderAdapter[] = [
  ogdProvider,
];

export function fetchAggregatedMandiPrices(query: LiveQueryOptions = {}) {
  return collectAggregatedMandiPrices(ACTIVE_MANDI_PRICE_PROVIDERS, query);
}
