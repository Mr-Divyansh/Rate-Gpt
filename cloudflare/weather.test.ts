import assert from "node:assert/strict";
import worker from "./worker.js";

const dates = ["2026-12-16", "2026-12-17", "2026-12-18"];
const place = {
  countryCode: "IN",
  displayName: "Baijnath, Kangra, Himachal Pradesh",
  locality: "Baijnath",
  state: "Himachal Pradesh",
};

function weatherApiPayload() {
  return {
    location: {
      name: "Baijnath",
      region: "Himachal Pradesh",
      country: "India",
      localtime: "2026-12-16 17:30",
    },
    current: {
      temp_c: 20,
      feelslike_c: 19,
      humidity: 45,
      wind_kph: 8,
      wind_dir: "NNE",
      pressure_mb: 1012,
      uv: 2,
      condition: {
        text: "Partly cloudy",
        code: 1003,
        icon: "//cdn.weatherapi.com/weather/64x64/day/116.png",
      },
    },
    forecast: {
      forecastday: dates.map((date) => ({
        date,
        day: {
          maxtemp_c: 23,
          mintemp_c: 11,
          daily_chance_of_rain: 20,
          condition: { text: "Partly cloudy", code: 1003, icon: "//cdn.weatherapi.com/weather/64x64/day/116.png" },
        },
        astro: { sunrise: "07:01 AM", sunset: "05:22 PM" },
      })),
    },
  };
}

function openMeteoPayload() {
  return {
    current: {
      time: "2026-12-16T17:30",
      temperature_2m: 20,
      apparent_temperature: 19,
      relative_humidity_2m: 45,
      wind_speed_10m: 8,
      wind_direction_10m: 22,
      surface_pressure: 1012,
      uv_index: 2,
      weather_code: 2,
    },
    daily: {
      time: dates,
      weather_code: [2, 0, 61],
      temperature_2m_max: [23, 24, 19],
      temperature_2m_min: [11, 12, 9],
      precipitation_probability_max: [20, 0, 70],
      sunrise: ["2026-12-16T07:01", "2026-12-17T07:02", "2026-12-18T07:02"],
      sunset: ["2026-12-16T17:22", "2026-12-17T17:22", "2026-12-18T17:23"],
    },
  };
}

function response(payload: unknown, status = 200): Response {
  return Response.json(payload, { status });
}

async function runWorker(
  query: string,
  fetchImpl: typeof fetch,
  weatherApiKey = "",
): Promise<Response> {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    return await worker.fetch(
      new Request(`https://rategpt.cv/api/weather${query}`),
      {
        RATE_GPT_API_ORIGIN: "https://api.example.test",
        WEATHERAPI_KEY: weatherApiKey,
        ASSETS: { fetch: async () => new Response("asset") },
      },
    );
  } finally {
    globalThis.fetch = previousFetch;
  }
}

let passed = 0;
function check(condition: unknown, label: string): void {
  assert.ok(condition, label);
  passed += 1;
  console.log(`PASS ${label}`);
}

{
  const calls: string[] = [];
  const result = await runWorker("?lat=91&lon=76", async (input) => {
    calls.push(String(input));
    return response({});
  });
  const payload = await result.json();
  check(result.status === 400 && calls.length === 0 && payload.error.code === "INVALID_WEATHER_REQUEST",
    "invalid coordinates are rejected before any upstream request");
}

{
  const calls: string[] = [];
  const result = await runWorker("?lat=40&lon=-74", async (input) => {
    const url = new URL(String(input));
    calls.push(url.hostname);
    return response({ success: true, data: { countryCode: "US" } });
  });
  const payload = await result.json();
  check(result.status === 403 && calls.length === 1 && payload.error.code === "OUTSIDE_INDIA",
    "coordinates outside India are rejected before requesting weather");
}

{
  const calls: URL[] = [];
  const testKey = ["weatherapi", "test-only", "not-real"].join("-");
  const result = await runWorker("?lat=31.0561&lon=76.6532&lang=hi", async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.pathname === "/api/v1/geo/reverse") return response({ success: true, data: place });
    if (url.hostname === "api.weatherapi.com") return response(weatherApiPayload());
    throw new Error("Unexpected upstream");
  }, testKey);
  const payload = await result.json();
  const providerRequest = calls.find((url) => url.hostname === "api.weatherapi.com");
  check(result.status === 200 && payload.success === true && payload.data.provider === "WeatherAPI.com",
    "WeatherAPI is the primary provider and returns a normalized response");
  check(providerRequest?.searchParams.get("key") === testKey &&
      providerRequest.searchParams.get("days") === "3" &&
      providerRequest.searchParams.get("lang") === "hi",
    "WeatherAPI receives the secret, three-day count, and supported locale server-side");
  check(calls[0].pathname === "/api/v1/geo/reverse" &&
      calls[0].searchParams.get("lat") === "31.0561" &&
      payload.data.current.wind_dir === "NNE" &&
      payload.data.current.chance_of_rain === 20 &&
      payload.data.forecast.forecastday[0].day.sunrise === "07:01 AM",
    "country verification precedes the provider call and the response includes required weather fields");
  check(JSON.stringify(payload).indexOf(testKey) === -1 &&
      result.headers.get("Cache-Control") === "private, no-store" &&
      result.headers.get("Content-Security-Policy")?.includes("https://cdn.weatherapi.com"),
    "weather responses do not reveal the key, are not cached, and permit the icon host");
}

{
  const calls: URL[] = [];
  const result = await runWorker("?lat=31.0561&lon=76.6532", async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.pathname === "/api/v1/geo/reverse") return response({ success: true, data: place });
    if (url.hostname === "api.open-meteo.com") return response(openMeteoPayload());
    throw new Error("Unexpected upstream");
  });
  const payload = await result.json();
  const fallbackRequest = calls.find((url) => url.hostname === "api.open-meteo.com");
  check(result.status === 200 && payload.data.provider === "Open-Meteo" &&
      payload.data.current.wind_dir === "NNE" &&
      payload.data.forecast.forecastday[0].day.sunset === "2026-12-16T17:22",
    "Open-Meteo remains a real, normalized fallback when the WeatherAPI secret is unset");
  check(fallbackRequest?.searchParams.get("forecast_days") === "3" &&
      fallbackRequest.searchParams.get("daily")?.includes("sunrise") &&
      fallbackRequest.searchParams.get("current")?.includes("wind_direction_10m"),
    "fallback includes three-day, sunrise/sunset, and wind-direction data");
}

{
  const testKey = ["weatherapi", "test-only", "not-real"].join("-");
  const result = await runWorker("?lat=31&lon=76", async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/v1/geo/reverse") return response({ success: true, data: place });
    if (url.hostname === "api.weatherapi.com") return response({ error: { message: testKey } }, 429);
    return response({ error: "fallback unavailable" }, 503);
  }, testKey);
  const payload = await result.json();
  check(result.status === 429 && payload.error.code === "WEATHER_RATE_LIMITED" &&
      JSON.stringify(payload).indexOf(testKey) === -1,
    "provider rate limits produce a safe retry response without exposing provider details");
}

{
  const result = await runWorker("?lat=31&lon=76", async () => {
    throw new Error("network unavailable");
  });
  const payload = await result.json();
  check(result.status === 503 && payload.error.code === "LOCATION_VERIFICATION_UNAVAILABLE",
    "weather is not requested when the India verification service is unavailable");
}

console.log(`\nCloudflare weather checks: ${passed} passed, 0 failed`);
