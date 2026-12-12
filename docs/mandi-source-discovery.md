# Mandi price-source discovery matrix

**Review date:** 12 December 2026  
**Purpose:** Decide which sources can safely enter automated price ingestion. This is a source-access assessment, not a claim that all listed providers are integrated or independently authoritative.

## Decision summary

Rate-GPT currently has one implemented live price-observation adapter: Government of India OGD / AGMARKNET. AGMARKNET 2.0 is integrated for its administrative directory, not for prices. e-NAM and other OGD resources are candidates only until their unattended machine access, reuse terms, schema and underlying data lineage are proven.

Do not count two websites as independent sources merely because both display the same numbers. Preserve the distinction between daily mandi minimum/modal/maximum observations and electronic-platform trade prices.

## Candidate matrix

| Source | Publisher / dataset | Public access evidence | Data and semantics | Freshness / unit | Lineage and limitations | Decision |
|---|---|---|---|---|---|---|
| OGD current daily mandi-price resource | Ministry of Agriculture and Farmers Welfare / Directorate of Marketing and Inspection. Resource `9ef84268-d588-465a-a308-a864a43d0070`. | Official resource page: https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi. Resource API details: https://data.gov.in/apis/9ef84268-d588-465a-a308-a864a43d0070. The repository has a server-side adapter using the OGD resource endpoint and `DATA_GOV_API_KEY`. | State, district, market, commodity, variety, grade, arrival date, minimum, maximum and modal price where returned. | Dataset page advertises daily granularity and showed an update on 6 December 2026 when reviewed. Current API observations do not always include a per-record unit; retain unknown units. | The dataset is generated through AGMARKNET. The API-details landing page currently displays a “resource API does not exist” notice, so the configured credentialed endpoint must be checked from the actual production service before treating it as currently healthy. Arrival-date query filtering is not reliable. | **Primary / implemented.** Runtime health and per-market coverage still require live verification. |
| AGMARKNET 2.0 administrative filters | Government of India AGMARKNET 2.0. Endpoint: `https://api.agmarknet.gov.in/v1/daily-price-arrival/filters`. | Public JSON filter endpoint is used by `src/server/services/agmarknet2Service.ts`. | State, district, market and commodity directory identifiers/names. | Directory cache is 15 minutes in the app. It is not a price timestamp or freshness guarantee. | Directory membership does not mean a market published a price. The repo's live test notes that price-report endpoints require a CAPTCHA token (`TOKEN_OR_CAPTCHA_REQUIRED`). No CAPTCHA bypass is permitted. | **Integrated for directory only.** Not a second price source. |
| OGD variety-wise daily market-price resource | Ministry of Agriculture and Farmers Welfare / DMI. https://data.gov.in/resource/variety-wise-daily-market-prices-data-commodity | Separate OGD resource page exists; it identifies the current daily mandi-price webservice as its source. | Variety-wise resource related to the national mandi-price data. Exact record equivalence and distinct records have not been established in this review. | Its page showed an update on 2 December 2026 when reviewed. Unit and event-time semantics must be verified from real records. | Since OGD identifies the current daily mandi-price webservice as its source, this may share the same upstream lineage. It must not be treated as independent confirmation until record IDs, source lineage and actual row differences are examined. | **Related-resource candidate.** Compare schema and lineage; do not count as independent yet. |
| e-NAM live price / trading details | National Agriculture Market (e-NAM), Government of India. https://www.enam.gov.in/web/dashboard/live_price and https://www.enam.gov.in/web/trading-details | Public pages present live-price and trading-detail views. The indexed trading-details page exposes state/APMC/commodity, price, arrivals, quantity traded, unit and date fields. | May represent e-NAM trade prices/transactions rather than the general AGMARKNET daily market-price observation. Keep this as a separate price basis. | The page has date fields; the record-level time window, unit consistency and publication lag require an actual response test. | No documented unattended API contract or explicit reuse terms have been verified for this repository. Historical e-NAM material also describes AGMARKNET prices being synchronized into e-NAM, so the displayed dataset's lineage must be proven rather than assumed independent. | **Discovery candidate only.** Do not scrape or ingest until machine access, terms and lineage are verified. |
| State agriculture marketing boards / APMC portals | State-level market authorities. No single national source selected. | No state-specific endpoint was verified in this pass. | Could provide local market prices/arrivals not present in the national feed. | Varies by state and market; must be inspected individually. | Each provider needs its own permission, API/format, timestamp and data-lineage review. | **Future discovery.** Add only through independently tested adapters. |
| Third-party mandi-price websites | Commercial or informational aggregators. Examples discussed during product research are not treated as official publishers. | Public pages may display market prices; public display alone does not prove an API or reuse permission. | May mirror OGD/AGMARKNET rows or republish them with a different date label. | Date and unit fields require validation against the original observation. | Mirrored data are correlated copies, not independent evidence. Date mismatches must be treated as source-quality defects. | **Not integrated.** Use only after terms, provenance and record-level accuracy are verified. |

## Minimum acceptance checklist for a new provider

A provider cannot be enabled for scheduled ingestion until all of the following are recorded:

1. **Access:** documented, unattended API or downloadable feed; no CAPTCHA, login automation, access-control bypass or undocumented endpoint dependency.
2. **Permission:** provider terms or an explicit licence/permission that allows the proposed retrieval, caching, transformation and display.
3. **Coverage:** states, districts, markets, commodities and date coverage measured from actual responses, not marketing claims or directory entries.
4. **Schema:** stable source record ID where available; state/district/market identifiers; commodity, variety and grade; min/max/modal or trade-price basis; arrival/trade date; source update timestamp; unit.
5. **Freshness:** publication cadence, delay, missing-date behaviour and stale-data rules measured from repeated observations.
6. **Lineage:** upstream publisher and parent feed known well enough to detect mirrors and avoid double-counting.
7. **Reliability:** timeouts, rate limits, pagination, retries, availability and response-size limits tested.
8. **Regression fixtures:** representative real responses and edge cases captured without secrets or personal data.

## Required modelling rules

- Keep source observations immutable and source-scoped.
- Keep `arrival_date`, e-NAM `trade_date`, source update time, fetch time and Rate-GPT snapshot date as separate fields.
- Keep price basis (AGMARKNET daily market report vs e-NAM executed trade) explicit. Do not merge unlike metrics into one modal-price field.
- Keep unknown units unknown; never default a missing unit to `Rs/Quintal`.
- Deduplicate only within the same provider/lineage and observation identity. Preserve conflicting observations across independent providers.
- Never average conflicting values without an explicitly defined and displayed statistical method.
- Show “no observation” separately from “provider unavailable” and “stale observation”.

## References reviewed

- OGD current daily mandi-price resource: https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi
- OGD resource API details: https://data.gov.in/apis/9ef84268-d588-465a-a308-a864a43d0070
- OGD variety-wise resource: https://data.gov.in/resource/variety-wise-daily-market-prices-data-commodity
- AGMARKNET 2.0 filters endpoint: https://api.agmarknet.gov.in/v1/daily-price-arrival/filters
- e-NAM live-price page: https://www.enam.gov.in/web/dashboard/live_price
- e-NAM trading-details page: https://www.enam.gov.in/web/trading-details
