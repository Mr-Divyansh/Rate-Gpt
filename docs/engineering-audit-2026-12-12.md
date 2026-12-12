# Rate-GPT Engineering Audit — 12 December 2026

**Repository:** https://github.com/Mr-Divyansh/Rate-Gpt  
**Base branch:** `main`  
**Audited commit:** `17bfeb8ed488a5e390e3b9516acb2b610d0ba2b8`  
**Audit branch:** `audit/production-readiness-2026-12-12`  
**Scope:** Read-only source/configuration review. No production data, credentials, private dashboards, or user data were accessed.

## Executive summary

Rate-GPT already has a substantial foundation: a TypeScript/Express API, Zod validation, bounded request bodies, Helmet, request IDs, server-side OGD credentials, MongoDB snapshot infrastructure, a scheduled resumable sync workflow, an OpenAPI contract, and a broad automated test suite.

This audit intentionally makes no application-code changes. The first pass found one clear performance/reliability risk, two documentation/security-policy consistency defects, and a browser-test coverage gap. These findings should be handled in isolated follow-up branches with regression tests.

This is a source review, not a penetration test, legal opinion, live production certification, or proof of complete mandi coverage.

## Findings

### F-01 — GitHub contribution endpoint can fan out into dozens of unauthenticated API calls

**Severity:** Medium — availability, latency, and upstream quota risk  
**Location:** `src/server/routes/api.ts`, `githubGetPages`, `GET /github/contributions`

The route requests contributor statistics plus three paginated collections (all pull requests, issue comments, and pull-request review comments). Each collection can fetch up to 20 pages of 100 records, sequentially, with a 10-second timeout per request. A cold cache can therefore trigger up to 61 GitHub API requests (1 statistics request + 20 pages × 3 collections). The cache is process-local and only populated after a successful fetch; edge caching helps repeat traffic but does not eliminate cold-instance fan-out.

**Impact:** Slow About-page requests, increased exposure to GitHub's unauthenticated rate limits, and potential function timeouts under cold starts or large repository history. The hard 20-page ceiling can also silently truncate all-time counts when a collection exceeds 2,000 records.

**Recommendation:** Replace full-history scans with a bounded and explicit data strategy: use authenticated server-side GitHub credentials only if available and securely configured, prefer smaller purpose-built queries or a scheduled snapshot, set an overall route deadline and page/request budget, and return freshness/completeness metadata. Never expose a GitHub token in browser code. Add tests for quota errors, 202 contributor-stat responses, timeout, pagination ceiling, and partial results.

### F-02 — Published CSP policy contradicts the documented style-attribute restriction

**Severity:** Low — security-policy accuracy and defense-in-depth  
**Locations:** `vercel.json`, `server.ts`, `docs/security.md`, `SECURITY_AUDIT.md`

The current Vercel CSP and Express Helmet configuration both include `style-src-attr 'unsafe-inline'`. However, `docs/security.md` says inline style attributes are blocked with `style-src-attr 'none'`, and the prior security audit records a removal of inline style attributes as an applied hardening change.

**Impact:** Operators and reviewers may believe a stricter CSP is active when the checked-in configuration permits inline style attributes. The source policy and security documentation are not aligned.

**Recommendation:** Inventory all inline style-attribute usage and dynamic styling, decide whether the application can safely enforce `style-src-attr 'none'`, and test every page and dynamic visualization under the stricter policy before changing production headers. If inline style attributes are still required, document the actual policy accurately rather than claiming they are blocked. Keep Vercel and Express policy behavior aligned where both apply.

### F-03 — Historical-trend documentation conflicts with the implemented MongoDB history route

**Severity:** Low to Medium — product/API contract clarity  
**Locations:** `docs/architecture.md`, `FINAL_VERDICT.md`, `src/server/routes/api.ts`, `src/server/services/mandiHistoryService.ts`

The current API implements `GET /prices/trend` by querying MongoDB snapshots and returns HTTP 503 with `HISTORY_UNAVAILABLE` when storage is unavailable. The sync service creates 15-day snapshot records, and the scheduled workflow invokes the protected resumable sync endpoint. However, `docs/architecture.md` still says the trend route returns HTTP 410 because no multi-day history is retained, and `FINAL_VERDICT.md` describes historical trend storage as disabled/HTTP 410.

**Impact:** Developers, users, and release reviewers can receive contradictory descriptions of a core feature. It is also unclear which document reflects the current production configuration and operational state.

**Recommendation:** Treat the route implementation and verified deployment status as the source of truth. Update stale documentation only after checking the deployed `/api/v1/sync-status` and `/api/v1/prices/trend` responses. Clearly distinguish: (1) historical snapshots collected after sync activation, (2) the 15-day retention window, (3) storage configured versus reachable, and (4) upstream historical-date queries that remain unsupported.

### F-04 — Deterministic CI browser coverage is not centered on the core mandi workflow

**Severity:** Medium — regression-detection gap  
**Locations:** `.github/workflows/ci.yml`, `scripts/weather-browser-smoke.mjs`, `scripts/homepage-visual-smoke.mjs`, `scripts/production-browser-smoke.mjs`

The pull-request CI workflow runs deterministic local browser checks for Weather and homepage visual behavior. The production browser smoke script is used against a Vercel preview only when a public preview can be discovered and accessed. The repository has API integration, contract, responsive-layout, and service tests, but the always-on local browser gate does not directly exercise the main Mandi Prices user journey.

**Impact:** Regressions in location selectors, commodity filtering, price result rendering, pagination, sorting, CSV export, and history-unavailable states may not be caught by a deterministic local browser test on every pull request.

**Recommendation:** Add a local Playwright Mandi Prices suite using deterministic mocked API responses. Cover the critical farmer journey at mobile and desktop widths, including loading, empty, error, partial-price, filter-change, pagination, and source/date/unit disclosure states. Keep production smoke checks as a separate deployment verification layer.

## Positive controls observed

- OGD API credentials are read server-side; the public frontend does not intentionally receive the private data.gov.in key.
- Public API query inputs are bounded and validated with Zod.
- JSON and URL-encoded request bodies have a 32 KB limit.
- API errors use bounded messages and do not intentionally return stack traces or upstream response bodies.
- Live price records are not presented as arbitrary historical-date results; unsupported date queries are rejected.
- Missing prices and missing source units are not fabricated.
- The history worker uses resumable offsets, bounded batches, unique snapshot keys, TTL retention, and a lock document.
- CI includes dependency auditing, service/API tests, metadata checks, responsive checks, TypeScript checking, and a production build.
- The project documents CAPTCHA-gated upstream reports as unavailable rather than attempting to bypass them.

## Verification status and limitations

| Area | Status in this audit |
|---|---|
| Default-branch source/configuration review | Reviewed |
| API route and history service review | Reviewed |
| CI and scheduled workflow review | Reviewed |
| Live production HTTP/header checks | Not performed |
| Full local test suite / npm audit | Not executed in this review environment |
| Authenticated provider configuration | Not inspected |
| MongoDB live connectivity and snapshot freshness | Not independently verified |
| Physical-device accessibility and browser testing | Not performed |
| Penetration test / load test | Not performed |

Do not interpret source-level checks or a green CI run as a guarantee that the application is vulnerability-free or that all registered mandis publish current prices.

## Recommended execution order

1. **F-01:** Bound and optimize the GitHub contribution endpoint; add request-budget and partial-data tests.
2. **F-02:** Reconcile CSP behavior with actual inline styling and enforce the strictest compatible policy with browser regression coverage.
3. **F-03:** Reconcile trend/history documentation against verified production status.
4. **F-04:** Add deterministic Mandi Prices browser coverage to every pull request.
5. Re-run the complete CI suite and production release verification against the exact deployed commit before merging application changes.

## Change policy

This audit branch contains documentation only. No application behavior, environment configuration, deployment setting, database schema, or production data has been changed. Follow-up implementation work should use separate feature branches and pull requests, preserve existing behavior, and require passing checks before merge.
