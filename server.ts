/**
 * Rate GPT — Production Server / API App
 *
 * Production-safe Express app. This module NEVER imports Vite or Rolldown.
 */
import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import compression from "compression";
import crypto from "crypto";
import apiRouter from "./src/server/routes/api.ts";
import { handleWeatherRequest } from "./cloudflare/weather.ts";
import { validateMongoStartupConfig } from "./src/server/services/mongoConfig.ts";

// Vercel injects project environment variables before the function starts.
// Loading a local .env file in production is unnecessary and dotenv v18
// writes a startup banner to stderr, which pollutes Vercel runtime error logs.
if (!process.env.VERCEL) dotenv.config();

// Basic environment validation (non-fatal warnings)
if (!process.env.DATA_GOV_API_KEY) {
  console.warn(
    "[Config] DATA_GOV_API_KEY is not set. Live government price requests will be unavailable.",
  );
}
validateMongoStartupConfig();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

export function createApiApp() {
  const app = express();

  // Vercel runs behind a single reverse proxy. Trust only that one hop so
  // rate limiting uses the real client IP from X-Forwarded-For without
  // allowing arbitrary client-supplied forwarded headers to spoof it.
  app.set("trust proxy", 1);

  // Compression for API responses
  app.use(compression());

  // Request ID + structured logging context
  app.use((req, res, next) => {
    // Never reflect a caller-supplied request ID: generate a trusted,
    // bounded identifier for logs and support diagnostics.
    const requestId = crypto.randomUUID();
    (req as any).requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    next();
  });

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'", "https://*.clarity.ms", "https://c.bing.com"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'", "https://pagead2.googlesyndication.com", "https://*.clarity.ms", "https://ep2.adtrafficquality.google"],
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        styleSrcAttr: ["'unsafe-inline'"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "blob:", "data:", "https://cdn.weatherapi.com", "https://*.clarity.ms", "https://c.bing.com", "https://ep1.adtrafficquality.google", "https://pagead2.googlesyndication.com"],
        connectSrc: process.env.NODE_ENV === "production"
          ? ["'self'", "https://api.open-meteo.com", "https://geocoding-api.open-meteo.com", "https://api.web3forms.com", "https://*.clarity.ms", "https://c.bing.com", "https://ep1.adtrafficquality.google", "https://pagead2.googlesyndication.com"]
          : ["'self'", "https://api.open-meteo.com", "https://geocoding-api.open-meteo.com", "https://api.web3forms.com", "https://*.clarity.ms", "https://c.bing.com", "https://ep1.adtrafficquality.google", "https://pagead2.googlesyndication.com", "ws://localhost:*", "ws://127.0.0.1:*"],
        formAction: ["'self'", "https://api.web3forms.com"],
        frameSrc: ["'self'", "https://www.youtube-nocookie.com", "https://www.youtube.com", "https://googleads.g.doubleclick.net", "https://ep2.adtrafficquality.google", "https://www.google.com"],
        frameAncestors: ["'self'", "https://*.google.com", "https://*.googleusercontent.com", "https://*.run.app"],
      },
    },
    frameguard: false,
    hsts: { maxAge: 63_072_000, includeSubDomains: true, preload: true },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }));
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
    next();
  });

  // API endpoints never need to be embedded in any frame. Always enforce DENY
  // and frame-ancestors 'none' on /api responses without blocking HTML previews.
  app.use("/api", (_req, res, next) => {
    res.setHeader("X-Frame-Options", "DENY");
    const csp = res.getHeader("Content-Security-Policy");
    if (typeof csp === "string" && csp.includes("frame-ancestors")) {
      res.setHeader(
        "Content-Security-Policy",
        csp.replace(/frame-ancestors[^;]+/, "frame-ancestors 'none'"),
      );
    }
    next();
  });

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests, please try again later.",
      },
    },
  });
  app.use("/api", apiLimiter);

  const liveDataLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many live market-data requests. Please try again later.",
      },
    },
  });
  app.use("/api/v1/prices", liveDataLimiter);
  app.use("/api/v1/meta/filters", liveDataLimiter);
  app.use("/api/v1/commodities/search", liveDataLimiter);
  // Place-name lookups call a free public geocoder, so keep them tightly bounded per client.
  const geoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: "RATE_LIMITED", message: "Too many location lookups. Please try again later." } },
  });
  app.use("/api/v1/geo", geoLimiter);
  const contactLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: "RATE_LIMITED", message: "Too many contact attempts. Please try again later." } },
  });
  app.use("/api/v1/contact", contactLimiter);

  // Contact messages are capped at 5 KB; keep the transport limit modest
  // to reject oversized payloads before they reach route handlers.
  app.use(express.json({ limit: "32kb" }));
  app.use(express.urlencoded({ extended: true, limit: "32kb", parameterLimit: 100 }));

  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - start;
      if (req.path.startsWith("/api")) {
        console.log(
          `[HTTP] ${req.method} ${req.path} ${res.statusCode} (${duration}ms)`,
        );
      }
    });
    next();
  });

  // Default API responses to no-store. Individual public read-only routes may
  // explicitly override this with short Vercel edge-cache headers; user/contact
  // and other non-cacheable endpoints remain no-store.
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  app.get("/api/weather", async (req, res, next) => {
    try {
      const localPort = req.socket.localPort || PORT;
      const origin = `http://127.0.0.1:${localPort}`;
      const request = new Request(new URL(req.originalUrl, origin).toString(), {
        method: req.method,
        headers: { accept: req.header("accept") || "application/json" },
      });
      const response = await handleWeatherRequest(request, {
        WEATHERAPI_KEY: process.env.WEATHERAPI_KEY?.trim() || process.env.weatherapi?.trim(),
        RATE_GPT_API_ORIGIN: origin,
      });
      const contentType = response.headers.get("content-type");
      const cacheControl = response.headers.get("cache-control");
      if (contentType) res.setHeader("Content-Type", contentType);
      if (cacheControl) res.setHeader("Cache-Control", cacheControl);
      res.status(response.status).send(await response.text());
    } catch (err) {
      next(err);
    }
  });

  app.use("/api/v1", apiRouter);

  app.use(
    (
      err: any,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      const requestId = (req as any).requestId;
      console.error("[Server Error]", {
        requestId,
        name: err?.name,
        code: err?.code,
      });
      const status =
        Number.isInteger(err?.status) && err.status >= 400 && err.status < 500
          ? err.status
          : 500;
      const isPayloadTooLarge = status === 413;
      const isBadRequest = status === 400;
      res.status(status).json({
        success: false,
        error: {
          code: isPayloadTooLarge
            ? "PAYLOAD_TOO_LARGE"
            : isBadRequest
              ? "BAD_REQUEST"
              : "INTERNAL_SERVER_ERROR",
          message: isPayloadTooLarge
            ? "Request body is too large"
            : isBadRequest
              ? "Invalid request body"
              : "An unexpected internal server error occurred",
        },
        requestId,
      });
    },
  );

  return app;
}

export const createServer = createApiApp;

// Only boot the standalone static-file server + listener when this file is the
// actual process entry point (e.g. `tsx server.ts` / `npm start`), not merely
// imported for its createApiApp factory. Without this check, anything that
// imports createApiApp from this module (server.dev.ts for `npm run dev`,
// src/server/tests/api.integration.ts) also triggers this block as a side
// effect of the import, which previously bound a second, stale server to
// PORT before the real caller could start its own — e.g. `npm run dev` would
// silently lose port 3000 to this block (serving an outdated dist/ build with
// no HMR) and fall back to 3001+ for the actual dev server.
const isMainModule =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]!) === __filename;

if (isMainModule && !process.env.VERCEL) {
  const app = createApiApp();
  const distPath = path.resolve(__dirname, "dist");
  // Keep old market entry points pointed at the retained extensionless mandi price page.
  app.get("/app", (req, res) => {
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    res.redirect(301, "/mandi-prices" + qs);
  });
  app.get("/app/*splat", (_req, res) => {
    res.redirect(301, "/mandi-prices");
  });
  app.get("/market-price", (req, res) => {
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    res.redirect(301, "/mandi-prices" + qs);
  });
  app.get("/market-price/*splat", (_req, res) => {
    res.redirect(301, "/mandi-prices");
  });
  app.get("/index.html", (req, res) => {
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    res.redirect(301, "/" + qs);
  });
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    const match = req.path.match(/^\/([a-z0-9-]+)\.html$/i);
    if (match) {
      const slug = match[1].toLowerCase();
      if (slug !== "404" && slug !== "offline" && !slug.startsWith("google")) {
        const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
        res.redirect(301, `/${match[1]}${qs}`);
        return;
      }
    }
    next();
  });
  app.use(express.static(distPath, { extensions: ["html"] }));
  app.use((req, res, next) => {
    const extension = path.extname(req.path).toLowerCase();
    if (
      (req.method !== "GET" && req.method !== "HEAD") ||
      req.path === "/api" ||
      req.path.startsWith("/api/") ||
      (extension && extension !== ".html") ||
      !req.accepts("html")
    ) {
      next();
      return;
    }
    res.status(404).sendFile(path.join(distPath, "404.html"), (error) => {
      if (error) next(error);
    });
  });
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`=========================================`);
    console.log(`🌾 Rate GPT Server running on http://localhost:${PORT}`);
    console.log(
      `📡 API Endpoints available at http://localhost:${PORT}/api/v1`,
    );
    console.log(`=========================================`);
  });
}
