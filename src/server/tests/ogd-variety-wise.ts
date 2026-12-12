import { fetchVarietyWisePrices, GovernmentApiError } from "../services/mandiDataService.js";

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error("FAIL " + message);
  console.log("PASS " + message);
}

async function main(): Promise<void> {
  const oldKey = process.env.DATA_GOV_API_KEY;
  const oldEnabled = process.env.OGD_VARIETY_WISE_ENABLED;
  const oldBase = process.env.DATA_GOV_API_BASE_URL;
  const oldNodeEnv = process.env.NODE_ENV;

  try {
    process.env.DATA_GOV_API_KEY = "test-only-key";
    process.env.DATA_GOV_API_BASE_URL = "https://api.data.gov.in/resource";
    process.env.NODE_ENV = "test";
    delete process.env.OGD_VARIETY_WISE_ENABLED;

    let disabledError: unknown;
    try {
      await fetchVarietyWisePrices({}, async () => new Response("{}"));
    } catch (error) {
      disabledError = error;
    }
    check(
      disabledError instanceof GovernmentApiError && disabledError.httpStatus === 503,
      "variety-wise diagnostic adapter is disabled unless explicitly opted in",
    );

    process.env.OGD_VARIETY_WISE_ENABLED = "true";
    let requestedUrl = "";
    const result = await fetchVarietyWisePrices({
      state: "Himachal Pradesh",
      district: "Kangra",
      market: "Baijnath",
      commodity: "Potato",
      limit: 10,
      offset: 0,
    }, async (input) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({
        total: 3,
        limit: 10,
        offset: 0,
        records: [
          {
            State: "Himachal Pradesh",
            District: "Kangra",
            Market: "Baijnath",
            Commodity: "Potato",
            Variety: "Local",
            Grade: "FAQ",
            Arrival_Date: "11/12/2026",
            Min_Price: "1200",
            Max_Price: "1400",
            Modal_Price: "1300",
          },
          {
            State: "Himachal Pradesh",
            District: "Kangra",
            Market: "Baijnath",
            Commodity: "Sweet Potato",
            Variety: "Other",
            Arrival_Date: "11/12/2026",
            Min_Price: "900",
            Max_Price: "1000",
            Modal_Price: "950",
          },
          {
            State: "Punjab",
            District: "Ludhiana",
            Market: "Ludhiana",
            Commodity: "Potato",
            Arrival_Date: "11/12/2026",
            Min_Price: "1000",
            Max_Price: "1100",
            Modal_Price: "1050",
          },
        ],
      }), { status: 200, headers: { "content-type": "application/json" } });
    });

    check(
      new URL(requestedUrl).pathname.endsWith("/35985678-0d79-46b4-9ed6-6f13308a1d24"),
      "adapter requests the dedicated OGD variety-wise resource",
    );
    check(
      new URL(requestedUrl).searchParams.get("filters[State]") === "Himachal Pradesh" &&
        new URL(requestedUrl).searchParams.get("filters[District]") === "Kangra" &&
        new URL(requestedUrl).searchParams.get("filters[Market]") === "Baijnath" &&
        new URL(requestedUrl).searchParams.get("filters[Commodity]") === "Potato",
      "adapter uses the dataset's case-sensitive geographic and commodity filter fields",
    );
    check(
      result.records.length === 1 &&
        result.records[0]?.market === "Baijnath" &&
        result.records[0]?.commodity === "Potato" &&
        result.records[0]?.modal_price === 1300,
      "adapter locally enforces exact market and commodity matches",
    );
    check(
      result.records[0]?.arrival_date === "2026-12-11" &&
        result.records[0]?.variety === "Local" &&
        result.records[0]?.grade === "FAQ",
      "adapter normalizes arrival dates and preserves variety and grade",
    );
    check(
      result.records[0]?.source_unit === "Not provided by source",
      "adapter does not invent a price unit absent from the dataset response",
    );
    check(
      result.meta.sourceId === "ogd-variety-wise-daily-market-prices" &&
        result.meta.sourceRuntimeVerified === false &&
        result.meta.sourceLineageId === "agmarknet-current-daily-feed",
      "adapter preserves its own identity and marks runtime and shared lineage honestly",
    );
    check(
      result.meta.total === null,
      "result total becomes unknown when broad upstream substring matches were excluded",
    );

    console.log("OGD variety-wise adapter tests passed.");
  } finally {
    if (oldKey === undefined) delete process.env.DATA_GOV_API_KEY;
    else process.env.DATA_GOV_API_KEY = oldKey;
    if (oldEnabled === undefined) delete process.env.OGD_VARIETY_WISE_ENABLED;
    else process.env.OGD_VARIETY_WISE_ENABLED = oldEnabled;
    if (oldBase === undefined) delete process.env.DATA_GOV_API_BASE_URL;
    else process.env.DATA_GOV_API_BASE_URL = oldBase;
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldNodeEnv;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
