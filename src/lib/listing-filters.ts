export const propertyLabels = {
  land: "Land", apartment: "Apartment", house: "House / villa", shop: "Shop",
  office: "Office", building: "Building", warehouse: "Warehouse", other: "Other",
};
export const landUses = {
  Residential: "سكني", Agricultural: "زراعي", Commercial: "تجاري",
  Industrial: "صناعي", Tourism: "سياحي", "Mixed-use": "متعدد الاستخدامات",
};
export function classification(value: string) {
  const name = value.trim().toLowerCase();
  return Object.entries(landUses).find(([en, ar]) => name === en.toLowerCase() || name === ar || name === ar + "ة")?.[0] ?? "Other";
}

export function digits(value: string) {
  return value.replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15)).replaceAll("٫", ".").replaceAll("٬", "");
}

export function ownerNumber(value: string) {
  const number = digits(value).replace(/[\s().-]/g, "");
  if (!/^\+?\d+$/.test(number)) return "";
  return number.replace(/^(?:(?:\+|00)?963(?=\d{8,})|0(?!0))/, "").replace(/^\+/, "");
}

export const sorts = {
  newest: ["Newest", "الأحدث"], oldest: ["Oldest", "الأقدم"], modified: ["Recently modified", "آخر تعديل"],
  priceAsc: ["Price: low to high", "السعر: الأقل أولاً"], priceDesc: ["Price: high to low", "السعر: الأعلى أولاً"],
  areaAsc: ["Area: small to large", "المساحة: الأصغر أولاً"], areaDesc: ["Area: large to small", "المساحة: الأكبر أولاً"],
};
export function floorField(type: string) {
  if (type === "house" || type === "building") return "floor_count";
  return ["apartment", "shop", "office"].includes(type) ? "floor" : null;
}
export function residential(type: string) { return type === "apartment" || type === "house"; }

export function parseFilters(params: Record<string, unknown>) {
  const read = (key: string) => typeof params[key] === "string" ? params[key].trim() : "";
  const choice = (key: string, values: string[]) => values.includes(read(key)) ? read(key) : "";
  const number = (key: string) => {
    const value = digits(read(key));
    return /^\d{1,15}(\.\d{1,9})?$/.test(value) ? value : "";
  };
  const type = choice("type", Object.keys(propertyLabels));
  return {
    q: read("q").slice(0, 100), type,
    status: choice("status", ["available", "sold", "rented", "archived"]),
    publication: choice("publication", ["draft", "published"]),
    offer: choice("offer", ["sale", "rent", "share", "both"]),
    land: type === "land" ? choice("land", [...Object.keys(landUses), "Other"]) : "",
    bedrooms: residential(type) ? number("bedrooms") : "", bathrooms: residential(type) ? number("bathrooms") : "",
    floorMin: floorField(type) ? number("floorMin") : "", floorMax: floorField(type) ? number("floorMax") : "",
    areaMin: number("areaMin"), areaMax: number("areaMax"), unit: choice("unit", ["donum"]),
    priceMin: number("priceMin"), priceMax: number("priceMax"), currency: choice("currency", ["SYP"]),
    sort: choice("sort", Object.keys(sorts)),
  };
}
export type Filters = ReturnType<typeof parseFilters>;
export function filterQuery(filters: Filters) {
  return new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== "")).toString();
}
