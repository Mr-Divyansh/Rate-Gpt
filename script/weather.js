import { getLocale, onLangChange, t } from "./i18n.js";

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

  if (![form,input,searchButton,locationButton,approximateButton,suggestions,result,errorBox,status,city,temperature,condition,feelsLike,details,forecast,updated,sourceLabel].every(Boolean)) return;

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
  const label = (place) => [place.name,place.region,place.country].filter(Boolean).join(", ") || t("weather.unknownPlace");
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
    places.slice(0,7).forEach((place,index) => {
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
      detail.textContent = [place.region,place.country].filter(Boolean).join(" · ");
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
    }
    const response = await fetch(url,{signal,headers:{Accept:"application/json"}});
    let data;
    try {
      data = await response.json();
    } catch (error) {
      if (error?.name === "AbortError") throw error;
      throw new Error("service-unavailable");
    }
    if (!response.ok || !data || typeof data !== "object" || Array.isArray(data) || data.error) {
      throw new Error("service-unavailable");
    }
    if (endpoint === "search") {
      if (data?.results !== undefined && data.results !== null && !Array.isArray(data.results)) {
        throw new Error("service-unavailable");
      }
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
    sourceLabel.textContent = source === "device" ? t("weather.deviceLocation")
      : source === "approximate" ? t("weather.approximateLabel") : t("weather.searchResult");
    result.hidden = false;
    result.closest(".weather-art")?.classList.add("has-weather");
    if (source === "device" && Number.isFinite(accuracy)) setStatus(t("weather.locationAccuracy",{meters:Math.round(accuracy)}));
    else if (source === "approximate") setStatus(t("weather.approxLocationSuccess"));
    else setStatus("");
  }

  async function fetchWeather(query,source,accuracy = null,place = null) {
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
      renderWeather(data,source,accuracy,place);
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
        const places = await request("search",query.trim(),controller.signal);
        if (searchController !== controller) return [];
        const found = Array.isArray(places) ? places.filter(p => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon))) : [];
        cachedSearch = { query: normalizedQuery, places: found, time: Date.now() };
        renderSuggestions(found.slice(0,7));
        setStatus(found.length ? t("weather.chooseMatch") : t("weather.noPlacesFound"));
        return found;
      } catch (error) {
        if (searchController !== controller) return [];
        closeSuggestions();
        if (error.name === "AbortError") showError(t("weather.timeout"));
        else showError(error.message === "service-unavailable" ? t("weather.serviceUnavailable") : t("weather.searchFailed"));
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

  function getPosition(options) {
    return new Promise((resolve,reject) => navigator.geolocation.getCurrentPosition(resolve,reject,options));
  }

  async function useDeviceLocation(options = {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0,
  }, source = "device") {
    clearMessages();
    closeSuggestions();
    // A denied or timed-out location request must not leave old conditions visible.
    result.hidden = true;
    result.closest(".weather-art")?.classList.remove("has-weather");
    if (!isSecureContext) { showError(t("weather.insecureContext")); return; }
    if (!navigator.geolocation?.getCurrentPosition) { showError(t("weather.geolocationUnsupported")); return; }

    try {
      if (navigator.permissions?.query) {
        const permission = await navigator.permissions.query({ name: "geolocation" });
        if (permission.state === "denied") {
          showError(t("weather.locationDenied"));
          return;
        }
      }
    } catch (_) {
      // Some browsers expose permissions but do not support geolocation queries.
    }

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
    if (lastWeather) renderWeather(lastWeather.data,lastWeather.source,lastWeather.accuracy,lastWeather.place);
  });
  locationButton.addEventListener("click",() => useDeviceLocation());
  approximateButton.addEventListener("click",() => useDeviceLocation({
    enableHighAccuracy: false,
    timeout: 15000,
    maximumAge: 600000,
  },"approximate"));
  window.addEventListener("pagehide",() => {
    searchController?.abort();
    weatherController?.abort();
    clearTimeout(suggestionTimer);
  },{once:true});
})();