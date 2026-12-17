export interface WeatherEnv {
  RATE_GPT_API_ORIGIN?: string;
  WEATHERAPI_KEY?: string;
}

type JsonRecord = Record<string, unknown>;
type WeatherFetch = typeof fetch;

const DEFAULT_API_ORIGIN = "https://rate-gpt.vercel.app";
const WEATHER_API_URL = "https://api.weatherapi.com/v1/forecast.json";
const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const UPSTREAM_TIMEOUT_MS = 8_000;

class WeatherError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, maxLength = 120): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, maxLength) : "";
}

function finiteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function safeIcon(value: unknown): string | null {
  const raw = text(value, 300);
  if (!raw) return null;
  try {
    const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
    if (url.protocol !== "https:" || url.hostname !== "cdn.weatherapi.com" ||
        !/^\/weather\/\d+x\d+\/(?:day|night)\/\d+\.png$/.test(url.pathname)) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function condition(value: unknown, requireText = true) {
  const data = isRecord(value) ? value : {};
  const description = text(data.text, 100);
  const code = finiteNumber(data.code);
  if ((requireText && !description) || code === null) return null;
  return { text: description, code, icon: safeIcon(data.icon) };
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function normalizeWeatherApi(payload: unknown): JsonRecord {
  if (!isRecord(payload) || !isRecord(payload.location) ||
      !isRecord(payload.current) || !isRecord(payload.forecast)) {
    throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
  }

  const location = payload.location;
  const current = payload.current;
  const country = text(location.country, 80);
  if (country.toLocaleLowerCase() !== "india") {
    throw new WeatherError("OUTSIDE_INDIA", 403);
  }

  const currentCondition = condition(current.condition);
  const forecastData = payload.forecast.forecastday;
  if (!Array.isArray(forecastData) || forecastData.length < 3 || !currentCondition) {
    throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
  }

  const forecastday = forecastData.slice(0, 3).map((value) => {
    if (!isRecord(value) || !isRecord(value.day) || !isRecord(value.astro) || !validDate(value.date)) {
      throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
    }
    const dayCondition = condition(value.day.condition);
    const maxTemp = finiteNumber(value.day.maxtemp_c);
    const minTemp = finiteNumber(value.day.mintemp_c);
    const rainChance = finiteNumber(value.day.daily_chance_of_rain);
    const sunrise = text(value.astro.sunrise, 32);
    const sunset = text(value.astro.sunset, 32);
    if (!dayCondition || maxTemp === null || minTemp === null ||
        (rainChance !== null && (rainChance < 0 || rainChance > 100)) || !sunrise || !sunset) {
      throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
    }
    return {
      date: value.date,
      day: {
        maxtemp_c: maxTemp,
        mintemp_c: minTemp,
        daily_chance_of_rain: rainChance,
        condition: dayCondition,
        sunrise,
        sunset,
      },
    };
  });

  const temp = finiteNumber(current.temp_c);
  const feelsLike = finiteNumber(current.feelslike_c);
  const humidity = finiteNumber(current.humidity);
  const wind = finiteNumber(current.wind_kph);
  if (!text(location.name) || !text(location.localtime) || temp === null || feelsLike === null || humidity === null ||
      humidity < 0 || humidity > 100 || wind === null || wind < 0) {
    throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
  }

  const today = forecastday[0].day;
  const pressure = finiteNumber(current.pressure_mb);
  const uv = finiteNumber(current.uv);
  const rain = finiteNumber(today.daily_chance_of_rain);
  return {
    provider: "WeatherAPI.com",
    location: {
      name: text(location.name),
      region: text(location.region),
      country,
      localtime: text(location.localtime, 40),
    },
    current: {
      temp_c: temp,
      feelslike_c: feelsLike,
      humidity,
      wind_kph: wind,
      wind_dir: text(current.wind_dir, 4),
      pressure_mb: pressure,
      uv,
      chance_of_rain: rain,
      condition: currentCondition,
    },
    forecast: { forecastday },
  };
}

function cardinalDirection(degrees: number | null): string {
  if (degrees === null) return "";
  const directions = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  return directions[Math.round((((degrees % 360) + 360) % 360) / 22.5) % directions.length];
}

function normalizeOpenMeteo(payload: unknown, place: JsonRecord): JsonRecord {
  if (!isRecord(payload) || !isRecord(payload.current) || !isRecord(payload.daily)) {
    throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
  }
  const current = payload.current;
  const daily = payload.daily;
  const dates = daily.time;
  const weatherCodes = daily.weather_code;
  const maxTemps = daily.temperature_2m_max;
  const minTemps = daily.temperature_2m_min;
  const rainChances = Array.isArray(daily.precipitation_probability_max) ? daily.precipitation_probability_max : [];
  const sunrises = Array.isArray(daily.sunrise) ? daily.sunrise : [];
  const sunsets = Array.isArray(daily.sunset) ? daily.sunset : [];
  if (!Array.isArray(dates) || dates.length < 3 ||
      !Array.isArray(weatherCodes) || !Array.isArray(maxTemps) || !Array.isArray(minTemps)) {
    throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
  }

  const forecastday = dates.slice(0, 3).map((date, index) => {
    const maxTemp = finiteNumber(maxTemps[index]);
    const minTemp = finiteNumber(minTemps[index]);
    const code = finiteNumber(weatherCodes[index]);
    const rain = finiteNumber(rainChances[index]);
    if (!validDate(date) || maxTemp === null || minTemp === null || code === null ||
        (rain !== null && (rain < 0 || rain > 100)) ||
        !text(sunrises[index], 32) || !text(sunsets[index], 32)) {
      throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
    }
    return {
      date,
      day: {
        maxtemp_c: maxTemp,
        mintemp_c: minTemp,
        daily_chance_of_rain: rain,
        condition: { text: "", code, icon: null },
        sunrise: text(sunrises[index], 32),
        sunset: text(sunsets[index], 32),
      },
    };
  });

  const temp = finiteNumber(current.temperature_2m);
  const feelsLike = finiteNumber(current.apparent_temperature);
  const humidity = finiteNumber(current.relative_humidity_2m);
  const wind = finiteNumber(current.wind_speed_10m);
  const weatherCode = finiteNumber(current.weather_code);
  if (!text(current.time) || temp === null || feelsLike === null || humidity === null ||
      humidity < 0 || humidity > 100 || wind === null || wind < 0 || weatherCode === null) {
    throw new WeatherError("WEATHER_PROVIDER_INVALID_RESPONSE", 502);
  }

  return {
    provider: "Open-Meteo",
    location: {
      name: text(place.displayName) || text(place.locality) || "India",
      region: text(place.state),
      country: "India",
      localtime: text(current.time, 40).replace("T", " "),
    },
    current: {
      temp_c: temp,
      feelslike_c: feelsLike,
      humidity,
      wind_kph: wind,
      wind_dir: cardinalDirection(finiteNumber(current.wind_direction_10m)),
      pressure_mb: finiteNumber(current.surface_pressure),
      uv: finiteNumber(current.uv_index),
      chance_of_rain: finiteNumber(rainChances[0]),
      condition: { text: "", code: weatherCode, icon: null },
    },
    forecast: { forecastday },
  };
}

async function fetchJson(
  fetchImpl: WeatherFetch,
  url: URL,
): Promise<{ response: Response; payload: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    return { response, payload };
  } catch {
    throw new WeatherError("WEATHER_PROVIDER_UNAVAILABLE", 502);
  } finally {
    clearTimeout(timer);
  }
}

function errorResponse(error: WeatherError): Response {
  const messages: Record<string, string> = {
    INVALID_WEATHER_REQUEST: "Weather request parameters are invalid.",
    METHOD_NOT_ALLOWED: "Only GET requests are supported.",
    OUTSIDE_INDIA: "Weather is available only for locations in India.",
    LOCATION_VERIFICATION_UNAVAILABLE: "The location could not be verified. Please try again.",
    WEATHER_RATE_LIMITED: "Weather providers are busy. Please try again shortly.",
    WEATHER_UNAVAILABLE: "Weather is temporarily unavailable. Please try again later.",
  };
  return Response.json(
    { success: false, error: { code: error.code, message: messages[error.code] ?? messages.WEATHER_UNAVAILABLE } },
    { status: error.status, headers: { "Cache-Control": "private, no-store" } },
  );
}

function readCoordinates(url: URL): { latitude: number; longitude: number; language: "en" | "hi" } {
  const allowed = new Set(["lat", "lon", "lang"]);
  for (const key of url.searchParams.keys()) {
    if (!allowed.has(key)) throw new WeatherError("INVALID_WEATHER_REQUEST", 400);
  }
  const readNumber = (key: string, min: number, max: number): number => {
    const values = url.searchParams.getAll(key);
    if (values.length !== 1 || values[0].length > 24 ||
        !/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(values[0])) {
      throw new WeatherError("INVALID_WEATHER_REQUEST", 400);
    }
    const value = Number(values[0]);
    if (!Number.isFinite(value) || value < min || value > max) {
      throw new WeatherError("INVALID_WEATHER_REQUEST", 400);
    }
    return value;
  };

  const languages = url.searchParams.getAll("lang");
  if (languages.length > 1 || (languages[0] && languages[0] !== "en" && languages[0] !== "hi")) {
    throw new WeatherError("INVALID_WEATHER_REQUEST", 400);
  }
  return {
    latitude: readNumber("lat", -90, 90),
    longitude: readNumber("lon", -180, 180),
    language: (languages[0] === "hi" ? "hi" : "en"),
  };
}

async function verifyIndia(
  fetchImpl: WeatherFetch,
  env: WeatherEnv,
  latitude: number,
  longitude: number,
): Promise<JsonRecord> {
  let origin: URL;
  try {
    origin = new URL(env.RATE_GPT_API_ORIGIN || DEFAULT_API_ORIGIN);
  } catch {
    throw new WeatherError("LOCATION_VERIFICATION_UNAVAILABLE", 503);
  }
  if (origin.protocol !== "https:" && origin.hostname !== "localhost" && origin.hostname !== "127.0.0.1") {
    throw new WeatherError("LOCATION_VERIFICATION_UNAVAILABLE", 503);
  }

  const url = new URL("/api/v1/geo/reverse", origin);
  url.searchParams.set("lat", latitude.toFixed(4));
  url.searchParams.set("lon", longitude.toFixed(4));
  let result: { response: Response; payload: unknown };
  try {
    result = await fetchJson(fetchImpl, url);
  } catch {
    throw new WeatherError("LOCATION_VERIFICATION_UNAVAILABLE", 503);
  }
  if (!result.response.ok || !isRecord(result.payload) ||
      result.payload.success !== true || !isRecord(result.payload.data)) {
    throw new WeatherError("LOCATION_VERIFICATION_UNAVAILABLE", 503);
  }
  const place = result.payload.data;
  const countryCode = text(place.countryCode, 4).toUpperCase();
  if (countryCode !== "IN") {
    if (countryCode) throw new WeatherError("OUTSIDE_INDIA", 403);
    throw new WeatherError("LOCATION_VERIFICATION_UNAVAILABLE", 503);
  }
  return place;
}

async function fetchWeatherApi(
  fetchImpl: WeatherFetch,
  apiKey: string,
  latitude: number,
  longitude: number,
  language: "en" | "hi",
): Promise<JsonRecord> {
  const url = new URL(WEATHER_API_URL);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("q", `${latitude.toFixed(5)},${longitude.toFixed(5)}`);
  url.searchParams.set("days", "3");
  url.searchParams.set("aqi", "no");
  url.searchParams.set("alerts", "no");
  url.searchParams.set("lang", language);
  const { response, payload } = await fetchJson(fetchImpl, url);
  if (!response.ok || (isRecord(payload) && payload.error)) {
    throw new WeatherError(response.status === 429 ? "WEATHER_RATE_LIMITED" : "WEATHER_PROVIDER_UNAVAILABLE", response.status);
  }
  return normalizeWeatherApi(payload);
}

async function fetchOpenMeteo(
  fetchImpl: WeatherFetch,
  latitude: number,
  longitude: number,
  place: JsonRecord,
): Promise<JsonRecord> {
  const url = new URL(OPEN_METEO_URL);
  url.searchParams.set("latitude", latitude.toFixed(5));
  url.searchParams.set("longitude", longitude.toFixed(5));
  url.searchParams.set("current", [
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "wind_speed_10m",
    "wind_direction_10m",
    "surface_pressure",
    "uv_index",
    "weather_code",
  ].join(","));
  url.searchParams.set("daily", [
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_probability_max",
    "sunrise",
    "sunset",
  ].join(","));
  url.searchParams.set("forecast_days", "3");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("temperature_unit", "celsius");
  url.searchParams.set("wind_speed_unit", "kmh");
  const { response, payload } = await fetchJson(fetchImpl, url);
  if (!response.ok || (isRecord(payload) && payload.error)) {
    throw new WeatherError(response.status === 429 ? "WEATHER_RATE_LIMITED" : "WEATHER_PROVIDER_UNAVAILABLE", response.status);
  }
  return normalizeOpenMeteo(payload, place);
}

export async function handleWeatherRequest(
  request: Request,
  env: WeatherEnv,
  fetchImpl: WeatherFetch = fetch,
): Promise<Response> {
  if (request.method !== "GET") return errorResponse(new WeatherError("METHOD_NOT_ALLOWED", 405));

  let coordinates: ReturnType<typeof readCoordinates>;
  try {
    coordinates = readCoordinates(new URL(request.url));
  } catch (error) {
    return errorResponse(error instanceof WeatherError ? error : new WeatherError("INVALID_WEATHER_REQUEST", 400));
  }

  try {
    const place = await verifyIndia(fetchImpl, env, coordinates.latitude, coordinates.longitude);
    const apiKey = env.WEATHERAPI_KEY?.trim();
    let weatherApiRateLimited = false;
    if (apiKey) {
      try {
        const data = await fetchWeatherApi(fetchImpl, apiKey, coordinates.latitude, coordinates.longitude, coordinates.language);
        return Response.json(
          { success: true, data },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      } catch (error) {
        weatherApiRateLimited = error instanceof WeatherError && error.code === "WEATHER_RATE_LIMITED";
      }
    }

    try {
      const data = await fetchOpenMeteo(fetchImpl, coordinates.latitude, coordinates.longitude, place);
      return Response.json(
        { success: true, data },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    } catch {
      return errorResponse(new WeatherError(
        weatherApiRateLimited ? "WEATHER_RATE_LIMITED" : "WEATHER_UNAVAILABLE",
        weatherApiRateLimited ? 429 : 502,
      ));
    }
  } catch (error) {
    return errorResponse(error instanceof WeatherError
      ? error
      : new WeatherError("WEATHER_UNAVAILABLE", 502));
  }
}
