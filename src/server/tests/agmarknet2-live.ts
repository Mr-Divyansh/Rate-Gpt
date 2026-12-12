const BASE_URL = "https://api.agmarknet.gov.in/v1";
const HEADERS = {
  Accept: "application/json",
  Origin: "https://agmarknet.gov.in",
  Referer: "https://agmarknet.gov.in/",
  "User-Agent": "RateGPT/1.0 (https://rate-gpt.vercel.app; public mandi price discovery)",
};

function check(condition: boolean, label: string): void {
  if (!condition) throw new Error(`FAIL ${label}`);
  console.log(`PASS ${label}`);
}

async function fetchPublicCatalogue(): Promise<Response | null> {
  const url = `${BASE_URL}/daily-price-arrival/filters`;
  let lastError: unknown;

  // This is an external government API, so transient latency must not make
  // the entire CI run fail on the first slow response.
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });

      if (response.ok || (response.status < 500 && response.status !== 429)) {
        return response;
      }
      lastError = new Error(`AGMARKNET returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    if (attempt < 4) {
      const delayMs = attempt * 2_000;
      const reason = lastError instanceof Error ? lastError.message : String(lastError ?? "unknown error");
      console.warn(`AGMARKNET catalogue request attempt ${attempt}/4 failed: ${reason}; retrying in ${delayMs}ms`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  const reason = lastError instanceof Error ? lastError.message : String(lastError ?? "unknown error");
  console.warn(`SKIP live AGMARKNET catalogue verification: the upstream service was unreachable after 4 attempts (${reason}). Deterministic AGMARKNET service and API contract tests have already run separately.`);
  return null;
}

async function main(): Promise<void> {
  console.log("Checking the public AGMARKNET 2.0 administrative catalogue");

  const response = await fetchPublicCatalogue();
  if (!response) return;
  check(response.ok, "official filter endpoint returns HTTP success");
  const payload = await response.json() as any;
  check(payload?.status === true && payload?.data, "official filter response has the documented success envelope");

  const states = Array.isArray(payload.data.state_data) ? payload.data.state_data : [];
  const districts = Array.isArray(payload.data.district_data) ? payload.data.district_data : [];
  const markets = Array.isArray(payload.data.market_data) ? payload.data.market_data : [];
  const commodities = Array.isArray(payload.data.cmdt_data) ? payload.data.cmdt_data : [];
  const canonicalStateName = (value: string): string => {
    switch (value.trim().toLocaleLowerCase("en-IN")) {
      case "andaman and nicobar": return "Andaman and Nicobar Islands";
      case "chattisgarh": return "Chhattisgarh";
      case "dadra and nagar haveli":
      case "daman and diu": return "Dadra and Nagar Haveli and Daman and Diu";
      case "nct of delhi": return "Delhi";
      case "keralam": return "Kerala";
      case "pondicherry": return "Puducherry";
      default: return value.trim();
    }
  };
  const canonicalStates = new Set(states.filter((row: any) => row.state_name !== "All States/UTs").map((row: any) => canonicalStateName(row.state_name)));
  const expectedCanonicalStates = [
    "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
    "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa",
    "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka",
    "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur",
    "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan",
    "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  ];
  const missingCanonicalStates = expectedCanonicalStates.filter((name) => !canonicalStates.has(name));
  check(
    canonicalStates.size >= 35 &&
      canonicalStates.size <= 36 &&
      missingCanonicalStates.every((name) => name === "Ladakh"),
    "official source directory maps every available canonical state; Ladakh may be absent from the source",
  );
  check(states.some((row: any) => row.state_name === "Himachal Pradesh"), "official catalogue contains Himachal Pradesh");
  check(districts.length > 0 && markets.length > 0 && commodities.length > 0, "official catalogue contains district, mandi and commodity directories");

  const hp = states.find((row: any) => row.state_name === "Himachal Pradesh");
  const hpDistricts = districts.filter((row: any) => row.state_id === hp.state_id);
  const hpMarkets = markets.filter((row: any) => row.state_id === hp.state_id && Number.isInteger(row.id));
  const potato = commodities.find((row: any) => row.cmdt_name === "Potato");
  check(hpDistricts.length > 0 && hpMarkets.length > 0, "Himachal Pradesh has registered districts and mandis");
  check(Boolean(potato), "official catalogue contains a Potato commodity selector");

  console.log(
    `AGMARKNET 2.0 directory: ${states.length} source state rows / ${canonicalStates.size} available canonical states; Ladakh may have no source directory entry; Himachal Pradesh: ${hpDistricts.length} districts, ${hpMarkets.length} registered mandis; ${commodities.length} commodities.`,
  );
  console.log("INFO CAPTCHA-gated price-report endpoints are intentionally not automated. Price observations continue to come from the key-authenticated OGD API.");
}

main().catch((error) => {
  console.error("AGMARKNET 2.0 public catalogue verification failed:", error);
  process.exitCode = 1;
});
