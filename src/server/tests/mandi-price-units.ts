import {
  displayUnitForSource,
  hasReportedSourceUnit,
  convertPriceForUnit,
  isKgSourceUnit,
  isQuintalSourceUnit,
  priceUnitDivisor,
} from "../../../script/price-units.js";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

assert(isQuintalSourceUnit("Rs./Quintal"), "explicit Rs./Quintal is recognized");
assert(isQuintalSourceUnit("₹ / Quintal"), "explicit rupee per quintal is recognized");
assert(isQuintalSourceUnit("QTL"), "explicit QTL is recognized");
assert(!isQuintalSourceUnit("Not provided by source"), "missing source unit is never assumed to be quintal");
assert(!isQuintalSourceUnit(undefined), "missing unit values are never assumed to be quintal");
assert(hasReportedSourceUnit("Rs./Kg"), "explicit non-quintal units are preserved");
assert(isKgSourceUnit("Rs./Kg"), "explicit kilogram units are recognized");
assert(!hasReportedSourceUnit("Not provided by source"), "the upstream missing-unit sentinel is treated as unknown");
assert(displayUnitForSource("Rs./Quintal", "kg") === "₹ / Kg (किलो)", "quintal prices can be displayed per kilogram");
assert(displayUnitForSource("Rs./Quintal", "quintal") === "₹ / Quintal (क्विंटल)", "quintal prices retain their default display unit");
assert(displayUnitForSource("Rs./Kg", "kg") === "₹ / Kg (किलो)", "explicit kilogram source units use the standard selector label");
assert(displayUnitForSource("Not provided by source", "quintal", "Unit unavailable") === "Unit unavailable", "unknown units get a clear unavailable label");
assert(priceUnitDivisor("Rs./Quintal", "kg") === 100, "only explicit quintal values are divided by 100");
assert(priceUnitDivisor("Not provided by source", "kg") === 1, "unknown values are never numerically converted");
assert(convertPriceForUnit(2500, "Rs./Quintal", "kg") === 25, "quintal prices are divided by 100 for kilograms");
assert(convertPriceForUnit(25, "Rs./Kg", "quintal") === 2500, "kilogram prices are multiplied by 100 for quintals");
assert(convertPriceForUnit(25, "Rs./Kg", "kg") === 25, "kilogram prices do not convert twice");
assert(convertPriceForUnit(2500, "Not provided by source", "kg") === 2500, "unknown source units are never converted");
console.log("Mandi price unit tests passed.");
