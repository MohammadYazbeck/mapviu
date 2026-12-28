import { listingQuery } from "./listing-query";
import { ownerNumber, parseFilters, type Filters } from "./listing-filters";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";
import { parseListingExtras, type ListingExtras } from "@/lib/listing-extras";
import { isParcelNearPin, parcelForKey } from "@/lib/parcel-catalog";

export type ListingStatus = "available" | "sold" | "rented" | "archived";
export type OfferType = "sale" | "rent" | "both" | "share";
export type PropertyType = "land" | "apartment" | "house" | "shop" | "office" | "building" | "warehouse" | "other";

export type ListingInput = {
  title: string;
  description: string;
  offerType: OfferType;
  propertyType: PropertyType;
  salePrice: number | null;
  saleCurrency: "SYP" | "USD" | null;
  rentPrice: number | null;
  rentCurrency: "SYP" | "USD" | null;
  rentTermMonths: number | null;
  areaSquareMeters: number | null;
  governorate: string;
  city: string;
  neighborhood: string;
  street: string;
  landUse: string;
  bedrooms: number | null;
  bathrooms: number | null;
  floor: number | null;
  floorCount: number | null;
  contactName: string;
  contactPhone: string;
  contactWhatsapp: string;
  contactEmail: string;
  ownerName: string;
  ownerPhone: string;
  extras: ListingExtras;
  latitude: number | null;
  longitude: number | null;
  parcelKey: string | null;
};

export type Listing = ListingInput & {
  id: string;
  parcelReferenceId: string | null;
  coverImageId: string | null;
  status: ListingStatus;
  publicationState: "draft" | "published";
  saleState: "open" | "sold";
  rentState: "open" | "rented";
  dataVersion: number;
  priceAmount: number | null;
  currency: string | null;
  locationText: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export class ListingError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

const listingSelect = `
  SELECT id, title, description, offer_mode AS offerType, property_type AS propertyType, status,
    publication_state AS publicationState,
    price_amount AS priceAmount, currency, area_square_meters AS areaSquareMeters,
    location_text AS locationText, contact_name AS contactName, contact_phone AS contactPhone,
    owner_name AS ownerName, owner_phone AS ownerPhone,
    sale_price AS salePrice, sale_currency AS saleCurrency, rent_price AS rentPrice,
    rent_currency AS rentCurrency, rent_term_months AS rentTermMonths,
    sale_state AS saleState, rent_state AS rentState, governorate, city, neighborhood, street,
    land_use AS landUse, bedrooms, bathrooms, floor, floor_count AS floorCount,
    contact_whatsapp AS contactWhatsapp, contact_email AS contactEmail, data_version AS dataVersion,
    latitude, longitude, parcel_reference_id AS parcelReferenceId,
    (SELECT geometry_version || ':' || parcel_key FROM parcel_references WHERE id = listings.parcel_reference_id) AS parcelKey,
    (SELECT id FROM listing_images WHERE listing_id = listings.id ORDER BY position, created_at, rowid LIMIT 1) AS coverImageId,
    (SELECT extras_json FROM listing_extra_details WHERE listing_id = listings.id) AS extrasJson,
    version, created_at AS createdAt, updated_at AS updatedAt
  FROM listings
`;

function brokerOrganization(userId: string, write = false): string {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && !(access.state === "expired" && !write)) {
    throw new ListingError(write ? "A current subscription is required to change listings." : "Broker access required.", 403);
  }
  return access.organizationId;
}

function stringField(value: unknown, label: string, max: number, min = 0): string {
  if (typeof value !== "string") throw new ListingError(`${label} is required.`, 400);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new ListingError(`${label} must be ${min}-${max} characters.`, 400);
  }
  return normalized;
}

function optionalNumber(value: unknown, label: string, max: number, integer = false): number | null {
  if (value === null || value === "" || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > max ||
    (integer && !Number.isInteger(value))) {
    throw new ListingError(`${label} must be a positive ${integer ? "whole number" : "number"}.`, 400);
  }
  return value;
}

function optionalInteger(value: unknown, label: string, max = 1000): number | null {
  if (value === null || value === "" || value === undefined) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > max) {
    throw new ListingError(`${label} must be a whole number from 0 to ${max}.`, 400);
  }
  return value;
}

function priceCurrency(value: unknown, label: string): "SYP" | "USD" {
  if (value !== "SYP" && value !== "USD") throw new ListingError(`Choose SYP or USD for ${label}.`, 400);
  return value;
}

function isDraftSave(value: unknown) {
  return !!value && typeof value === "object" && "saveAsDraft" in value && value.saveAsDraft === true;
}

export function parseListingInput(value: unknown, draft = false): ListingInput {
  if (!value || typeof value !== "object") throw new ListingError("Invalid listing data.", 400);
  const data: Record<string, unknown> = {
    ...(draft ? { offerType: "sale", propertyType: "apartment", saleCurrency: "SYP", rentCurrency: "SYP",
      rentTermMonths: 1, governorate: "", city: "", neighborhood: "", contactName: "", contactPhone: "" } : {}),
    ...value,
  };
  const offerType = data.offerType;
  if (offerType !== "sale" && offerType !== "rent" && offerType !== "both" && offerType !== "share") throw new ListingError("Choose a valid offer type.", 400);
  const propertyTypes = new Set(["land", "apartment", "house", "shop", "office", "building", "warehouse", "other"]);
  if (!propertyTypes.has(String(data.propertyType))) throw new ListingError("Choose a property type.", 400);
  const sale = offerType === "sale" || offerType === "both" || offerType === "share";
  const rent = offerType === "rent" || offerType === "both";
  const salePrice = sale ? optionalNumber(data.salePrice, "Sale price", 2_000_000_000_000, true) : null;
  const rentPrice = rent ? optionalNumber(data.rentPrice, "Rent price", 2_000_000_000_000, true) : null;
  if (!draft && sale && salePrice === null) throw new ListingError("Sale price is required.", 400);
  if (!draft && rent && rentPrice === null) throw new ListingError("Rent price is required.", 400);
  const rentTermMonths = rent ? optionalInteger(data.rentTermMonths, "Rent term", 36) : null;
  if (rent && ![1, 3, 6, 12, 24, 36].includes(rentTermMonths ?? 0)) throw new ListingError("Choose a rent term.", 400);
  const areaSquareMeters = optionalNumber(data.areaSquareMeters, "Area", 1_000_000_000);
  if (!draft && areaSquareMeters === null) throw new ListingError("Area is required.", 400);
  const propertyType = data.propertyType as PropertyType;
  const landUse = stringField(data.landUse ?? "", "Land use", 120, !draft && propertyType === "land" ? 2 : 0);
  const bedrooms = optionalInteger(data.bedrooms, "Bedrooms");
  const bathrooms = optionalInteger(data.bathrooms, "Bathrooms");
  const floor = optionalInteger(data.floor, "Floor");
  const floorCount = optionalInteger(data.floorCount, "Floor count");
  if (!draft && (propertyType === "apartment" || propertyType === "house") && (bedrooms === null || bathrooms === null)) {
    throw new ListingError("Bedrooms and bathrooms are required for this property type.", 400);
  }
  if (!draft && ["apartment", "shop", "office"].includes(propertyType) && floor === null) {
    throw new ListingError("Floor is required for this property type.", 400);
  }
  if (!draft && ["house", "building"].includes(propertyType) && floorCount === null) {
    throw new ListingError("Floor count is required for this property type.", 400);
  }
  let extras: ListingExtras;
  try { extras = parseListingExtras(data.extras, propertyType); }
  catch (error) { throw new ListingError(error instanceof Error ? error.message : "Invalid property details.", 400); }
  const latitude = data.latitude === null || data.latitude === undefined ? null : data.latitude;
  const longitude = data.longitude === null || data.longitude === undefined ? null : data.longitude;
  if ((latitude === null) !== (longitude === null) ||
    (latitude !== null && (typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
    (longitude !== null && (typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180))) {
    throw new ListingError("Choose a valid map pin.", 400);
  }
  const parcelKey = data.parcelKey === null || data.parcelKey === undefined ? null : data.parcelKey;
  if (parcelKey !== null && (typeof parcelKey !== "string" ||
    latitude === null || longitude === null || !isParcelNearPin(parcelKey, latitude as number, longitude as number))) {
    throw new ListingError("Choose a parcel near the map pin again.", 400);
  }
  return {
    title: stringField(data.title, "Title", 120, draft ? 1 : 3),
    description: stringField(data.description ?? "", "Notes", 5000),
    offerType,
    propertyType,
    salePrice,
    saleCurrency: sale ? priceCurrency(data.saleCurrency, "sale") : null,
    rentPrice,
    rentCurrency: rent ? priceCurrency(data.rentCurrency, "rent") : null,
    rentTermMonths,
    areaSquareMeters,
    governorate: stringField(data.governorate, "Governorate", 100, draft ? 0 : 2),
    city: stringField(data.city, "City or town", 100, draft ? 0 : 2),
    neighborhood: stringField(data.neighborhood, "Neighborhood", 100, draft ? 0 : 2),
    street: stringField(data.street ?? "", "Street", 160),
    landUse,
    bedrooms,
    bathrooms,
    floor,
    floorCount,
    contactName: stringField(data.contactName, "Contact name", 120, draft ? 0 : 2),
    contactPhone: stringField(data.contactPhone, "Contact phone", 40, draft ? 0 : 5),
    contactWhatsapp: stringField(data.contactWhatsapp ?? "", "WhatsApp", 40),
    contactEmail: stringField(data.contactEmail ?? "", "Contact email", 254),
    ownerName: stringField(data.ownerName ?? "", "Owner name", 120),
    ownerPhone: stringField(data.ownerPhone ?? "", "Owner phone", 40),
    extras,
    latitude: latitude as number | null,
    longitude: longitude as number | null,
    parcelKey: parcelKey as string | null,
  };
}

function referenceIdFor(key: string | null): string | null {
  if (!key) return null;
  const parcel = parcelForKey(key);
  if (!parcel) throw new ListingError("Parcel data changed. Choose the parcel again.", 409);
  const [geometryVersion, parcelKey] = key.split(":");
  const existing = db.prepare("SELECT id FROM parcel_references WHERE source_file = ? AND parcel_key = ? AND geometry_version = ?")
    .get("new.dxf", parcelKey, geometryVersion) as { id: string } | undefined;
  if (existing) return existing.id;
  const id = randomUUID();
  db.prepare("INSERT INTO parcel_references (id, source_file, parcel_key, parcel_number, geometry_version) VALUES (?, ?, ?, ?, ?)")
    .run(id, "new.dxf", parcelKey, parcel.number, geometryVersion);
  return id;
}

function audit(userId: string, organizationId: string, listingId: string, action: string, details: object) {
  db.prepare(`
    INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
    VALUES (?, ?, ?, ?, 'listing', ?, ?)
  `).run(randomUUID(), userId, organizationId, action, listingId, JSON.stringify(details));
}

export function getListingForUser(userId: string, listingId: string): Listing | undefined {
  return getOrganizationListing(brokerOrganization(userId), listingId);
}

export function getOrganizationListing(organizationId: string, listingId: string): Listing | undefined {
  const row = db.prepare(`${listingSelect} WHERE id = ? AND organization_id = ?`)
    .get(listingId, organizationId) as (Omit<Listing, "extras"> & { extrasJson: string | null }) | undefined;
  return row ? { ...row, extras: row.extrasJson ? JSON.parse(row.extrasJson) as ListingExtras : {} } : undefined;
}

export type MapListing = Pick<Listing, "id" | "title" | "status" | "publicationState" | "offerType" |
  "latitude" | "longitude" | "salePrice" | "saleCurrency" | "rentPrice" | "rentCurrency" | "rentTermMonths"> & {
  parcelIndex: number | null;
};

export function mapListingsForUser(userId: string): MapListing[] {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && access.state !== "expired") return [];
  const rows = db.prepare(`
    SELECT l.id, l.title, l.status, l.publication_state AS publicationState, l.offer_mode AS offerType,
      l.latitude, l.longitude, l.sale_price AS salePrice, l.sale_currency AS saleCurrency,
      l.rent_price AS rentPrice, l.rent_currency AS rentCurrency, l.rent_term_months AS rentTermMonths,
      p.geometry_version || ':' || p.parcel_key AS parcelKey
    FROM listings l LEFT JOIN parcel_references p ON p.id = l.parcel_reference_id
    WHERE l.organization_id = ? AND l.status != 'archived'
      AND ((l.latitude IS NOT NULL AND l.longitude IS NOT NULL) OR p.id IS NOT NULL)
    ORDER BY l.updated_at DESC
  `).all(access.organizationId) as (Omit<MapListing, "parcelIndex"> & { parcelKey: string | null })[];
  return rows.map(({ parcelKey, ...listing }) => ({
    ...listing,
    // Never use an index from an older drawing against the current map.
    parcelIndex: parcelKey && parcelForKey(parcelKey) ? Number(parcelKey.split(":")[1]) : null,
  }));
}

export function listListingsForUser(userId: string, query: string, status: ListingStatus | "all", page: number,
  publication: "all" | "draft" | "published" = "all") {
  return searchListingsForUser(userId, parseFilters({ q: query, status, publication }), page);
}

export function searchListingsForUser(userId: string, filters: Filters, page: number, rate?: number) {
  const organizationId = brokerOrganization(userId);
  const safePage = Number.isInteger(page) && page > 0 ? Math.min(page, 10_000) : 1;
  const { where, params, countParams, order } = listingQuery(organizationId, filters, rate);
  const count = (db.prepare(`SELECT count(*) AS count FROM listings WHERE ${where}`).get(countParams) as { count: number }).count;
  const rows = db.prepare(`${listingSelect} WHERE ${where} ORDER BY ${order} LIMIT 20 OFFSET $offset`)
    .all({ ...params, $offset: (safePage - 1) * 20 }) as (Omit<Listing, "extras"> & { extrasJson: string | null })[];
  return { items: rows.map((row) => ({ ...row, extras: row.extrasJson ? JSON.parse(row.extrasJson) as ListingExtras : {} })),
    count, page: safePage, pageCount: Math.max(1, Math.ceil(count / 20)) };
}

export function duplicateListing(userId: string, phone: string, key: string, except = "") {
  const org = brokerOrganization(userId, true);
  const normalized = ownerNumber(phone);
  if (!normalized || !key) return null;
  return db.prepare(`SELECT l.id, l.title FROM listings l JOIN parcel_references p ON p.id = l.parcel_reference_id
    WHERE l.organization_id = ? AND l.id <> ? AND p.geometry_version || ':' || p.parcel_key = ?
      AND owner_number(l.owner_phone) = ? ORDER BY l.updated_at DESC LIMIT 1`).get(org, except, key, normalized) ?? null;
}

export function createListing(userId: string, value: unknown): Listing {
  const organizationId = brokerOrganization(userId, true);
  const input = parseListingInput(value, isDraftSave(value));
  const id = randomUUID();
  db.exec("BEGIN IMMEDIATE");
  try {
    // Recheck under the write lock so a concurrent suspension cannot create a listing.
    brokerOrganization(userId, true);
    const primaryPrice = input.offerType === "rent" ? input.rentPrice : input.salePrice;
    const primaryCurrency = input.offerType === "rent" ? input.rentCurrency : input.saleCurrency;
    db.prepare(`
      INSERT INTO listings (id, organization_id, created_by_user_id, title, description, offer_type,
        price_amount, currency, area_square_meters, location_text, contact_name, contact_phone,
        property_type, offer_mode, sale_price, sale_currency, rent_price, rent_currency, rent_term_months,
        governorate, city, neighborhood, street, land_use, bedrooms, bathrooms, floor, floor_count,
        contact_whatsapp, contact_email, owner_name, owner_phone, latitude, longitude, parcel_reference_id, data_version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(id, organizationId, userId, input.title, input.description, input.offerType === "rent" ? "rent" : "sale",
      primaryPrice, primaryCurrency, input.areaSquareMeters,
      [input.neighborhood, input.city, input.governorate].filter(Boolean).join(", "), input.contactName, input.contactPhone,
      input.propertyType, input.offerType, input.salePrice, input.saleCurrency, input.rentPrice, input.rentCurrency,
      input.rentTermMonths, input.governorate, input.city, input.neighborhood, input.street, input.landUse,
      input.bedrooms, input.bathrooms, input.floor, input.floorCount, input.contactWhatsapp, input.contactEmail,
      input.ownerName, input.ownerPhone, input.latitude, input.longitude, referenceIdFor(input.parcelKey));
    db.prepare("INSERT INTO listing_extra_details (listing_id, extras_json) VALUES (?, ?)")
      .run(id, JSON.stringify(input.extras));
    audit(userId, organizationId, id, "listing.created", {});
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return getListingForUser(userId, id)!;
}

export function updateListing(userId: string, listingId: string, expectedVersion: number, value: unknown): Listing {
  const organizationId = brokerOrganization(userId, true);
  const draft = isDraftSave(value);
  const input = parseListingInput(value, draft);
  db.exec("BEGIN IMMEDIATE");
  try {
    brokerOrganization(userId, true);
    const current = db.prepare("SELECT version, status, offer_mode AS offerType, publication_state AS publication FROM listings WHERE id = ? AND organization_id = ?")
      .get(listingId, organizationId) as { version: number; status: ListingStatus; offerType: OfferType; publication: string } | undefined;
    if (!current) throw new ListingError("Listing not found.", 404);
    if (draft && current.publication !== "draft") throw new ListingError("Only private drafts can be autosaved.", 409);
    if (current.version !== expectedVersion) throw new ListingError("Listing changed. Refresh and try again.", 409);
    if ((current.status === "sold" && input.offerType !== current.offerType) ||
      (current.status === "rented" && input.offerType !== current.offerType)) {
      throw new ListingError("Make the listing available before changing its offer type.", 400);
    }
    const primaryPrice = input.offerType === "rent" ? input.rentPrice : input.salePrice;
    const primaryCurrency = input.offerType === "rent" ? input.rentCurrency : input.saleCurrency;
    db.prepare(`
      UPDATE listings SET title = ?, description = ?, offer_type = ?, price_amount = ?, currency = ?,
        area_square_meters = ?, location_text = ?, contact_name = ?, contact_phone = ?,
        property_type = ?, offer_mode = ?, sale_price = ?, sale_currency = ?, rent_price = ?, rent_currency = ?,
        rent_term_months = ?, governorate = ?, city = ?, neighborhood = ?, street = ?, land_use = ?,
        bedrooms = ?, bathrooms = ?, floor = ?, floor_count = ?, contact_whatsapp = ?, contact_email = ?,
        owner_name = ?, owner_phone = ?,
        latitude = ?, longitude = ?, parcel_reference_id = ?, data_version = 1,
        version = version + 1, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND organization_id = ?
    `).run(input.title, input.description, input.offerType === "rent" ? "rent" : "sale", primaryPrice, primaryCurrency,
      input.areaSquareMeters, [input.neighborhood, input.city, input.governorate].filter(Boolean).join(", "),
      input.contactName, input.contactPhone, input.propertyType, input.offerType, input.salePrice, input.saleCurrency,
      input.rentPrice, input.rentCurrency, input.rentTermMonths, input.governorate, input.city, input.neighborhood,
      input.street, input.landUse, input.bedrooms, input.bathrooms, input.floor, input.floorCount,
      input.contactWhatsapp, input.contactEmail, input.ownerName, input.ownerPhone,
      input.latitude, input.longitude, referenceIdFor(input.parcelKey), listingId, organizationId);
    db.prepare(`
      INSERT INTO listing_extra_details (listing_id, extras_json) VALUES (?, ?)
      ON CONFLICT(listing_id) DO UPDATE SET extras_json = excluded.extras_json
    `).run(listingId, JSON.stringify(input.extras));
    audit(userId, organizationId, listingId, "listing.updated", {});
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return getListingForUser(userId, listingId)!;
}

export function changeListingStatus(userId: string, listingId: string, expectedVersion: number, status: ListingStatus): Listing {
  const organizationId = brokerOrganization(userId, true);
  db.exec("BEGIN IMMEDIATE");
  try {
    brokerOrganization(userId, true);
    const current = db.prepare("SELECT status, offer_mode AS offerType, sale_state AS saleState, rent_state AS rentState, version FROM listings WHERE id = ? AND organization_id = ?")
      .get(listingId, organizationId) as { status: ListingStatus; offerType: OfferType; saleState: string; rentState: string; version: number } | undefined;
    if (!current) throw new ListingError("Listing not found.", 404);
    if (current.version !== expectedVersion) throw new ListingError("Listing changed. Refresh and try again.", 409);
    const allowed = current.status === "archived" ? ["available"] :
      current.status === "sold" ? ["available", "archived"] :
        ["available", "archived", ...(current.offerType !== "rent" ? ["sold"] : []),
          ...(current.offerType === "rent" || current.offerType === "both" ? ["rented"] : [])];
    if (!allowed.includes(status)) throw new ListingError("This status change is not allowed.", 400);
    const saleState = status === "sold" ? "sold" : status === "available" ? "open" : current.saleState;
    const rentState = status === "rented" || status === "sold" ? "rented" : status === "available" ? "open" : current.rentState;
    db.prepare("UPDATE listings SET status = ?, sale_state = ?, rent_state = ?, version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ?")
      .run(status, saleState, rentState, listingId, organizationId);
    audit(userId, organizationId, listingId, "listing.status_changed", { previousStatus: current.status, status });
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return getListingForUser(userId, listingId)!;
}

export function publishListing(userId: string, listingId: string, expectedVersion: number): Listing {
  const organizationId = brokerOrganization(userId, true);
  db.exec("BEGIN IMMEDIATE");
  try {
    brokerOrganization(userId, true);
    const current = getListingForUser(userId, listingId);
    if (!current) throw new ListingError("Listing not found.", 404);
    if (current.version !== expectedVersion) throw new ListingError("Listing changed. Refresh and try again.", 409);
    if (current.publicationState === "published") throw new ListingError("Listing is already published.", 409);
    if (current.status === "archived") throw new ListingError("Restore the listing before publishing.", 400);
    if (current.dataVersion < 1) throw new ListingError("Review and save this legacy listing before publishing.", 400);
    parseListingInput(current);
    const images = (db.prepare("SELECT count(*) AS count FROM listing_images WHERE listing_id = ?")
      .get(listingId) as { count: number }).count;
    if (images < 1) throw new ListingError("Add at least one photo before publishing.", 400);
    db.prepare(`
      UPDATE listings SET publication_state = 'published', version = version + 1,
        updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ?
    `).run(listingId, organizationId);
    audit(userId, organizationId, listingId, "listing.published", {});
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return getListingForUser(userId, listingId)!;
}
