import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = (process.env.RATE_GPT_BASE_URL || "http://127.0.0.1:4173").replace(/\/+$/,"");
const viewports = [
  { width: 360, height: 800 },
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
];
const weatherData = {
  provider: "WeatherAPI.com",
  location: { name: "Mandi", region: "Himachal Pradesh", country: "India", localtime: "2026-12-16 17:30" },
  current: {
    temp_c: 21,
    feelslike_c: 22,
    humidity: 45,
    wind_kph: 6,
    wind_dir: "NW",
    pressure_mb: 1012,
    uv: 3,
    chance_of_rain: 20,
    condition: {
      text: "Partly cloudy",
      code: 1003,
      icon: "https://cdn.weatherapi.com/weather/64x64/day/116.png",
    },
  },
  forecast: {
    forecastday: [
      { date: "2026-12-16", day: { maxtemp_c: 23, mintemp_c: 12, daily_chance_of_rain: 20, condition: { text: "Partly cloudy", code: 1003 }, sunrise: "07:01 AM", sunset: "05:22 PM" } },
      { date: "2026-12-17", day: { maxtemp_c: 24, mintemp_c: 13, daily_chance_of_rain: 0, condition: { text: "Clear", code: 1000 }, sunrise: "07:02 AM", sunset: "05:22 PM" } },
      { date: "2026-12-18", day: { maxtemp_c: 20, mintemp_c: 11, daily_chance_of_rain: 65, condition: { text: "Rain", code: 1183 }, sunrise: "07:02 AM", sunset: "05:23 PM" } },
    ],
  },
};

const browser = await chromium.launch({ headless: true });
let passed = 0;
const pass = (name) => {
  passed += 1;
  console.log(`PASS ${name}`);
};

try {
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport });
    await context.addInitScript(() => {
      window.__weatherGpsScenario = "success";
      window.__weatherGeoOptions = null;
      window.__weatherGeoOptionsHistory = [];
      Object.defineProperty(navigator, "geolocation", {
        configurable: true,
        value: {
          watchPosition(success, error, options) {
            window.__weatherGeoOptions = options;
            window.__weatherGeoOptionsHistory.push(options);
            const scenario = window.__weatherGpsScenario;
            if (scenario === "unavailable") {
              setTimeout(() => error({ code: 2, message: "location unavailable" }), 10);
              return 1;
            }
            if (scenario === "timeout") {
              setTimeout(() => error({ code: 3, message: "location timeout" }), 10);
              return 1;
            }
            if (scenario === "precise-timeout-approx-success" && options.enableHighAccuracy) {
              setTimeout(() => error({ code: 3, message: "precise location timeout" }), 10);
              return 1;
            }
            const outside = scenario === "outside";
            const approximate = !options.enableHighAccuracy;
            const latitude = outside ? 40.7128 : 31.708;
            const longitude = outside ? -74.006 : 76.932;
            const coarse = approximate
              ? { latitude, longitude, accuracy: 3000 }
              : { latitude: outside ? 40.8 : 31.9, longitude: outside ? -74.1 : 76.1, accuracy: 9000 };
            setTimeout(() => success({ coords: coarse, timestamp: Date.now() }), 10);
            if (!approximate) {
              setTimeout(() => success({ coords: { latitude, longitude, accuracy: 20 }, timestamp: Date.now() }), 40);
            }
            return 1;
          },
          clearWatch() {},
        },
      });
      Object.defineProperty(navigator, "permissions", {
        configurable: true,
        value: {
          query: async () => ({ state: window.__weatherGpsScenario === "denied" ? "denied" : "granted" }),
        },
      });
    });

    const page = await context.newPage();
    const pageErrors = [];
    const searchQueries = [];
    const weatherQueries = [];
    const requestOrder = [];
    let reverseCountryCode = "IN";
    let weatherBehavior = "success";
    let upstreamForecastRequests = 0;
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("request", (request) => {
      if (request.url().startsWith("https://api.weatherapi.com/") ||
          request.url().startsWith("https://api.open-meteo.com/v1/forecast")) {
        upstreamForecastRequests += 1;
      }
    });

    await page.route("https://geocoding-api.open-meteo.com/v1/search**", async (route) => {
      const url = new URL(route.request().url());
      const name = url.searchParams.get("name") || "";
      searchQueries.push({ name, countryCode: url.searchParams.get("countryCode") });
      const results = name.toLowerCase().includes("no-such") ? [] : [
        { id: 1, name: "Mandi", admin1: "Himachal Pradesh", admin2: "Mandi", country: "India", country_code: "IN", latitude: 31.708, longitude: 76.932 },
        { id: 2, name: "Mandi Dabwali", admin1: "Haryana", admin2: "Sirsa", country: "India", country_code: "IN", latitude: 29.98, longitude: 74.7 },
        { id: 3, name: "Mandi", admin1: "New York", admin2: "", country: "United States", country_code: "US", latitude: 40.7, longitude: -74 },
      ];
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ results }) });
    });
    await page.route("**/api/v1/geo/reverse**", async (route) => {
      const url = new URL(route.request().url());
      requestOrder.push("reverse");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            latitude: Number(url.searchParams.get("lat")),
            longitude: Number(url.searchParams.get("lon")),
            locality: reverseCountryCode === "IN" ? "Mandi" : "New York",
            subLocality: "",
            subdistrict: "Mandi",
            district: reverseCountryCode === "IN" ? "Mandi" : "New York",
            state: reverseCountryCode === "IN" ? "Himachal Pradesh" : "New York",
            postcode: "",
            country: reverseCountryCode === "IN" ? "India" : "United States",
            countryCode: reverseCountryCode,
            displayName: reverseCountryCode === "IN" ? "Mandi, Himachal Pradesh" : "New York",
            source: "OpenStreetMap Nominatim",
            attribution: "© OpenStreetMap contributors",
            fetchedAt: "2026-12-16T12:00:00Z",
          },
          meta: {},
        }),
      });
    });
    await page.route("**/api/weather**", async (route) => {
      const url = new URL(route.request().url());
      weatherQueries.push({
        latitude: url.searchParams.get("lat"),
        longitude: url.searchParams.get("lon"),
        language: url.searchParams.get("lang"),
        key: url.searchParams.get("key"),
      });
      requestOrder.push("weather");
      if (weatherBehavior === "slow") await new Promise((resolve) => setTimeout(resolve, 120));
      if (weatherBehavior === "rate-limited") {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          body: JSON.stringify({ success: false, error: { code: "WEATHER_RATE_LIMITED", message: "busy" } }),
        });
        return;
      }
      if (weatherBehavior === "empty") {
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: {} }) });
        return;
      }
      if (weatherBehavior === "network-error") {
        await route.abort("failed");
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: weatherData }),
      });
    });
    await page.route("https://cdn.weatherapi.com/**", async (route) => {
      const transparentPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=", "base64");
      await route.fulfill({ status: 200, contentType: "image/png", body: transparentPng });
    });

    const response = await page.goto(`${baseUrl}/weather`, { waitUntil: "domcontentloaded" });
    assert.equal(response?.status(), 200, `${viewport.width}px: weather page returns HTTP 200`);
    assert.equal(new URL(page.url()).pathname, "/weather", `${viewport.width}px: clean weather route remains active`);
    assert.equal(weatherQueries.length, 0, `${viewport.width}px: no automatic weather request`);
    assert.equal(searchQueries.length, 0, `${viewport.width}px: no automatic location search`);
    pass(`${viewport.width}px: page does not request location or weather on load`);

    const mobile = viewport.width <= 900;
    const navDisplay = await page.locator(".site-nav-icon").first().evaluate((element) => getComputedStyle(element).display);
    if (mobile) {
      assert.equal(await page.locator(".site-nav-icon").count(), 6, `${viewport.width}px: all navigation links have icons`);
      assert.notEqual(navDisplay, "none", `${viewport.width}px: navigation icons are enabled only in the mobile layout`);
      const closed = await page.locator(".site-nav").evaluate((element) => ({
        clip: getComputedStyle(element).clipPath,
        transform: getComputedStyle(element).transform,
        duration: getComputedStyle(element).transitionDuration,
      }));
      assert.ok(closed.duration.includes("0.44s"), `${viewport.width}px: drawer has a smooth transition`);
      await page.locator(".menu-toggle").click();
      await page.waitForFunction(() => document.querySelector(".menu-toggle")?.getAttribute("aria-expanded") === "true");
      await page.waitForTimeout(500);
      const opened = await page.locator(".site-nav").evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width, visibility: getComputedStyle(element).visibility };
      });
      assert.equal(opened.visibility, "visible");
      assert.ok(opened.left >= 0 && opened.right <= viewport.width + 1 && opened.width > 0,
        `${viewport.width}px: drawer slides in from the right and stays in the viewport`);
      assert.equal(await page.locator(".site-nav [aria-current='page']").count(), 1);
      assert.notEqual(await page.locator(".site-nav [aria-current='page']").evaluate((element) => getComputedStyle(element).backgroundImage), "none",
        `${viewport.width}px: active mobile item is highlighted`);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector(".menu-toggle")?.getAttribute("aria-expanded") === "false");
      assert.equal(await page.locator(".menu-toggle").evaluate((element) => document.activeElement === element),
        true, `${viewport.width}px: Escape closes and restores focus`);
      await page.locator(".menu-toggle").click();
      await page.locator(".menu-toggle").click();
      assert.equal(await page.locator(".menu-toggle").getAttribute("aria-expanded"), "false",
        `${viewport.width}px: menu control opens and closes the drawer`);
      await page.locator(".menu-toggle").click();
      await page.evaluate(() => document.querySelectorAll(".site-nav a").forEach((link) =>
        link.addEventListener("click", (event) => event.preventDefault(), { capture: true, once: true })));
      await page.locator(".site-nav a[href='weather.html']").click();
      await page.waitForFunction(() => !document.querySelector(".site-nav")?.classList.contains("is-open"));
      pass(`${viewport.width}px: menu close control, Escape, active state and link selection work`);
    } else {
      assert.equal(navDisplay, "none", `${viewport.width}px: mobile-only icons are hidden on desktop`);
      assert.equal(await page.locator(".menu-toggle").evaluate((element) => getComputedStyle(element).display), "none",
        `${viewport.width}px: desktop navigation keeps its existing inline layout`);
      assert.equal(await page.locator(".site-nav").evaluate((element) => getComputedStyle(element).position), "static");
      pass(`${viewport.width}px: desktop navigation remains inline and icon-free`);
    }

    await page.locator("#locationInput").fill("Mandi");
    await page.waitForTimeout(280);
    await page.getByRole("button", { name: "Search weather" }).click();
    await page.waitForFunction(() => document.querySelectorAll("#weatherSuggestions [role=option]").length === 2);
    assert.equal(searchQueries.filter((query) => query.name === "Mandi").length, 1,
      `${viewport.width}px: debounced search and submit share one request`);
    assert.ok(searchQueries.every((query) => query.countryCode === "IN"),
      `${viewport.width}px: every geocoding request is restricted to India`);
    await page.locator("#weatherSuggestions [role=option]").first().click();
    await page.waitForFunction(() => document.querySelector("#weatherResult")?.hidden === false);
    assert.deepEqual(weatherQueries.at(-1), {
      latitude: "31.708",
      longitude: "76.932",
      language: "en",
      key: null,
    });
    assert.equal(await page.locator("#weatherForecast .weather-forecast-day").count(), 3);
    assert.match(await page.locator("#weatherDetails").innerText(), /Wind\s+6 km\/h NW/);
    assert.match(await page.locator("#weatherDetails").innerText(), /Rain chance\s+20%/);
    assert.match(await page.locator("#weatherDetails").innerText(), /Sunrise\s+07:01 AM/);
    assert.match(await page.locator("#weatherDetails").innerText(), /Sunset\s+05:22 PM/);
    assert.match(await page.locator("#weatherUpdated").innerText(), /Local time: 2026-12-16 17:30/);
    assert.match(await page.locator("#weatherCity").innerText(), /^Mandi, Himachal Pradesh$/);
    assert.match(await page.locator(".weather-source").innerText(), /WeatherAPI\.com/);
    assert.equal(await page.locator("#weatherIcon").isVisible(), true);
    assert.equal(upstreamForecastRequests, 0, `${viewport.width}px: provider credentials and forecast calls stay server-side`);
    pass(`${viewport.width}px: India search renders current weather, icon, all requested measurements and a three-day forecast`);

    await page.locator("#locationInput").fill("no-such-place");
    await page.waitForFunction(() => document.querySelector("#weatherStatus")?.textContent?.includes("No matching places"));
    pass(`${viewport.width}px: unmatched Indian search shows clear feedback`);

    const layout = await page.evaluate(() => {
      const viewportWidth = document.documentElement.clientWidth;
      const overflow = document.documentElement.scrollWidth - viewportWidth;
      const visibleButtons = [...document.querySelectorAll("button")].filter((button) => {
        const style = getComputedStyle(button);
        const rect = button.getBoundingClientRect();
        return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0;
      });
      const offscreen = visibleButtons.filter((button) => {
        const rect = button.getBoundingClientRect();
        return rect.left < -2 || rect.right > viewportWidth + 2;
      }).map((button) => button.id || button.className);
      const result = document.querySelector("#weatherResult");
      return {
        viewportWidth,
        overflow,
        offscreen,
        resultHeight: result.getBoundingClientRect().height,
        resultContentHeight: result.scrollHeight,
      };
    });
    assert.ok(layout.overflow <= 2, `${viewport.width}px: no horizontal overflow ${JSON.stringify(layout)}`);
    assert.deepEqual(layout.offscreen, [], `${viewport.width}px: no visible buttons are clipped horizontally`);
    assert.ok(layout.resultHeight > 0 && layout.resultContentHeight <= layout.resultHeight + 2,
      `${viewport.width}px: weather card content is not clipped ${JSON.stringify(layout)}`);
    if (mobile) {
      const touchTargets = await page.evaluate(() => [
        ".theme-toggle",
        ".menu-toggle",
        ".lang-toggle button",
        "#useMyLocationBtn",
        "#getWeatherBtn",
      ].flatMap((selector) => [...document.querySelectorAll(selector)].map((element) => {
        const rect = element.getBoundingClientRect();
        return { selector, width: rect.width, height: rect.height, visible: getComputedStyle(element).display !== "none" };
      })).filter((target) => target.visible));
      assert.ok(touchTargets.every((target) => target.width >= 36 && target.height >= 44),
        `${viewport.width}px: controls meet touch-target sizing ${JSON.stringify(touchTargets)}`);
    }
    pass(`${viewport.width}px: no overflow, clipped controls or weather text`);

    if (viewport.width === 390) {
      const setGpsScenario = (scenario) => page.evaluate((value) => { window.__weatherGpsScenario = value; }, scenario);
      reverseCountryCode = "IN";
      weatherBehavior = "success";
      requestOrder.length = 0;
      await setGpsScenario("success");
      await page.getByRole("button", { name: "Use My Location" }).click();
      await page.waitForFunction(() => document.querySelector("#weatherSourceLabel")?.textContent === "DEVICE LOCATION");
      assert.ok(requestOrder.indexOf("reverse") >= 0 && requestOrder.indexOf("reverse") < requestOrder.indexOf("weather"),
        "GPS country-code verification completes before requesting weather");
      assert.equal(weatherQueries.at(-1).latitude, "31.708");
      assert.match(await page.locator("#weatherLocationNote").innerText(), /Accuracy ±20 m/);
      const gpsOptions = await page.evaluate(() => window.__weatherGeoOptions);
      assert.equal(gpsOptions.enableHighAccuracy, true);
      assert.equal(gpsOptions.maximumAge, 0);
      pass("GPS permission granted: high-accuracy fix is verified as India before weather is requested");

      await page.getByRole("button", { name: "Use Approximate Location" }).click();
      await page.waitForFunction(() => document.querySelector("#weatherSourceLabel")?.textContent === "APPROXIMATE LOCATION");
      const approximateOptions = await page.evaluate(() => window.__weatherGeoOptions);
      assert.equal(approximateOptions.enableHighAccuracy, false);
      assert.equal(weatherQueries.at(-1).latitude, "31.708");
      pass("Approximate location action requests a lower-accuracy fix and still verifies India");

      await setGpsScenario("denied");
      const requestsBeforeDenied = weatherQueries.length;
      await page.getByRole("button", { name: "Use My Location" }).click();
      await page.waitForFunction(() => document.querySelector("#weatherError")?.hidden === false);
      assert.match(await page.locator("#weatherError").innerText(), /Location permission is blocked/);
      assert.equal(weatherQueries.length, requestsBeforeDenied);
      assert.equal(await page.locator("#retryWeatherLocationBtn").isVisible(), true);
      await setGpsScenario("success");
      await page.locator("#retryWeatherLocationBtn").click();
      await page.waitForFunction(() => document.querySelector("#weatherSourceLabel")?.textContent === "DEVICE LOCATION");
      pass("GPS permission denied: a clear error appears and the retry button runs a fresh request");

      for (const [scenario, message] of [
        ["unavailable", "Your device location is unavailable right now"],
        ["timeout", "did not return a location in time"],
      ]) {
        const requestsBeforeFailure = weatherQueries.length;
        await setGpsScenario(scenario);
        await page.getByRole("button", { name: "Use My Location" }).click();
        await page.waitForFunction(() => document.querySelector("#weatherError")?.hidden === false);
        assert.ok((await page.locator("#weatherError").innerText()).includes(message), `${scenario}: helpful location message`);
        assert.equal(weatherQueries.length, requestsBeforeFailure, `${scenario}: no forecast without a GPS fix`);
        assert.equal(await page.locator("#retryWeatherLocationBtn").isVisible(), true);
      }
      pass("GPS unavailable and timeout: both stop promptly, announce errors and expose retry");

      await setGpsScenario("precise-timeout-approx-success");
      requestOrder.length = 0;
      const locationAttemptsBeforeFallback = await page.evaluate(() => window.__weatherGeoOptionsHistory.length);
      await page.getByRole("button", { name: "Use My Location" }).click();
      await page.waitForFunction(() => document.querySelector("#weatherSourceLabel")?.textContent === "APPROXIMATE LOCATION");
      const fallbackOptions = await page.evaluate((start) => window.__weatherGeoOptionsHistory.slice(start), locationAttemptsBeforeFallback);
      assert.equal(fallbackOptions.length, 2, "a precise timeout makes one approximate device-location retry");
      assert.equal(fallbackOptions[0].enableHighAccuracy, true);
      assert.equal(fallbackOptions[1].enableHighAccuracy, false);
      assert.ok(requestOrder.indexOf("reverse") >= 0 && requestOrder.indexOf("reverse") < requestOrder.indexOf("weather"),
        "the fallback location is still verified before weather is requested");
      assert.equal(weatherQueries.at(-1).latitude, "31.708");
      pass("GPS timeout: the page retries with an honest approximate device fix and verifies India");

      reverseCountryCode = "US";
      const requestsBeforeOutside = weatherQueries.length;
      await setGpsScenario("outside");
      await page.getByRole("button", { name: "Use My Location" }).click();
      await page.waitForFunction(() => document.querySelector("#weatherError")?.textContent?.includes("only for locations in India"));
      assert.equal(weatherQueries.length, requestsBeforeOutside, "outside-India GPS must never request weather");
      assert.equal(await page.locator("#retryWeatherLocationBtn").isVisible(), false);
      reverseCountryCode = "IN";
      pass("GPS outside India: country-code check rejects it before any forecast request");

      weatherBehavior = "rate-limited";
      await page.locator("#locationInput").fill("Mandi");
      await page.waitForFunction(() => document.querySelectorAll("#weatherSuggestions [role=option]").length === 2);
      await page.locator("#weatherSuggestions [role=option]").first().click();
      await page.waitForFunction(() => document.querySelector("#weatherError")?.textContent?.includes("services are busy"));
      pass("Weather provider rate limit: the page shows an actionable retry message");

      weatherBehavior = "empty";
      await page.locator("#locationInput").fill("Mandi");
      await page.waitForFunction(() => document.querySelectorAll("#weatherSuggestions [role=option]").length === 2);
      await page.locator("#weatherSuggestions [role=option]").first().click();
      await page.waitForFunction(() => document.querySelector("#weatherError")?.textContent?.includes("Weather could not be loaded"));
      pass("Empty weather response: malformed data is rejected with a clear error");

      weatherBehavior = "network-error";
      await page.locator("#locationInput").fill("Mandi");
      await page.waitForFunction(() => document.querySelectorAll("#weatherSuggestions [role=option]").length === 2);
      await page.locator("#weatherSuggestions [role=option]").first().click();
      await page.waitForFunction(() => document.querySelector("#weatherError")?.textContent?.includes("Check your connection"));
      pass("Weather network failure: the page reports the error and invites the user to retry");

      weatherBehavior = "success";
      await page.locator("#locationInput").fill("Mandi");
      await page.waitForFunction(() => document.querySelectorAll("#weatherSuggestions [role=option]").length === 2);
      await page.locator("#weatherSuggestions [role=option]").first().click();
      await page.waitForFunction(() => document.querySelector("#weatherResult")?.hidden === false);
      await page.locator('[data-lang="hi"]').click();
      await page.waitForFunction(() => document.documentElement.lang === "hi");
      assert.match(await page.locator("#useMyLocationBtn").innerText(), /मेरी लोकेशन इस्तेमाल करें/);
      assert.match(await page.locator(".weather-source").innerText(), /WeatherAPI\.com/);
      await page.locator('[data-lang="en"]').click();
      await page.waitForFunction(() => document.documentElement.lang === "en");
      pass("Weather controls, labels and provider attribution switch between English and Hindi");
    }

    assert.deepEqual(pageErrors, [], `${viewport.width}px: no uncaught browser errors`);
    await context.close();
  }

  console.log(`\nWeather/navigation browser checks: ${passed} passed, 0 failed`);
} finally {
  await browser.close();
}
