import type { PropertyType } from "@/lib/listing-service";

export type ExtraValue = string | number | boolean;
export type ListingExtras = Record<string, ExtraValue>;
export type ExtraField = { key: string; label: string; kind: "text" | "number" | "boolean"; max?: number };

export const extraFields: Record<PropertyType, readonly ExtraField[]> = {
  land: [
    { key: "roadAccess", label: "Road access", kind: "boolean" },
    { key: "utilities", label: "Utilities", kind: "text", max: 240 },
    { key: "frontageMeters", label: "Frontage (m)", kind: "number" },
  ],
  apartment: [
    { key: "buildingUnit", label: "Building / unit number", kind: "text", max: 80 },
    { key: "furnished", label: "Furnished", kind: "boolean" },
    { key: "balcony", label: "Balcony", kind: "boolean" },
    { key: "parking", label: "Parking", kind: "boolean" },
    { key: "elevator", label: "Elevator", kind: "boolean" },
  ],
  house: [
    { key: "landAreaSquareMeters", label: "Land area (m2)", kind: "number" },
    { key: "garden", label: "Garden", kind: "boolean" },
    { key: "parking", label: "Parking", kind: "boolean" },
    { key: "furnished", label: "Furnished", kind: "boolean" },
  ],
  shop: [
    { key: "frontageMeters", label: "Frontage (m)", kind: "number" },
    { key: "storage", label: "Storage", kind: "boolean" },
    { key: "utilities", label: "Utilities", kind: "text", max: 240 },
  ],
  office: [
    { key: "roomCount", label: "Rooms", kind: "number" },
    { key: "furnished", label: "Furnished", kind: "boolean" },
    { key: "parking", label: "Parking", kind: "boolean" },
  ],
  building: [
    { key: "unitCount", label: "Units", kind: "number" },
    { key: "elevator", label: "Elevator", kind: "boolean" },
    { key: "parking", label: "Parking", kind: "boolean" },
  ],
  warehouse: [
    { key: "ceilingHeightMeters", label: "Ceiling height (m)", kind: "number" },
    { key: "loadingAccess", label: "Loading access", kind: "boolean" },
    { key: "power", label: "Power supply", kind: "text", max: 120 },
  ],
  other: [],
};

export function parseListingExtras(value: unknown, propertyType: PropertyType): ListingExtras {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid optional property details.");
  const data = value as Record<string, unknown>;
  const fields = extraFields[propertyType];
  if (Object.keys(data).some((key) => !fields.some((field) => field.key === key))) {
    throw new Error("Unsupported property detail.");
  }
  const result: ListingExtras = {};
  for (const field of fields) {
    const item = data[field.key];
    if (item === undefined || item === null || item === "") continue;
    if (field.kind === "boolean") {
      if (typeof item !== "boolean") throw new Error(`Invalid ${field.label}.`);
      result[field.key] = item;
    } else if (field.kind === "number") {
      if (typeof item !== "number" || !Number.isFinite(item) || item <= 0 || item > 1_000_000_000) {
        throw new Error(`Invalid ${field.label}.`);
      }
      result[field.key] = item;
    } else {
      if (typeof item !== "string" || item.trim().length > (field.max ?? 120)) {
        throw new Error(`Invalid ${field.label}.`);
      }
      if (item.trim()) result[field.key] = item.trim();
    }
  }
  return result;
}
