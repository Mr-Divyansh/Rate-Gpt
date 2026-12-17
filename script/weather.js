import { getLocale, onLangChange, t } from "./i18n.js";
import { fetchFilters } from "./api.js";

(() => {
  // Weather is a standalone page; do not run this module elsewhere.
  const weatherPath = location.pathname.replace(/\/+$/, "").toLowerCase();
  if (weatherPath !== "/weather.html" && weatherPath !== "/weather") return;

  const form = document.getElementById("weatherSearchForm");
  const input = document.getElementById("locationInput");
  const searchButton = document.getElementById("getWeatherBtn");
  const stateSelect = document.getElementById("weatherStateSelect");
  const districtSelect = document.getElementById("weatherDistrictSelect");
  const marketSelect = document.getElementById("weatherMarketSelect");
  const selectedLocationButton = document.getElementById("getSelectedLocationBtn");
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

  if (![form,input,searchButton,stateSelect,districtSelect,marketSelect,selectedLocationButton,suggestions,result,errorBox,status,city,temperature,condition,weatherIcon,feelsLike,details,forecast,updated,sourceLabel,locationNote,sourceAttribution].every(Boolean)) return;

  const GEOCODING_API = "https://geocoding-api.open-meteo.com/v1/search";
<<<<<<< HEAD
  const FORECAST_API = "https://api.open-meteo.com/v1/forecast";
=======
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
  let searchController = null;
  let searchRequest = null;
  let weatherController = null;
  let suggestionTimer = null;
  let matches = [];
  let activeIndex = -1;
  let sequence = 0;
  let lastWeather = null;
  let cachedSearch = null;
  let directoryStates = [];
  let directoryDistricts = [];
  let districtRequest = 0;
  let marketRequest = 0;
  let weatherBusy = false;

  const setStatus = (message, loading = false) => {
    status.textContent = message;
    status.hidden = !message;
    status.toggleAttribute("data-loading", Boolean(message) && loading);
  };
  const clearMessages = () => { errorBox.textContent = ""; errorBox.hidden = true; setStatus(""); };
  const showError = (message) => { errorBox.textContent = message; errorBox.hidden = false; setStatus(""); };
  const setBusy = (busy) => {
    weatherBusy = busy;
    searchButton.disabled = busy;
    updatePickerControls();
    form.setAttribute("aria-busy", String(busy));
    searchButton.textContent = busy ? t("weather.loading") : t("weather.fetch");
  };
<<<<<<< HEAD
  const label = (place) => [place.name,place.region,place.country].filter(Boolean).join(", ") || t("weather.unknownPlace");
=======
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
  const normalizeAdminName = (value) => String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/\b(district|dist|zila|jila)\b/g, " ")
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ")
    .trim();
  const matchesAdminName = (actual, expected) => {
    const left = normalizeAdminName(actual);
    const right = normalizeAdminName(expected);
    return left === right || (left.length > 3 && right.length > 3 && (left.includes(right) || right.includes(left)));
  };
  const currentPlaceContext = () => ({ state: stateSelect.value, district: districtSelect.value });
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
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
    places.slice(0,10).forEach((place,index) => {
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
      detail.textContent = place.kind === "state"
        ? t("weather.state")
        : place.kind === "district" ? `${t("weather.district")} · ${place.state}` : suggestionDetail(place);
      option.append(name,detail);
      option.addEventListener("click",() => selectSuggestion(place));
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

<<<<<<< HEAD
  async function request(endpoint, query, signal) {
    const url = new URL(endpoint === "search" ? GEOCODING_API : FORECAST_API);
    if (endpoint === "search") {
      url.searchParams.set("name",query);
      url.searchParams.set("count","7");
      url.searchParams.set("language",getLocale() === "hi-IN" ? "hi" : "en");
      url.searchParams.set("format","json");
    } else {
      const [latitude,longitude] = query.split(",").map(Number);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("request-failed");
      url.searchParams.set("latitude",String(latitude));
      url.searchParams.set("longitude",String(longitude));
      url.searchParams.set("current","temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,surface_pressure,uv_index");
      url.searchParams.set("daily","weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max");
      url.searchParams.set("forecast_days","3");
      url.searchParams.set("timezone","auto");
      url.searchParams.set("temperature_unit","celsius");
      url.searchParams.set("wind_speed_unit","kmh");
=======
  async function request(endpoint, query, signal, { countryCode = "" } = {}) {
    const url = endpoint === "search"
      ? new URL(GEOCODING_API)
      : new URL("/api/weather", location.origin);
    if (endpoint === "search") {
      url.searchParams.set("name",query);
      url.searchParams.set("count","20");
      url.searchParams.set("language",getLocale() === "hi-IN" ? "hi" : "en");
      url.searchParams.set("format","json");
      if (countryCode) url.searchParams.set("countryCode",countryCode);
    } else {
      const [latitude,longitude] = query.split(",").map(Number);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("request-failed");
      url.searchParams.set("lat",String(latitude));
      url.searchParams.set("lon",String(longitude));
      url.searchParams.set("lang",getLocale() === "hi-IN" ? "hi" : "en");
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
    }
    const response = await fetch(url,{signal,headers:{Accept:"application/json"},cache:endpoint === "search" ? "default" : "no-store"});
    const data = await response.json().catch(() => null);
<<<<<<< HEAD
    if (!response.ok || data?.error) throw new Error("service-unavailable");
    if (endpoint === "search") {
      return (Array.isArray(data?.results) ? data.results : []).map((place) => ({
        ...place,
        lat: place.latitude,
        lon: place.longitude,
        region: place.admin1 || place.admin2 || "",
      })).filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lon));
    }
    if (!data?.current || !data?.daily || !Number.isFinite(data.current.temperature_2m)) {
      throw new Error("request-failed");
    }
    return {
      location: {
        name: data.location?.name || "",
        region: data.location?.region || "",
        country: data.location?.country || "",
        localtime: String(data.current.time || "").replace("T"," "),
      },
      current: {
        temp_c: data.current.temperature_2m,
        feelslike_c: data.current.apparent_temperature,
        humidity: data.current.relative_humidity_2m,
        wind_kph: data.current.wind_speed_10m,
        pressure_mb: data.current.surface_pressure,
        uv: data.current.uv_index,
        condition: { text: conditionText(data.current.weather_code) },
      },
      forecast: {
        forecastday: (data.daily.time || []).map((date,index) => ({
          date,
          day: {
            maxtemp_c: data.daily.temperature_2m_max?.[index],
            mintemp_c: data.daily.temperature_2m_min?.[index],
            daily_chance_of_rain: data.daily.precipitation_probability_max?.[index],
            condition: { text: conditionText(data.daily.weather_code?.[index]) },
          },
        })),
      },
    };
=======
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
        kind: "place",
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
  const simplifyQuery = (query) => query
    .replace(/^(?:SMY|PMY)\s+/i, "")
    .split(/\s+/)
    .filter((word) => word && !GENERIC_PLACE_WORDS.has(word.toLocaleLowerCase()))
    .join(" ");

  // Keep every geocoding request constrained to India.
  async function findPlaces(query, signal, context = currentPlaceContext()) {
    const simple = simplifyQuery(query);
    const attempts = [{ name: simple || query, countryCode: "IN" }];
    if (simple.length >= 2 && simple.toLocaleLowerCase() !== query.toLocaleLowerCase()) attempts.push({ name: simple, countryCode: "IN" });
    for (const attempt of attempts) {
      const found = (await request("search",attempt.name,signal,{ countryCode: attempt.countryCode }))
        .filter(isIndia)
        .filter((place) => !context.state || matchesAdminName(place.admin1, context.state))
        .filter((place) => !context.district || matchesAdminName(place.admin2, context.district));
      if (found.length) return found;
    }
    return [];
  }

  function setSelectOptions(select, placeholderKey, values) {
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = t(placeholderKey);
    select.replaceChildren(placeholder);
    for (const value of values) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      select.append(option);
    }
  }

  function updatePickerControls() {
    stateSelect.disabled = weatherBusy || !directoryStates.length;
    districtSelect.disabled = weatherBusy || !stateSelect.value || !directoryDistricts.length;
    marketSelect.disabled = weatherBusy || !districtSelect.value || marketSelect.options.length < 2;
    selectedLocationButton.disabled = weatherBusy || !stateSelect.value || !districtSelect.value || !marketSelect.value;
  }

  async function loadStates() {
    stateSelect.disabled = true;
    setStatus(t("weather.loadingStates"), true);
    try {
      const data = await fetchFilters();
      directoryStates = data.states;
      setSelectOptions(stateSelect, "weather.selectState", directoryStates);
      updatePickerControls();
      setStatus("");
    } catch {
      setStatus("");
      showError(t("weather.directoryUnavailable"));
    }
  }

  async function loadDistricts(stateName) {
    const requestId = ++districtRequest;
    directoryDistricts = [];
    setSelectOptions(districtSelect, "weather.selectDistrict", []);
    setSelectOptions(marketSelect, "weather.selectLocalMarket", []);
    updatePickerControls();
    if (!stateName) return;
    setStatus(t("weather.loadingDistricts"), true);
    try {
      const data = await fetchFilters({ state: stateName });
      if (requestId !== districtRequest) return;
      directoryDistricts = data.districts;
      setSelectOptions(districtSelect, "weather.selectDistrict", directoryDistricts);
      updatePickerControls();
      setStatus("");
    } catch {
      if (requestId !== districtRequest) return;
      showError(t("weather.directoryUnavailable"));
    }
  }

  async function loadMarkets(stateName, districtName) {
    const requestId = ++marketRequest;
    setSelectOptions(marketSelect, "weather.selectLocalMarket", []);
    updatePickerControls();
    if (!stateName || !districtName) return;
    setStatus(t("weather.loadingMarkets"), true);
    try {
      const data = await fetchFilters({ state: stateName, district: districtName });
      if (requestId !== marketRequest) return;
      setSelectOptions(marketSelect, "weather.selectLocalMarket", data.markets);
      updatePickerControls();
      setStatus("");
    } catch {
      if (requestId !== marketRequest) return;
      showError(t("weather.directoryUnavailable"));
    }
  }

  function administrativeSuggestions(query) {
    const normalized = normalizeAdminName(query);
    if (normalized.length < 2) return [];
    const startsOrContains = (name) => {
      const candidate = normalizeAdminName(name);
      return candidate.startsWith(normalized) || candidate.includes(` ${normalized}`);
    };
    const states = directoryStates
      .filter(startsOrContains)
      .slice(0, 4)
      .map((name) => ({ kind: "state", name }));
    const districts = directoryDistricts
      .filter(startsOrContains)
      .slice(0, 4)
      .map((name) => ({ kind: "district", name, state: stateSelect.value }));
    return [...states, ...districts];
  }

  async function selectSuggestion(place) {
    if (place.kind === "state") {
      closeSuggestions();
      input.value = "";
      stateSelect.value = place.name;
      await loadDistricts(place.name);
      setStatus(t("weather.selectDistrict"));
      return;
    }
    if (place.kind === "district") {
      closeSuggestions();
      input.value = "";
      districtSelect.value = place.name;
      await loadMarkets(place.state, place.name);
      setStatus(t("weather.selectLocalMarket"));
      return;
    }
    await selectPlace(place);
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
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

<<<<<<< HEAD
  function renderWeather(data,source,accuracy,place = null) {
    lastWeather = { data, source, accuracy, place };
    const displayPlace = {
      name: place?.name || (source === "device" ? t("weather.deviceLocation")
        : source === "approximate" ? t("weather.approximateLabel") : t("weather.unknownPlace")),
      region: place?.region || "",
      country: place?.country || "",
      localtime: data.location.localtime,
    };
    const current = data.current;
    city.textContent = label(displayPlace);
=======
  function renderPlaceHeader() {
    if (!lastWeather) return;
    const { place } = lastWeather;
    city.textContent = label({ ...(place || {}), name: place?.name || t("weather.unknownPlace") });
    sourceLabel.textContent = t("weather.searchResult");
    locationNote.replaceChildren();
    locationNote.hidden = true;
  }

  function renderWeather(data,source,accuracy,place = null,fix = null,placeState = "") {
    lastWeather = { data, source, accuracy, place, fix, placeState };
    const displayPlace = { localtime: data.location.localtime };
    const current = data.current;
    renderPlaceHeader();
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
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
<<<<<<< HEAD
=======
    sourceAttribution.textContent = t("weather.source",{ provider: data.provider || "Weather provider" });
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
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

<<<<<<< HEAD
  async function fetchWeather(query,source,accuracy = null,place = null) {
=======
  async function fetchWeather(query,source,accuracy = null,place = null,fix = null) {
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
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
<<<<<<< HEAD
      renderWeather(data,source,accuracy,place);
=======
      renderWeather(data,source,accuracy,place,fix,fix ? (place ? "found" : "unavailable") : "");
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
      return true;
    } catch (error) {
      if (currentSequence !== sequence) return false;
      if (error.name === "AbortError") showError(t("weather.timeout"));
<<<<<<< HEAD
=======
      else if (error.message === "outside-india") showError(t("weather.indiaOnly"));
      else if (error.message === "location-verification") showError(t("weather.locationVerification"));
      else if (error.message === "rate-limited") showError(t("weather.rateLimited"));
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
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
<<<<<<< HEAD
    if (cachedSearch?.query === normalizedQuery && Date.now() - cachedSearch.time < 30000) {
=======
    const context = currentPlaceContext();
    const cacheKey = `${normalizedQuery}|${context.state}|${context.district}`;
    if (cachedSearch?.query === cacheKey && Date.now() - cachedSearch.time < 30000) {
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
      renderSuggestions(cachedSearch.places);
      setStatus(cachedSearch.places.length ? t("weather.chooseMatch") : t("weather.noPlacesFound"));
      return cachedSearch.places;
    }
    if (searchRequest?.query === cacheKey) return searchRequest.promise;

    searchController?.abort();
    const controller = new AbortController();
    searchController = controller;
    const timeout = setTimeout(() => controller.abort(),12000);
    setStatus(t("weather.searchingPlaces"), true);
    errorBox.hidden = true;
    const promise = (async () => {
      try {
<<<<<<< HEAD
        const places = await request("search",query.trim(),controller.signal);
=======
        const [places, admins] = await Promise.all([
          findPlaces(query.trim(), controller.signal, context),
          Promise.resolve(administrativeSuggestions(query.trim())),
        ]);
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
        if (searchController !== controller) return [];
        const found = [...admins, ...(Array.isArray(places) ? places : [])]
          .filter((place) => place.kind !== "place" || (Number.isFinite(Number(place.lat)) && Number.isFinite(Number(place.lon))));
        cachedSearch = { query: cacheKey, places: found, time: Date.now() };
        renderSuggestions(found);
        setStatus(found.length ? t("weather.chooseMatch") : t("weather.noPlacesFound"));
        return found;
      } catch (error) {
        if (searchController !== controller || error.name === "AbortError") return [];
        const admins = administrativeSuggestions(query.trim());
        if (admins.length) {
          renderSuggestions(admins);
          setStatus(t("weather.chooseMatch"));
          return admins;
        }
        closeSuggestions();
        showError(error.message === "service-unavailable" ? t("weather.serviceUnavailable") : t("weather.searchFailed"));
        return [];
      } finally {
        clearTimeout(timeout);
        if (searchController === controller) searchController = null;
      }
    })();
    searchRequest = { query: cacheKey, promise };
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
<<<<<<< HEAD
    await fetchWeather(`${place.lat},${place.lon}`,"search",null,place);
  }

  function getPosition(options) {
    return new Promise((resolve,reject) => navigator.geolocation.getCurrentPosition(resolve,reject,options));
  }

  async function useDeviceLocation(options = {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0,
  }, source = "device") {
=======
    await fetchWeather(`${place.lat},${place.lon}`, "search", null, place);
  }

  async function fetchSelectedMarketWeather() {
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
    clearMessages();
    const stateName = stateSelect.value;
    const districtName = districtSelect.value;
    const marketName = marketSelect.value;
    if (!stateName || !districtName || !marketName) {
      showError(t("weather.selectCompleteLocation"));
      return;
    }

<<<<<<< HEAD
    setBusy(true);
    setStatus(t("weather.locatingWeather"));
    try {
      // Prefer device-grade coordinates and never reuse a stale cached position.
      // If a precise fix is unavailable, the user can search for a place manually.
      const position = await getPosition(options);
      const {latitude,longitude,accuracy} = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("invalid-position");
      await fetchWeather(`${latitude},${longitude}`,source,accuracy);
    } catch (error) {
      if (error.code === 1) showError(t("weather.locationDenied"));
      else if (error.code === 3) showError(t("weather.locationTimeout"));
      else showError(t("weather.locationUnavailable"));
    } finally { setBusy(false); }
=======
    const query = simplifyQuery(marketName);
    input.value = query;
    const places = await searchPlaces(query);
    const placeMatches = places.filter((place) => place.kind === "place");
    if (placeMatches.length === 1) {
      await selectPlace(placeMatches[0]);
    } else if (placeMatches.length > 1) {
      renderSuggestions(placeMatches);
      setStatus(t("weather.chooseMatch"));
    } else {
      showError(t("weather.marketPlaceNotFound"));
    }
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
  }

  form.addEventListener("submit",async event => {
    event.preventDefault();
    clearTimeout(suggestionTimer);
    suggestionTimer = null;
    const query = input.value.trim();
    if (!query) { showError(t("weather.enterPlace")); return; }
    const found = await searchPlaces(query);
    if (found.length === 1) await selectSuggestion(found[0]);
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
      await selectSuggestion(matches[activeIndex >= 0 ? activeIndex : 0]);
    }
  });
  stateSelect.addEventListener("change", () => {
    clearMessages();
    cachedSearch = null;
    loadDistricts(stateSelect.value);
  });
  districtSelect.addEventListener("change", () => {
    clearMessages();
    cachedSearch = null;
    loadMarkets(stateSelect.value, districtSelect.value);
  });
  marketSelect.addEventListener("change", () => {
    clearMessages();
    updatePickerControls();
  });
  selectedLocationButton.addEventListener("click", fetchSelectedMarketWeather);
  document.addEventListener("click",event => {
    if (!event.target.closest(".weather-search-control")) closeSuggestions();
  });
  onLangChange(() => {
<<<<<<< HEAD
    if (lastWeather) renderWeather(lastWeather.data,lastWeather.source,lastWeather.accuracy,lastWeather.place);
  });
  locationButton.addEventListener("click",useDeviceLocation);
  approximateButton.addEventListener("click",() => useDeviceLocation({
    enableHighAccuracy: false,
    timeout: 15000,
    maximumAge: 600000,
  },"approximate"));
=======
    if (lastWeather) renderWeather(lastWeather.data,lastWeather.source,lastWeather.accuracy,lastWeather.place,lastWeather.fix,lastWeather.placeState);
    const selectedState = stateSelect.value;
    const selectedDistrict = districtSelect.value;
    const selectedMarket = marketSelect.value;
    setSelectOptions(stateSelect, "weather.selectState", directoryStates);
    stateSelect.value = directoryStates.includes(selectedState) ? selectedState : "";
    setSelectOptions(districtSelect, "weather.selectDistrict", directoryDistricts);
    districtSelect.value = directoryDistricts.includes(selectedDistrict) ? selectedDistrict : "";
    setSelectOptions(marketSelect, "weather.selectLocalMarket", [...marketSelect.options].slice(1).map((option) => option.value));
    marketSelect.value = [...marketSelect.options].some((option) => option.value === selectedMarket) ? selectedMarket : "";
    updatePickerControls();
  });
  loadStates();
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
  window.addEventListener("pagehide",() => {
    searchController?.abort();
    weatherController?.abort();
    clearTimeout(suggestionTimer);
  },{once:true});
})();