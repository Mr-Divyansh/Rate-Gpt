# All-India Mandi Data Aggregation — Execution Plan

## Objective

Build a reliable, automated, source-aware mandi-price data pipeline for Rate-GPT. The public user flow should remain simple: open the site, choose a location/commodity, and see the latest *available* observations with source and arrival-date context. The platform must never invent a quote, relabel stale data as today's price, or treat mirrors of the same upstream feed as independent confirmations.

## Repository baseline (13 December 2026)

- Default branch: `main`.
- Public production architecture: Cloudflare Worker + static assets, with the Worker proxying ordinary API requests to the existing Vercel Express API.
- Live price source currently implemented: Government of India OGD / AGMARKNET resource `9ef84268-d588-465a-a308-a864a43d0070`.
- AGMARKNET 2.0 `/daily-price-arrival/filters` is used for the administrative state/district/market/commodity directory; it is not currently a second price feed.
- Cloudflare D1 binding `HISTORY_DB` stores 15-day snapshots. The Worker Cron is configured every 10 minutes and processes bounded resumable batches.
- The Vercel-origin code still contains a legacy MongoDB history implementation. The public Cloudflare domain intercepts history/status routes and uses D1; docs must distinguish the public path from legacy origin/local behaviour.
- The current price feed does not expose a reliable arrival-date query filter or per-record unit in every response. Missing units must remain unknown.
- The AGMARKNET 2.0 price-report endpoints have returned `TOKEN_OR_CAPTCHA_REQUIRED` in existing live CI checks. Do not bypass CAPTCHA or automate protected endpoints.
- Candidate source: e-NAM exposes public trading/live-price pages, but an unattended documented API and reuse terms have not yet been verified. Treat it as a discovery candidate, not an integrated source.
- The OGD “Variety-wise Daily Market Prices Data of Commodity” resource is related to the current mandi resource; establish data lineage before counting it as an independent feed.

## Additional source verification findings (12 December 2026)

- CEDA's published API documentation says it currently serves only AGMARKNET data. This is a potential alternate transport, not an independent price source.
- DES Agricultural Prices describes a separate weekly wholesale quotation programme, including market visits and modal-price methodology. The current unattended feed, reuse terms, market coverage and record-level independence still need verification.
- Consumer Affairs PMD reports 22 essential commodities across 555 centres, but its web system exposes login/CAPTCHA and its aggregate averages are not mandi-level observations.
- NHB publishes daily horticulture price-arrival bulletins for selected centres. No documented unattended API was verified; written permission is required before commercial reuse.
- HPSAMB's “Daily Rate” link resolves to AGMARKNET, so it is not a second source.
- MSAMB publishes daily APMC prices entered by market committees, but its current usage terms limit use to personal informational viewing and prohibit redistribution without express permission. Keep it discovery-only pending a written commercial licence, documented machine access and record-level lineage checks.
- Result: **no second source currently passes all access, permission, coverage, freshness and lineage gates**. Do not enable fallback aggregation until one does.

## Production verification (13 December 2026)

The following read-only checks were completed against the current production release and its Cloudflare D1 history database:

- The production release serves commit `bcd6d19558c4b93572bd291b63f9d9bcdcde2031` (PR #239 merge). The scheduled production smoke workflow passed: 47 API/production checks and 31 browser checks, with zero warnings or failures in the API smoke run and zero browser failures.
- The main-branch CI workflow passed its test, typecheck and production build job; the MongoDB history compatibility workflow also passed. The API integration suite reported 162 passed and 0 failed.
- D1 migration `0002_source_aware_observations.sql` is applied. The latest source sync row is `complete` for `ogd-agmarknet-current-daily`, with no recorded sync error.
- The latest stored D1 snapshot is dated `2026-12-12`: 8,619 unique source-observation rows, 25 of 36 expected State/UT labels with observations, 414 state/district combinations, 1,099 state/district/market combinations and 208 commodities. All 8,619 observations have an unknown source unit; no negative price values or missing modal prices were found.
- Only one distinct snapshot date is currently stored. The 15-day retention setting is a rolling retention window, not evidence that 15 days of history have already accumulated.
- The latest Himachal snapshot contains only PMY Bilaspur and PMY Kangni Mandi. The Baijnath + Brinjal query returns no observations; the correct product behaviour is an honest empty state, not a substitute price.
- PR #240 remains open and unmerged. Its diagnostic adapter is disabled by default and has not been proven against a dedicated live variety-wise API. Its current head has passing GitHub CI and MongoDB checks, but the matching Vercel deployment was rate-limited, so it is not production-verified.
- PR #242 merged as `5690bb5f3d3ac4f1813dea1a0b761b8f0f81e220`. It adds process-local in-flight coalescing for identical OGD price requests; different query URLs remain separate, and pending entries are removed on success/failure. CI passed, including the three new request-coalescing assertions, typecheck and production build.
- No Vercel deployment exists for PR #242's exact merge SHA. The Vercel integration rejected the deployment because the Hobby daily limit of more than 100 deployments had been reached. Production still serves the previously verified PR #239 release commit until a deployment of the new main SHA is confirmed.

These are point-in-time checks, not a promise of permanent availability. The current source does not publish all markets, all State/UTs or complete unit metadata.

## Ordered tasks

### Task 0 — Repository and production architecture audit
- [x] Confirm repository access, default branch, current commit, existing Worker/D1 configuration, live OGD adapter, AGMARKNET directory adapter, and existing test commands.
- [x] Identify documentation that still describes MongoDB/GitHub Actions as the public production history system.
- [x] Record source-access limitations and do not assume unverified endpoints are usable.

### Task 1 — Correct architecture and operational documentation
- [x] Align README, architecture, deployment, environment, and live-data-coverage docs with the actual Cloudflare Worker + D1 public production path.
- [x] Explain that ordinary live price requests still go through the Vercel OGD adapter.
- [x] Distinguish the legacy Vercel-origin MongoDB history path from public `rategpt.cv` D1 history.
- [x] Document the 10-minute Cloudflare Cron, bounded resumable batches, 15-day retention, and the fact that the national sync is only as complete as the upstream OGD feed.
- **Acceptance:** no contradictory claim that public history is MongoDB-backed or scheduled by GitHub Actions; docs do not claim full market price coverage.

### Task 2 — Verify source candidates and data rights
- [x] Create a first-pass source matrix recording known publishers, access evidence, fields/semantics, freshness/unit gaps, lineage uncertainty and integration decisions in `docs/mandi-source-discovery.md`.
- [ ] Close the remaining source-verification gaps in that matrix: machine-access tests with production credentials, provider terms/reuse permission, and record-level coverage/lineage tests.
- [ ] Re-test the official OGD resource and keep it as the primary adapter while it remains usable.
- [x] Check whether HPSAMB is independent; its official Daily Rate link resolves to AGMARKNET.
- [x] Check CEDA's API lineage; the published API docs say it currently serves AGMARKNET only.
- [x] Discover DES weekly wholesale quotations, Consumer Affairs PMD and NHB daily horticulture bulletins; record why they are not production-eligible yet.
- [ ] Verify whether the OGD variety-wise resource adds records or simply mirrors the same upstream webservice. The official resource page currently reports that a resource API does not exist and identifies the current daily mandi-price webservice as its source. PR #240 therefore remains diagnostic-only and disabled; do not enable it until a supported live endpoint and record-level lineage can be tested.
- [ ] Investigate public e-NAM trade-price data as a distinct price basis; integrate only after documented unattended access and allowed reuse are confirmed.
- [x] Verify MEGAMB's official reproduction terms and independent state-board publisher; keep machine access and record-level lineage as open gates.
- [x] Verify MEGAMB as a high-priority state-board candidate and record its reproduction policy; unattended machine access and row-level lineage remain open.
- [ ] Evaluate state agriculture marketing / APMC sources individually; do not assume one national API covers them.
- **Acceptance:** every integrated source has a tested, permitted unattended access path and documented lineage; CAPTCHA/login-protected sources are not bypassed.

### Task 3 — Define canonical source and observation contracts
- [x] Define typed source metadata and source registry (stable IDs, publisher, endpoint, price basis, lineage, integration state and runtime verification).
- [x] Define normalized observation contracts preserving source/record IDs, source event dates, source update/fetch times, raw unit, market/crop identifiers and provenance fields.
- [x] Keep transaction/trade prices distinct from daily market reports; also type weekly wholesale, horticulture daily and essential-commodity reference bases separately.
- **Acceptance:** source identity and provenance survive normalization and API responses.

### Task 4 — Canonical India market and commodity directory
- [ ] Reconcile canonical state/UT and district names with government directory IDs.
- [x] Validate AGMARKNET 2.0 directory hierarchy: reject orphan districts and markets whose district does not belong to the market's state.
- [x] Report a canonical state/UT missing from the source response as a directory-coverage gap (unknown mandi count), not as a verified zero-market result.
- [ ] Preserve source-native market and commodity IDs and aliases.
- [ ] Record directory refresh time and per-source coverage; distinguish registered markets from markets with published prices.
- [ ] Add regression coverage for legacy state spellings, combined UT aliases, and Baijnath/Kangra.
- **Acceptance:** a directory listing never implies that today's price exists.

### Task 5 — Persistent source-aware ingestion storage
- [x] Add D1 migration `0002_source_aware_observations.sql` for per-source observations and sync-run progress while keeping the legacy trend table intact.
- [x] Add lookup/lineage/retention indexes and idempotent `(source_id, snapshot_date, record_key)` keys.
- [x] Backfill the retained 15-day OGD history into source-aware storage; preserve price values, unit, timestamps, source URL and event date without credentials.
- [ ] Add canonical source-native market/commodity IDs and original raw provider payloads where source terms and privacy/security review allow.
- **Acceptance:** two sources can report the same market/commodity/date without overwriting each other's original observations.

### Task 6 — Automated national ingestion
- [x] Extend the existing bounded Cron collector to persist progress independently under the active OGD provider ID; keep the 8-page batch, timeout, lock and bounded retry controls.
- [x] Persist source-specific progress, last completion and failure state in `mandi_source_sync_runs`.
- [ ] Add separate verified provider adapters to the Cron registry when access and lineage gates pass; assign each provider its own cursor, lock and resource budget.
- [ ] Add source-specific freshness SLAs, alerting and last-success monitoring.
- **Acceptance:** scheduled work can resume safely, is idempotent, and reports partial coverage honestly.

### Task 7 — Reconciliation, deduplication, and freshness
- [ ] Match market and commodity using canonical IDs/aliases, not fuzzy display-name equality alone.
- [x] Deduplicate within the same source/confirmed lineage and equivalent identity; retain mirror provenance.
- [x] Preserve conflicts across independently verified lineages; never average them silently.
- [ ] Select/display the best-supported observation using explicit authority, event-date, update-time, unit, and freshness rules.
- [x] Mark stale/future observations, unknown units and price conflicts; invalid dates and negative prices are rejected.
- **Acceptance:** no old observation is presented as a current quote and no independent source is silently erased.

### Task 8 — Aggregated read API and cache policy
- [x] Add `/api/v1/prices/aggregate` without changing the existing `/api/v1/prices` response contract.
- [x] Support the currently available state, district, mandi and commodity filters; unsupported historical-date queries are rejected with HTTP 410 instead of returning unrelated current records.
- [ ] Add variety filtering only when a supported live source exposes it; the primary price route does not yet provide a reliable variety filter.
- [x] Return chosen observations, alternatives, provider health, source counts, conflicts, freshness and provenance from the aggregate endpoint.
- [x] Bound live/aggregated price queries to paginated requests and apply a 60-second shared edge TTL with stale-while-revalidate; national exports are separately capped.
- [x] Add server-side in-flight request coalescing for identical concurrent OGD price requests; tests cover coalescing, query isolation and retry after a failed request.
- [ ] Verify production runtime on the exact merged SHA after Vercel deployment quota permits a new release.
- **Acceptance:** responses distinguish “no observation” from “source unavailable” and “stale observation”.

### Task 9 — Website integration
- [x] Integrate the aggregate response into the mandi page while preserving the existing selector/table/mobile-card flow; production browser smoke tests verify this on mobile, tablet and desktop.
- [x] Display source attribution and fetch/upstream-update freshness in the status area, arrival date and source-unit availability on each observation, and source/conflict status from aggregation metadata.
- [x] Keep page refresh bounded to paginated requests; load-more is explicit, export has a 25,000-record cap, and periodic refresh pauses while the tab is hidden.
- [x] Show a no-price empty state separately from upstream-unavailable errors; the Baijnath + Brinjal regression returns no observation rather than a substituted price.
- **Acceptance:** the user does not need to understand data providers; the interface still exposes enough provenance to trust the quote.

### Task 10 — Automated tests, monitoring, and rollout
- [x] Add deterministic aggregation tests for duplicates, mirror lineage, conflicting prices, stale/future dates, missing/mismatched units, separate price bases and provider failure isolation. Existing tests continue to cover upstream retries, pagination and Baijnath empty-price behaviour.
- [x] Add Baijnath brinjal regression coverage without hardcoding an unverified current quote; the integration test confirms the market remains selectable while the price response is an honest empty array.
- [x] Expose per-source sync rows, counts, cursor progress and failure messages through `/api/v1/sync-status`.
- [x] Add a scheduled GitHub Actions monitor for D1 source-aware readiness, per-provider sync failures/stalled cursors and live aggregation health; missing independent fallbacks and stale upstream feed are explicit warnings.
- [x] Add a deduplicated GitHub Issue alert on monitor failure and automatically close it after a healthy recovery run.
- [ ] Configure an out-of-band email/chat destination with the repository owner; this still needs a verified destination and explicit configuration.
- [x] Run unit/integration tests, typecheck, production build, CI and scheduled production smoke checks. Latest recorded results: 162 integration checks passed; 47 production/API smoke checks passed with 0 warnings or failures; 31 browser checks passed with 0 failures.
- [x] Roll out the verified directory-integrity fix through PR #239 and confirm production serves its merge commit.
- [x] Merge the low-risk request-coalescing change through PR #242 after CI, MongoDB checks, typecheck and production build passed.
- [ ] Verify PR #242's exact merged SHA in a Vercel deployment and run production smoke tests; the Hobby daily deployment quota currently blocks the release.
- [ ] Merge/release PR #240 only after its dedicated official endpoint, real response schema, lineage and deployment checks pass; it remains open and disabled by default.
- **Acceptance:** tests pass, the production Worker/API reports the intended release, and actual source results—not demo fixtures—are used to verify live data.

## Execution rules

1. Work in this feature branch; do not push directly to `main`.
2. Complete tasks in order and update this checklist as evidence is obtained.
3. Do not add a provider merely because its website displays prices. Verify machine access, reuse terms, schema, freshness, and source lineage first.
4. Do not bypass CAPTCHA, authentication, rate limits, or access controls.
5. Never fabricate prices, units, source timestamps, mandi coverage, or “live” labels.
6. Keep existing endpoints backward-compatible unless a separately reviewed API version is introduced.
7. A task is complete only after code/docs and relevant tests have been checked; creating a file is not proof that runtime behaviour changed.


## D1 write-budget incident — 13 December 2026

Production Cloudflare Worker telemetry confirmed repeated failures every ten minutes with the D1 Free daily row-write quota error. This is an account-wide Cloudflare limit and can affect other D1 databases in the same account; the evidence confirms the collector was blocked, but not that Rate-GPT was the only account consumer. The implementation remediation is to remove the collector's duplicate legacy/source-aware writes, skip no-op duplicate upserts, perform retention only once per snapshot, avoid lock writes after a completed snapshot, and reduce unused secondary indexes. Migration 0003 and Worker deployment still must be applied and production sync success verified before this incident can be marked resolved.
