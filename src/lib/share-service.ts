import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";
import { readStoredBrokerPhoto } from "@/lib/broker-profile-photo";
import { readStoredImage } from "@/lib/image-service";
import { getListingForUser, type Listing } from "@/lib/listing-service";
import type { ListingExtras } from "@/lib/listing-extras";
import { shareDescription } from "./share-description";

export const validHours = new Set([1, 24, 168]);

export class ShareError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export function hash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function encryptionKey(): Buffer {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("BETTER_AUTH_SECRET is required for share links.");
  return createHash("sha256").update(`mapviu-share-links:${secret}`).digest();
}

export function encrypt(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

export function decrypt(value: string): string {
  const bytes = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

function brokerListing(userId: string, listingId: string, write = false): { organizationId: string; listing: Listing } {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && !(access.state === "expired" && !write)) {
    throw new ShareError(write ? "A current subscription is required to change share links." : "Broker access required.", 403);
  }
  const listing = getListingForUser(userId, listingId);
  if (!listing) throw new ShareError("Listing not found.", 404);
  return { organizationId: access.organizationId, listing };
}

export type ShareLink = {
  descriptions: { ar: string; en: string };
  id: string;
  token: string;
  expiresAt: string;
  maxViews: number | null;
  viewCount: number;
  revokedAt: string | null;
  createdAt: string;
  unavailable: boolean;
  showPrice: boolean;
  showContact: boolean;
  showLocation: boolean;
};

function withDescriptions(listing: Listing, link: Omit<ShareLink, "descriptions">): ShareLink {
  const visible = clientListing(listing, link, false);
  return { ...link, descriptions: { ar: shareDescription(visible, "ar"), en: shareDescription(visible, "en") } };
}

export function listShareLinksForUser(userId: string, listingId: string): ShareLink[] {
  const { listing } = brokerListing(userId, listingId);
  const rows = db.prepare(`
    SELECT id, token_encrypted AS tokenEncrypted, expires_at AS expiresAt,
      max_views AS maxViews, view_count AS viewCount, revoked_at AS revokedAt, created_at AS createdAt,
      show_price AS showPrice, show_contact AS showContact, show_location AS showLocation
    FROM share_links WHERE listing_id = ? ORDER BY created_at DESC, rowid DESC
  `).all(listingId) as (Omit<ShareLink, "descriptions" | "token" | "unavailable" | "showPrice" | "showContact" | "showLocation"> & {
    tokenEncrypted: string; showPrice: number; showContact: number; showLocation: number;
  })[];
  return rows.map((row) => withDescriptions(listing, { id: row.id, token: decrypt(row.tokenEncrypted), expiresAt: row.expiresAt,
    maxViews: row.maxViews, viewCount: row.viewCount, revokedAt: row.revokedAt, createdAt: row.createdAt,
    showPrice: Boolean(row.showPrice), showContact: Boolean(row.showContact), showLocation: Boolean(row.showLocation),
    unavailable: listing.status === "archived" || listing.publicationState !== "published" || Boolean(row.revokedAt) ||
      Date.parse(row.expiresAt) <= Date.now() || (row.maxViews !== null && row.viewCount >= row.maxViews),
  }));
}

export function createShareLink(userId: string, listingId: string, hours: number, showPrice = true, showContact = true, showLocation = true): ShareLink {
  if (!validHours.has(hours) || typeof showPrice !== "boolean" || typeof showContact !== "boolean" || typeof showLocation !== "boolean") {
    throw new ShareError("Choose valid share settings.", 400);
  }
  const token = randomBytes(32).toString("base64url");
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  db.exec("BEGIN IMMEDIATE");
  try {
    const { organizationId, listing } = brokerListing(userId, listingId, true);
    if (listing.status === "archived") throw new ShareError("Archived listings cannot be shared.", 400);
    if (listing.publicationState !== "published") throw new ShareError("Publish this listing before creating a share link.", 400);
    if (listing.dataVersion === 0) throw new ShareError("Review and save this legacy listing before sharing.", 400);
    const imageCount = (db.prepare("SELECT count(*) AS count FROM listing_images WHERE listing_id = ?").get(listingId) as { count: number }).count;
    if (imageCount < 1) throw new ShareError("Add at least one photo before sharing.", 400);
    db.prepare(`
      INSERT INTO share_links (id, listing_id, token_hash, token_encrypted, expires_at, show_price, show_contact, show_location)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, listingId, hash(token), encrypt(token), expiresAt, Number(showPrice), Number(showContact), Number(showLocation));
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'share.created', 'listing', ?, ?)
    `).run(randomUUID(), userId, organizationId, listingId, JSON.stringify({ shareLinkId: id, expiresAt, showPrice, showContact, showLocation }));
    const result = withDescriptions(listing, { id, token, expiresAt, maxViews: null, viewCount: 0,
      revokedAt: null, createdAt: new Date().toISOString(), unavailable: false, showPrice, showContact, showLocation });
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function revokeShareLink(userId: string, listingId: string, shareLinkId: string): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    const { organizationId } = brokerListing(userId, listingId, true);
    const row = db.prepare("SELECT revoked_at AS revokedAt FROM share_links WHERE id = ? AND listing_id = ?")
      .get(shareLinkId, listingId) as { revokedAt: string | null } | undefined;
    if (!row) throw new ShareError("Share link not found.", 404);
    if (row.revokedAt) throw new ShareError("Share link is already revoked.", 409);
    db.prepare("UPDATE share_links SET revoked_at = ? WHERE id = ? AND listing_id = ?")
      .run(new Date().toISOString(), shareLinkId, listingId);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'share.revoked', 'listing', ?, ?)
    `).run(randomUUID(), userId, organizationId, listingId, JSON.stringify({ shareLinkId }));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export type SharedListing = {
  title: string;
  description: string;
  offerType: "sale" | "rent" | "both" | "share";
  propertyType: string;
  status: string;
  saleState: string;
  rentState: string;
  priceAmount: number | null;
  currency: string | null;
  salePrice: number | null;
  saleCurrency: string | null;
  rentPrice: number | null;
  rentCurrency: string | null;
  rentTermMonths: number | null;
  areaSquareMeters: number | null;
  locationText: string;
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
  extras: ListingExtras;
  latitude: number | null;
  longitude: number | null;
  showPrice: boolean;
  showContact: boolean;
  showLocation: boolean;
  brokerPhotoAvailable: boolean;
};

type Visibility = Pick<ShareLink, "showPrice" | "showContact" | "showLocation">;
type ClientFields = Omit<SharedListing, keyof Visibility | "brokerPhotoAvailable">;

// Explicitly allow only client fields for both previews and live visits.
export function clientListing(row: ClientFields, { showPrice, showContact, showLocation }: Visibility, hasPhoto: boolean): SharedListing {
  return {
    title: row.title, description: row.description, offerType: row.offerType, propertyType: row.propertyType,
    status: row.status, saleState: row.saleState, rentState: row.rentState,
    priceAmount: showPrice ? row.priceAmount : null, currency: showPrice ? row.currency : null,
    salePrice: showPrice ? row.salePrice : null, saleCurrency: showPrice ? row.saleCurrency : null,
    rentPrice: showPrice ? row.rentPrice : null, rentCurrency: showPrice ? row.rentCurrency : null,
    rentTermMonths: row.rentTermMonths,
    areaSquareMeters: row.areaSquareMeters, locationText: showLocation ? row.locationText : [row.neighborhood, row.city, row.governorate].filter(Boolean).join(", "),
    governorate: row.governorate, city: row.city, neighborhood: row.neighborhood, street: showLocation ? row.street : "",
    landUse: row.landUse, bedrooms: row.bedrooms, bathrooms: row.bathrooms, floor: row.floor, floorCount: row.floorCount,
    contactName: showContact ? row.contactName : "", contactPhone: showContact ? row.contactPhone : "",
    contactWhatsapp: showContact ? row.contactWhatsapp : "", contactEmail: showContact ? row.contactEmail : "",
    extras: row.extras,
    latitude: showLocation ? row.latitude : null, longitude: showLocation ? row.longitude : null,
    showPrice, showContact, showLocation,
    brokerPhotoAvailable: Boolean(showContact && row.contactName && hasPhoto),
  };
}

export function orderedImages(listingId: string) {
  return (db.prepare("SELECT id FROM listing_images WHERE listing_id = ? ORDER BY position, created_at, rowid")
      .all(listingId) as { id: string }[]).map((image) => image.id);
}

export async function previewShare(userId: string, listingId: string, visibility: Visibility) {
  const { listing } = brokerListing(userId, listingId, true);
  const photo = visibility.showContact && listing.contactName ? db.prepare(`
    SELECT p.storage_key AS storageKey FROM listings l
    JOIN broker_profile_photos p ON p.user_id = l.created_by_user_id WHERE l.id = ?
  `).get(listingId) as { storageKey: string } | undefined : null;
  const bytes = photo ? await readStoredBrokerPhoto(photo.storageKey) : null;
  return {
    listing: clientListing(listing, visibility, !!bytes),
    images: orderedImages(listingId).map(id => `/api/broker/listings/${listingId}/images/${id}`),
    brokerPhoto: bytes ? `data:image/webp;base64,${bytes.toString("base64")}` : null,
  };
}

export function consumeShareLink(token: string): { listing: SharedListing; imageIds: string[]; grant: string } | null {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db.prepare(`
      SELECT s.id AS shareLinkId, s.expires_at AS expiresAt, s.max_views AS maxViews,
        s.view_count AS viewCount, s.revoked_at AS revokedAt, l.id AS listingId,
        l.title, l.description, l.offer_mode AS offerType, l.property_type AS propertyType, l.status,
        l.publication_state AS publicationState,
        l.sale_state AS saleState, l.rent_state AS rentState,
        l.price_amount AS priceAmount, l.currency, l.area_square_meters AS areaSquareMeters,
        l.location_text AS locationText, l.contact_name AS contactName, l.contact_phone AS contactPhone,
        l.sale_price AS salePrice, l.sale_currency AS saleCurrency, l.rent_price AS rentPrice,
        l.rent_currency AS rentCurrency, l.rent_term_months AS rentTermMonths,
        l.governorate, l.city, l.neighborhood, l.street, l.land_use AS landUse,
        l.bedrooms, l.bathrooms, l.floor, l.floor_count AS floorCount,
        l.contact_whatsapp AS contactWhatsapp, l.contact_email AS contactEmail,
        l.latitude, l.longitude,
        (SELECT extras_json FROM listing_extra_details WHERE listing_id = l.id) AS extrasJson,
        s.show_price AS showPrice, s.show_contact AS showContact, s.show_location AS showLocation, o.status AS organizationStatus,
        (SELECT image_id FROM broker_profile_photos WHERE user_id = l.created_by_user_id) AS brokerPhotoId
      FROM share_links s
      JOIN listings l ON l.id = s.listing_id
      JOIN broker_organizations o ON o.id = l.organization_id
      WHERE s.token_hash = ?
    `).get(hash(token)) as (Omit<SharedListing, "showPrice" | "showContact" | "showLocation"> & {
      shareLinkId: string; listingId: string; expiresAt: string; maxViews: number | null;
      viewCount: number; revokedAt: string | null; showPrice: number; showContact: number; showLocation: number;
      publicationState: string; organizationStatus: string;
      extrasJson: string | null;
      brokerPhotoId: string | null;
    }) | undefined;
    if (!row || row.revokedAt || row.organizationStatus !== "active" || row.status === "archived" ||
      row.publicationState !== "published" ||
      Date.parse(row.expiresAt) <= Date.now()) {
      db.exec("ROLLBACK");
      return null;
    }
    db.prepare("UPDATE share_links SET view_count = view_count + 1 WHERE id = ?").run(row.shareLinkId);
    const grant = randomBytes(32).toString("base64url");
    const grantExpiry = new Date(Math.min(Date.now() + 30 * 60 * 1000, Date.parse(row.expiresAt))).toISOString();
    db.prepare("INSERT INTO share_visits (id, share_link_id, grant_hash, expires_at) VALUES (?, ?, ?, ?)")
      .run(randomUUID(), row.shareLinkId, hash(grant), grantExpiry);
    const imageIds = orderedImages(row.listingId);
    const listing = clientListing({ ...row, extras: row.extrasJson ? JSON.parse(row.extrasJson) : {} }, {
      showPrice: Boolean(row.showPrice), showContact: Boolean(row.showContact), showLocation: Boolean(row.showLocation),
    }, !!row.brokerPhotoId);
    db.exec("COMMIT");
    return { listing, imageIds, grant };
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

export async function readSharedImage(grant: string, imageId: string): Promise<Buffer | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(grant)) return null;
  const row = db.prepare(`
    SELECT i.storage_key AS storageKey, v.expires_at AS grantExpiresAt,
      s.expires_at AS linkExpiresAt, s.revoked_at AS revokedAt,
      l.status AS listingStatus, l.publication_state AS publicationState, o.status AS organizationStatus
    FROM share_visits v
    JOIN share_links s ON s.id = v.share_link_id
    JOIN listings l ON l.id = s.listing_id
    JOIN broker_organizations o ON o.id = l.organization_id
    JOIN listing_images i ON i.listing_id = l.id AND i.id = ?
    WHERE v.grant_hash = ?
  `).get(imageId, hash(grant)) as {
    storageKey: string; grantExpiresAt: string; linkExpiresAt: string; revokedAt: string | null;
    listingStatus: string; publicationState: string; organizationStatus: string;
  } | undefined;
  if (!row || row.revokedAt || row.listingStatus === "archived" || row.publicationState !== "published" ||
    row.organizationStatus !== "active" ||
    Date.parse(row.grantExpiresAt) <= Date.now() ||
    Date.parse(row.linkExpiresAt) <= Date.now()) return null;
  return readStoredImage(row.storageKey);
}

export async function readSharedBrokerPhoto(grant: string): Promise<Buffer | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(grant)) return null;
  const row = db.prepare(`
    SELECT p.storage_key AS storageKey, v.expires_at AS grantExpiresAt,
      s.expires_at AS linkExpiresAt, s.revoked_at AS revokedAt, s.show_contact AS showContact,
      l.status AS listingStatus, l.publication_state AS publicationState,
      o.status AS organizationStatus
    FROM share_visits v
    JOIN share_links s ON s.id = v.share_link_id
    JOIN listings l ON l.id = s.listing_id
    JOIN broker_organizations o ON o.id = l.organization_id
    JOIN broker_profile_photos p ON p.user_id = l.created_by_user_id
    WHERE v.grant_hash = ?
  `).get(hash(grant)) as {
    storageKey: string; grantExpiresAt: string; linkExpiresAt: string; revokedAt: string | null;
    showContact: number; listingStatus: string; publicationState: string; organizationStatus: string;
  } | undefined;
  if (!row || !row.showContact || row.revokedAt || row.listingStatus === "archived" ||
    row.publicationState !== "published" || row.organizationStatus !== "active" ||
    Date.parse(row.grantExpiresAt) <= Date.now() || Date.parse(row.linkExpiresAt) <= Date.now()) return null;
  return readStoredBrokerPhoto(row.storageKey);
}
