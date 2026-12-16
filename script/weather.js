import { getLocale, onLangChange, t } from "./i18n.js?v=team-profiles-20261216";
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
  if ((location.pathname.split("/").pop() || "").toLowerCase() !== "weather.html") return;

  const form = document.getElementById("weatherSearchForm");
  const input = document.getElementById("locationInput");
  const searchButton = document.getElementById("getWeatherBtn");
  const locationButton = document.getElementById("useMyLocationBtn");
  const approximateButton = document.getElementById("useApproxLocationBtn");
  const suggestions = document.getElementById("weatherSuggestions");
  const result = document.getElementById("weatherResult");
  const errorBox = document.getElementById("weatherError");
  const status = document.getElementById("weatherStatus");
  const city = document.getElementById("weatherCity");
  const temperature = document.getElementById("weatherTemperature");
  const condition = document.getElementById("weatherCondition");
  const feelsLike = document.getElementById("weatherFeelsLike");
  const details = document.getElementById("weatherDetails");
  const forecast = document.getElementById("weatherForecast");
  const updated = document.getElementById("weatherUpdated");
  const sourceLabel = document.getElementById("weatherSourceLabel");
  const locationNote = document.getElementById("weatherLocationNote");

  if (![form,input,searchButton,locationButton,approximateButton,suggestions,result,errorBox,status,city,temperature,condition,feelsLike,details,forecast,updated,sourceLabel,locationNote].every(Boolean)) return;

  const GEOCODING_API = "https://geocoding-api.open-meteo.com/v1/search";
  const FORECAST_API = "https://api.open-meteo.com/v1/forecast";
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
    form.setAttribute("aria-busy", String(busy));
    searchButton.textContent = busy ? t("weather.loading") : t("weather.fetch");
  };
  const isIndia = (place) => place.country_code === "IN" || place.country === "India";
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
    const url = new URL(endpoint === "search" ? GEOCODING_API : FORECAST_API);
    if (endpoint === "search") {
      url.searchParams.set("name",query);
      url.searchParams.set("count","10");
      url.searchParams.set("language",getLocale() === "hi-IN" ? "hi" : "en");
      url.searchParams.set("format","json");
      if (countryCode) url.searchParams.set("countryCode",countryCode);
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
    }
    const response = await fetch(url,{signal,headers:{Accept:"application/json"}});
    const data = await response.json().catch(() => null);
    if (!response.ok || data?.error) throw new Error("service-unavailable");
    if (endpoint === "search") {
      const seen = new Set();
      return (Array.isArray(data?.results) ? data.results : []).map((place) => ({
        ...place,
        lat: place.latitude,
        lon: place.longitude,
        region: place.admin1 || place.admin2 || "",
      })).filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lon)).filter((place) => {
        // The geocoder can list the same village several times (different feature codes).
        const key = [place.name,place.admin1,place.admin2,place.lat.toFixed(2),place.lon.toFixed(2)].join("|").toLocaleLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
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
  }

  // Words people add to a place name ("Baijnath Bazaar") that the geocoder does not index.
  const GENERIC_PLACE_WORDS = new Set(["bazaar","bazar","mandi","market","chowk","city","town","village","बाज़ार","बाजार","मंडी","मार्केट","चौक","शहर","गाँव","गांव"]);
  const simplifyQuery = (query) => query.split(/\s+/).filter((word) => word && !GENERIC_PLACE_WORDS.has(word.toLocaleLowerCase())).join(" ");

  // India first (this is an Indian farming site), then the bare place name, then worldwide.
  async function findPlaces(query, signal) {
    const simple = simplifyQuery(query);
    const attempts = [{ name: query, countryCode: "IN" }];
    if (simple.length >= 2 && simple.toLocaleLowerCase() !== query.toLocaleLowerCase()) attempts.push({ name: simple, countryCode: "IN" });
    attempts.push({ name: simple.length >= 2 ? simple : query, countryCode: "" });
    for (const attempt of attempts) {
      const found = await request("search",attempt.name,signal,{ countryCode: attempt.countryCode });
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
    condition.textContent = current.condition?.text || t("weather.conditionUnavailable");
    feelsLike.textContent = `${t("weather.feelsLike")}: ${current.feelslike_c}°C`;
    details.replaceChildren(
      detail(t("weather.humidity"),`${current.humidity}%`),
      detail(t("weather.wind"),`${current.wind_kph} km/h`),
      detail(t("weather.pressure"),`${current.pressure_mb} mb`),
      detail(t("weather.uv"),String(current.uv ?? "—"))
    );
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
        description.textContent = forecastDay.day?.condition?.text || t("weather.conditionUnavailable");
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
    result.hidden = true;
    result.closest(".weather-art")?.classList.remove("has-weather");
    setStatus(t("weather.loading"), true);
    try {
      const data = await request("forecast",query,controller.signal);
      if (currentSequence !== sequence) return false;
      if (!data?.location || !data?.current) throw new Error("request-failed");
      renderWeather(data,source,accuracy,place,fix,fix ? "pending" : "");
      return true;
    } catch (error) {
      if (currentSequence !== sequence) return false;
      if (error.name === "AbortError") showError(t("weather.timeout"));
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
    input.value = label(place);
    await fetchWeather(`${place.lat},${place.lon}`,"search",null,place);
  }

  function locationErrorMessage(error) {
    switch (error?.code) {
      case "permission-denied": return t("weather.locationDenied");
      case "timeout": return t("weather.locationTimeout");
      case "insecure": return t("weather.insecureContext");
      case "unsupported": return t("weather.geolocationUnsupported");
      case "aborted": return "";
      default: return t("weather.locationUnavailable");
    }
  }

  // Fill in the real place name once the lookup finishes (the weather is already on screen).
  function applyDevicePlace(fix, outcome) {
    if (!lastWeather || lastWeather.fix !== fix) return; // the person has moved on
    if (outcome.info) {
      lastWeather.place = {
        name: outcome.info.displayName,
        country_code: outcome.info.countryCode,
        country: outcome.info.country,
      };
      lastWeather.placeState = "found";
    } else {
      lastWeather.placeState = outcome.error?.code === "no-result" ? "none" : "unavailable";
    }
    renderPlaceHeader();
  }

  async function useDeviceLocation(mode = "precise") {
    const source = mode === "approximate" ? "approximate" : "device";
    clearMessages();
    closeSuggestions();
    // A denied or timed-out location request must not leave old conditions visible.
    result.hidden = true;
    result.closest(".weather-art")?.classList.remove("has-weather");

    if ((await getPermissionState()) === "denied") { showError(t("weather.locationDenied")); return; }

    locateController?.abort();
    const controller = new AbortController();
    locateController = controller;
    setBusy(true);
    setStatus(t("weather.locatingWeather"), true);
    try {
      // Keep listening for a few seconds: the first fix is often a coarse Wi-Fi/network
      // position, and the best one is what we use. Never reuse a stale cached position
      // in precise mode.
      const fix = await getBestPosition({
        signal: controller.signal,
        ...(mode === "approximate"
          ? { highAccuracy: false, maximumAge: 120000, targetAccuracy: 5000, acceptableAccuracy: 5000, patienceMs: 0, maxWaitMs: 12000 }
          : {}),
        onProgress: (progress) => {
          if (locateController === controller) setStatus(t("weather.improvingAccuracy",{accuracy:formatAccuracy(progress.accuracy)}), true);
        },
      });
      if (controller.signal.aborted) return;
      // Name the place in parallel with the forecast; a failed lookup never blocks the weather.
      const placeLookup = reversePlace(fix.latitude,fix.longitude,{ signal: controller.signal })
        .then((info) => ({ info }), (error) => ({ error }));
      const shown = await fetchWeather(`${fix.latitude},${fix.longitude}`,source,fix.accuracy,null,fix);
      if (shown) applyDevicePlace(fix,await placeLookup);
    } catch (error) {
      const message = locationErrorMessage(error);
      if (message) showError(message);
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
  window.addEventListener("pagehide",() => {
    searchController?.abort();
    weatherController?.abort();
    locateController?.abort();
    clearTimeout(suggestionTimer);
  },{once:true});
})();