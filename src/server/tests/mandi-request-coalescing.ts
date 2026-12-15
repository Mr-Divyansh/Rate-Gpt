import { fetchLivePrices } from "../services/mandiDataService.js";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`FAIL ${message}`);
  console.log(`PASS ${message}`);
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function okResponse(): Response {
  return new Response(JSON.stringify({
    records: [{
      id: "baijnath-brinjal-1",
      State: "Himachal Pradesh",
      District: "Kangra",
      Market: "SMY Baijnath",
      Commodity: "Brinjal",
      Variety: "Local",
      Arrival_Date: "12/12/2026",
      Min_Price: "100",
      Max_Price: "150",
      Modal_Price: "125",
    }],
  }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

async function main(): Promise<void> {
  const previousApiKey = process.env.DATA_GOV_API_KEY;
  process.env.DATA_GOV_API_KEY = "request-coalescing-test-key";

  try {
    let concurrentCalls = 0;
    const delayedFetcher: typeof fetch = async () => {
      concurrentCalls += 1;
      await delay(40);
      return okResponse();
    };

    const query = {
      state: "Himachal Pradesh",
      district: "Kangra",
      market: "SMY Baijnath",
      commodity: "Brinjal",
      limit: 10,
      offset: 0,
    };
    const [first, second, third] = await Promise.all([
      fetchLivePrices(query, delayedFetcher),
      fetchLivePrices(query, delayedFetcher),
      fetchLivePrices(query, delayedFetcher),
    ]);

    assert(
      concurrentCalls === 1,
      "concurrent identical live-price queries share one upstream request",
    );
    assert(
      first.records.length === 1 &&
        second.records.length === 1 &&
        third.records.length === 1 &&
        first.records[0]?.modal_price === 125,
      "coalesced callers receive the same validated price result",
    );

    let distinctCalls = 0;
    const distinctFetcher: typeof fetch = async () => {
      distinctCalls += 1;
      await delay(30);
      return okResponse();
    };
    await Promise.all([
      fetchLivePrices({ ...query, limit: 10 }, distinctFetcher),
      fetchLivePrices({ ...query, limit: 11 }, distinctFetcher),
    ]);
    assert(
      distinctCalls === 2,
      "different upstream pagination queries are never coalesced together",
    );

    let retryCalls = 0;
    const recoveryFetcher: typeof fetch = async () => {
      retryCalls += 1;
      if (retryCalls === 1) {
        return new Response("upstream rejected request", { status: 403 });
      }
      return okResponse();
    };
    let firstCallRejected = false;
    try {
      await fetchLivePrices(query, recoveryFetcher);
    } catch {
      firstCallRejected = true;
    }
    const recovered = await fetchLivePrices(query, recoveryFetcher);
    assert(
      firstCallRejected && retryCalls === 2 && recovered.records.length === 1,
      "failed in-flight requests are removed so a later request can recover",
    );

    console.log("Mandi request coalescing tests passed.");
  } finally {
    if (previousApiKey === undefined) {
      delete process.env.DATA_GOV_API_KEY;
    } else {
      process.env.DATA_GOV_API_KEY = previousApiKey;
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
