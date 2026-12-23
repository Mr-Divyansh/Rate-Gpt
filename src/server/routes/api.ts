/**
 * Rate GPT — REST API Router
 *
 * Implements endpoints according to specs in docs/api.md with Zod validation,
 * consistent response envelopes, and error handling.
 */

import { Router, Request, Response } from "express";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  checkMongoHealth,
  classifyMongoFailure,
  getMandiHistorySyncStatus,
  getMandiPriceHistory,
  MongoStorageUnavailableError,
  runMandiHistorySyncBatch,
} from "../services/mandiHistoryService.js";
import {
  fetchLivePrices,
  GovernmentApiError,
  searchLiveCommodities,
} from "../services/mandiDataService.js";
import { listMandiSourceSummaries } from "../services/mandiSourceContract.js";
import { fetchAggregatedMandiPrices } from "../services/mandiAggregationService.js";
import { GeocoderError, reverseGeocode } from "../services/geoService.js";
import {
  fetchAgmarknet2Filters,
  normalizeAgmarknetStateName,
  searchAgmarknet2Commodities,
} from "../services/agmarknet2Service.js";
import {
  fetchCedaFallbackPrices,
  isCedaConfigured,
} from "../services/cedaService.js";

const router = Router();

// Machine-readable API discovery for AI agents and developer tools.
router.get("/", (_req: Request, res: Response) => {
  return sendSuccess(res, {
    name: "Rate-GPT Mandi Prices API",
    version: "1.0.0",
    commitSha: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    description: "Live government-reported mandi prices plus a rolling 15-day MongoDB history collected by scheduled national sync batches.",
    documentation: "https://rate-gpt.vercel.app/docs/api.md",
    openapi: "https://rate-gpt.vercel.app/openapi.json",
    llms: "https://rate-gpt.vercel.app/llms.txt",
    endpoints: {
      filters: "/api/v1/meta/filters",
      reverseGeocode: "/api/v1/geo/reverse",
      sources: "/api/v1/meta/sources",
      prices: "/api/v1/prices",
      aggregatePrices: "/api/v1/prices/aggregate",
      compare: "/api/v1/prices/compare",
      commoditySearch: "/api/v1/commodities/search",
      syncStatus: "/api/v1/sync-status",
      health: "/api/v1/health",
      trend: "/api/v1/prices/trend",
      historySync: "/api/v1/internal/mandi-sync",
      contact: "/api/v1/contact"
    },
    responseFormat: "{ success, data, meta, message }",
    priceDataMode: "live-plus-daily-snapshots",
    priceStorage: "mongodb-15-day-ttl",
    source: "Government of India OGD / AGMARKNET"
  }, undefined, "API discovery document");
});

function sendSuccess<T>(
  res: Response,
  data: T,
  meta?: any,
  message: string = "Success",
  status: number = 200,
) {
  return res.status(status).json({
    success: true,
    data,
    meta,
    message,
  });
}

function sendError(
  res: Response,
  code: string,
  message: string,
  status: number = 400,
  details?: any,
) {
  return res.status(status).json({
    success: false,
    error: {
      code,
      message,
      details,
    },
  });
}

/**
 * 1. Health & System Status Endpoint
 * GET /api/v1/health
 */
router.get("/health", (_req: Request, res: Response) => {
  return sendSuccess(res, { status: "ok" }, undefined, "Service available");
});

/** Safe MongoDB connectivity probe (never exposes URIs, passwords, or stack traces). */
router.get("/health/db", async (_req: Request, res: Response) => {
  const health = await checkMongoHealth();
  res.setHeader("Cache-Control", "no-store");
  if (health.available) {
    return sendSuccess(
      res,
      { status: "ok", ...health },
      undefined,
      "MongoDB history storage is reachable",
    );
  }
  return res.status(503).json({
    success: false,
    data: { status: "unavailable", ...health },
    error: {
      code: health.configured ? "MONGODB_UNAVAILABLE" : "MONGODB_NOT_CONFIGURED",
      message: health.configured
        ? "MongoDB history storage is temporarily unreachable."
        : "MongoDB history storage is not configured.",
    },
  });
});

/** Public, credential-free registry of integrated and discovery-only sources. */
router.get("/meta/sources", (_req: Request, res: Response) => {
  const sources = listMandiSourceSummaries();
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900, max-age=0");
  return sendSuccess(
    res,
    sources,
    {
      count: sources.length,
      activePriceSources: sources.filter((source) => source.enabledForPrices).length,
      directorySources: sources.filter((source) => source.enabledForFilters).length,
      independentFallbacks: sources.filter((source) => source.independentFallbackEligible).length,
    },
    "Mandi source registry retrieved",
  );
});

/**
 * 2. Filter Metadata Endpoint
 * GET /api/v1/meta/filters?state=...&district=...&search=...
 */
const filtersQuerySchema = z.object({
  state: z.string().trim().min(1).max(100).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  market: z.string().trim().min(1).max(100).optional(),
});

router.get("/meta/filters", async (req: Request, res: Response) => {
  const parsed = filtersQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendError(
      res,
      "VALIDATION_ERROR",
      "Invalid filter query parameters",
      400,
      parsed.error.format(),
    );
  }

  try {
    // Location selectors must come from the official AGMARKNET administrative
    // directory, not from today's OGD price rows. A registered mandi can have
    // no price observation on a given day; the prices endpoint remains the
    // independent source of truth for whether a price is currently published.
    // Keep canonical UI state names here (including combined UT names); only
    // the OGD prices route normalizes legacy source spellings.
    const data = await fetchAgmarknet2Filters(parsed.data);
    // This response contains public administrative directory metadata only.
    // Cache briefly at the edge; the service also maintains a bounded in-process cache.
    res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600, max-age=0");
    const source = "source" in data && typeof data.source === "string"
      ? data.source
      : "Government of India AGMARKNET 2.0";
    return sendSuccess(
      res,
      data,
      {
        source,
        scope: data.coverage.message,
        coverage: data.coverage,
        filterCacheStatus: data.cache.status,
        filterCacheTtlMs: data.cache.ttlMs,
        filterCacheStoredAt: data.cache.storedAt,
        filterCacheAppliesTo: data.cache.appliesTo,
      },
      "Live filter metadata retrieved",
    );
  } catch (err: any) {
    if (err instanceof GovernmentApiError) {
      return sendError(res, "UPSTREAM_ERROR", err.message, err.httpStatus);
    }
    return sendError(
      res,
      "UPSTREAM_ERROR",
      "Failed to retrieve live filter metadata",
      502,
    );
  }
});

/**
 * Reverse geocoding for "use my location".
 * GET /api/v1/geo/reverse?lat=31.05&lon=76.65
 *
 * Turns device coordinates into a real place name (village/town, district,
 * state) so the weather page and the mandi finder can show where the person
 * actually is. Coordinates are rounded, never logged and never stored.
 */
const coordinateParam = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(24)
    .transform((value) => Number(value))
    .pipe(z.number({ error: `${label} must be a number` }).finite().min(min).max(max));

const reverseGeoQuerySchema = z.object({
  lat: coordinateParam("lat", -90, 90),
  lon: coordinateParam("lon", -180, 180),
});

router.get("/geo/reverse", async (req: Request, res: Response) => {
  const parsed = reverseGeoQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendError(
      res,
      "VALIDATION_ERROR",
      "lat (-90..90) and lon (-180..180) are required numbers",
      400,
      parsed.error.format(),
    );
  }

  try {
    const { place, cache } = await reverseGeocode(parsed.data.lat, parsed.data.lon);
    // Location-specific: never allow shared caches to store this response.
    res.setHeader("Cache-Control", "no-store");
    return sendSuccess(
      res,
      place,
      { source: place.source, attribution: place.attribution, cache },
      "Place name retrieved",
    );
  } catch (err: unknown) {
    if (err instanceof GeocoderError) {
      return sendError(res, err.code, err.message, err.httpStatus);
    }
    return sendError(res, "GEOCODER_UNAVAILABLE", "Failed to look up the place name", 502);
  }
});

/**
 * 3. Latest government-reported mandi prices endpoint
 * GET /api/v1/prices
 */
const pricesQuerySchema = z.object({
  state: z.string().trim().min(1).max(100).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  market: z.string().trim().min(1).max(100).optional(),
  commodity: z.string().trim().min(1).max(100).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  sort: z
    .enum([
      "modal_price_asc",
      "modal_price_desc",
      "market_asc",
      "market_desc",
      "date_desc",
      "date_asc",
      "commodity_asc",
      "commodity_desc",
    ])
    .default("date_desc"),
});

router.get("/prices", async (req: Request, res: Response) => {
  // The public OGD price resource does not expose a reliable historical date filter.
  // Reject legacy date queries instead of silently returning an unrelated live page.
  if (req.query.date !== undefined) {
    return sendError(
      res,
      "HISTORICAL_DATE_UNAVAILABLE",
      "The government price feed does not support reliable historical date queries. Rate-GPT shows only observations actually returned by the live source.",
      410,
    );
  }

  const parsed = pricesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendError(
      res,
      "VALIDATION_ERROR",
      "Invalid query parameters for prices",
      400,
      parsed.error.format(),
    );
  }

  try {
    const liveOptions = {
      ...parsed.data,
      state: parsed.data.state ? normalizeAgmarknetStateName(parsed.data.state) : undefined,
    };
    // Price records come only from the key-authenticated OGD resource.
    // The public AGMARKNET 2.0 monthly report is CAPTCHA-gated and is not
    // automated. The AGMARKNET 2.0 directory is used for selector metadata.
    const result = await fetchLivePrices(liveOptions);
    // Short edge TTL only: source prices are daily observations, and identical
    // queries can safely share a 60-second edge-cached response. No database/persistent cache.
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300, max-age=0");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=60, stale-while-revalidate=300");
    return sendSuccess(
      res,
      result.records,
      result.meta,
      "Latest government-reported prices fetched successfully",
    );
  } catch (err: any) {
    const canTryCedaFallback =
      err instanceof GovernmentApiError &&
      err.httpStatus >= 500 &&
      Boolean(parsed.data.commodity?.trim()) &&
      isCedaConfigured();

    if (canTryCedaFallback) {
      try {
        const fallback = await fetchCedaFallbackPrices({
          commodity: parsed.data.commodity,
          state: parsed.data.state
            ? normalizeAgmarknetStateName(parsed.data.state)
            : undefined,
          district: parsed.data.district,
          market: parsed.data.market,
          limit: parsed.data.limit,
          offset: parsed.data.offset,
        });
        if (fallback && fallback.records.length > 0) {
          res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300, max-age=0");
          return sendSuccess(
            res,
            fallback.records,
            fallback.meta,
            fallback.meta.fallbackNotice,
          );
        }
      } catch (fallbackErr: any) {
        console.info("[Route /prices] CEDA fallback unavailable", {
          name: fallbackErr?.name,
          status: fallbackErr?.httpStatus,
        });
      }
    }

    if (err instanceof GovernmentApiError) {
      return sendError(res, "UPSTREAM_ERROR", err.message, err.httpStatus, {
        upstreamStatus: err.upstreamStatus,
      });
    }
    console.error("[Route /prices] Operation=getMandiPrices failed", {
      name: err?.name,
      code: err?.code,
    });
    return sendError(
      res,
      "UPSTREAM_ERROR",
      "Failed to fetch live mandi prices",
      502,
    );
  }
});

/**
 * Source-aware price aggregation endpoint.
 * Each source is queried independently; observations retain their original
 * basis and lineage. Conflicts are returned, never averaged.
 * GET /prices/aggregate?state=&district=&market=&commodity=&limit=&offset=
 */
router.get("/prices/aggregate", async (req: Request, res: Response) => {
  if (req.query.date !== undefined) {
    return sendError(
      res,
      "HISTORICAL_DATE_UNAVAILABLE",
      "The configured price providers do not expose a reliable historical date filter.",
      410,
    );
  }

  const parsed = pricesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendError(
      res,
      "VALIDATION_ERROR",
      "Invalid query parameters for aggregated mandi prices",
      400,
      parsed.error.format(),
    );
  }

  try {
    const query = {
      ...parsed.data,
      state: parsed.data.state ? normalizeAgmarknetStateName(parsed.data.state) : undefined,
    };
    const result = await fetchAggregatedMandiPrices(query);
    const availableProviders = result.providers.filter((provider) => provider.status === "available");
    if (availableProviders.length === 0) {
      return sendError(
        res,
        "UPSTREAM_ERROR",
        "All configured mandi price sources are temporarily unavailable.",
        503,
        { providers: result.providers },
      );
    }

    const registry = listMandiSourceSummaries();
    const activeSources = registry.filter((source) => source.enabledForPrices);
    const availableSourceIds = new Set(availableProviders.map((provider) => provider.sourceId));
    const failedProviders = result.providers.filter((provider) => provider.status === "unavailable");
    const conflictCount = result.aggregates.filter((aggregate) =>
      aggregate.comparisonStatus === "conflict",
    ).length;
    const independentFallbacks = registry.filter((source) =>
      source.independentFallbackEligible,
    ).length;
    const availableIndependentFallbacks = registry.filter((source) =>
      source.independentFallbackEligible && availableSourceIds.has(source.sourceId),
    ).length;
    const verifiedAvailableSources = availableProviders.length;
    const sourceMeta = availableProviders[0]?.metadata ?? {};
    const limit = Number.isInteger(sourceMeta.limit) ? Number(sourceMeta.limit) : (query.limit ?? 50);
    const offset = Number.isInteger(sourceMeta.offset) ? Number(sourceMeta.offset) : (query.offset ?? 0);
    const nextOffset = Number.isInteger(sourceMeta.nextOffset) ? Number(sourceMeta.nextOffset) : offset;
    const upstreamHasNext = sourceMeta.upstreamHasNext === true;
    const truncated = sourceMeta.truncated === true;
    const hasNext = upstreamHasNext && !truncated && nextOffset > offset;
    const total = typeof sourceMeta.total === "number" && Number.isFinite(sourceMeta.total)
      ? sourceMeta.total
      : null;
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300, max-age=0");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=60, stale-while-revalidate=300");
    return sendSuccess(
      res,
      result.aggregates,
      {
        mode: verifiedAvailableSources > 1 && availableIndependentFallbacks > 0
          ? "multi-source"
          : "single-source",
        aggregationPolicy: "Preserve each source and price basis; report conflicts; never average independent observations.",
        activePriceSources: activeSources.length,
        availableProviders: availableProviders.length,
        independentFallbacks,
        availableIndependentFallbacks,
        failedProviders,
        providerStatus: result.providers,
        count: result.aggregates.length,
        conflictCount,
        limit,
        offset,
        nextOffset,
        total,
        hasNext,
        upstreamHasNext,
        truncated,
        source: typeof sourceMeta.source === "string" ? sourceMeta.source : "Government of India OGD / AGMARKNET",
        sourceId: availableProviders[0]?.sourceId ?? null,
        fetchedAt: typeof sourceMeta.fetchedAt === "string" ? sourceMeta.fetchedAt : null,
        upstreamUpdatedAt: typeof sourceMeta.sourceUpdatedAt === "string" ? sourceMeta.sourceUpdatedAt : null,
        cacheStatus: typeof sourceMeta.cacheStatus === "string" ? sourceMeta.cacheStatus : "live",
        freshnessStatus: typeof sourceMeta.freshnessStatus === "string" ? sourceMeta.freshnessStatus : "unknown",
        query: {
          state: query.state ?? null,
          district: query.district ?? null,
          market: query.market ?? null,
          commodity: query.commodity ?? null,
          limit: query.limit,
          offset: query.offset,
        },
      },
      "Source-aware mandi price observations aggregated",
    );
  } catch (error: any) {
    if (error instanceof GovernmentApiError) {
      return sendError(res, "UPSTREAM_ERROR", error.message, error.httpStatus, {
        upstreamStatus: error.upstreamStatus,
      });
    }
    console.error("[Route /prices/aggregate] Operation=getAggregatedMandiPrices failed", {
      name: error?.name,
      code: error?.code,
    });
    return sendError(
      res,
      "UPSTREAM_ERROR",
      "Failed to aggregate live mandi prices",
      502,
    );
  }
});

/**
 * 4. Rolling historical trend endpoint
 * GET /prices/trend?commodity=Apple&state=Himachal%20Pradesh&days=15
 */
const historyQuerySchema = z.object({
  state: z.string().trim().min(1).max(100).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  market: z.string().trim().min(1).max(100).optional(),
  commodity: z.string().trim().min(1).max(100).optional(),
  days: z.coerce.number().int().min(1).max(15).default(15),
  limit: z.coerce.number().int().min(1).max(5_000).default(500),
});

router.get("/prices/trend", async (req: Request, res: Response) => {
  const parsed = historyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return sendError(res, "VALIDATION_ERROR", "Invalid historical price query", 400, parsed.error.format());
  }
  try {
    const result = await getMandiPriceHistory(parsed.data);
    return sendSuccess(
      res,
      result.records,
      {
        count: result.records.length,
        total: result.total,
        fromDate: result.fromDate,
        toDate: result.toDate,
        days: result.days,
        retentionDays: result.retentionDays,
        source: "Rate-GPT daily MongoDB snapshots of Government of India OGD / AGMARKNET observations",
      },
      "Historical mandi prices retrieved",
    );
  } catch (error: unknown) {
    if (!(error instanceof MongoStorageUnavailableError)) {
      console.info(
        `[Route /prices/trend] History storage unavailable (${classifyMongoFailure(error)})`,
      );
    }
    return sendError(res, "HISTORY_UNAVAILABLE", "Historical mandi prices are temporarily unavailable.", 503);
  }
});

/**
 * 5. Live market comparison endpoint
 * GET /api/v1/prices/compare?commodity=...&date=...
 */
router.get("/prices/compare", (_req: Request, res: Response) => {
  // The selected OGD feed cannot reliably retrieve arbitrary historical dates.
  // Do not compare a current response as if it belonged to a requested past date.
  return sendError(
    res,
    "HISTORICAL_DATE_UNAVAILABLE",
    "Date-specific market comparisons are unavailable because the government price feed does not provide a reliable historical date query.",
    410,
  );
});

/**
 * 6. Commodity Search Autocomplete Endpoint
 * GET /api/v1/commodities/search?q=tom&limit=10
 */
const searchCommSchema = z.object({
  q: z.string().trim().min(1, "Search query is required").max(100),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

router.get("/commodities/search", async (req: Request, res: Response) => {
  const parsed = searchCommSchema.safeParse(req.query);
  if (!parsed.success) {
    return sendError(
      res,
      "VALIDATION_ERROR",
      "Invalid search query",
      400,
      parsed.error.format(),
    );
  }

  try {
    let results: string[];
    try {
      results = await searchAgmarknet2Commodities(parsed.data.q, parsed.data.limit);
    } catch {
      results = await searchLiveCommodities(parsed.data.q, parsed.data.limit);
    }
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900, max-age=0");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=300, stale-while-revalidate=900");
    return sendSuccess(
      res,
      results,
      {
        count: results.length,
        source: "Government of India AGMARKNET 2.0",
        sourceDerived: true,
      },
      "Government-reported commodity search completed",
    );
  } catch (err: any) {
    if (err instanceof GovernmentApiError) {
      return sendError(res, "UPSTREAM_ERROR", err.message, err.httpStatus);
    }
    return sendError(res, "UPSTREAM_ERROR", "Commodity search failed", 502);
  }
});



/**
 * Live public GitHub contribution summary for the About page.
 * Counts repository commits, authored PRs, issue comments and PR review comments.
 * GitHub's public API is cached at the edge to avoid repeated anonymous API calls.
 */
const CONTRIBUTOR_LOGINS = ["Mr-Divyansh", "AbhayWebWorld"] as const;
const GITHUB_REPO = "Mr-Divyansh/Rate-Gpt";
const githubJsonCache = new Map<string, { expiresAt: number; data: any }>();

async function githubGetJson(url: string): Promise<any> {
  const cached = githubJsonCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.data;
  const response = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "Rate-GPT-About-Contributions",
    },
    signal: AbortSignal.timeout(10000),
  });
  // GitHub returns 202 with an empty response body while it calculates
  // repository contributor statistics. Handle it before attempting JSON parsing.
  if (response.status === 202) return null;
  if (!response.ok) {
    const error: any = new Error("GitHub contribution data is temporarily unavailable");
    error.status = response.status === 403 || response.status === 429 ? 503 : 502;
    throw error;
  }
  const data = await response.json();
  githubJsonCache.set(url, { expiresAt: Date.now() + 5 * 60 * 1000, data });
  return data;
}

async function githubGetPages(pathname: string, maxPages = 20): Promise<any[]> {
  const items: any[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const url = `https://api.github.com/repos/${GITHUB_REPO}/${pathname}${pathname.includes("?") ? "&" : "?"}per_page=100&page=${page}`;
    const batch = await githubGetJson(url);
    if (!Array.isArray(batch)) break;
    items.push(...batch);
    if (batch.length < 100) break;
  }
  return items;
}

router.get("/github/contributions", async (_req: Request, res: Response) => {
  try {
    const [contributors, pulls, issueComments, reviewComments] = await Promise.all([
      githubGetJson(`https://api.github.com/repos/${GITHUB_REPO}/stats/contributors`),
      githubGetPages("pulls?state=all"),
      githubGetPages("issues/comments"),
      githubGetPages("pulls/comments"),
    ]);
    if (!Array.isArray(contributors)) {
      return sendError(res, "GITHUB_STATS_PROCESSING", "GitHub is still calculating repository contribution statistics. Please retry shortly.", 503);
    }
    const people = CONTRIBUTOR_LOGINS.map((login) => {
      const stats = Array.isArray(contributors)
        ? contributors.find((entry: any) => entry?.author?.login?.toLowerCase() === login.toLowerCase())
        : undefined;
      const authoredPulls = pulls.filter((pr: any) => pr?.user?.login?.toLowerCase() === login.toLowerCase());
      const issueCommentCount = issueComments.filter((comment: any) => comment?.user?.login?.toLowerCase() === login.toLowerCase()).length;
      const reviewCommentCount = reviewComments.filter((comment: any) => comment?.user?.login?.toLowerCase() === login.toLowerCase()).length;
      const weeks = Array.isArray(stats?.weeks) ? stats.weeks : [];
      return {
        login,
        commits: Number(stats?.total ?? 0),
        pullRequests: authoredPulls.length,
        comments: issueCommentCount + reviewCommentCount,
        issueComments: issueCommentCount,
        reviewComments: reviewCommentCount,
        additions: weeks.reduce((sum: number, week: any) => sum + Number(week?.a ?? 0), 0),
        deletions: weeks.reduce((sum: number, week: any) => sum + Number(week?.d ?? 0), 0),
        codeChanges: weeks.reduce((sum: number, week: any) => sum + Number(week?.a ?? 0) + Number(week?.d ?? 0), 0),
        statsAvailable: Boolean(stats),
      };
    });
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900, max-age=0");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=300, stale-while-revalidate=900");
    return sendSuccess(res, {
      repository: GITHUB_REPO,
      period: "all-time",
      source: "GitHub public repository API",
      updatedAt: new Date().toISOString(),
      contributors: people,
      definitions: {
        commits: "Commits attributed to the contributor in GitHub repository contribution statistics.",
        pullRequests: "Pull requests opened by the contributor, including closed and merged PRs.",
        comments: "Issue/PR conversation comments plus inline pull-request review comments.",
        additions: "Lines added in commits, as reported by GitHub contribution statistics.",
        deletions: "Lines deleted in commits, as reported by GitHub contribution statistics.",
      },
    }, { cacheSeconds: 300 }, "Live GitHub contribution data retrieved");
  } catch (error: any) {
    return sendError(
      res,
      "GITHUB_CONTRIBUTIONS_UNAVAILABLE",
      "GitHub contribution data could not be loaded right now. Please try again shortly.",
      Number(error?.status) || 502,
    );
  }
});

// Contact form: personal data is validated and forwarded server-to-server.
// The Web3Forms access key is never included in browser code or responses.
const contactSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  phone: z.string().trim().max(24).optional(),
  message: z.string().trim().min(1).max(5000),
  consent: z.literal(true),
  botcheck: z.union([z.string(), z.null()]).optional(),
}).refine((value) => Boolean(value.email || value.phone), {
  message: "An email address or phone number is required.",
  path: ["email"],
});

router.post("/contact", async (req: Request, res: Response) => {
  if (typeof req.body?.botcheck === "string" && req.body.botcheck.trim()) {
    return sendSuccess(res, { accepted: true }, undefined, "Message received");
  }
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendError(res, "VALIDATION_ERROR", "Please check the contact form and required consent.", 400);
  }
  const accessKey = process.env.WEB3FORMS_ACCESS_KEY?.trim();
  if (!accessKey) {
    return sendError(res, "CONTACT_UNAVAILABLE", "The contact form is temporarily unavailable.", 503);
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let upstream: globalThis.Response;
    try {
      upstream = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: accessKey,
          subject: "New Rate-GPT Contact Request",
          from_name: "Rate-GPT Contact Form",
          name: parsed.data.name,
          email: parsed.data.email || "",
          phone: parsed.data.phone || "",
          message: parsed.data.message,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    const result = await upstream.json().catch(() => null);
    if (!upstream.ok || result?.success !== true) {
      return sendError(res, "CONTACT_DELIVERY_FAILED", "The message could not be delivered. Please try again later.", 502);
    }
    return sendSuccess(res, { accepted: true }, undefined, "Message received");
  } catch {
    return sendError(res, "CONTACT_DELIVERY_FAILED", "The message could not be delivered. Please try again later.", 502);
  }
});

router.post("/internal/mandi-sync", async (req: Request, res: Response) => {
  const configuredSecret = process.env.CRON_SECRET?.trim() ?? "";
  const suppliedSecret = req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const expected = Buffer.from(configuredSecret);
  const supplied = Buffer.from(suppliedSecret);
  if (!configuredSecret || expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return sendError(res, "UNAUTHORIZED", "A valid sync authorization token is required.", 401);
  }
  if (!process.env.MONGODB_URI?.trim()) {
    return sendError(res, "MONGODB_NOT_CONFIGURED", "MongoDB history storage is not configured.", 503);
  }
  try {
    const result = await runMandiHistorySyncBatch();
    return sendSuccess(res, result, undefined, result.message);
  } catch (error: any) {
    console.error("[Route /internal/mandi-sync] Batch failed", {
      name: error?.name,
      code: error?.code,
    });
    return sendError(res, "MANDI_SYNC_FAILED", "The mandi history batch failed. It can safely resume from its last saved offset.", 503);
  }
});

const SYNC_STATUS_RETRY_COOLDOWN_MS = 60_000;
let syncStorageRetryAfter = 0;
let lastSyncStorageReason: string | null = null;

function degradedSyncStatusPayload(reason?: string | null) {
  return {
    mode: "live-only-degraded",
    schedulerEnabled: Boolean(process.env.CRON_SECRET?.trim()),
    bulkSyncEnabled: false,
    priceStorage: "mongodb-15-day-ttl",
    storageConfigured: true,
    storageAvailable: false,
    storageReason: reason ?? lastSyncStorageReason ?? "connection-failed",
    retentionDays: 15,
    latestSync: null,
    source: "Government of India OGD / AGMARKNET",
    timestamp: new Date().toISOString(),
  };
}

router.get("/sync-status", async (_req: Request, res: Response) => {
  const configured = Boolean(process.env.MONGODB_URI?.trim());
  if (!configured) {
    return sendSuccess(res, {
      mode: "live-only",
      schedulerEnabled: false,
      bulkSyncEnabled: false,
      priceStorage: "mongodb-15-day-ttl",
      storageConfigured: false,
      storageAvailable: false,
      retentionDays: 15,
      latestSync: null,
      source: "Government of India OGD / AGMARKNET",
      timestamp: new Date().toISOString(),
    });
  }
  if (Date.now() < syncStorageRetryAfter) {
    return sendSuccess(
      res,
      degradedSyncStatusPayload(),
      undefined,
      "Live prices are available; historical storage is temporarily unreachable.",
    );
  }
  try {
    const status = await getMandiHistorySyncStatus();
    syncStorageRetryAfter = 0;
    lastSyncStorageReason = null;
    return sendSuccess(res, {
      mode: "live-plus-daily-snapshots",
      schedulerEnabled: Boolean(process.env.CRON_SECRET?.trim()),
      bulkSyncEnabled: Boolean(process.env.CRON_SECRET?.trim()),
      priceStorage: "mongodb-15-day-ttl",
      storageConfigured: true,
      storageAvailable: true,
      ...status,
      source: "Government of India OGD / AGMARKNET",
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    // Keep operational status observable even when Atlas rejects the
    // connection (for example, when the deployment egress IP is not allowed).
    // Back off briefly so repeated page loads stay responsive, and never report
    // history as available until a real database query succeeds.
    const reason =
      error instanceof MongoStorageUnavailableError
        ? error.reason
        : classifyMongoFailure(error);
    lastSyncStorageReason = reason;
    syncStorageRetryAfter = Date.now() + SYNC_STATUS_RETRY_COOLDOWN_MS;
    return sendSuccess(
      res,
      degradedSyncStatusPayload(reason),
      undefined,
      "Live prices are available; historical storage is temporarily unreachable.",
    );
  }
});
export default router;
