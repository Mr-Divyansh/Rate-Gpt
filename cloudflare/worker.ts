import { handleMandiHistoryRequest, runMandiHistorySyncBatch, type HistoryDatabase } from "./mandi-history.js";
import { handleWeatherRequest, type WeatherEnv } from "./weather.js";

interface Env extends WeatherEnv {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  HISTORY_DB?: HistoryDatabase;
}

interface ScheduledControllerLike {
  scheduledTime: number;
  cron: string;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

const DEFAULT_API_ORIGIN = "https://rate-gpt.vercel.app";

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy":
<<<<<<< HEAD
    "default-src 'self' https://*.clarity.ms https://c.bing.com; base-uri 'self'; object-src 'none'; script-src 'self' https://pagead2.googlesyndication.com https://*.clarity.ms https://ep2.adtrafficquality.google; style-src 'self' https://fonts.googleapis.com; style-src-attr 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' blob: data: https://*.clarity.ms https://c.bing.com https://ep1.adtrafficquality.google; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com https://api.web3forms.com https://*.clarity.ms https://c.bing.com https://ep1.adtrafficquality.google https://pagead2.googlesyndication.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://googleads.g.doubleclick.net https://ep2.adtrafficquality.google https://www.google.com; form-action 'self' https://api.web3forms.com; frame-ancestors 'none'",
=======
  "default-src 'self' https://*.clarity.ms https://c.bing.com; base-uri 'self'; object-src 'none'; script-src 'self' https://pagead2.googlesyndication.com https://*.clarity.ms https://ep2.adtrafficquality.google; style-src 'self' https://fonts.googleapis.com; style-src-attr 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' blob: data: https://cdn.weatherapi.com https://*.clarity.ms https://c.bing.com https://ep1.adtrafficquality.google; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com https://api.web3forms.com https://*.clarity.ms https://c.bing.com https://ep1.adtrafficquality.google https://pagead2.googlesyndication.com; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://googleads.g.doubleclick.net https://ep2.adtrafficquality.google https://www.google.com; form-action 'self' https://api.web3forms.com; frame-ancestors 'none'",
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self)",
  "X-Frame-Options": "DENY",
};

function isApiRequest(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isLegacyRoute(pathname: string): boolean {
  return (
    pathname === "/app" ||
    pathname.startsWith("/app/") ||
    pathname === "/market-price" ||
    pathname.startsWith("/market-price/")
  );
}

function addSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);

  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (isLegacyRoute(url.pathname)) {
      return addSecurityHeaders(Response.redirect(
        new URL(`/mandi-prices.html${url.search}`, url.origin),
        301,
      ));
    }

    if (isApiRequest(url.pathname)) {
      if (url.pathname === "/api/weather") {
        return addSecurityHeaders(await handleWeatherRequest(request, env));
      }

      const historyResponse = await handleMandiHistoryRequest(request, env);
      if (historyResponse) return addSecurityHeaders(historyResponse);

      const apiOrigin = (env.RATE_GPT_API_ORIGIN || DEFAULT_API_ORIGIN)
        .trim()
        .replace(/\/+$/, "");

      const upstreamUrl = new URL(
        `${url.pathname}${url.search}`,
        `${apiOrigin}/`,
      );

      try {
        // Keep the browser's method, query string, headers, and request body.
        // The upstream Express API continues to run on the existing Vercel
        // deployment, so its private server-side environment variables stay there.
        return addSecurityHeaders(await fetch(new Request(upstreamUrl.toString(), request)));
      } catch {
        return addSecurityHeaders(Response.json(
          {
            success: false,
            error: {
              code: "UPSTREAM_UNAVAILABLE",
              message: "The Rate-GPT API is temporarily unavailable.",
            },
          },
          {
            status: 502,
            headers: {
              "Cache-Control": "no-store",
            },
          },
        ));
      }
    }

    const assetResponse = await env.ASSETS.fetch(request);
    return addSecurityHeaders(assetResponse);
  },

  scheduled(
    controller: ScheduledControllerLike,
    env: Env,
    ctx: ExecutionContextLike,
  ): void {
    ctx.waitUntil(
      runMandiHistorySyncBatch(env, new Date(controller.scheduledTime))
        .then((result) => {
          console.log(JSON.stringify({
            event: "mandi_history_sync_completed",
            cron: controller.cron,
            ...result,
          }));
        })
        .catch((error) => {
          console.error(JSON.stringify({
            event: "mandi_history_sync_failed",
            cron: controller.cron,
            error: error instanceof Error ? error.message : String(error),
          }));
          throw error;
        }),
    );
  },
};
