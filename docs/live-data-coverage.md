# Live mandi data coverage and source limitations

## Verified production snapshot audit

A read-only query of production D1 history on **12 December 2026** found that the latest stored snapshot, dated 2026-12-12, contains:

| Measure | Verified value |
| --- | ---: |
| Published observation rows | 8,619 |
| Canonical state / UT regions with observations | 25 of 36 (69.44%) |
| Districts represented | 414 |
| Markets with at least one observation | 1,099 |
| Commodities represented | 208 |
| Records with unknown source unit | 8,619 (100%) |
| Records missing min, max or modal price | 0 |
| Records with negative price fields | 0 |

The 11 expected regions without an observation in this snapshot were Arunachal Pradesh, Dadra and Nagar Haveli and Daman and Diu, Delhi, Jharkhand, Ladakh, Lakshadweep, Manipur, Meghalaya, Mizoram, Puducherry and Sikkim. Known publisher-label variants Andaman and Nicobar, Chattisgarh and Keralam were normalized to their expected administrative labels for this comparison.

A further read-only D1 verification on **13 December 2026** reconfirmed the 8,619 rows, 25 regions, 414 state/district combinations, 1,099 state/district/market combinations, 208 commodities and 100% unknown source units. The database currently contains one distinct snapshot date (`2026-12-12`); the 15-day setting is a retention window and does not mean 15 days of historical snapshots are already populated. The latest OGD collector run is marked complete. Its 12,311 source rows seen/upsert operations are not the same as 12,311 unique stored observations: the source-scoped unique key deduplicates repeated identities into the 8,619 final rows.

These are **published OGD / AGMARKNET observations**, not a complete registered-mandi inventory. A region missing from one snapshot is not necessarily unregistered, closed or unsupported. A market-by-market missing-observation report requires an actual join against the administrative directory. All 8,619 rows had no source-reported unit; never assume ₹/quintal or ₹/kg from this data.

The Worker exposes GET /api/v1/prices/coverage for the latest snapshot's observed regions and quality counts. It explicitly sets directoryComparisonAvailable to false until a reliable directory join is implemented.

## Baijnath / Kangra verification

HPSAMB's public Kangra APMC page states that Baijnath was established as a Sub Market Yard under APMC Kangra. This confirms the administrative market-yard reference, not a promise that a price observation is published every day. See the official HPSAMB page: https://hpsamb.org/node/196.

The production D1 snapshot dated 2026-12-12 contained only two Himachal market names: PMY Bilaspur and PMY Kangni Mandi. It contained no SMY Baijnath row, and the Baijnath + Brinjal query returned zero rows. In other words, this snapshot has no published OGD/AGMARKNET observation for that requested market/crop; the UI must show an empty state rather than substitute another market or invent a price.

HPSAMB's historic Kangra arrivals page is not a live daily price feed. Its general Daily Rate link resolves to AGMARKNET, while the Board's other statements about market-yard daily uploads do not, on their own, provide an unattended export/API contract or prove independent lineage. The HPSAMB source candidate therefore remains discovery-only pending a supported current feed and row-level source verification.

## Current live price source

Rate-GPT currently retrieves live price observations from the Government of India's OGD resource:

- Resource: `9ef84268-d588-465a-a308-a864a43d0070`
- Dataset: Current Daily Price of Various Commodities from Various Markets (Mandi)
- Publisher: Ministry of Agriculture and Farmers Welfare / Directorate of Marketing and Inspection
- Values: minimum, maximum and modal price, plus the reported arrival date when supplied
- Access in the application: server-side OGD resource API using `DATA_GOV_API_KEY`

The live API returns the rows actually published and returned by that resource. A successful request does not mean that every registered mandi has published a price for the requested date, and it does not guarantee a real-time trading quote.

## Administrative directory is not price coverage

AGMARKNET 2.0 is a registered-market directory and **not a second price-observation feed**. A directory entry is not evidence of a current crop price.

Rate-GPT uses the public AGMARKNET 2.0 filters endpoint for the administrative selectors:

`https://api.agmarknet.gov.in/v1/daily-price-arrival/filters`

It supplies state, district, market and commodity directory data. The application caches this catalogue for 15 minutes in process memory. It does not provide the price observations used by the live price table.

A market in the directory means that the market is registered in the directory. It does not prove that the market published a price observation on a particular day. The UI and API must distinguish registered markets from markets with returned price records.

## Source candidates and lineage

| Source or dataset | What is established | Integration status |
|---|---|---|
| OGD current daily mandi price resource | Current primary price resource already used by Rate-GPT | Integrated |
| AGMARKNET 2.0 filters endpoint | Administrative directory; not a price feed | Integrated for filters only |
| OGD “Variety-wise Daily Market Prices Data of Commodity” | OGD describes it as sourced from the current daily mandi-price webservice | Related dataset; do not count as an independent feed without record-level lineage testing |
| AGMARKNET 2.0 daily/date-wise price reports | Existing live CI verification observed `TOKEN_OR_CAPTCHA_REQUIRED` | Not automated; CAPTCHA is not bypassed |
| e-NAM public trading/live-price pages | Public pages expose trading-detail and live-price views; an unattended documented API, allowed reuse and underlying data lineage have not yet been verified for this project | Discovery candidate only |
| State agriculture marketing boards / APMC portals | May publish additional local market observations, but access and data formats vary by state | Requires source-by-source verification |

A provider is not added merely because its website displays prices. Before automatic ingestion, verify its documented machine-access method, terms and reuse permissions, coverage, record schema, update cadence, unit semantics, rate limits, and lineage. Do not bypass CAPTCHA, login, rate limits or other access controls.

Related official references:
- OGD current daily mandi price dataset: https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi
- OGD resource API details: https://data.gov.in/apis/9ef84268-d588-465a-a308-a864a43d0070
- OGD variety-wise daily market-price resource: https://data.gov.in/resource/variety-wise-daily-market-prices-data-commodity
- e-NAM public live-price page: https://www.enam.gov.in/web/dashboard/live_price
- e-NAM trading-details page: https://www.enam.gov.in/web/trading-details

### Additional candidate sources checked

- **CEDA Agri-Market API:** its published API documentation says it currently serves AGMARKNET data. It is a possible alternative interface, not an independent observation lineage.
- **DES Agricultural Prices:** its official methodology describes weekly market-visit wholesale quotations. This can be a separate weekly reference basis, but the current unattended feed, reuse terms and record-level overlap are not verified.
- **Consumer Affairs PMD:** daily wholesale/retail reference prices for 22 essential commodities across 555 centres; its interactive portal requires login/CAPTCHA and the public averages are not mandi-level records.
- **NHB:** daily horticulture price-arrival bulletins for selected centres; no documented unattended API was verified, and written permission is required before commercial reuse.
- **HPSAMB:** its official Daily Rate link directs users to AGMARKNET, so it is not independent.
- **MSAMB:** its public APMC page says market committees directly upload daily arrivals and prices, with unit and min/max/average-price columns. The current usage terms limit use to personal informational viewing and prohibit republication/distribution without express permission; no documented unattended feed or record-level independence has been verified. It remains discovery-only pending written commercial permission and technical validation.

None of these candidates is currently enabled as a fallback. A second provider must pass machine access, permission, market/commodity coverage, freshness, unit and lineage checks before it can be included in an aggregate response.

## Historical-date availability

The OGD resource includes an `arrival_date` value on returned observations, but the field is not exposed as a reliable query filter by the public resource API. A date parameter can therefore be ignored upstream; filtering only the first returned page would incorrectly make older observations appear missing.

Rate-GPT does not backfill historical prices or crawl the live feed to simulate an upstream archive. It can display only the daily snapshots that its own scheduled collection successfully stored during the rolling 15-day window. If a source returns an older arrival date because a market reported late, that actual source date remains visible.

## Source-aware observation storage

Migration `0002_source_aware_observations.sql` adds `mandi_source_observations` and `mandi_source_sync_runs`. The source store retains provider ID, confirmed/unknown lineage state, price basis, source record ID, source event date, source update/fetch timestamps, price fields and source-reported units. A unique key scoped by provider, snapshot date and record identity prevents one provider from overwriting another. Migration 0002 backfills retained legacy OGD snapshots into the new table. The source-aware table is now the canonical read/write store for the active OGD daily history; the legacy `mandi_price_history` table is kept as a frozen migration/rollback archive. Only OGD / AGMARKNET is active; source-aware storage does not mean an independent provider is integrated.

## Cloudflare D1 national snapshot collector

On the public `rategpt.cv` domain, daily history is stored in Cloudflare D1:

- D1 database binding: `HISTORY_DB`
- Database: `rate-gpt-history`
- Scheduler: Cloudflare Worker Cron every 10 minutes
- Per invocation: at most 8 pages, with up to 100 records per page
- Progress: persisted offset, page counts and sync status allow later invocations to resume
- Retention: 15 calendar dates, including today and the previous 14 dates

The snapshot job reads the existing live `/api/v1/prices` response through the Vercel API origin. It is a bounded collector, not an instant full-database crawl on every user visit. A truncated or offset-limited run is marked `partial`; only an upstream-complete run is marked `complete`.

The Vercel Express codebase still contains a legacy MongoDB history implementation for direct-origin/local compatibility. The public Worker intercepts history, trend and sync-status routes and uses D1. For public production health, use `https://rategpt.cv/api/v1/sync-status`.

## Price-unit provenance

The current OGD price response does not provide a per-record unit in every observation. When the source does not provide a unit, Rate-GPT returns `Not provided by source`. It does not assume `Rs/Quintal`, convert to per-kilogram prices, or compare observations whose units are unknown.

When a source explicitly provides a unit, preserve that unit and compare only compatible units. Do not infer the unit from the commodity, market or another website.

## Coverage semantics

- Root filter metadata is an administrative catalogue, not a price-coverage scan.
- State-scoped filters describe registered districts and markets from the AGMARKNET directory.
- Price totals and pagination describe only actual rows returned by the selected OGD query.
- The public state/UT list is not proof that every state/UT has price observations.
- Missing price rows are not synthesized. A registered mandi without a returned observation must remain visibly without a price.
- Commodity suggestions come from the government catalogue, while displayed prices still require an actual price observation.
- A mirror of the same underlying government feed is not an independent confirmation.
- “All India” is the collection and search target; actual coverage remains bounded by source publication and endpoint availability.

## What is needed for wider price coverage

Rate-GPT needs additional independent, permitted, unattended price-observation sources to fill genuine OGD gaps. Each candidate must pass the source verification requirements above before it is counted or added. Until then, the application must report the actual OGD coverage rather than claim complete statewide or all-mandi price coverage.

The ordered implementation work is tracked in [the All-India aggregation execution plan](all-india-mandi-aggregation-plan.md).


## D1 write-budget remediation (PR #244)

The production Cron telemetry showed the Cloudflare D1 Free account daily row-write limit being exceeded. The collector previously wrote every OGD observation into both the legacy and source-aware tables, upserted unchanged duplicates, ran retention cleanup on every ten-minute invocation, and maintained two unused secondary indexes on the source-aware table. The remediation makes the source-aware table canonical after migration 0002, keeps the legacy table as a frozen rollback archive, skips no-op upserts, runs cleanup once per daily snapshot, and retains a single lookup index for history/coverage queries. This reduces write amplification; it does not change the upstream source, invent missing units, or imply full national coverage. The actual production recovery must still be verified after migration 0003 and a Worker deployment are applied.


The public sync-status endpoint derives its rolling stored-record totals from the small per-source daily sync table, rather than performing a full-table count on every status request. At the end of each completed or explicitly partial snapshot, the collector persists the exact number of unique source observations for that day. This keeps routine status polling from scanning all 15 days of stored price rows.

### OGD variety-wise diagnostic adapter

The repository contains an opt-in adapter for the DMI variety-wise resource. It uses that dataset's case-sensitive `State`, `District`, `Market` and `Commodity` filter fields, preserves `Variety` and `Grade`, normalizes arrival dates, rejects near-match commodities locally, and leaves the unit as “Not provided by source” when absent. It is deliberately not called by public price or aggregation routes. The adapter is disabled unless `OGD_VARIETY_WISE_ENABLED=true`; this flag is for controlled diagnostics only, not a production rollout switch. Its source registry remains `discovery-only`, runtime-unverified and possible-shared-lineage. Do not count its rows as independent confirmations or mix them into published results until identical-query record overlap, permissions, endpoint availability, freshness and unit semantics have been verified.
