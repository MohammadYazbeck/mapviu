import { db } from "./db";
import { classification, digits, floorField, ownerNumber, type Filters } from "./listing-filters";
import { toSquareMeters } from "./area";

db.function("owner_number", { deterministic: true }, value => ownerNumber(String(value ?? "")));
db.function("search_digits", { deterministic: true }, value => digits(String(value ?? "")));
db.function("land_class", { deterministic: true }, value => classification(String(value ?? "")));

export function listingQuery(org: string, f: Filters, rate?: number) {
  const conditions = ["organization_id = $org"];
  const params: Record<string, string | number | null> = { $org: org };
  if (f.q) {
    params.$query = digits(f.q).toLowerCase();
    const matches = ["title", "owner_name", "location_text", "street", "governorate", "city", "neighborhood"]
      .map(column => "instr(lower(search_digits(" + column + ")), $query) > 0");
    const phone = ownerNumber(f.q);
    if (phone) {
      params.$phone = phone;
      matches.push("instr(owner_number(owner_phone), $phone) > 0");
    }
    conditions.push("(" + matches.join(" OR ") + ")");
  }
  for (const [column, value] of Object.entries({ status: f.status, publication_state: f.publication, property_type: f.type })) {
    if (!value) continue;
    conditions.push(column + " = $" + column);
    params["$" + column] = value;
  }
  if (f.land) {
    conditions.push("land_use <> '' AND land_class(land_use) = $land");
    params.$land = f.land;
  }
  if (f.offer) {
    conditions.push(f.offer === "sale" || f.offer === "rent" ? "offer_mode IN ($offer, 'both')" : "offer_mode = $offer");
    params.$offer = f.offer;
  }
  for (const [key, column, bound] of [
    ["bedrooms", "bedrooms", f.bedrooms], ["bathrooms", "bathrooms", f.bathrooms],
    ["areaMin", "area_square_meters", f.areaMin], ["areaMax", "area_square_meters", f.areaMax],
    ["floorMin", floorField(f.type), f.floorMin], ["floorMax", floorField(f.type), f.floorMax],
  ] as const) {
    if (!column || !bound) continue;
    conditions.push(column + (key.endsWith("Max") ? " <= $" : " >= $") + key);
    params["$" + key] = key.startsWith("area") && f.unit ? toSquareMeters(Number(bound)) : Number(bound);
  }

  const descending = f.sort.endsWith("Desc");
  const direction = descending ? " DESC" : " ASC";
  let order = "created_at DESC, rowid DESC";
  if (f.sort === "oldest") order = "created_at ASC, rowid ASC";
  if (f.sort === "modified") order = "updated_at DESC, " + order;
  if (f.sort.startsWith("area")) order = "area_square_meters" + direction + " NULLS LAST, " + order;

  const priceSort = f.sort.startsWith("price");
  const baseParams = { ...params };
  const range = Boolean(f.priceMin || f.priceMax);
  if (range || priceSort) {
    const currency = f.currency || "USD";
    params.$currency = currency;
    params.$factor = rate ? (currency === "USD" ? 1 / rate : rate) : null;
    // Keep each price's bounds together: a sale minimum and a rental maximum must never combine.
    const amounts = (f.offer === "rent" ? ["rent"] : ["sale", "share"].includes(f.offer) ? ["sale"] : ["sale", "rent"])
      .map(kind => {
        const unit = kind === "rent" ? " / NULLIF(rent_term_months, 0)" : "";
        const amount = "round(" + kind + "_price * (CASE WHEN " + kind + "_currency = $currency THEN 1.0 " +
          "WHEN " + kind + "_currency IN ('USD','SYP') THEN $factor END)" + unit + ", 8)";
        const checks = [];
        if (f.priceMin) { params.$min = Number(f.priceMin); checks.push(amount + " >= $min"); }
        if (f.priceMax) { params.$max = Number(f.priceMax); checks.push(amount + " <= $max"); }
        return checks.length ? "CASE WHEN " + checks.join(" AND ") + " THEN " + amount + " END" : amount;
      });
    if (range) conditions.push("(" + amounts.map(a => "(" + a + ") IS NOT NULL").join(" OR ") + ")");
    if (priceSort) {
      const [a, b] = amounts;
      const best = b ? `coalesce(${descending ? "max" : "min"}(${a}, ${b}), ${a}, ${b})` : a;
      order = best + direction + " NULLS LAST, " + order;
    }
  }
  const where = conditions.join(" AND ");
  const countParams = range ? params : baseParams;
  return { where, params, countParams, order };
}
