const CACHE_NAME = "rate-gpt-shell-v5";
const REQUIRED_PRECACHE_URLS = [
  "/offline.html"
];
const OPTIONAL_PRECACHE_URLS = [
  "/offline.css",
  "/manifest.webmanifest",
  "/theme-init.js",
  "/Images/Logo.webp"
];
const OFFLINE_URL = REQUIRED_PRECACHE_URLS[0];

async function cacheSuccessfulResponse(request, response) {
  if (!response.ok) return;

  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
  } catch (error) {
    console.warn("Service worker could not cache " + request.url, error);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      await cache.addAll(REQUIRED_PRECACHE_URLS);
    } catch (error) {
      try {
        await caches.delete(CACHE_NAME);
      } catch (cleanupError) {
        console.error("Service worker could not remove its incomplete cache", cleanupError);
      }
      throw error;
    }

    await Promise.all(OPTIONAL_PRECACHE_URLS.map(async (url) => {
      try {
        await cache.add(url);
      } catch (error) {
        console.warn("Optional service worker precache failed for " + url, error);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith("rate-gpt-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Never cache live prices, weather, contact, or any API response.
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          await cacheSuccessfulResponse(request, response);
          return response;
        })
        .catch(async (error) => {
          const fallback = (await caches.match(request)) || (await caches.match(OFFLINE_URL));
          if (fallback) return fallback;
          throw error;
        })
    );
    return;
  }

  if (/\.(?:css|js|mjs|webp|png|jpg|jpeg|svg|woff2?|webmanifest)$/i.test(url.pathname)) {
    const cachedResponse = caches.match(request);
    const networkResponse = fetch(request).then(async (response) => {
      await cacheSuccessfulResponse(request, response);
      return response;
    });
    event.waitUntil(networkResponse.then(() => undefined).catch((error) => {
      console.warn("Service worker could not refresh " + request.url, error);
    }));
    event.respondWith(cachedResponse.then((cached) => cached || networkResponse));
  }
});
