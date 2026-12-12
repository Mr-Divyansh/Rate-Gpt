export function isQuintalSourceUnit(unit) {
  if (typeof unit !== "string" || !unit.trim()) return false;
  const normalized = unit.trim();
  return /^(?:quintal|qtl)$/i.test(normalized) ||
    /(?:rs\.?|₹)\s*\/\s*(?:per\s*)?quintal/i.test(normalized);
}

export function hasReportedSourceUnit(unit) {
  return typeof unit === "string" &&
    unit.trim().length > 0 &&
    !/^(?:not provided by source|unknown|not specified)$/i.test(unit.trim());
}

export function displayUnitForSource(unit, preferredUnit = "quintal", unknownLabel = "Unit not provided by source") {
  if (isQuintalSourceUnit(unit)) {
    return preferredUnit === "kg" ? "₹ / kg" : "₹ / Quintal";
  }
  return hasReportedSourceUnit(unit) ? unit.trim() : unknownLabel;
}

export function priceUnitDivisor(unit, preferredUnit = "quintal") {
  return isQuintalSourceUnit(unit) && preferredUnit === "kg" ? 100 : 1;
}
