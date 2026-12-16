import { getLocale, onLangChange, t } from "./i18n.js";
import {
  classifyAccuracy,
  formatAccuracy,
  formatCoordinates,
  getBestPosition,
  getPermissionState,
  reversePlace,
} from "./geo-locate.js";

(() => {
  // Weather is a standalone page; do not run this module elsewhere.
  const weatherPath = location.pathname.replace(/\/+$/, "").toLowerCase();
  if (weatherPath !== "/weather.html" && weatherPath !== "/weather") return;

  const form = document.getElementById("weatherSearchForm");
  const input = document.getElementById("locationInput");
  const searchButton = document.getElementById("getWeatherBtn");
  const locationButton = document.getElementById("useMyLocationBtn");
  const approximateButton = document.getElementById("useApproxLocationBtn");
  const retryLocationButton = document.getElementById("retryWeatherLocationBtn");
  const suggestions = document.getElementById("weatherSuggestions");
  const result = document.getElementById("weatherResult");
  const errorBox = document.getElementById("weatherError");
  const status = document.getElementById("weatherStatus");
  const city = document.getElementById("weatherCity");
  const temperature = document.getElementById("weatherTemperature");
  const condition = document.getElementById("weatherCondition");
  const weatherIcon = document.getElementById("weatherIcon");
  const feelsLike = document.getElementById("weatherFeelsLike");
  const details = document.getElementById("weatherDetails");
  const forecast = document.getElementById("weatherForecast");
  const updated = document.getElementById("weatherUpdated");
  const sourceLabel = document.getElementById("weatherSourceLabel");
  const locationNote = document.getElementById("weatherLocationNote");
  const sourceAttribution = result?.querySelector(".weather-source");

  if (![form,input,searchButton,locationButton,approximateButton,retryLocationButton,suggestions,result,errorBox,status,city,temperature,condition,weatherIcon,feelsLike,details,forecast,updated,sourceLabel,locationNote,sourceAttribution].every(Boolean)) return;

  const GEOCODING_API = "https://geocoding-api.open-meteo.com/v1/search";
  let searchController = null;
  let searchRequest = null;
  let weatherController = null;
  let suggestionTimer = null;
  let matches = [];
  let activeIndex = -1;
  let sequence = 0;
  let lastWeather = null;
  let cachedSearch = null;
  let locateController = null;

  const setStatus = (message, loading = false) => {
    status.textContent = message;
    status.hidden = !message;
    status.toggleAttribute("data-loading", Boolean(message) && loading);
  };
  const clearMessages = () => { errorBox.textContent = ""; errorBox.hidden = true; setStatus(""); };
  const showError = (message) => { errorBox.textContent = message; errorBox.hidden = false; setStatus(""); };
  const setBusy = (busy) => {
    searchButton.disabled = busy;
    locationButton.disabled = busy;
    approximateButton.disabled = busy;
    retryLocationButton.disabled = busy;
    form.setAttribute("aria-busy", String(busy));
    searchButton.textContent = busy ? t("weather.loading") : t("weather.fetch");
  };
  const isIndia = (place) => String(place?.country_code || "").toUpperCase() === "IN";
  // "Baijnath, Kangra, Himachal Pradesh": district and state tell same-named places apart.
  const placeParts = (place) => {
    const name = place.name || "";
    const district = place.admin2 && place.admin2 !== name ? place.admin2 : "";
    const region = place.admin1 || place.region || "";
    return [name, district, region, isIndia(place) ? "" : place.country || ""].filter(Boolean);
  };
  const label = (place) => placeParts(place).join(", ") || t("weather.unknownPlace");
  const suggestionDetail = (place) => placeParts(place).slice(1).join(" · ");
  const conditionText = (code) => {
    const conditions = {
      0: ["Clear sky", "साफ़ आसमान"],
      1: ["Mostly clear", "अधिकतर साफ़"],
      2: ["Partly cloudy", "आंशिक बादल"],
      3: ["Overcast", "बादल छाए हुए"],
      45: ["Fog", "कोहरा"],
      48: ["Depositing rime fog", "पाला वाला कोहरा"],
      51: ["Light drizzle", "हल्की बूंदाबांदी"],
      53: ["Moderate drizzle", "मध्यम बूंदाबांदी"],
      55: ["Dense drizzle", "घनी बूंदाबांदी"],
      56: ["Light freezing drizzle", "हल्की जमने वाली बूंदाबांदी"],
      57: ["Dense freezing drizzle", "घनी जमने वाली बूंदाबांदी"],
      61: ["Slight rain", "हल्की बारिश"],
      63: ["Moderate rain", "मध्यम बारिश"],
      65: ["Heavy rain", "तेज़ बारिश"],
      66: ["Light freezing rain", "हल्की जमने वाली बारिश"],
      67: ["Heavy freezing rain", "तेज़ जमने वाली बारिश"],
      71: ["Slight snowfall", "हल्की बर्फ़बारी"],
      73: ["Moderate snowfall", "मध्यम बर्फ़बारी"],
      75: ["Heavy snowfall", "तेज़ बर्फ़बारी"],
      77: ["Snow grains", "बर्फ़ के छोटे कण"],
      80: ["Slight rain showers", "हल्की बौछारें"],
      81: ["Moderate rain showers", "मध्यम बौछारें"],
      82: ["Violent rain showers", "तेज़ बौछारें"],
      85: ["Slight snow showers", "हल्की बर्फ़ की बौछारें"],
      86: ["Heavy snow showers", "तेज़ बर्फ़ की बौछारें"],
      95: ["Thunderstorm", "आंधी-तूफ़ान"],
      96: ["Thunderstorm with slight hail", "ओलों के साथ आंधी-तूफ़ान"],
      99: ["Thunderstorm with heavy hail", "भारी ओलों के साथ आंधी-तूफ़ान"],
    };
    const text = conditions[Number(code)];
    return text ? text[getLocale() === "hi-IN" ? 1 : 0] : t("weather.conditionUnavailable");
  };

  function closeSuggestions() {
    suggestions.replaceChildren();
    suggestions.hidden = true;
    input.setAttribute("aria-expanded","false");
    input.removeAttribute("aria-activedescendant");
    matches = [];
    activeIndex = -1;
  }

  function renderSuggestions(places) {
    closeSuggestions();
    matches = places;
    places.slice(0,8).forEach((place,index) => {
      const li = document.createElement("li");
      const option = document.createElement("button");
      option.type = "button";
      option.className = "weather-suggestion";
      option.id = `weather-suggestion-${index}`;
      option.setAttribute("role","option");
      option.setAttribute("aria-selected","false");
      const name = document.createElement("strong");
      name.textContent = place.name || t("weather.unknownPlace");
      const detail = document.createElement("span");
      detail.textContent = suggestionDetail(place);
      option.append(name,detail);
      option.addEventListener("click",() => selectPlace(place));
      li.append(option);
      suggestions.append(li);
    });
    if (places.length) {
      suggestions.hidden = false;
      input.setAttribute("aria-expanded","true");
    }
  }

  function focusSuggestion(index) {
    if (!matches.length) return;
    activeIndex = (index + matches.length) % matches.length;
    const options = suggestions.querySelectorAll('[role="option"]');
    options.forEach((option,i) => {
      const selected = i === activeIndex;
      option.setAttribute("aria-selected",String(selected));
      if (selected) {
        input.setAttribute("aria-activedescendant",option.id);
        option.scrollIntoView({block:"nearest"});
      }
    });
  }

  async function request(endpoint, query, signal, { countryCode = "" } = {}) {
    const url = endpoint === "search"
      ? new URL(GEOCODING_API)
      : new URL("/api/weather", location.origin);
    if (endpoint === "search") {
      url.searchParams.set("name",query);
      url.searchParams.set("count","10");
      url.searchParams.set("language",getLocale() === "hi-IN" ? "hi" : "en");
      url.searchParams.set("format","json");
      if (countryCode) url.searchParams.set("countryCode",countryCode);
    } else {
      const [latitude,longitude] = query.split(",").map(Number);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("request-failed");
      url.searchParams.set("lat",String(latitude));
      url.searchParams.set("lon",String(longitude));
      url.searchParams.set("lang",getLocale() === "hi-IN" ? "hi" : "en");
    }
    const response = await fetch(url,{signal,headers:{Accept:"application/json"},cache:endpoint === "search" ? "default" : "no-store"});
    const data = await response.json().catch(() => null);
    if (endpoint === "search") {
      if (!response.ok || data?.error) throw new Error("service-unavailable");
      const seen = new Set();
      return (Array.isArray(data?.results) ? data.results : []).map((place) => ({
        id: place.id,
        name: place.name,
        admin1: place.admin1,
        admin2: place.admin2,
        country: place.country,
        country_code: place.country_code,
        lat: place.latitude,
        lon: place.longitude,
        region: place.admin1 || place.admin2 || "",
      })).filter((place) => isIndia(place) && Number.isFinite(place.lat) && Number.isFinite(place.lon)).filter((place) => {
        // The geocoder can list the same village several times (different feature codes).
        const key = [place.name,place.admin1,place.admin2,place.lat.toFixed(2),place.lon.toFixed(2)].join("|").toLocaleLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }
    if (!response.ok || data?.success !== true) {
      const code = data?.error?.code;
      if (code === "OUTSIDE_INDIA") throw new Error("outside-india");
      if (code === "LOCATION_VERIFICATION_UNAVAILABLE") throw new Error("location-verification");
      if (code === "WEATHER_RATE_LIMITED") throw new Error("rate-limited");
      if (code === "WEATHER_UNAVAILABLE") throw new Error("service-unavailable");
      throw new Error("service-unavailable");
    }
    const weather = data.data;
    const validCondition = (value) => Boolean(value &&
      ((typeof value.text === "string" && value.text.trim()) || Number.isFinite(value.code)));
    const forecastDays = weather?.forecast?.forecastday;
    const validForecast = Array.isArray(forecastDays) && forecastDays.length >= 3 &&
      forecastDays.slice(0,3).every((day) => day && /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
        Number.isFinite(day.day?.maxtemp_c) && Number.isFinite(day.day?.mintemp_c) &&
        validCondition(day.day?.condition) &&
        (day.day?.daily_chance_of_rain == null ||
          (Number.isFinite(day.day.daily_chance_of_rain) && day.day.daily_chance_of_rain >= 0 && day.day.daily_chance_of_rain <= 100)) &&
        typeof day.day?.sunrise === "string" && Boolean(day.day.sunrise.trim()) &&
        typeof day.day?.sunset === "string" && Boolean(day.day.sunset.trim()));
    if (!weather?.location || typeof weather.location.localtime !== "string" || !weather.location.localtime.trim() ||
        !weather?.current || !Number.isFinite(weather.current.temp_c) ||
        !Number.isFinite(weather.current.feelslike_c) || !Number.isFinite(weather.current.humidity) ||
        weather.current.humidity < 0 || weather.current.humidity > 100 ||
        !Number.isFinite(weather.current.wind_kph) || weather.current.wind_kph < 0 ||
        !validCondition(weather.current.condition) || !validForecast ||
        (weather.current.chance_of_rain != null &&
          (!Number.isFinite(weather.current.chance_of_rain) ||
            weather.current.chance_of_rain < 0 || weather.current.chance_of_rain > 100))) {
      throw new Error("request-failed");
    }
    return weather;
  }

  // Words people add to a place name ("Baijnath Bazaar") that the geocoder does not index.
  const GENERIC_PLACE_WORDS = new Set(["bazaar","bazar","mandi","market","chowk","city","town","village","बाज़ार","बाजार","मंडी","मार्केट","चौक","शहर","गाँव","गांव"]);
  const simplifyQuery = (query) => query.split(/\s+/).filter((word) => word && !GENERIC_PLACE_WORDS.has(word.toLocaleLowerCase())).join(" ");

  // Keep every geocoding request constrained to India.
  async function findPlaces(query, signal) {
    const simple = simplifyQuery(query);
    const attempts = [{ name: query, countryCode: "IN" }];
    if (simple.length >= 2 && simple.toLocaleLowerCase() !== query.toLocaleLowerCase()) attempts.push({ name: simple, countryCode: "IN" });
    for (const attempt of attempts) {
      const found = (await request("search",attempt.name,signal,{ countryCode: attempt.countryCode })).filter(isIndia);
      if (found.length) return found;
    }
    return [];
  }

  function detail(labelText,value) {
    const card = document.createElement("div");
    card.className = "weather-detail";
    const name = document.createElement("span");
    name.className = "label";
    name.textContent = labelText;
    const amount = document.createElement("span");
    amount.className = "value";
    amount.textContent = value;
    card.append(name,amount);
    return card;
  }

  const noteLine = (className, text) => {
    const line = document.createElement("p");
    line.className = className;
    line.textContent = text;
    return line;
  };

  // Shows how trustworthy a device position is, so a rough fix is never mistaken for an exact one.
  function renderLocationNote() {
    const fix = lastWeather?.fix;
    if (!fix) {
      locationNote.replaceChildren();
      locationNote.hidden = true;
      delete locationNote.dataset.tier;
      return;
    }
    const tier = classifyAccuracy(fix.accuracy);
    const accuracy = formatAccuracy(fix.accuracy);
    const lines = [
      noteLine("weather-location-meta", [accuracy && t("weather.accuracyLine",{accuracy}), formatCoordinates(fix.latitude,fix.longitude)].filter(Boolean).join(" · ")),
    ];
    const placeState = lastWeather.placeState;
    if (placeState === "pending") lines.push(noteLine("weather-location-hint", t("weather.findingPlace")));
    else if (placeState === "unavailable") lines.push(noteLine("weather-location-hint", t("weather.placeUnavailable")));
    else if (placeState === "none") lines.push(noteLine("weather-location-hint", t("weather.placeNone")));
    if (tier === "approximate") lines.push(noteLine("weather-location-hint is-warning", t("weather.hintApproximate")));
    if (tier === "coarse") lines.push(noteLine("weather-location-hint is-warning", t("weather.hintCoarse",{accuracy})));
    if (placeState === "found") lines.push(noteLine("weather-location-credit", t("weather.placeCredit")));
    locationNote.dataset.tier = tier;
    locationNote.replaceChildren(...lines);
    locationNote.hidden = false;
  }

  function renderPlaceHeader() {
    if (!lastWeather) return;
    const { source, place } = lastWeather;
    const fromDevice = source === "device" || source === "approximate";
    city.textContent = label({
      ...(place || {}),
      name: place?.name || (fromDevice ? t("weather.yourLocation") : t("weather.unknownPlace")),
    });
    sourceLabel.textContent = source === "device" ? t("weather.deviceLocation")
      : source === "approximate" ? t("weather.approximateLabel") : t("weather.searchResult");
    renderLocationNote();
  }

  function renderWeather(data,source,accuracy,place = null,fix = null,placeState = "") {
    lastWeather = { data, source, accuracy, place, fix, placeState };
    const displayPlace = { localtime: data.location.localtime };
    const current = data.current;
    renderPlaceHeader();
    temperature.textContent = `${current.temp_c}°C`;
    condition.textContent = current.condition?.text || conditionText(current.condition?.code);
    feelsLike.textContent = `${t("weather.feelsLike")}: ${current.feelslike_c}°C`;
    const iconUrl = current.condition?.icon;
    if (typeof iconUrl === "string" && /^https:\/\/cdn\.weatherapi\.com\/weather\/\d+x\d+\/(?:day|night)\/\d+\.png$/.test(iconUrl)) {
      weatherIcon.src = iconUrl;
      weatherIcon.hidden = false;
      weatherIcon.onerror = () => {
        weatherIcon.hidden = true;
        weatherIcon.removeAttribute("src");
      };
    } else {
      weatherIcon.hidden = true;
      weatherIcon.removeAttribute("src");
      weatherIcon.onerror = null;
    }
    const valueOrDash = (value, suffix = "") =>
      value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) ? `${value}${suffix}` : "—";
    const today = data.forecast?.forecastday?.[0]?.day;
    details.replaceChildren(
      detail(t("weather.humidity"),valueOrDash(current.humidity,"%")),
      detail(t("weather.wind"),`${valueOrDash(current.wind_kph," km/h")}${current.wind_dir ? ` ${current.wind_dir}` : ""}`),
      detail(t("weather.rainChance"),valueOrDash(current.chance_of_rain,"%")),
      detail(t("weather.pressure"),valueOrDash(current.pressure_mb," mb")),
      detail(t("weather.uv"),valueOrDash(current.uv)),
      detail(t("weather.sunrise"),today?.sunrise || "—"),
      detail(t("weather.sunset"),today?.sunset || "—")
    );
    sourceAttribution.textContent = t("weather.source",{ provider: data.provider || "Weather provider" });
    updated.textContent = displayPlace.localtime ? `${t("weather.localTime")}: ${displayPlace.localtime}` : "";
    forecast.replaceChildren();
    const forecastDays = data.forecast?.forecastday;
    if (Array.isArray(forecastDays) && forecastDays.length) {
      forecastDays.slice(0,3).forEach((forecastDay) => {
        const card = document.createElement("article");
        card.className = "weather-forecast-day";
        const date = document.createElement("strong");
        const parsedDate = new Date(String(forecastDay.date) + "T12:00:00");
        date.textContent = Number.isNaN(parsedDate.getTime()) ? forecastDay.date
          : new Intl.DateTimeFormat(getLocale(), { weekday: "short", day: "numeric", month: "short" }).format(parsedDate);
        const description = document.createElement("p");
        description.textContent = forecastDay.day?.condition?.text || conditionText(forecastDay.day?.condition?.code);
        const range = document.createElement("p");
        range.className = "weather-forecast-range";
        range.textContent = t("weather.highLow") + ": " + (forecastDay.day?.maxtemp_c ?? "—") +
          "° / " + (forecastDay.day?.mintemp_c ?? "—") + "°C";
        const rain = document.createElement("span");
        rain.textContent = t("weather.rainChance") + ": " + (forecastDay.day?.daily_chance_of_rain ?? "—") + "%";
        card.append(date, description, range, rain);
        forecast.append(card);
      });
      forecast.hidden = false;
    } else {
      forecast.textContent = t("weather.forecastUnavailable");
      forecast.hidden = false;
    }
    result.hidden = false;
    result.closest(".weather-art")?.classList.add("has-weather");
    // The result card itself now states the place, accuracy and any warning.
    setStatus("");
  }

  async function fetchWeather(query,source,accuracy = null,place = null,fix = null) {
    const currentSequence = ++sequence;
    weatherController?.abort();
    const controller = new AbortController();
    weatherController = controller;
    const timeout = setTimeout(() => controller.abort(),12000);
    setBusy(true);
    errorBox.hidden = true;
    // Keep old location data from appearing current while a new request is pending.
    lastWeather = null;
    result.hidden = true;
    result.closest(".weather-art")?.classList.remove("has-weather");
    setStatus(t("weather.loading"), true);
    try {
      const data = await request("forecast",query,controller.signal);
      if (currentSequence !== sequence) return false;
      if (!data?.location || !data?.current) throw new Error("request-failed");
      renderWeather(data,source,accuracy,place,fix,fix ? (place ? "found" : "unavailable") : "");
      return true;
    } catch (error) {
      if (currentSequence !== sequence) return false;
      if (error.name === "AbortError") showError(t("weather.timeout"));
      else if (error.message === "outside-india") showError(t("weather.indiaOnly"));
      else if (error.message === "location-verification") showError(t("weather.locationVerification"));
      else if (error.message === "rate-limited") showError(t("weather.rateLimited"));
      else if (error.message === "place-not-found") showError(t("weather.placeNotFound"));
      else if (error.message === "service-unavailable") showError(t("weather.serviceUnavailable"));
      else showError(t("weather.fetchFailed"));
      return false;
    } finally {
      clearTimeout(timeout);
      if (currentSequence === sequence) {
        weatherController = null;
        setBusy(false);
      }
    }
  }

  async function searchPlaces(query) {
    const normalizedQuery = query.trim().replace(/\s+/g," ").toLocaleLowerCase();
    if (normalizedQuery.length < 2) { closeSuggestions(); return []; }
    if (cachedSearch?.query === normalizedQuery && Date.now() - cachedSearch.time < 30000) {
      renderSuggestions(cachedSearch.places);
      setStatus(cachedSearch.places.length ? t("weather.chooseMatch") : t("weather.noPlacesFound"));
      return cachedSearch.places;
    }
    if (searchRequest?.query === normalizedQuery) return searchRequest.promise;

    searchController?.abort();
    const controller = new AbortController();
    searchController = controller;
    const timeout = setTimeout(() => controller.abort(),12000);
    setStatus(t("weather.searchingPlaces"), true);
    errorBox.hidden = true;
    const promise = (async () => {
      try {
        const places = await findPlaces(query.trim(),controller.signal);
        if (searchController !== controller) return [];
        const found = Array.isArray(places) ? places.filter(p => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))) : [];
        cachedSearch = { query: normalizedQuery, places: found, time: Date.now() };
        renderSuggestions(found.slice(0,8));
        setStatus(found.length ? t("weather.chooseMatch") : t("weather.noPlacesFound"));
        return found;
      } catch (error) {
        if (searchController !== controller || error.name === "AbortError") return [];
        closeSuggestions();
        showError(error.message === "service-unavailable" ? t("weather.serviceUnavailable") : t("weather.searchFailed"));
        return [];
      } finally {
        clearTimeout(timeout);
        if (searchController === controller) searchController = null;
      }
    })();
    searchRequest = { query: normalizedQuery, promise };
    try {
      return await promise;
    } finally {
      if (searchRequest?.promise === promise) searchRequest = null;
    }
  }

  async function selectPlace(place) {
    closeSuggestions();
    if (!isIndia(place)) {
      showError(t("weather.indiaOnly"));
      return;
    }
    input.value = label(place);
    await fetchWeather(`${place.lat},${place.lon}`,"search",null,place);
  }

  function locationErrorMessage(error) {
    switch (error?.code) {
      case "permission-denied": return t("weather.locationDenied");
      case "timeout": return t("weather.locationTimeout");
      case "insecure": return t("weather.insecureContext");
      case "unsupported": return t("weather.geolocationUnsupported");
      case "outside-india": return t("weather.indiaOnly");
      case "location-verification": return t("weather.locationVerification");
      case "aborted": return "";
      default: return t("weather.locationUnavailable");
    }
  }

  async function useDeviceLocation(mode = "precise") {
    let source = mode === "approximate" ? "approximate" : "device";
    clearMessages();
    closeSuggestions();
    retryLocationButton.hidden = true;
    lastWeather = null;
    // A denied or timed-out location request must not leave old conditions visible.
    result.hidden = true;
    result.closest(".weather-art")?.classList.remove("has-weather");

    if ((await getPermissionState()) === "denied") {
      showError(t("weather.locationDenied"));
      retryLocationButton.hidden = false;
      return;
    }

    locateController?.abort();
    const controller = new AbortController();
    locateController = controller;
    setBusy(true);
    setStatus(t("weather.locatingWeather"), true);
    try {
      // Keep listening for a few seconds: the first fix is often a coarse Wi-Fi/network
      // position, and the best one is what we use. Never reuse a stale cached position
      // in precise mode.
      const readPosition = (approximate) => getBestPosition({
        signal: controller.signal,
        ...(approximate
          ? { highAccuracy: false, maximumAge: 120000, targetAccuracy: 5000, acceptableAccuracy: 5000, patienceMs: 0, maxWaitMs: 12000 }
          : {}),
        onProgress: (progress) => {
          if (locateController === controller) setStatus(t("weather.improvingAccuracy",{accuracy:formatAccuracy(progress.accuracy)}), true);
        },
      });
      let fix;
      try {
        fix = await readPosition(mode === "approximate");
      } catch (error) {
        if (mode === "approximate" || error?.code !== "timeout") throw error;
        source = "approximate";
        setStatus(t("weather.locationApproxRetry"), true);
        fix = await readPosition(true);
      }
      if (controller.signal.aborted) return;
      const place = await reversePlace(fix.latitude,fix.longitude,{ signal: controller.signal });
      if (controller.signal.aborted) return;
      if (place.countryCode !== "IN") {
        const error = Object.assign(new Error("outside-india"),{ code: "outside-india" });
        throw error;
      }
      const shown = await fetchWeather(`${fix.latitude},${fix.longitude}`,source,fix.accuracy, {
        name: place.displayName,
        region: place.state || "",
        country: place.country || "",
        country_code: place.countryCode,
      },fix);
      if (!shown) retryLocationButton.hidden = false;
    } catch (error) {
      const message = locationErrorMessage(error);
      if (message) {
        showError(message);
        retryLocationButton.hidden = error?.code === "outside-india";
      }
      else setStatus("");
    } finally {
      if (locateController === controller) locateController = null;
      setBusy(false);
    }
  }

  form.addEventListener("submit",async event => {
    event.preventDefault();
    clearTimeout(suggestionTimer);
    suggestionTimer = null;
    const query = input.value.trim();
    if (!query) { showError(t("weather.enterPlace")); return; }
    const found = await searchPlaces(query);
    if (found.length === 1) await selectPlace(found[0]);
    else if (found.length > 1) setStatus(t("weather.chooseMatch"));
  });
  input.addEventListener("input",() => {
    clearTimeout(suggestionTimer);
    const query = input.value.trim();
    searchController?.abort();
    searchController = null;
    searchRequest = null;
    if (query.length < 2) { closeSuggestions(); clearMessages(); return; }
    closeSuggestions();
    suggestionTimer = setTimeout(() => searchPlaces(query),220);
  });
  input.addEventListener("keydown",async event => {
    if (event.key === "ArrowDown" && matches.length) { event.preventDefault(); focusSuggestion(activeIndex + 1); }
    else if (event.key === "ArrowUp" && matches.length) { event.preventDefault(); focusSuggestion(activeIndex - 1); }
    else if (event.key === "Escape") closeSuggestions();
    else if (event.key === "Enter" && matches.length) {
      event.preventDefault();
      await selectPlace(matches[activeIndex >= 0 ? activeIndex : 0]);
    }
  });
  document.addEventListener("click",event => {
    if (!event.target.closest(".weather-search-control")) closeSuggestions();
  });
  onLangChange(() => {
    if (lastWeather) renderWeather(lastWeather.data,lastWeather.source,lastWeather.accuracy,lastWeather.place,lastWeather.fix,lastWeather.placeState);
  });
  locationButton.addEventListener("click",() => useDeviceLocation());
  approximateButton.addEventListener("click",() => useDeviceLocation("approximate"));
  retryLocationButton.addEventListener("click",() => useDeviceLocation());
  window.addEventListener("pagehide",() => {
    searchController?.abort();
    weatherController?.abort();
    locateController?.abort();
    clearTimeout(suggestionTimer);
  },{once:true});
})();