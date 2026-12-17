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
<<<<<<< HEAD
        scriptSrc: [
          "'self'",
          "https://pagead2.googlesyndication.com",
          "https://ep2.adtrafficquality.google",
          "https://www.clarity.ms",
          "https://*.clarity.ms",
        ],
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        styleSrcAttr: ["'unsafe-inline'"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: [
          "'self'",
          "blob:",
          "data:",
          "https://pagead2.googlesyndication.com",
          "https://www.google.com",
          "https://googleads.g.doubleclick.net",
          "https://www.gstatic.com",
          "https://*.clarity.ms",
          "https://www.clarity.ms",
          "https://c.bing.com",
          "https://ep1.adtrafficquality.google",
        ],
        connectSrc: process.env.NODE_ENV === "production"
          ? [
              "'self'",
              "https://api.open-meteo.com",
              "https://geocoding-api.open-meteo.com",
              "https://api.web3forms.com",
              "https://ep1.adtrafficquality.google",
              "https://pagead2.googlesyndication.com",
              "https://www.google.com",
              "https://*.clarity.ms",
              "https://www.clarity.ms",
            ]
          : [
              "'self'",
              "https://api.open-meteo.com",
              "https://geocoding-api.open-meteo.com",
              "https://api.web3forms.com",
              "https://ep1.adtrafficquality.google",
              "https://pagead2.googlesyndication.com",
              "https://www.google.com",
              "https://*.clarity.ms",
              "https://www.clarity.ms",
              "ws://localhost:*",
              "ws://127.0.0.1:*",
            ],
        formAction: ["'self'", "https://api.web3forms.com"],
        frameSrc: [
          "'self'",
          "https://www.youtube-nocookie.com",
          "https://www.youtube.com",
          "https://googleads.g.doubleclick.net",
          "https://ep2.adtrafficquality.google",
          "https://www.google.com",
          "https://pagead2.googlesyndication.com",
        ],
        workerSrc: ["'self'", "blob:"],
=======
        scriptSrc: ["'self'", "https://pagead2.googlesyndication.com", "https://*.clarity.ms", "https://ep2.adtrafficquality.google"],
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        styleSrcAttr: ["'unsafe-inline'"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "blob:", "data:", "https://cdn.weatherapi.com", "https://*.clarity.ms", "https://c.bing.com", "https://ep1.adtrafficquality.google"],
        connectSrc: process.env.NODE_ENV === "production"
          ? ["'self'", "https://api.open-meteo.com", "https://geocoding-api.open-meteo.com", "https://api.web3forms.com", "https://*.clarity.ms", "https://c.bing.com", "https://ep1.adtrafficquality.google", "https://pagead2.googlesyndication.com"]
          : ["'self'", "https://api.open-meteo.com", "https://geocoding-api.open-meteo.com", "https://api.web3forms.com", "https://*.clarity.ms", "https://c.bing.com", "https://ep1.adtrafficquality.google", "https://pagead2.googlesyndication.com", "ws://localhost:*", "ws://127.0.0.1:*"],
        formAction: ["'self'", "https://api.web3forms.com"],
        frameSrc: ["'self'", "https://www.youtube-nocookie.com", "https://www.youtube.com", "https://googleads.g.doubleclick.net", "https://ep2.adtrafficquality.google", "https://www.google.com"],
>>>>>>> c2def3aa3eb7c0602f46aab58a7f0e5544091681
        frameAncestors: ["'none'"],
      },
    },
    frameguard: { action: "deny" },
    hsts: { maxAge: 63_072_000, includeSubDomains: true, preload: true },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }));
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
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
  app.use(express.static(distPath));
  // Keep old market entry points pointed at the retained mandi price page.
  app.get("/app", (req, res) => {
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    res.redirect(301, "/mandi-prices.html" + qs);
  });
  app.get("/app/*splat", (req, res) => {
    res.redirect(301, "/mandi-prices.html");
  });
  app.get("/market-price", (req, res) => {
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    res.redirect(301, "/mandi-prices.html" + qs);
  });
  app.get("/market-price/*splat", (req, res) => {
    res.redirect(301, "/mandi-prices.html");
  });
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
