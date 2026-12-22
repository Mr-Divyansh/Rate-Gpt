export function isQuintalSourceUnit(unit) {
  if (typeof unit !== "string" || !unit.trim()) return false;
  const normalized = unit.trim();
  return /^(?:quintal|qtl)$/i.test(normalized) ||
    /(?:rs\.?|₹)\s*\/\s*(?:per\s*)?quintal/i.test(normalized);
}

export function isKgSourceUnit(unit) {
  if (typeof unit !== "string" || !unit.trim()) return false;
  const normalized = unit.trim();
  return /^(?:kg|kilogram|kilograms)$/i.test(normalized) ||
    /(?:rs\.?|₹)\s*\/\s*(?:per\s*)?(?:kg|kilogram|kilograms)/i.test(normalized);
}

export function hasReportedSourceUnit(unit) {
  return typeof unit === "string" &&
    unit.trim().length > 0 &&
    !/^(?:not provided by source|unknown|not specified)$/i.test(unit.trim());
}

export function displayUnitForSource(unit, preferredUnit = "quintal", unknownLabel = "Unit not provided by source") {
  if (isQuintalSourceUnit(unit) || isKgSourceUnit(unit)) {
    return preferredUnit === "kg" ? "₹ / Kg (किलो)" : "₹ / Quintal (क्विंटल)";
  }
  return hasReportedSourceUnit(unit) ? unit.trim() : unknownLabel;
}

export function priceUnitDivisor(unit, preferredUnit = "quintal") {
  if (isQuintalSourceUnit(unit)) return preferredUnit === "kg" ? 100 : 1;
  if (isKgSourceUnit(unit)) return 1;
  return 1;
}

export function convertPriceForUnit(price, sourceUnit, preferredUnit = "quintal") {
  if (price === null || price === undefined) return null;
  if (isQuintalSourceUnit(sourceUnit)) {
    return preferredUnit === "kg" ? price / 100 : price;
  }
  if (isKgSourceUnit(sourceUnit)) {
    return preferredUnit === "quintal" ? price * 100 : price;
  }
  return price;
}
