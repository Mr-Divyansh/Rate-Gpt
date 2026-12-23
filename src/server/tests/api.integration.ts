import http from "http";
import type { AddressInfo } from "net";
import { normalizeAgmarknetStateName } from "../services/agmarknet2Service.js";

const apiKey = "integration-only-upstream-key";
const sourceRecords = [
  {
    id: "apple-1",
    State: "Maharashtra",
    District: "Pune",
    Market: "Pune Market",
    Commodity: "Apple",
    Variety: "Red",
    Arrival_Date: "13/11/2026",
    Min_Price: "1,800",
    Max_Price: "2,400",
    Modal_Price: "2,100",
  },
  {
    id: "apple-1",
    State: "Maharashtra",
    District: "Pune",
    Market: "Pune Market",
    Commodity: "Apple",
    Variety: "Red",
    Arrival_Date: "13/11/2026",
    Min_Price: "1,800",
    Max_Price: "2,400",
    Modal_Price: "2,100",
  },
  {
    id: "mango-1",
    State: "Maharashtra",
    District: "Pune",
    Market: "Pune Market",
    Commodity: "Mango",
    Arrival_Date: "12/11/2026",
    Min_Price: "900",
    Max_Price: "1,300",
    Modal_Price: "1,100",
  },
  {
    id: "guava-1",
    State: "Gujarat",
    District: "Surat",
    Market: "Surat Market",
    Commodity: "Guava",
    Arrival_Date: "13/11/2026",
    Min_Price: null,
    Max_Price: null,
    Modal_Price: null,
  },
  {
    id: "potato-1",
    State: "Maharashtra",
    District: "Pune",
    Market: "Pune Market",
    Commodity: "Potato",
    Arrival_Date: "13/11/2026",
    Min_Price: "1,000",
    Max_Price: "1,400",
    Modal_Price: "1,200",
  },
  {
    id: "sweet-potato-1",
    State: "Maharashtra",
    District: "Pune",
    Market: "Pune Market",
    Commodity: "Sweet Potato",
    Arrival_Date: "13/11/2026",
    Min_Price: "1,100",
    Max_Price: "1,500",
    Modal_Price: "1,300",
  },
  {
    id: "grapes-1",
    State: "Karnataka",
    District: "Bengaluru Rural",
    Market: "Bengaluru Market",
    Commodity: "Grapes",
    Arrival_Date: "13/11/2026",
    Min_Price: "3,000",
    Max_Price: "4,000",
    Modal_Price: "3,500",
  },
  {
    State: "Andhra Pradesh",
    District: "Alluri Sitharama Raju",
    Market: "Chintapally APMC",
    Commodity: "Gur(Jaggery)",
    Variety: "Other",
    Grade: "FAQ",
    Arrival_Date: "13/11/2026",
    Min_Price: "5,110",
    Max_Price: "5,110",
    Modal_Price: "5,110",
  },
  {
    State: "Andhra Pradesh",
    District: "Alluri Sitharama Raju",
    Market: "Araku Valley APMC",
    Commodity: "Turmeric",
    Variety: "Finger",
    Grade: "Grade Range-1",
    Arrival_Date: "13/11/2026",
    Min_Price: "17,920",
    Max_Price: "17,920",
    Modal_Price: "17,920",
  },
  {
    State: "Andhra Pradesh",
    District: "Alluri Sitharama Raju",
    Market: "Paderu APMC",
    Commodity: "Groundnut",
    Variety: "Local",
    Grade: "Grade Range-2",
    Arrival_Date: "13/11/2026",
    Min_Price: "7,300",
    Max_Price: "7,300",
    Modal_Price: "7,300",
  },
  {
    id: "delhi-apple-1",
    State: "NCT of Delhi",
    District: "New Delhi",
    Market: "Azadpur APMC",
    Commodity: "Apple",
    Variety: "Red",
    Arrival_Date: "13/11/2026",
    Min_Price: "1,700",
    Max_Price: "2,300",
    Modal_Price: "2,000",
  },
];

const expectedStatesAndUnionTerritories = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
  "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
  "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
  "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];
const directoryOnlyState = "Arunachal Pradesh";
const directoryOnlyDistrict = "Directory-only test district";
const directoryOnlyMarket = "Directory-only test mandi";

const stateIds = new Map(expectedStatesAndUnionTerritories.map((name, index) => [name, index + 1]));
const districtDirectory = new Map<string, { id: number; state_id: number; district_name: string }>();
const marketDirectory = new Map<string, { id: number; state_id: number; district_id: number; mkt_name: string }>();
const commodityDirectory = new Map<string, { cmdt_id: number; cmdt_name: string; cmdt_group_id: number }>();
let nextDistrictId = 100;
let nextMarketId = 1_000;
let nextCommodityId = 1;
for (const record of sourceRecords as any[]) {
  const canonicalState = record.State === "NCT of Delhi" ? "Delhi" : record.State;
  const state_id = stateIds.get(canonicalState);
  if (!state_id) continue;
  const districtKey = `${record.State}| ${record.District}`;
  if (!districtDirectory.has(districtKey)) {
    districtDirectory.set(districtKey, {
      id: nextDistrictId++, state_id, district_name: record.District,
    });
  }
  const district = districtDirectory.get(districtKey)!;
  const marketKey = `${districtKey}| ${record.Market}`;
  if (!marketDirectory.has(marketKey)) {
    marketDirectory.set(marketKey, {
      id: nextMarketId++, state_id, district_id: district.id, mkt_name: record.Market,
    });
  }
  if (!commodityDirectory.has(record.Commodity)) {
    commodityDirectory.set(record.Commodity, {
      cmdt_id: nextCommodityId++, cmdt_name: record.Commodity, cmdt_group_id: 4,
    });
  }
}

const arunachalStateId = stateIds.get(directoryOnlyState)!;
const directoryOnlyDistrictId = nextDistrictId++;
districtDirectory.set(`${directoryOnlyState}|${directoryOnlyDistrict}`, {
  id: directoryOnlyDistrictId,
  state_id: arunachalStateId,
  district_name: directoryOnlyDistrict,
});
marketDirectory.set(`${directoryOnlyState}|${directoryOnlyDistrict}|${directoryOnlyMarket}`, {
  id: nextMarketId++,
  state_id: arunachalStateId,
  district_id: directoryOnlyDistrictId,
  mkt_name: directoryOnlyMarket,
});

// Kangra's Baijnath mandi is present in the administrative directory fixture,
// but the live OGD price fixture intentionally has no Brinjal observation.
const himachalStateId = stateIds.get("Himachal Pradesh")!;
const kangraDistrictId = nextDistrictId++;
districtDirectory.set("Himachal Pradesh| Kangra", {
  id: kangraDistrictId,
  state_id: himachalStateId,
  district_name: "Kangra",
});
marketDirectory.set("Himachal Pradesh| Kangra| SMY Baijnath", {
  id: nextMarketId++,
  state_id: himachalStateId,
  district_id: kangraDistrictId,
  mkt_name: "SMY Baijnath",
});

const upstreamRequests: URL[] = [];
const geocoderRequests: URL[] = [];
const upstream = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://127.0.0.1");

  // Stand-in for OpenStreetMap Nominatim (the API under test reads GEOCODER_BASE_URL).
  if (url.pathname === "/geocoder/reverse") {
    geocoderRequests.push(url);
    res.writeHead(200, { "Content-Type": "application/json" });
    if (url.searchParams.get("lat") === "0.1234") {
      res.end(JSON.stringify({ error: "Unable to geocode" }));
    } else {
      res.end(JSON.stringify({
        address: {
          neighbourhood: "Baijnath Bazaar", town: "Baijnath", county: "Baijnath",
          state_district: "Kangra", state: "Himachal Pradesh", postcode: "176125",
          country: "India", country_code: "in", road: "Main Road",
        },
      }));
    }
    return;
  }
  upstreamRequests.push(url);

  if (url.pathname.endsWith("/daily-price-arrival/filters")) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: true,
      message: "Filters fetched successfully",
      data: {
        state_data: expectedStatesAndUnionTerritories.map((state_name) => ({
          state_id: stateIds.get(state_name), state_name,
        })),
        district_data: [...districtDirectory.values()],
        market_data: [...marketDirectory.values()],
        cmdt_data: [...commodityDirectory.values()],
      },
    }));
    return;
  }

  const filters = [
    ["filters[state.keyword]", "State"],
    ["filters[district]", "District"],
    ["filters[market]", "Market"],
    ["filters[commodity]", "Commodity"],
  ] as const;
  let records = (sourceRecords as any[]).filter((record) =>
    filters.every(([parameter, field]) => {
      const filter = url.searchParams.get(parameter);
      if (!filter) return true;
      const actual = String(record[field]);
      // Mirror OGD's substring matching so exact post-filtering is covered.
      return parameter === "filters[commodity]"
        ? actual.toLocaleLowerCase().includes(filter.toLocaleLowerCase())
        : actual === filter;
    }),
  );
  const query = url.searchParams.get("q")?.toLocaleLowerCase();
  if (query) {
    records = records.filter((record) =>
      record.Commodity.toLocaleLowerCase().includes(query),
    );
  }
  const offset = Number(url.searchParams.get("offset") || 0);
  const limit = Number(url.searchParams.get("limit") || 50);
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({
    status: "ok",
    title: "Current Daily Price of Various Commodities from Various Markets (Mandi)",
    updated: 1_794_600_047,
    total: String(records.length),
    count: Math.min(limit, Math.max(0, records.length - offset)),
    limit: String(limit),
    offset: String(offset),
    records: records.slice(offset, offset + limit),
  }));
});

const listen = (server: http.Server) =>
  new Promise<AddressInfo>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address() as AddressInfo));
  });
const close = (server: http.Server) =>
  new Promise<void>((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve()),
  );

let passed = 0;
let failed = 0;
function assert(condition: boolean, name: string, detail = "") {
  if (condition) {
    console.log(`  PASS ${name}`);
    passed += 1;
  } else {
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
    failed += 1;
  }
}

async function main() {
  const upstreamAddress = await listen(upstream);
  delete process.env.MONGODB_URI;
  process.env.VERCEL = "1";
  process.env.DATA_GOV_API_KEY = apiKey;
  process.env.DATA_GOV_API_BASE_URL =
    `http://127.0.0.1:${upstreamAddress.port}/resource`;
  process.env.AGMARKNET_API_BASE_URL =
    `http://127.0.0.1:${upstreamAddress.port}/v1`;
  process.env.GEOCODER_BASE_URL = `http://127.0.0.1:${upstreamAddress.port}/geocoder`;
  process.env.NODE_ENV = "test";
  process.env.VERCEL_GIT_COMMIT_SHA = "integration-test-commit";
  const { createApiApp } = await import("../../../server.ts");
  const app = createApiApp();
  const apiServer = http.createServer(app);
  const apiAddress = await listen(apiServer);
  const base = `http://127.0.0.1:${apiAddress.port}`;

  try {
    console.log("\nRate-GPT live API integration tests");

    const healthResponse = await fetch(`${base}/api/v1/health`, {
      headers: { "X-Request-Id": "caller-controlled-request-id" },
    });
    const health = await healthResponse.json();
    const generatedRequestId = healthResponse.headers.get("x-request-id") || "";
    assert(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(generatedRequestId) &&
        generatedRequestId !== "caller-controlled-request-id",
      "request IDs are generated by the server and caller values are not trusted",
    );
    assert(health.success && health.data.status === "ok", "health returns minimal service status");
    assert(!("upstreamSource" in health.data) && !("apiKeyConfigured" in health.data), "health does not disclose upstream credential configuration");
    assert(!JSON.stringify(health).includes(apiKey), "health never returns government key");
    assert(
      (healthResponse.headers.get("permissions-policy") || "").includes("geolocation=(self)"),
      "same-origin weather page is allowed to request browser geolocation",
    );
    // --- reverse geocoding for "use my location" ---
    for (const [query, label] of [
      ["", "missing coordinates"],
      ["?lat=91&lon=76", "latitude above 90"],
      ["?lat=31&lon=181", "longitude above 180"],
      ["?lat=abc&lon=76", "non-numeric latitude"],
      ["?lat=&lon=76", "empty latitude"],
    ] as const) {
      const response = await fetch(`${base}/api/v1/geo/reverse${query}`);
      const body = await response.json();
      assert(response.status === 400 && body.error?.code === "VALIDATION_ERROR", `reverse geocode rejects ${label}`, JSON.stringify(body));
    }
    assert(geocoderRequests.length === 0, "invalid coordinates never reach the geocoder");
    const geoResponse = await fetch(`${base}/api/v1/geo/reverse?lat=31.056123&lon=76.653249`);
    const geo = await geoResponse.json();
    assert(
      geoResponse.status === 200 && geo.success && geo.data.displayName === "Baijnath Bazaar, Baijnath, Kangra, Himachal Pradesh",
      "reverse geocode returns the place chain for the coordinates",
      JSON.stringify(geo),
    );
    assert(geo.data.district === "Kangra" && geo.data.state === "Himachal Pradesh" && geo.data.countryCode === "IN", "reverse geocode exposes district, state and country code for mandi matching");
    assert(geo.data.latitude === 31.0561 && geo.data.longitude === 76.6532, "reverse geocode echoes coordinates rounded to ~11 m, not the raw fix");
    assert((geoResponse.headers.get("cache-control") || "").includes("no-store"), "location responses are never stored by shared caches");
    assert(geo.meta?.attribution === "© OpenStreetMap contributors", "reverse geocode carries the OpenStreetMap attribution");
    assert(geocoderRequests.length === 1 && geocoderRequests[0].searchParams.get("lat") === "31.0561", "only rounded coordinates are sent to the geocoder");
    const geoRepeat = await (await fetch(`${base}/api/v1/geo/reverse?lat=31.05614&lon=76.65319`)).json();
    assert(geoRepeat.meta?.cache === "hit" && geocoderRequests.length === 1, "a repeat lookup for the same spot is served from the in-memory cache");
    const geoNone = await fetch(`${base}/api/v1/geo/reverse?lat=0.1234&lon=0.5`);
    const geoNoneBody = await geoNone.json();
    assert(geoNone.status === 404 && geoNoneBody.error?.code === "GEOCODER_NO_RESULT", "an unmapped point returns an honest no-result error");
    const geoDiscovery = await (await fetch(`${base}/api/v1/`)).json();
    assert(JSON.stringify(geoDiscovery).includes("/api/v1/geo/reverse"), "API discovery lists the reverse geocode endpoint");

    const securityHeaders = {
      csp: healthResponse.headers.get("content-security-policy") || "",
      hsts: healthResponse.headers.get("strict-transport-security") || "",
      frame: healthResponse.headers.get("x-frame-options") || "",
      noSniff: healthResponse.headers.get("x-content-type-options") || "",
      referrer: healthResponse.headers.get("referrer-policy") || "",
      permissions: healthResponse.headers.get("permissions-policy") || "",
    };
    assert(securityHeaders.csp.includes("default-src 'self'") && !securityHeaders.csp.includes("'unsafe-eval'"), "API uses a restrictive CSP without unsafe-eval");
    const cspSources = (directive: string) => securityHeaders.csp.split(";")
      .map((value) => value.trim().split(/\s+/))
      .find(([name]) => name === directive)?.slice(1) ?? [];
    assert(cspSources("script-src").includes("https://*.clarity.ms"), "CSP permits the configured Clarity script");
    assert(cspSources("img-src").includes("https://cdn.weatherapi.com"), "CSP permits the allowlisted WeatherAPI icon host");
    assert(cspSources("img-src").includes("https://pagead2.googlesyndication.com"), "CSP permits the exact AdSense privacy-pixel image host");
    assert(
      ["https://*.clarity.ms", "https://ep1.adtrafficquality.google", "https://pagead2.googlesyndication.com"]
        .every((source) => cspSources("connect-src").includes(source)),
      "CSP permits the observed analytics and AdSense connections",
    );
    assert(securityHeaders.hsts.includes("max-age="), "API responses enable HSTS");
    assert(securityHeaders.frame === "", "API responses use CSP frame-ancestors instead of legacy X-Frame-Options");
    assert(
      ["'self'", "https://*.google.com", "https://*.googleusercontent.com", "https://*.run.app"]
        .every((source) => cspSources("frame-ancestors").includes(source)),
      "API responses restrict framing to the configured first-party and trusted Google origins",
    );
    assert(securityHeaders.noSniff === "nosniff", "API responses set nosniff");
    assert(securityHeaders.referrer === "strict-origin-when-cross-origin", "API responses use a strict referrer policy");
    assert(securityHeaders.permissions.includes("camera=()") && securityHeaders.permissions.includes("microphone=()") && securityHeaders.permissions.includes("geolocation=(self)"), "API responses disable camera and microphone while allowing same-origin weather geolocation");
    assert(healthResponse.headers.get("access-control-allow-origin") === null, "API does not enable cross-origin access");

    const docs = await fetch(`${base}/api/v1/docs`);
    assert(docs.status === 404, "OpenAPI documentation endpoint is not publicly exposed");

    const missingConsent = await fetch(`${base}/api/v1/contact`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test", email: "test@example.com", message: "Hello", consent: false }),
    });
    assert(missingConsent.status === 400, "contact submission requires explicit policy consent");

    const oversizedBody = await fetch(`${base}/api/v1/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test", email: "test@example.com", message: "x".repeat(40 * 1024), consent: true }),
    });
    const oversizedPayload = await oversizedBody.json();
    assert(
      oversizedBody.status === 413 &&
        oversizedPayload.error?.code === "PAYLOAD_TOO_LARGE",
      "oversized JSON request bodies are rejected with HTTP 413",
    );

    const malformedBody = await fetch(`${base}/api/v1/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{invalid-json",
    });
    const malformedPayload = await malformedBody.json();
    assert(
      malformedBody.status === 400 && malformedPayload.error?.code === "BAD_REQUEST",
      "malformed JSON receives a safe HTTP 400 response",
    );

    const previousFetch = globalThis.fetch;
    const previousContactKey = process.env.WEB3FORMS_ACCESS_KEY;
    const forwardedContact: { value?: Record<string, unknown> } = {};
    process.env.WEB3FORMS_ACCESS_KEY = "integration-only-contact-key";
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      assert(String(input) === "https://api.web3forms.com/submit", "contact is forwarded server-to-server");
      forwardedContact.value = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as typeof fetch;
    const contactResponse = await previousFetch(`${base}/api/v1/contact`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test User", email: "test@example.com", phone: "", message: "Test request", consent: true, botcheck: "" }),
    });
    const contactPayload = await contactResponse.json();
    assert(contactResponse.status === 200 && contactPayload.success, "valid consented contact form is accepted");
    assert(forwardedContact.value?.access_key === "integration-only-contact-key", "contact provider key is attached only on the server");
    assert(!JSON.stringify(contactPayload).includes("integration-only-contact-key"), "contact response never exposes provider key");
    globalThis.fetch = previousFetch;
    if (previousContactKey === undefined) delete process.env.WEB3FORMS_ACCESS_KEY;
    else process.env.WEB3FORMS_ACCESS_KEY = previousContactKey;

    const discoveryResponse = await fetch(`${base}/api/v1/`);
    const discovery = await discoveryResponse.json();
    assert(
      discoveryResponse.status === 200 &&
        discovery.success &&
        discovery.data.openapi.endsWith("/openapi.json") &&
        discovery.data.priceStorage === "mongodb-15-day-ttl" &&
        discovery.data.commitSha === "integration-test-commit" &&
        discovery.data.endpoints?.contact === "/api/v1/contact" &&
        discovery.data.endpoints?.trend === "/api/v1/prices/trend",
      "API root provides machine-readable discovery for all public endpoints, including contact and MongoDB historical trends",
    );

    const sourceRegistryResponse = await fetch(`${base}/api/v1/meta/sources`);
    const sourceRegistry = await sourceRegistryResponse.json();
    const livePriceSources = sourceRegistry.data?.filter((source: any) => source.enabledForPrices) ?? [];
    assert(
      sourceRegistryResponse.status === 200 && sourceRegistry.success &&
        livePriceSources.length === 1 &&
        livePriceSources[0]?.sourceId === "ogd-agmarknet-current-daily",
      "source registry exposes only the verified current OGD feed as an active price source",
    );
    assert(
      sourceRegistry.meta?.directorySources === 1 &&
        sourceRegistry.data?.some((source: any) =>
          source.sourceId === "agmarknet2-administrative-directory" &&
          source.enabledForFilters === true && source.enabledForPrices === false
        ),
      "AGMARKNET 2.0 is clearly identified as a selector directory, not a price feed",
    );
    assert(
      sourceRegistry.meta?.independentFallbacks === 0 &&
        sourceRegistry.data?.some((source: any) =>
          source.sourceId === "enam-trading-details" &&
          source.integrationStatus === "discovery-only" && source.enabledForPrices === false
        ),
      "unverified e-NAM trade data is never silently used as a mandi-price fallback",
    );
    assert(!JSON.stringify(sourceRegistry).includes(apiKey), "source registry never exposes upstream credentials");

    const filters = await fetch(`${base}/api/v1/meta/filters?state=Maharashtra&district=Pune`)
      .then((r) => r.json());
    assert(filters.success && filters.data.districts.includes("Pune"), "live filters return selected-state districts");
    assert(filters.data.markets.includes("Pune Market"), "live filters return selected-district markets");
    const initialFilterRequest = upstreamRequests.at(-1)!;

    assert(
      filters.data.states.length === 36 &&
        expectedStatesAndUnionTerritories.every((state) => filters.data.states.includes(state)),
      "state selector contains all 28 States and 8 Union Territories",
    );

    // Exercise all state selectors against the official AGMARKNET directory.
    // Directory entries remain selectable even when OGD has no price row for them.
    for (const stateName of expectedStatesAndUnionTerritories) {
      const stateResponse = await fetch(
        `${base}/api/v1/meta/filters?state=${encodeURIComponent(stateName)}`,
      );
      const statePayload = await stateResponse.json();
      const stateId = stateIds.get(stateName);
      const expectedDistricts = [...new Set(
        [...districtDirectory.values()]
          .filter((district) => district.state_id === stateId)
          .map((district) => district.district_name),
      )].sort((left, right) => left.localeCompare(right));
      assert(
        stateResponse.status === 200 &&
          statePayload.success &&
          statePayload.data.states.includes(stateName),
        `state selector request succeeds for ${stateName}`,
      );
      assert(
        JSON.stringify(statePayload.data.districts) === JSON.stringify(expectedDistricts) &&
          statePayload.data.coverage.status === "complete",
        `district discovery is state-scoped and complete for ${stateName}`,
      );
    }
    const arunachalFilters = await fetch(
      `${base}/api/v1/meta/filters?state=${encodeURIComponent(directoryOnlyState)}`,
    ).then((response) => response.json());
    assert(
      arunachalFilters.success &&
        arunachalFilters.data.districts.includes(directoryOnlyDistrict),
      "administrative district remains selectable even when OGD has no current price observation",
    );
    const directoryOnlyMarkets = await fetch(
      `${base}/api/v1/meta/filters?state=${encodeURIComponent(directoryOnlyState)}&district=${encodeURIComponent(directoryOnlyDistrict)}`,
    ).then((response) => response.json());
    assert(
      directoryOnlyMarkets.success &&
        directoryOnlyMarkets.data.markets.includes(directoryOnlyMarket),
      "registered mandi remains selectable independently of current price records",
    );
    const directoryOnlyPrices = await fetch(
      `${base}/api/v1/prices?state=${encodeURIComponent(directoryOnlyState)}&district=${encodeURIComponent(directoryOnlyDistrict)}&market=${encodeURIComponent(directoryOnlyMarket)}&limit=10`,
    ).then((response) => response.json());
    assert(
      directoryOnlyPrices.success && Array.isArray(directoryOnlyPrices.data) &&
        directoryOnlyPrices.data.length === 0,
      "directory-only mandi returns an honest empty price result instead of fabricated observations",
    );
    const baijnathFilters = await fetch(
      `${base}/api/v1/meta/filters?state=Himachal%20Pradesh&district=Kangra`,
    ).then((response) => response.json());
    assert(
      baijnathFilters.success && baijnathFilters.data.markets.includes("SMY Baijnath"),
      "Baijnath remains selectable from the administrative directory without a live crop-price row",
    );
    const baijnathBrinjal = await fetch(
      `${base}/api/v1/prices?state=Himachal%20Pradesh&district=Kangra&market=SMY%20Baijnath&commodity=Brinjal&limit=10`,
    ).then((response) => response.json());
    assert(
      baijnathBrinjal.success && Array.isArray(baijnathBrinjal.data) &&
        baijnathBrinjal.data.length === 0,
      "Baijnath Brinjal returns an honest no-published-observation result rather than an invented price",
    );

    const directoryPath = "/v1/daily-price-arrival/filters";
    const beforeCacheCheck = upstreamRequests.filter((request) => request.pathname.endsWith(directoryPath)).length;
    const repeatedFilters = await fetch(`${base}/api/v1/meta/filters?state=Maharashtra&district=Pune`).then((response) => response.json());
    const afterCacheCheck = upstreamRequests.filter((request) => request.pathname.endsWith(directoryPath)).length;
    assert(repeatedFilters.success && repeatedFilters.meta.filterCacheStatus === "temporary-cache" && afterCacheCheck === beforeCacheCheck, "repeated location filter requests reuse the cached AGMARKNET directory");
    assert(filters.data.coverage.status === "complete" && filters.meta.coverage.pagesScanned === 1, "filter responses expose administrative directory coverage");
    assert(
      initialFilterRequest.pathname.endsWith(directoryPath),
      "state and mandi selectors are discovered from the official AGMARKNET administrative directory",
      `actual path: ${initialFilterRequest.pathname}`,
    );
    assert(
      filters.meta.source === "Government of India AGMARKNET 2.0",
      "filter metadata identifies the administrative directory source",
      `actual source: ${JSON.stringify(filters.meta.source)}`,
    );

    const filteredResponse = await fetch(
      `${base}/api/v1/prices?state=Maharashtra&district=Pune&market=Pune%20Market&commodity=Apple&sort=modal_price_desc&limit=2`,
    );
    const filtered = await filteredResponse.json();
    const filteredRequest = upstreamRequests.at(-1)!;
    assert(filteredResponse.status === 200 && filtered.data[0]?.commodity === "Apple", "filtered live prices return government record");
    assert(filteredRequest.searchParams.get("filters[state.keyword]") === "Maharashtra", "prices pass state filter upstream");
    assert(filteredRequest.searchParams.get("filters[district]") === "Pune", "prices pass district published field ID upstream");
    assert(filteredRequest.searchParams.get("filters[market]") === "Pune Market", "prices pass market published field ID upstream");
    assert(filteredRequest.searchParams.get("filters[commodity]") === "Apple", "prices pass commodity published field ID upstream");
    assert(!filteredRequest.searchParams.has("sort[Modal_Price]"), "unsupported OGD modal-price sorting is not requested upstream");
    assert(!filteredRequest.searchParams.has("sort[order]"), "price sort does not send invalid sort[order] parameter");
    assert(!filteredRequest.searchParams.has("sort[Arrival_Date]"), "date sort is omitted because AGMARKNET Arrival_Date is not sortable");
    assert(filtered.meta.total === 2 && filtered.data.length === 1, "upstream totals are retained while duplicate daily records are removed");
    assert(filtered.meta.upstreamHasNext === false && filtered.meta.truncated === false, "price pagination distinguishes upstream completion from local boundary truncation");
    assert(filtered.meta.cacheStatus === "live" && filtered.meta.fetchedAt, "live source and fetch timestamp are returned");
    assert(
      filtered.meta.sourceId === "ogd-agmarknet-current-daily" &&
        filtered.meta.priceBasis === "daily-market-report" &&
        filtered.meta.sourceLineageId === "agmarknet-current-daily-feed" &&
        filtered.meta.sourceRuntimeVerified === true,
      "live price response carries provider ID, price basis, lineage and runtime verification",
    );

    const potatoResponse = await fetch(
      `${base}/api/v1/prices?state=Maharashtra&district=Pune&market=Pune%20Market&commodity=Potato&limit=10`,
    );
    const potato = await potatoResponse.json();
    assert(
      potatoResponse.status === 200 &&
        potato.data.length === 1 &&
        potato.data[0].commodity === "Potato",
      "exact commodity selection excludes substring neighbours such as Sweet Potato",
    );
    assert(
      potato.meta.total === null && potato.meta.hasNext === false,
      "exact post-filter does not publish OGD's broader substring total as an exact count",
    );
    assert(
      filtered.meta.upstreamUpdatedAt === "2026-11-13T20:00:47.000Z" &&
        filtered.meta.upstreamUpdatedAt !== filtered.meta.fetchedAt,
      "upstream dataset update time is returned separately from the successful fetch time",
    );
    assert(filtered.data[0]?.source_unit === "Not provided by source", "missing source unit is not fabricated as Rs/Quintal");
    assert(!JSON.stringify(filtered).includes(apiKey), "price response never returns government key");

    const aggregateResponse = await fetch(
      `${base}/api/v1/prices/aggregate?state=Maharashtra&district=Pune&market=Pune%20Market&commodity=Apple&sort=date_desc&limit=10`,
    );
    const aggregate = await aggregateResponse.json();
    const aggregateApple = aggregate.data?.[0];
    assert(
      aggregateResponse.status === 200 && aggregate.success === true &&
        Array.isArray(aggregate.data) && aggregate.data.length === 1,
      "source-aware aggregate API groups duplicate upstream Apple rows into one market/crop/date observation",
    );
    assert(
      aggregateApple?.priceBasis === "daily-market-report" &&
        aggregateApple?.eventDate === "2026-11-13" &&
        aggregateApple?.selectedObservation?.sourceId === "ogd-agmarknet-current-daily",
      "aggregate API preserves daily basis, source ID and source event date",
    );
    assert(
      aggregateApple?.comparisonStatus === "single-source" &&
        aggregateApple?.independentSourceCount === 1 &&
        aggregateApple?.selectedObservation?.freshnessStatus === "stale",
      "aggregate API exposes honest single-source and stale status without overstating corroboration",
    );
    assert(
      aggregate.meta?.mode === "single-source" &&
        aggregate.meta?.availableProviders === 1 &&
        aggregate.meta?.availableIndependentFallbacks === 0 &&
        aggregate.meta?.sourceId === "ogd-agmarknet-current-daily",
      "aggregate metadata counts only actually available, lineage-verified independent fallbacks",
    );
    assert(
      aggregateApple?.selectedObservation?.observation?.unit === null,
      "aggregate route keeps unreported units null instead of inferring a market unit",
    );
    assert(!JSON.stringify(aggregate).includes(apiKey), "aggregate route never exposes the OGD API key");

    const aggregateBaijnathResponse = await fetch(
      `${base}/api/v1/prices/aggregate?state=Himachal%20Pradesh&district=Kangra&market=SMY%20Baijnath&commodity=Brinjal&limit=10`,
    );
    const aggregateBaijnath = await aggregateBaijnathResponse.json();
    assert(
      aggregateBaijnathResponse.status === 200 &&
        aggregateBaijnath.success === true &&
        Array.isArray(aggregateBaijnath.data) &&
        aggregateBaijnath.data.length === 0,
      "Baijnath Brinjal aggregate API returns an honest empty observation set rather than an invented or substituted price",
    );
    assert((filteredResponse.headers.get("cache-control") || "").includes("s-maxage=60"), "daily government price observations use a short 60-second shared cache");

    const delhiResponse = await fetch(`${base}/api/v1/prices?state=Delhi&limit=5`);
    const delhiPayload = await delhiResponse.json();
    const delhiRequest = upstreamRequests.at(-1)!;
    assert(
      delhiResponse.status === 200 &&
        delhiPayload.data.some((record: any) => record.state === "NCT of Delhi"),
      "canonical Delhi selection returns OGD records published under NCT of Delhi",
    );
    assert(
      delhiRequest.searchParams.get("filters[state.keyword]") === "NCT of Delhi",
      "canonical Delhi filter is normalized to the exact OGD state spelling",
    );

    const firstPage = await fetch(`${base}/api/v1/prices?limit=2&offset=0`).then((r) => r.json());
    const secondPage = await fetch(`${base}/api/v1/prices?limit=2&offset=2`).then((r) => r.json());
    const nationalRequest = upstreamRequests.at(-2);
    assert(
      Boolean(nationalRequest &&
        !nationalRequest.searchParams.has("filters[state.keyword]") &&
        !nationalRequest.searchParams.has("filters[district]") &&
        !nationalRequest.searchParams.has("filters[market]")),
      "unfiltered national pages do not apply location filters",
    );
    assert(firstPage.meta.nextOffset === 2 && firstPage.meta.hasNext, "first live page advertises next upstream offset");
    assert(upstreamRequests.at(-1)?.searchParams.get("offset") === "2", "next-page request advances upstream offset");
    assert(secondPage.meta.offset === 2, "second-page response reflects upstream offset");
    assert(firstPage.data.length === 1 && secondPage.data.length === 2, "duplicate records within a page are removed");
    assert(secondPage.data.some((record: any) => record.commodity === "Guava" && record.min_price === null && record.modal_price === null), "missing prices stay null");

    const verifiedAndhraMarkets = [
      { market: "Chintapally APMC", commodity: "Gur(Jaggery)", grade: "FAQ" },
      { market: "Araku Valley APMC", commodity: "Turmeric", grade: "Grade Range-1" },
      { market: "Paderu APMC", commodity: "Groundnut", grade: "Grade Range-2" },
    ];
    for (const item of verifiedAndhraMarkets) {
      const query = new URLSearchParams({
        state: "Andhra Pradesh",
        district: "Alluri Sitharama Raju",
        market: item.market,
        commodity: item.commodity,
        limit: "100",
        offset: "0",
      });
      const marketResponse = await fetch(`${base}/api/v1/prices?${query}`);
      const marketPayload = await marketResponse.json();
      const sourceRequest = upstreamRequests.at(-1)!;
      assert(
        marketResponse.status === 200 &&
          marketPayload.meta.total === 1 &&
          marketPayload.data.length === 1 &&
          marketPayload.data[0]?.market === item.market &&
          marketPayload.data[0]?.commodity === item.commodity &&
          marketPayload.data[0]?.grade === item.grade,
        `${item.market} regression preserves the source observation`,
      );
      assert(
        sourceRequest.searchParams.get("filters[state.keyword]") === "Andhra Pradesh" &&
          sourceRequest.searchParams.get("filters[district]") === "Alluri Sitharama Raju" &&
          sourceRequest.searchParams.get("filters[market]") === item.market &&
          sourceRequest.searchParams.get("filters[commodity]") === item.commodity,
        `${item.market} regression sends exact state, district, market and commodity filters upstream`,
      );
    }

    const searchResponse = await fetch(`${base}/api/v1/commodities/search?q=%E0%A4%85%E0%A4%82%E0%A4%97%E0%A5%82%E0%A4%B0`);
    const search = await searchResponse.json();
    assert(search.success && search.data.length === 1 && search.data[0] === "Grapes", "Hindi commodity search returns an upstream commodity only");
    assert(search.meta.sourceDerived === true, "commodity search identifies source-derived suggestions");
    assert((searchResponse.headers.get("cache-control") || "").includes("s-maxage=300"), "commodity autocomplete uses a five-minute shared cache");

    const historicalDateQuery = await fetch(
      `${base}/api/v1/prices?state=Maharashtra&date=2026-11-13`,
    );
    const historicalDatePayload = await historicalDateQuery.json();
    assert(
      historicalDateQuery.status === 410 &&
        historicalDatePayload.error?.code === "HISTORICAL_DATE_UNAVAILABLE",
      "unsupported historical date filters are rejected instead of returning unrelated current records",
    );

    const comparisonResponse = await fetch(
      `${base}/api/v1/prices/compare?commodity=Apple&date=2026-11-13`,
    );
    const comparison = await comparisonResponse.json();
    assert(
      comparisonResponse.status === 410 &&
        comparison.error?.code === "HISTORICAL_DATE_UNAVAILABLE",
      "date-specific market comparisons are disabled when the upstream source cannot query historical dates",
    );

    const historicalTrend = await fetch(
      `${base}/api/v1/prices/trend?commodity=Apple&market=Pune%20Market`,
    );
    assert(historicalTrend.status === 503, "historical trend reads report unavailable storage when MongoDB is not configured");

    const status = await fetch(`${base}/api/v1/sync-status`).then((r) => r.json());
    assert(status.data.mode === "live-only" && status.data.bulkSyncEnabled === false, "sync status reports live-only mode before MongoDB is configured");
    assert(status.data.schedulerEnabled === false, "sync status confirms no scheduler");
    assert(status.data.priceStorage === "mongodb-15-day-ttl" && status.data.storageConfigured === false, "sync status reports MongoDB history as not yet configured");
    assert(status.data.storageAvailable === false, "sync status never reports unconfigured history storage as available");
    assert(status.data.latestSync === null, "sync status does not invent a sync record before the first collection");
    assert(typeof status.data.timestamp === "string" && Number.isFinite(Date.parse(status.data.timestamp)), "sync status exposes a valid response timestamp");

    const invalid = await fetch(`${base}/api/v1/prices?offset=-1`);
    assert(invalid.status === 400, "invalid pagination is rejected");
    assert(!JSON.stringify(filtered).includes("api-key"), "upstream key parameter is not exposed in response");

    console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await close(apiServer);
    await close(upstream);
  }
}

main().catch((error) => {
  console.error("Integration test failed:", error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});
