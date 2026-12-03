import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";
import { getListingForUser } from "@/lib/listing-service";

const uploadsPath = path.resolve(
  /* turbopackIgnore: true */ process.env.UPLOADS_PATH ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads"),
);
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedFormats = new Set(["jpeg", "png", "webp"]);
const maxInputBytes = 5 * 1024 * 1024;
const maxImages = 10;

export class ImageError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export type ListingImage = { id: string; position: number };

function organizationForListing(userId: string, listingId: string, write = false): string {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && !(access.state === "expired" && !write)) {
    throw new ImageError(write ? "A current subscription is required to change photos." : "Broker access required.", 403);
  }
  if (!getListingForUser(userId, listingId)) throw new ImageError("Listing not found.", 404);
  return access.organizationId;
}

export function listListingImages(userId: string, listingId: string): ListingImage[] {
  organizationForListing(userId, listingId);
  const rows = db.prepare("SELECT id, position FROM listing_images WHERE listing_id = ? ORDER BY position, created_at, rowid")
    .all(listingId) as ListingImage[];
  return rows.map((row) => ({ ...row }));
}

export async function addListingImage(userId: string, listingId: string, file: File): Promise<ListingImage> {
  organizationForListing(userId, listingId, true);
  if (!allowedTypes.has(file.type) || file.size < 1 || file.size > maxInputBytes) {
    throw new ImageError("Choose a JPEG, PNG, or WebP image up to 5 MB.", 400);
  }

  const source = Buffer.from(await file.arrayBuffer());
  let output: Buffer;
  try {
    const processor = sharp(source, { limitInputPixels: 40_000_000, failOn: "error" });
    const metadata = await processor.metadata();
    if (!allowedFormats.has(metadata.format) || (metadata.pages ?? 1) !== 1) {
      throw new ImageError("Unsupported image content.", 400);
    }
    output = await processor.rotate().resize({ width: 2200, height: 2200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
  } catch (error) {
    if (error instanceof ImageError) throw error;
    throw new ImageError("Image could not be processed.", 400);
  }

  const id = randomUUID();
  const storageKey = `${id}.webp`;
  await mkdir(uploadsPath, { recursive: true });
  await writeFile(path.join(/* turbopackIgnore: true */ uploadsPath, storageKey), output, { flag: "wx" });

  try {
    db.exec("BEGIN IMMEDIATE");
    const organizationId = organizationForListing(userId, listingId, true);
    const row = db.prepare("SELECT count(*) AS count, coalesce(max(position), -1) AS lastPosition FROM listing_images WHERE listing_id = ?")
      .get(listingId) as { count: number; lastPosition: number };
    if (row.count >= maxImages) throw new ImageError("A listing can have at most 10 photos.", 400);
    const position = row.lastPosition + 1;
    db.prepare("INSERT INTO listing_images (id, listing_id, storage_key, position) VALUES (?, ?, ?, ?)")
      .run(id, listingId, storageKey, position);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'listing.image_added', 'listing', ?, ?)
    `).run(randomUUID(), userId, organizationId, listingId, JSON.stringify({ imageId: id }));
    db.exec("COMMIT");
    return { id, position };
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    await unlink(path.join(/* turbopackIgnore: true */ uploadsPath, storageKey)).catch(() => {});
    throw error;
  }
}

export async function readListingImage(userId: string, listingId: string, imageId: string): Promise<Buffer> {
  organizationForListing(userId, listingId);
  const row = db.prepare("SELECT storage_key AS storageKey FROM listing_images WHERE id = ? AND listing_id = ?")
    .get(imageId, listingId) as { storageKey: string } | undefined;
  if (!row) throw new ImageError("Photo not found.", 404);
  return readFile(path.join(/* turbopackIgnore: true */ uploadsPath, row.storageKey));
}

export async function readStoredImage(storageKey: string): Promise<Buffer> {
  if (!/^[0-9a-f-]{36}\.webp$/.test(storageKey)) throw new ImageError("Photo not found.", 404);
  return readFile(path.join(/* turbopackIgnore: true */ uploadsPath, storageKey));
}

export async function removeListingImage(userId: string, listingId: string, imageId: string): Promise<void> {
  db.exec("BEGIN IMMEDIATE");
  let storageKey: string;
  try {
    const organizationId = organizationForListing(userId, listingId, true);
    const row = db.prepare("SELECT storage_key AS storageKey FROM listing_images WHERE id = ? AND listing_id = ?")
      .get(imageId, listingId) as { storageKey: string } | undefined;
    if (!row) throw new ImageError("Photo not found.", 404);
    const remaining = (db.prepare("SELECT count(*) AS count FROM listing_images WHERE listing_id = ?")
      .get(listingId) as { count: number }).count;
    const activeLinks = (db.prepare(`
      SELECT count(*) AS count FROM share_links WHERE listing_id = ? AND revoked_at IS NULL AND expires_at > ?
    `).get(listingId, new Date().toISOString()) as { count: number }).count;
    const publication = db.prepare("SELECT publication_state AS state FROM listings WHERE id = ?")
      .get(listingId) as { state: string };
    if (remaining === 1 && publication.state === "published") {
      throw new ImageError("A published listing needs at least one photo.", 400);
    }
    if (remaining === 1 && activeLinks > 0) throw new ImageError("Revoke active share links before removing the last photo.", 400);
    storageKey = row.storageKey;
    db.prepare("DELETE FROM listing_images WHERE id = ? AND listing_id = ?").run(imageId, listingId);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'listing.image_removed', 'listing', ?, ?)
    `).run(randomUUID(), userId, organizationId, listingId, JSON.stringify({ imageId }));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  await unlink(path.join(/* turbopackIgnore: true */ uploadsPath, storageKey)).catch(() => {});
}
