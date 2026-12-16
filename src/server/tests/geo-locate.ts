/**
 * Tests for the location pipeline: GPS refinement, reverse-geocode parsing,
 * and matching a detected place to the official mandi directory.
 * Run: node --import <ts-resolver> src/server/tests/geo-locate.ts   (or `tsx` in the normal toolchain)
 */
import {
  classifyAccuracy,
  formatAccuracy,
  getBestPosition,
  nameSimilarity,
  pickConfidentMatch,
  resolveMandiFromPlace,
  validateReversePlace,
  reversePlace,
} from "../../../script/geo-locate.js";
import {
  buildDisplayName,
  normalizeNominatimAddress,
  resetGeoServiceForTests,
  reverseGeocode,
  GeocoderError,
} from "../services/geoService.js";

let passed = 0;
let failed = 0;
function check(condition: unknown, label: string): void {
  if (condition) {
    passed += 1;
    console.log(`PASS ${label}`);
  } else {
    failed += 1;
    console.error(`FAIL ${label}`);
  }
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/* ---------------- accuracy helpers ---------------- */
check(classifyAccuracy(12) === "precise" && classifyAccuracy(100) === "precise", "accuracy <= 100 m is precise");
check(classifyAccuracy(350) === "good", "accuracy <= 500 m is good");
check(classifyAccuracy(2400) === "approximate", "accuracy <= 5 km is approximate");
check(classifyAccuracy(18000) === "coarse", "accuracy above 5 km is coarse");
check(classifyAccuracy(NaN) === "unknown" && classifyAccuracy(-1) === "unknown", "missing accuracy is unknown");
check(formatAccuracy(35.4) === "±35 m" && formatAccuracy(2400) === "±2.4 km" && formatAccuracy(18000) === "±18 km", "accuracy formats as metres or km");

/* ---------------- getBestPosition ---------------- */
type Handlers = { ok?: (p: unknown) => void; err?: (e: unknown) => void };
function fakeGeolocation() {
  const handlers: Handlers = {};
  let cleared = false;
  return {
    api: {
      watchPosition(ok: (p: unknown) => void, err: (e: unknown) => void) {
        handlers.ok = ok;
        handlers.err = err;
        return 7;
      },
      clearWatch(id: number) {
        if (id === 7) cleared = true;
      },
    },
    emit(latitude: number, longitude: number, accuracy: number) {
      handlers.ok?.({ coords: { latitude, longitude, accuracy }, timestamp: Date.now() });
    },
    fail(code: number) {
      handlers.err?.({ code, message: "x" });
    },
    get cleared() {
      return cleared;
    },
  };
}

{
  // A coarse Wi-Fi/IP fix arrives first, then GPS refines it: the precise one must win.
  const geo = fakeGeolocation();
  const seen: number[] = [];
  const pending = getBestPosition({ permission: "granted", geolocation: geo.api as never, targetAccuracy: 40, maxWaitMs: 5000, onProgress: (p: { accuracy: number }) => seen.push(p.accuracy) });
  geo.emit(31.2, 76.9, 9000); // coarse network fix, wrong town
  await sleep(20);
  geo.emit(31.0561, 76.6532, 180);
  await sleep(20);
  geo.emit(31.0562, 76.6533, 28);
  const best = await pending;
  check(best.accuracy === 28 && Math.abs(best.latitude - 31.0562) < 1e-9, "getBestPosition returns the most accurate fix, not the first coarse one");
  check(seen.length === 3 && seen[0] === 9000, "getBestPosition reports progress for every fix");
  check(geo.cleared, "getBestPosition stops watching once resolved");
  check(best.tier === "precise", "getBestPosition classifies the final accuracy");
}
{
  // Never swap a good fix for a worse later one.
  const geo = fakeGeolocation();
  const pending = getBestPosition({ permission: "granted", geolocation: geo.api as never, targetAccuracy: 5, maxWaitMs: 700, stallMs: 5000 });
  geo.emit(31.05, 76.65, 60);
  geo.emit(31.9, 76.1, 900);
  const best = await pending;
  check(best.accuracy === 60 && best.latitude === 31.05, "a later worse fix never replaces a better one");
}
{
  const geo = fakeGeolocation();
  const pending = getBestPosition({ permission: "granted", geolocation: geo.api as never, maxWaitMs: 5000 });
  geo.fail(1);
  let code = "";
  try { await pending; } catch (error) { code = (error as { code: string }).code; }
  check(code === "permission-denied", "permission denial rejects immediately");
}
{
  const geo = fakeGeolocation();
  const started = Date.now();
  const pending = getBestPosition({ permission: "granted", geolocation: geo.api as never, maxWaitMs: 5000 });
  geo.fail(3);
  let code = "";
  try { await pending; } catch (error) { code = (error as { code: string }).code; }
  check(code === "timeout" && Date.now() - started < 500 && geo.cleared,
    "a browser timeout without a fix rejects immediately and clears the location watch");
}
{
  const geo = fakeGeolocation();
  const pending = getBestPosition({ permission: "granted", geolocation: geo.api as never, maxWaitMs: 5000 });
  geo.fail(2);
  let code = "";
  try { await pending; } catch (error) { code = (error as { code: string }).code; }
  check(code === "unavailable" && geo.cleared,
    "an unavailable location provider without a fix rejects immediately");
}
{
  let code = "";
  try { await getBestPosition({ permission: "granted", geolocation: undefined as never, secureContext: true }); } catch (error) { code = (error as { code: string }).code; }
  check(code === "unsupported", "missing Geolocation API is reported as unsupported");
  code = "";
  try { await getBestPosition({ permission: "granted", geolocation: fakeGeolocation().api as never, secureContext: false }); } catch (error) { code = (error as { code: string }).code; }
  check(code === "insecure", "non-https pages are reported as insecure");
}
{
  // Fixes stop improving at a coarse value: settle with it instead of waiting the full deadline.
  const geo = fakeGeolocation();
  const started = Date.now();
  const pending = getBestPosition({ permission: "granted", geolocation: geo.api as never, maxWaitMs: 8000, stallMs: 600, targetAccuracy: 10 });
  geo.emit(31.05, 76.65, 4000);
  const best = await pending;
  check(best.accuracy === 4000 && Date.now() - started < 3000, "a stalled coarse fix settles early with the honest accuracy");
}
{
  const geo = fakeGeolocation();
  const controller = new AbortController();
  const pending = getBestPosition({ permission: "granted", geolocation: geo.api as never, maxWaitMs: 5000, signal: controller.signal });
  controller.abort();
  let code = "";
  try { await pending; } catch (error) { code = (error as { code: string }).code; }
  check(code === "aborted" && geo.cleared, "aborting stops the watch and rejects");
}

{
  // The browser permission prompt can stay open for a long time; that wait must not count against the fix deadline.
  const geo = fakeGeolocation();
  const pending = getBestPosition({ permission: "prompt", geolocation: geo.api as never, maxWaitMs: 400, patienceMs: 100, stallMs: 5000, targetAccuracy: 10 });
  await sleep(900); // longer than maxWaitMs, still waiting for the person to tap Allow
  geo.emit(31.0561, 76.6532, 8);
  const best = await pending;
  check(best.accuracy === 8, "time spent on the permission prompt does not count against the location deadline");
}
{
  // Approximate mode: low accuracy + cached fix allowed, so the watch must be opened with those options.
  let seenOptions: Record<string, unknown> | null = null;
  const geo = {
    watchPosition(ok: (p: unknown) => void, _err: unknown, options: Record<string, unknown>) {
      seenOptions = options;
      setTimeout(() => ok({ coords: { latitude: 31.1, longitude: 76.7, accuracy: 3000 }, timestamp: Date.now() }), 5);
      return 1;
    },
    clearWatch() {},
  };
  const getSeenOptions = (): Record<string, unknown> | null => seenOptions;
  const best = await getBestPosition({ permission: "granted", geolocation: geo as never, highAccuracy: false, maximumAge: 60000, targetAccuracy: 5000, maxWaitMs: 2000 });
  const options = getSeenOptions();
  check(best.accuracy === 3000 && options?.enableHighAccuracy === false && options?.maximumAge === 60000, "approximate mode opens a low-accuracy watch that accepts a recent fix");
}

/* ---------------- reverse geocoding (server) ---------------- */
const baijnathAddress = {
  neighbourhood: "Baijnath Bazaar",
  town: "Baijnath",
  county: "Baijnath",
  state_district: "Kangra",
  state: "Himachal Pradesh",
  postcode: "176125",
  country: "India",
  country_code: "in",
  road: "Main Road",
};
const place = normalizeNominatimAddress(baijnathAddress, 31.0561, 76.6532);
check(place.locality === "Baijnath" && place.subLocality === "Baijnath Bazaar", "Nominatim address keeps town and bazaar separate");
check(place.district === "Kangra" && place.subdistrict === "Baijnath", "state_district is the district and county is the tehsil in Indian OSM data");
check(place.displayName === "Baijnath Bazaar, Baijnath, Kangra, Himachal Pradesh", "display name is a de-duplicated place chain without street or country");
check(place.countryCode === "IN" && place.postcode === "176125", "country code is upper-cased and postcode kept");
check(buildDisplayName(["Baijnath", "baijnath", null, "Kangra"]) === "Baijnath, Kangra", "display name de-duplicates repeated names");
const rural = normalizeNominatimAddress({ county: "Baijnath", state_district: "Kangra", state: "Himachal Pradesh", country_code: "in" }, 31.05, 76.65);
check(rural.displayName === "Baijnath, Kangra, Himachal Pradesh" && rural.locality === null, "a field point falls back to the tehsil name rather than inventing a village");

resetGeoServiceForTests();
let upstreamCalls = 0;
const nominatimFetch: typeof fetch = async (input) => {
  upstreamCalls += 1;
  const url = new URL(String(input));
  check(url.searchParams.get("lat") === "31.0561" && url.searchParams.get("lon") === "76.6532", "coordinates are rounded to 4 decimals before leaving the server");
  check(url.searchParams.get("accept-language") === "en" && url.searchParams.get("addressdetails") === "1", "geocoder is asked for English address details");
  return new Response(JSON.stringify({ address: baijnathAddress }), { status: 200, headers: { "content-type": "application/json" } });
};
const noSleep = async () => undefined;
const first = await reverseGeocode(31.056123, 76.653249, { fetchImpl: nominatimFetch, sleep: noSleep, baseUrl: "http://geocoder.test" });
const second = await reverseGeocode(31.05614, 76.65319, { fetchImpl: nominatimFetch, sleep: noSleep, baseUrl: "http://geocoder.test" });
check(first.cache === "miss" && second.cache === "hit" && upstreamCalls === 1, "nearby repeat lookups are served from the in-memory cache");
check(first.place.displayName.includes("Baijnath"), "reverse geocode returns the Baijnath place chain");

resetGeoServiceForTests();
let errorCode = "";
try {
  await reverseGeocode(10, 10, { fetchImpl: async () => new Response(JSON.stringify({ error: "Unable to geocode" }), { status: 200 }), sleep: noSleep, baseUrl: "http://geocoder.test" });
} catch (error) { errorCode = (error as GeocoderError).code; }
check(errorCode === "GEOCODER_NO_RESULT", "an unmapped point is reported as no-result, not guessed");
resetGeoServiceForTests();
errorCode = "";
try {
  await reverseGeocode(10, 10, { fetchImpl: async () => new Response("nope", { status: 429 }), sleep: noSleep, baseUrl: "http://geocoder.test" });
} catch (error) { errorCode = (error as GeocoderError).code; }
check(errorCode === "GEOCODER_UNAVAILABLE", "upstream rate limiting becomes an honest unavailable error");
resetGeoServiceForTests();
errorCode = "";
try {
  await reverseGeocode(10, 10, { fetchImpl: async () => { throw new Error("network down"); }, sleep: noSleep, baseUrl: "http://geocoder.test" });
} catch (error) { errorCode = (error as GeocoderError).code; }
check(errorCode === "GEOCODER_UNAVAILABLE", "a network failure becomes an honest unavailable error");
resetGeoServiceForTests();

/* ---------------- client place validation + name matching ---------------- */
check(validateReversePlace({ displayName: " Baijnath, Kangra ", countryCode: "in", district: "Kangra" }).countryCode === "IN", "client place validation trims and upper-cases the country");
let invalid = false;
try { validateReversePlace({ displayName: "" }); } catch { invalid = true; }
check(invalid, "client rejects a place without a name");
{
  const okFetch = (async () => new Response(JSON.stringify({ success: true, data: { ...place } }), { status: 200 })) as typeof fetch;
  const result = await reversePlace(31.0561, 76.6532, { fetchImpl: okFetch });
  check(result.locality === "Baijnath" && result.district === "Kangra", "client reversePlace parses the API envelope");
  const noResult = (async () => new Response(JSON.stringify({ success: false, error: { code: "GEOCODER_NO_RESULT", message: "none" } }), { status: 404 })) as typeof fetch;
  let code = "";
  try { await reversePlace(1, 1, { fetchImpl: noResult }); } catch (error) { code = (error as { code: string }).code; }
  check(code === "no-result", "client maps GEOCODER_NO_RESULT to no-result");
}

check(nameSimilarity("Baijnath Bazaar", "Baijnath") >= 0.95, "'Baijnath Bazaar' matches the Baijnath mandi");
check(nameSimilarity("Baijnath", "Baijnath (Bageshwar)") >= 0.95, "bracketed qualifiers are ignored for matching");
check(nameSimilarity("Chhattisgarh", "Chattisgarh") >= 0.9, "a one-letter spelling difference still matches");
check(nameSimilarity("Dakshina Kannada", "Dakshin Kannad") >= 0.8, "district spelling variants still match");
check(nameSimilarity("Kangra", "Mandi") === 0, "different names do not match");
check(nameSimilarity("Orissa", "Odisha", { state: true }) === 1, "state aliases map to the official name");
check(nameSimilarity("NCT of Delhi", "Delhi", { state: true }) === 1, "NCT of Delhi maps to Delhi");

const directory = {
  states: ["Bihar", "Himachal Pradesh", "Uttarakhand"],
  districts: { "Himachal Pradesh": ["Chamba", "Kangra", "Mandi"], Uttarakhand: ["Bageshwar", "Dehradun"] } as Record<string, string[]>,
  markets: {
    "Himachal Pradesh|Kangra": ["Baijnath", "Dharamshala", "Kangra", "Palampur"],
    "Uttarakhand|Bageshwar": ["Baijnath (Bageshwar)", "Bageshwar"],
  } as Record<string, string[]>,
};
const loadFilters = async ({ state = "", district = "" }: { state?: string; district?: string }) => ({
  states: directory.states,
  districts: state ? directory.districts[state] ?? [] : [],
  markets: state && district ? directory.markets[`${state}|${district}`] ?? [] : [],
});

{
  const r = await resolveMandiFromPlace(place as never, 35, loadFilters);
  check(r.status === "market" && r.state === "Himachal Pradesh" && r.district === "Kangra" && r.market === "Baijnath", "standing in Baijnath Bazaar selects Himachal Pradesh > Kangra > Baijnath");
}
{
  // The Uttarakhand Baijnath must never be chosen for a Himachal position.
  const r = await resolveMandiFromPlace(place as never, 35, loadFilters);
  check(!r.market.includes("Bageshwar"), "a same-named mandi in another state is never selected");
}
{
  const uk = { ...place, state: "Uttarakhand", district: "Bageshwar", subdistrict: "Baijnath", subLocality: "", locality: "Baijnath" };
  const r = await resolveMandiFromPlace(uk as never, 60, loadFilters);
  check(r.status === "market" && r.market === "Baijnath (Bageshwar)" && r.state === "Uttarakhand", "the Uttarakhand Baijnath resolves to its own state's mandi");
}
{
  const village = { ...place, subLocality: "", locality: "Rajol", subdistrict: "Baijnath", district: "Kangra" };
  const r = await resolveMandiFromPlace(village as never, 80, loadFilters);
  check(r.status === "market" && r.market === "Baijnath", "a village in Baijnath tehsil resolves through the tehsil name only when the tehsil matches a mandi");
  const farAway = { ...place, subLocality: "", locality: "Rajol", subdistrict: "Rait", district: "Kangra" };
  const r2 = await resolveMandiFromPlace(farAway as never, 80, loadFilters);
  check(r2.status === "district" && r2.market === "" && r2.district === "Kangra", "an unmatched village selects only the district and never guesses a mandi");
}
{
  const r = await resolveMandiFromPlace(place as never, 9000, loadFilters);
  check(r.status === "district" && r.market === "", "an approximate fix (>3 km) never auto-selects a mandi");
  const coarse = await resolveMandiFromPlace(place as never, 45000, loadFilters);
  check(coarse.status === "coarse" && coarse.state === "", "a very coarse fix (>20 km) selects nothing");
}
{
  const abroad = { ...place, countryCode: "NP", state: "Bagmati", district: "Kathmandu" };
  const r = await resolveMandiFromPlace(abroad as never, 30, loadFilters);
  check(r.status === "outside-india" && r.state === "", "positions outside India select nothing");
}
check(pickConfidentMatch("Kangra", ["Kangra", "Kangra Fort"]) ?.value === "Kangra", "an exact name beats a longer name containing it");
check(pickConfidentMatch("Sundar", ["Sundarnagar", "Sundergarh"], { minScore: 0.8 }) === null, "ambiguous partial names are not guessed");

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
