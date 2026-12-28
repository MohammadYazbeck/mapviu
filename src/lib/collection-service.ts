import { randomBytes, randomUUID } from "node:crypto";
import { db } from "./db";
import { getBrokerAccess } from "./broker-access";
import { getOrganizationListing } from "./listing-service";
import { readStoredImage } from "./image-service";
import { readStoredBrokerPhoto } from "./broker-profile-photo";
import { clientListing, decrypt, encrypt, hash, orderedImages, previewShare, ShareError, validHours } from "./share-service";
import {
  collectionLimit, visibilityKeys, type CollectionDraft, type CollectionItem, type CollectionOrder,
  type CollectionProperty, type PropertyCollection, type Visibility,
} from "./collections";

function organization(userId: string, write = false) {
  const access = getBrokerAccess(userId);
  if (access.state === "active" || (!write && access.state === "expired")) return access.organizationId;
  throw new ShareError("Broker access required.", 403);
}

function invalid(): never { throw new ShareError("Invalid collection settings.", 400); }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function flags(value: unknown) {
  const input = object(value);
  const output: Partial<Visibility> = {};
  for (const key of visibilityKeys) {
    if (!(key in input)) continue;
    if (typeof input[key] !== "boolean") invalid();
    output[key] = input[key];
  }
  return output;
}

export function parseCollection(value: unknown): CollectionDraft {
  const input = object(value);
  const visibility = flags(input.visibility);
  if (visibilityKeys.some(key => visibility[key] === undefined)) invalid();
  if (typeof input.title !== "string" || input.title.trim().length > 120 ||
    (input.orderId !== null && typeof input.orderId !== "string") ||
    !Array.isArray(input.items) || input.items.length < 1 || input.items.length > collectionLimit) invalid();
  const ids = new Set<string>();
  const items = input.items.map(entry => {
    const item = object(entry);
    if (typeof item.listingId !== "string" || !item.listingId || ids.has(item.listingId)) invalid();
    ids.add(item.listingId);
    return { listingId: item.listingId, overrides: flags(item.overrides) };
  });
  return { title: input.title.trim(), orderId: input.orderId, items, visibility: visibility as Visibility };
}

type Row = Pick<PropertyCollection, "id" | "orderId" | "title" | "expiresAt" | "revokedAt" | "version"> & {
  visibilityJson: string; tokenEncrypted: string;
};
const columns = `id, order_id AS orderId, title, visibility_json AS visibilityJson, token_encrypted AS tokenEncrypted,
  expires_at AS expiresAt, revoked_at AS revokedAt, version`;
function hydrate(row: Row): PropertyCollection {
  const { visibilityJson, tokenEncrypted, ...info } = row;
  const items = db.prepare(`SELECT listing_id AS listingId, overrides_json AS overridesJson
    FROM property_collection_items WHERE collection_id = ? ORDER BY position`).all(row.id) as { listingId: string; overridesJson: string }[];
  return { ...info, token: decrypt(tokenEncrypted), visibility: JSON.parse(visibilityJson),
    items: items.map(item => ({ listingId: item.listingId, overrides: JSON.parse(item.overridesJson) })) };
}

const available = `l.status = 'available' AND l.publication_state = 'published' AND l.data_version > 0
  AND EXISTS (SELECT 1 FROM listing_images WHERE listing_id = l.id)`;

export function collectionWorkspace(userId: string) {
  const org = organization(userId);
  const rows = db.prepare(`SELECT ${columns} FROM property_collections WHERE organization_id = ?
    ORDER BY updated_at DESC, rowid DESC`).all(org) as Row[];
  const properties = db.prepare(`SELECT l.id, l.title, l.location_text AS locationText, (${available}) AS available,
    (SELECT i.id FROM listing_images i WHERE i.listing_id = l.id ORDER BY i.position, i.created_at, i.rowid LIMIT 1) AS cover
    FROM listings l WHERE l.organization_id = ? AND (l.publication_state = 'published' OR
      EXISTS (SELECT 1 FROM property_collection_items WHERE listing_id = l.id)) ORDER BY l.updated_at DESC`)
    .all(org) as CollectionProperty[];
  const orders = db.prepare(`SELECT id, listing_name AS title, client_name AS client FROM broker_orders
    WHERE organization_id = ? ORDER BY updated_at DESC`).all(org) as CollectionOrder[];
  return { initialTime: Date.now(), collections: rows.map(hydrate), properties: properties.map(p => ({ ...p })), orders: orders.map(o => ({ ...o })) };
}

function expiration(hours: unknown) {
  if (typeof hours !== "number" || !validHours.has(hours)) invalid();
  return new Date(Date.now() + hours * 3600000).toISOString();
}

export function changeCollection(userId: string, value: unknown): PropertyCollection {
  const body = object(value);
  const action = body.action;
  if (action !== "create" && action !== "edit" && action !== "extend" && action !== "revoke") invalid();
  const id = action === "create" ? randomUUID() : body.id;
  if (typeof id !== "string") invalid();
  db.exec("BEGIN IMMEDIATE");
  try {
    const org = organization(userId, true);
    const read = () => db.prepare(`SELECT ${columns} FROM property_collections WHERE id = ? AND organization_id = ?`)
      .get(id, org) as Row | undefined;
    const current = read();
    if (action !== "create") {
      if (!current) throw new ShareError("Collection not found.", 404);
      if (current.revokedAt || current.version !== body.version) throw new ShareError("Collection changed. Refresh and try again.", 409);
    }
    if (action === "extend") {
      const expiry = expiration(body.hours);
      if (expiry <= current!.expiresAt) throw new ShareError("Choose a later expiration.", 400);
      db.prepare("UPDATE property_collections SET expires_at = ? WHERE id = ?").run(expiry, id);
    } else if (action === "revoke") {
      db.prepare("UPDATE property_collections SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
    } else {
      const draft = parseCollection(body.draft);
      if (draft.orderId !== null && !db.prepare("SELECT 1 FROM broker_orders WHERE id = ? AND organization_id = ?")
        .get(draft.orderId, org)) throw new ShareError("Request not found.", 404);
      // An existing unavailable property can remain in the broker's list, but never appears publicly.
      const check = db.prepare(`SELECT 1 FROM listings l WHERE l.id = ? AND l.organization_id = ? AND
        ((${available}) OR EXISTS (SELECT 1 FROM property_collection_items WHERE collection_id = ? AND listing_id = l.id))`);
      for (const item of draft.items) {
        if (!check.get(item.listingId, org, id)) throw new ShareError("Choose available published properties with photos.", 400);
      }
      const settings = JSON.stringify(draft.visibility);
      if (action === "create") {
        const token = randomBytes(32).toString("base64url");
        db.prepare(`INSERT INTO property_collections
          (id, organization_id, created_by, title, order_id, visibility_json, token_hash, token_encrypted, expires_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(id, org, userId, draft.title, draft.orderId, settings, hash(token), encrypt(token), expiration(body.hours));
      } else {
        db.prepare("UPDATE property_collections SET title = ?, order_id = ?, visibility_json = ? WHERE id = ?")
          .run(draft.title, draft.orderId, settings, id);
        db.prepare("DELETE FROM property_collection_items WHERE collection_id = ?").run(id);
      }
      const add = db.prepare("INSERT INTO property_collection_items (collection_id, listing_id, position, overrides_json) VALUES (?, ?, ?, ?)");
      draft.items.forEach((item, index) => add.run(id, item.listingId, index, JSON.stringify(item.overrides)));
    }
    if (current) db.prepare("UPDATE property_collections SET version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);
    db.prepare(`INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id)
      VALUES (?, ?, ?, ?, 'collection', ?)`).run(randomUUID(), userId, org, "collection." + action, id);
    const result = hydrate(read()!);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

// All public requests, including direct media URLs, recheck current membership and availability.
function visibleItems(token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = db.prepare(`SELECT c.id, c.organization_id AS org, c.title, c.visibility_json AS defaults
    FROM property_collections c JOIN broker_organizations o ON o.id = c.organization_id
    WHERE c.token_hash = ? AND c.revoked_at IS NULL AND c.expires_at > ? AND o.status = 'active'`)
    .get(hash(token), new Date().toISOString()) as { id: string; org: string; title: string; defaults: string } | undefined;
  if (!row) return null;
  const items = db.prepare(`SELECT l.id, i.overrides_json AS overrides, p.storage_key AS photo FROM property_collection_items i
    JOIN listings l ON l.id = i.listing_id LEFT JOIN broker_profile_photos p ON p.user_id = l.created_by_user_id
    WHERE i.collection_id = ? AND l.organization_id = ? AND ${available} ORDER BY i.position`)
    .all(row.id, row.org) as { id: string; overrides: string; photo: string | null }[];
  const defaults = JSON.parse(row.defaults);
  return { title: row.title, org: row.org, items: items.map(item => ({
    ...item, visibility: { ...defaults, ...JSON.parse(item.overrides) } as Visibility,
  })) };
}

export function publicCollection(token: string, selected?: string) {
  const collection = visibleItems(token);
  if (!collection) return null;
  const items = collection.items.filter(item => !selected || item.id === selected).flatMap(item => {
    const row = getOrganizationListing(collection.org, item.id);
    if (!row || row.status !== "available" || row.publicationState !== "published") return [];
    const base = `/api/collections/${token}/${item.id}/`;
    const listing = clientListing(row, item.visibility, !!item.photo);
    return [{ id: item.id, listing, images: orderedImages(item.id).map(id => base + id),
      brokerPhoto: listing.brokerPhotoAvailable ? base + "broker" : null }];
  });
  return { title: collection.title, items };
}

export async function collectionImage(token: string, listingId: string, imageId: string) {
  const item = visibleItems(token)?.items.find(entry => entry.id === listingId);
  if (!item) return null;
  if (imageId === "broker") return item.photo && item.visibility.showContact ? readStoredBrokerPhoto(item.photo) : null;
  const image = db.prepare("SELECT storage_key AS key FROM listing_images WHERE listing_id = ? AND id = ?")
    .get(listingId, imageId) as { key: string } | undefined;
  return image ? readStoredImage(image.key) : null;
}

export async function previewCollection(userId: string, draft: CollectionDraft) {
  const org = organization(userId, true);
  const check = db.prepare(`SELECT 1 FROM listings l WHERE l.id = ? AND l.organization_id = ? AND ${available}`);
  const items = await Promise.all(draft.items.filter(item => check.get(item.listingId, org))
    .map(async (item: CollectionItem) => ({
      id: item.listingId, ...await previewShare(userId, item.listingId, { ...draft.visibility, ...item.overrides }),
    })));
  return { title: draft.title, items };
}
