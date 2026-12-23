export function summarizeModalComparison(records) {
  const groups = new Map();
  for (const record of Array.isArray(records) ? records : []) {
    if (!record || typeof record.commodity !== "string" || !record.commodity.trim()) continue;
    if (typeof record.source_unit !== "string" || !record.source_unit.trim() || /not provided|unknown/i.test(record.source_unit)) continue;
    if (typeof record.market !== "string" || !record.market.trim()) continue;
    const commodity = record.commodity.trim();
    if (!groups.has(commodity)) groups.set(commodity, []);
    groups.get(commodity).push(record);
  }

  return [...groups.entries()].map(([commodity, group]) => {
    const units = [...new Set(group.map((record) => record.source_unit.trim()))];
    const missingModal = group.filter((record) => !Number.isFinite(Number(record.modal_price)) || record.modal_price === null || record.modal_price === "").length;
    if (units.length !== 1) {
      return {
        commodity,
        comparable: false,
        reason: "incompatible-units",
        sourceUnit: null,
        units,
        highest: [],
        missingModal,
        recordCount: group.length,
        mixedVariety: false,
        caveat: "Prices in different units are not compared.",
      };
    }

    const priced = group.filter((record) => {
      const price = Number(record.modal_price);
      return record.modal_price !== null && record.modal_price !== "" && Number.isFinite(price);
    });
    if (priced.length === 0) {
      return {
        commodity,
        comparable: false,
        reason: "missing-modal",
        sourceUnit: units[0],
        units,
        highest: [],
        missingModal,
        recordCount: group.length,
        mixedVariety: false,
        caveat: "No loaded record has a modal price, so no mandi is ranked.",
      };
    }

    const highestPrice = Math.max(...priced.map((record) => Number(record.modal_price)));
    const lowestPrice = Math.min(...priced.map((record) => Number(record.modal_price)));
    const mapRow = (record) => ({
      market: record.market,
      district: record.district ?? "",
      state: record.state ?? "",
      arrival_date: record.arrival_date ?? "",
      variety: record.variety ?? null,
      grade: record.grade ?? null,
      min_price: record.min_price ?? null,
      max_price: record.max_price ?? null,
      modal_price: Number(record.modal_price),
      source_unit: units[0],
    });
    const highest = priced
      .filter((record) => Number(record.modal_price) === highestPrice)
      .map(mapRow);
    const lowest = priced
      .filter((record) => Number(record.modal_price) === lowestPrice)
      .map(mapRow);
    const distinctDates = [...new Set(priced.map((record) => String(record.arrival_date ?? "").trim()).filter(Boolean))].sort();
    const mixedDates = distinctDates.length > 1;
    const varietyKey = (record) => `${record.variety ?? ""}|${record.grade ?? ""}`.trim().toLocaleLowerCase();
    const mixedVariety = new Set(priced.map(varietyKey)).size > 1;
    return {
      commodity,
      comparable: true,
      reason: highest.length > 1 ? "tie" : "highest-modal",
      sourceUnit: units[0],
      units,
      highest,
      lowest,
      priceSpread: highestPrice - lowestPrice,
      distinctDates,
      mixedDates,
      missingModal,
      recordCount: group.length,
      mixedVariety,
      caveat: "Highest reported modal price among the loaded records. Transport, quality, and actual sale conditions are not included.",
    };
  });
}

export function buildPreviousObservationIndex(records) {
  const groups = new Map();
  for (const record of records) {
    const keyParts = [
      record.state,
      record.district,
      record.market,
      record.commodity,
      record.variety ?? "",
      record.grade ?? "",
      record.source_unit,
    ];
    if (keyParts.some((value) => typeof value !== "string" || !value.trim())) continue;
    if (/not provided|unknown/i.test(record.source_unit)) continue;
    if (!isIsoDate(record.arrival_date)) continue;
    const key = keyParts.map((value) => value.trim().toLocaleLowerCase()).join("|");
    if (!groups.has(key)) groups.set(key, new Map());
    const dates = groups.get(key);
    if (!dates.has(record.arrival_date)) dates.set(record.arrival_date, []);
    dates.get(record.arrival_date).push(record);
  }

  const previousByRecord = new WeakMap();
  for (const dates of groups.values()) {
    const orderedDates = [...dates.keys()].sort();
    for (let index = 1; index < orderedDates.length; index += 1) {
      const current = dates.get(orderedDates[index]);
      const previous = dates.get(orderedDates[index - 1]);
      if (current.length !== 1 || previous.length !== 1) continue;
      previousByRecord.set(current[0], previous[0]);
    }
  }
  return (record) => previousByRecord.get(record) ?? null;
}

export function calculatePriceDelta(current, previous) {
  const now = comparablePrice(current);
  const before = comparablePrice(previous);
  if (now === null || before === null) return null;
  const difference = now - before;
  return {
    difference,
    percentage: before > 0 ? (Math.abs(difference) / before) * 100 : null,
  };
}

function comparablePrice(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const text = String(value).trim();
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function summarizeLoadedRecords(records) {
  const rows = Array.isArray(records) ? records.filter((r) => r && typeof r === "object") : [];
  const markets = new Set();
  const commodities = new Set();
  const dates = [];
  const spreadCandidates = [];
  let missingUnitCount = 0;

  for (const record of rows) {
    if (typeof record.market === "string" && record.market.trim()) {
      markets.add(`${record.state ?? ""}|${record.district ?? ""}|${record.market}`.trim().toLocaleLowerCase());
    }
    if (typeof record.commodity === "string" && record.commodity.trim()) {
      commodities.add(record.commodity.trim().toLocaleLowerCase());
    }
    if (isIsoDate(record.arrival_date)) dates.push(record.arrival_date);

    const unit = typeof record.source_unit === "string" ? record.source_unit.trim() : "";
    const unitKnown = Boolean(unit) && !/not provided|unknown/i.test(unit);
    if (!unitKnown) {
      missingUnitCount += 1;
      continue;
    }

    const min = comparablePrice(record.min_price);
    const max = comparablePrice(record.max_price);
    if (min !== null && max !== null && max >= min) {
      spreadCandidates.push({
        commodity: String(record.commodity ?? "").trim(),
        market: String(record.market ?? "").trim(),
        district: String(record.district ?? "").trim(),
        state: String(record.state ?? "").trim(),
        arrival_date: record.arrival_date ?? "",
        variety: record.variety ?? null,
        grade: record.grade ?? null,
        min_price: min,
        max_price: max,
        modal_price: comparablePrice(record.modal_price),
        spread: max - min,
        source_unit: unit,
        display_unit: typeof record.display_unit === "string" && record.display_unit.trim() ? record.display_unit.trim() : unit,
      });
    }
  }

  dates.sort();
  const spreadsBySpread = [...spreadCandidates]
    .filter((item) => item.spread > 0)
    .sort((a, b) => b.spread - a.spread)
    .slice(0, 3);

  const allComparisons = summarizeModalComparison(rows);
  const comparisons = allComparisons.filter(
    (group) => group.comparable && group.recordCount >= 2,
  );
  const incompatibleUnitCommodities = allComparisons
    .filter((group) => group.reason === "incompatible-units")
    .map((group) => group.commodity);

  return {
    observationCount: rows.length,
    marketCount: markets.size,
    commodityCount: commodities.size,
    earliestDate: dates[0] ?? null,
    latestDate: dates.at(-1) ?? null,
    missingUnitCount,
    unitComparisonSkipped: rows.length > 0 && missingUnitCount === rows.length,
    incompatibleUnitCommodities,
    topSpreads: spreadsBySpread,
    comparisons,
  };
}
