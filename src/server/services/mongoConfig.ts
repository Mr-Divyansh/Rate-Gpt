/**
 * Rate-GPT — MongoDB Production Configuration & Structured Logging
 *
 * Centralizes environment variable validation, safe pool/timeout bounds,
 * error classification, and secret-free structured JSON logging.
 *
 * Security invariants:
 * - Never prints, returns, or embeds MONGODB_URI or credentials in logs or errors.
 * - Never throws during module import; callers decide whether to run live-only.
 */

export interface MongoConfig {
  configured: boolean;
  uriValid: boolean;
  uri: string | null;
  databaseName: string | null;
  historyCollection: string;
  syncCollection: string;
  lockCollection: string;
  maxPoolSize: number;
  minPoolSize: number;
  serverSelectionTimeoutMS: number;
  connectTimeoutMS: number;
  socketTimeoutMS: number;
  retryCooldownMs: number;
  retentionDays: number;
  syncBatchPages: number;
  syncPageSize: number;
  syncBudgetMs: number;
  lockDurationMs: number;
  warnings: string[];
}

export interface MongoLogEvent {
  service: "mongodb" | "mandi-sync" | "api";
  operation: string;
  status: "ok" | "degraded" | "skipped" | "busy" | "error";
  jobName?: string;
  durationMs?: number;
  errorCode?: string;
  database?: string | null;
  counts?: Record<string, number | null>;
  meta?: Record<string, string | number | boolean | null>;
}

const DEFAULT_HISTORY_COLLECTION = "mandi_price_history";
const DEFAULT_SYNC_COLLECTION = "mandi_sync_runs";
const DEFAULT_LOCK_COLLECTION = "mandi_sync_locks";

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number.parseInt(raw?.trim() ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

/**
 * Validates that a string is a syntactically valid MongoDB connection URI
 * without returning or echoing the raw URI on failure.
 */
export function isValidMongoUri(uri: string | undefined | null): boolean {
  const trimmed = uri?.trim();
  if (!trimmed) return false;
  return /^mongodb(\+srv)?:\/\/[^/\s]+/i.test(trimmed);
}

/**
 * Removes any embedded URI credentials or query secrets from log strings.
 */
export function redactSecrets(input: string): string {
  return input
    .replace(/mongodb(\+srv)?:\/\/[^\s"'`]+/gi, "[REDACTED_MONGODB_URI]")
    .replace(/(api[-_]?key|token|secret|password)=([^&\s"'`]+)/gi, "$1=[REDACTED]");
}

/**
 * Reads and bounds MongoDB configuration from process environment variables.
 * Never mutates process.env and never includes the raw URI in warnings.
 */
export function loadMongoConfig(env: NodeJS.ProcessEnv = process.env): MongoConfig {
  const rawUri = env.MONGODB_URI?.trim() || "";
  const configured = rawUri.length > 0;
  const uriValid = configured && isValidMongoUri(rawUri);
  const warnings: string[] = [];

  if (configured && !uriValid) {
    warnings.push("MONGODB_URI is set but does not start with mongodb:// or mongodb+srv://.");
  }

  const databaseName = env.MONGODB_DATABASE?.trim() || null;
  if (configured && uriValid && !databaseName) {
    warnings.push(
      "MONGODB_DATABASE is unset; falling back to the default database encoded in MONGODB_URI.",
    );
  }

  const maxPoolSize = parseBoundedInt(env.MONGODB_MAX_POOL_SIZE, 5, 1, 50);
  const minPoolSize = Math.min(parseBoundedInt(env.MONGODB_MIN_POOL_SIZE, 0, 0, 10), maxPoolSize);

  return {
    configured,
    uriValid,
    uri: uriValid ? rawUri : null,
    databaseName,
    historyCollection: env.MONGODB_HISTORY_COLLECTION?.trim() || DEFAULT_HISTORY_COLLECTION,
    syncCollection: env.MONGODB_SYNC_COLLECTION?.trim() || DEFAULT_SYNC_COLLECTION,
    lockCollection: env.MONGODB_LOCK_COLLECTION?.trim() || DEFAULT_LOCK_COLLECTION,
    maxPoolSize,
    minPoolSize,
    serverSelectionTimeoutMS: parseBoundedInt(env.MONGODB_SERVER_SELECTION_TIMEOUT_MS, 5_000, 1_000, 30_000),
    connectTimeoutMS: parseBoundedInt(env.MONGODB_CONNECT_TIMEOUT_MS, 5_000, 1_000, 30_000),
    socketTimeoutMS: parseBoundedInt(env.MONGODB_SOCKET_TIMEOUT_MS, 15_000, 3_000, 60_000),
    retryCooldownMs: parseBoundedInt(env.MONGODB_RETRY_COOLDOWN_MS, 60_000, 5_000, 300_000),
    retentionDays: parseBoundedInt(env.MONGODB_HISTORY_RETENTION_DAYS, 15, 1, 365),
    syncBatchPages: parseBoundedInt(env.MONGODB_SYNC_BATCH_PAGES, 10, 1, 50),
    syncPageSize: parseBoundedInt(env.MONGODB_SYNC_PAGE_SIZE, 100, 10, 100),
    syncBudgetMs: parseBoundedInt(env.MONGODB_SYNC_BUDGET_MS, 45_000, 5_000, 120_000),
    lockDurationMs: parseBoundedInt(env.MONGODB_LOCK_DURATION_MS, 4 * 60 * 1000, 30_000, 15 * 60 * 1000),
    warnings,
  };
}

/**
 * Classifies MongoDB driver errors into safe, non-sensitive reason codes.
 */
export function classifyMongoFailure(error: unknown): string {
  const err = error as {
    name?: string;
    code?: string | number;
    message?: string;
    reason?: { servers?: Map<string, { error?: { message?: string } }> };
  } | null;
  const msg = String(err?.message ?? "");
  if (/invalid scheme|MONGODB_URI/i.test(msg)) return "invalid-uri";
  if (/ssl alert|tlsv1 alert|ERR_SSL|HANDSHAKE_FAILURE/i.test(msg)) {
    return "atlas-ip-allowlist-or-tls";
  }
  const servers = err?.reason?.servers;
  if (servers && typeof servers.values === "function") {
    for (const s of servers.values()) {
      const serverMsg = String(s?.error?.message ?? "");
      if (/ssl alert|tlsv1 alert|ERR_SSL|HANDSHAKE_FAILURE/i.test(serverMsg)) {
        return "atlas-ip-allowlist-or-tls";
      }
    }
  }
  if (/ENOTFOUND|EAI_AGAIN|querySrv/i.test(msg)) return "dns-lookup-failed";
  if (/auth|SCRAM|bad auth/i.test(msg) || err?.code === 18 || err?.code === 8000) {
    return "authentication-failed";
  }
  if (err?.code === 11000) return "duplicate-key";
  if (err?.name === "MongoServerSelectionError" || /timed out|ETIMEDOUT/i.test(msg)) {
    return "server-selection-timeout";
  }
  return "connection-failed";
}

/**
 * Emits a structured, secret-free JSON log line.
 */
export function logMongoEvent(event: MongoLogEvent): string {
  const payload = {
    timestamp: new Date().toISOString(),
    env: process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
    service: event.service,
    ...(event.jobName ? { jobName: event.jobName } : {}),
    operation: event.operation,
    ...(event.database !== undefined ? { database: event.database } : {}),
    ...(event.durationMs !== undefined ? { durationMs: Math.round(event.durationMs) } : {}),
    status: event.status,
    ...(event.errorCode ? { errorCode: redactSecrets(event.errorCode) } : {}),
    ...(event.counts ? { counts: event.counts } : {}),
    ...(event.meta
      ? {
          meta: Object.fromEntries(
            Object.entries(event.meta).map(([k, v]) => [
              k,
              typeof v === "string" ? redactSecrets(v) : v,
            ]),
          ),
        }
      : {}),
  };
  const line = JSON.stringify(payload);
  console.info(line);
  return line;
}

/**
 * Validates startup configuration and emits non-fatal structured warnings.
 */
export function validateMongoStartupConfig(env: NodeJS.ProcessEnv = process.env): MongoConfig {
  const config = loadMongoConfig(env);
  for (const warning of config.warnings) {
    logMongoEvent({
      service: "mongodb",
      operation: "config-validation",
      status: "degraded",
      meta: { warning },
    });
  }
  return config;
}
