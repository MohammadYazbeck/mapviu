import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";

const photoDirectory = path.resolve(
  /* turbopackIgnore: true */ process.env.UPLOADS_PATH ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads"),
  "profiles",
);
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedFormats = new Set(["jpeg", "png", "webp"]);
const maxInputBytes = 5 * 1024 * 1024;

export class BrokerPhotoError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

function brokerOrganization(userId: string, write = false): string {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && !(access.state === "expired" && !write)) {
    throw new BrokerPhotoError(write ? "A current subscription is required to change the profile photo." : "Broker access required.", 403);
  }
  return access.organizationId;
}

function currentPhoto(userId: string): { id: string; storageKey: string } | undefined {
  return db.prepare("SELECT image_id AS id, storage_key AS storageKey FROM broker_profile_photos WHERE user_id = ?")
    .get(userId) as { id: string; storageKey: string } | undefined;
}

export function getBrokerPhotoId(userId: string): string | null {
  brokerOrganization(userId);
  return currentPhoto(userId)?.id ?? null;
}

export async function readBrokerPhoto(userId: string): Promise<Buffer> {
  brokerOrganization(userId);
  const photo = currentPhoto(userId);
  if (!photo) throw new BrokerPhotoError("Profile photo not found.", 404);
  try {
    return await readFile(path.join(photoDirectory, photo.storageKey));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      throw new BrokerPhotoError("Profile photo not found.", 404);
    }
    throw error;
  }
}

export async function readStoredBrokerPhoto(storageKey: string): Promise<Buffer | null> {
  try {
    return await readFile(path.join(photoDirectory, storageKey));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function replaceBrokerPhoto(userId: string, file: File): Promise<{ id: string }> {
  brokerOrganization(userId, true);
  if (!allowedTypes.has(file.type) || file.size < 1 || file.size > maxInputBytes) {
    throw new BrokerPhotoError("Choose a JPEG, PNG, or WebP image up to 5 MB.", 400);
  }
  let bytes: Buffer;
  try {
    const processor = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000, failOn: "error" });
    const metadata = await processor.metadata();
    if (!allowedFormats.has(metadata.format ?? "") || (metadata.pages ?? 1) !== 1) {
      throw new BrokerPhotoError("Unsupported image content.", 400);
    }
    bytes = await processor.rotate().resize(512, 512, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
  } catch (error) {
    if (error instanceof BrokerPhotoError) throw error;
    throw new BrokerPhotoError("Image could not be processed.", 400);
  }

  const id = randomUUID();
  const storageKey = `${id}.webp`;
  await mkdir(photoDirectory, { recursive: true });
  await writeFile(path.join(photoDirectory, storageKey), bytes, { flag: "wx" });

  let previous: { id: string; storageKey: string } | undefined;
  try {
    db.exec("BEGIN IMMEDIATE");
    const organizationId = brokerOrganization(userId, true);
    previous = currentPhoto(userId);
    db.prepare(`
      INSERT INTO broker_profile_photos (user_id, image_id, storage_key)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET image_id = excluded.image_id, storage_key = excluded.storage_key,
        updated_at = CURRENT_TIMESTAMP
    `).run(userId, id, storageKey);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'profile.photo_updated', 'user', ?, ?)
    `).run(randomUUID(), userId, organizationId, userId, JSON.stringify({ previousImageId: previous?.id ?? null, imageId: id }));
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    await unlink(path.join(photoDirectory, storageKey)).catch(() => {});
    throw error;
  }
  if (previous) await unlink(path.join(photoDirectory, previous.storageKey));
  return { id };
}

export async function removeBrokerPhoto(userId: string): Promise<void> {
  let previous: { id: string; storageKey: string } | undefined;
  db.exec("BEGIN IMMEDIATE");
  try {
    const organizationId = brokerOrganization(userId, true);
    previous = currentPhoto(userId);
    if (!previous) throw new BrokerPhotoError("Profile photo not found.", 404);
    db.prepare("DELETE FROM broker_profile_photos WHERE user_id = ?").run(userId);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'profile.photo_removed', 'user', ?, ?)
    `).run(randomUUID(), userId, organizationId, userId, JSON.stringify({ imageId: previous.id }));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  await unlink(path.join(photoDirectory, previous.storageKey));
}
