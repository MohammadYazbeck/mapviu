import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";
import { getBrokerForAdmin } from "@/lib/admin-service";

const uploadsDirectory = path.resolve(
  /* turbopackIgnore: true */ process.env.UPLOADS_PATH ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads"),
);
type PhotoKind = "profile" | "cover";
const photoConfig = {
  profile: { table: "broker_profile_photos", directory: path.join(uploadsDirectory, "profiles"), maxBytes: 5 * 1024 * 1024 },
  cover: { table: "broker_cover_photos", directory: path.join(uploadsDirectory, "covers"), maxBytes: 8 * 1024 * 1024 },
} as const;
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const allowedFormats = new Set(["jpeg", "png", "webp"]);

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

function currentPhoto(userId: string, kind: PhotoKind = "profile"): { id: string; storageKey: string } | undefined {
  return db.prepare(`SELECT image_id AS id, storage_key AS storageKey FROM ${photoConfig[kind].table} WHERE user_id = ?`)
    .get(userId) as { id: string; storageKey: string } | undefined;
}

type PhotoAccess = {
  userId: string;
  actorUserId: string;
  organizationId: string;
  verify: () => void;
};

function brokerPhotoAccess(userId: string): PhotoAccess {
  const organizationId = brokerOrganization(userId, true);
  return {
    userId, actorUserId: userId, organizationId,
    verify: () => {
      if (brokerOrganization(userId, true) !== organizationId) throw new BrokerPhotoError("Broker organization changed.", 409);
    },
  };
}

function adminPhotoAccess(actorUserId: string, organizationId: string): PhotoAccess {
  const broker = getBrokerForAdmin(actorUserId, organizationId);
  if (broker.status !== "active" && broker.status !== "suspended") {
    throw new BrokerPhotoError("Approve the broker before editing the profile photo.", 403);
  }
  return {
    userId: broker.ownerUserId, actorUserId, organizationId,
    verify: () => {
      const current = getBrokerForAdmin(actorUserId, organizationId);
      if (current.status !== "active" && current.status !== "suspended") {
        throw new BrokerPhotoError("Approve the broker before editing the profile photo.", 403);
      }
      if (current.ownerUserId !== broker.ownerUserId) {
        throw new BrokerPhotoError("Broker owner changed.", 409);
      }
    },
  };
}

export function getBrokerPhotoId(userId: string): string | null {
  brokerOrganization(userId);
  return currentPhoto(userId)?.id ?? null;
}

export function getBrokerCoverPhotoId(userId: string): string | null {
  brokerOrganization(userId);
  return currentPhoto(userId, "cover")?.id ?? null;
}

export function getAdminBrokerPhotoId(actorUserId: string, organizationId: string): string | null {
  const broker = getBrokerForAdmin(actorUserId, organizationId);
  return currentPhoto(broker.ownerUserId)?.id ?? null;
}

export async function readBrokerPhoto(userId: string): Promise<Buffer> {
  brokerOrganization(userId);
  return readPhoto(userId, "profile");
}

export async function readBrokerCoverPhoto(userId: string): Promise<Buffer> {
  brokerOrganization(userId);
  return readPhoto(userId, "cover");
}

export async function readAdminBrokerPhoto(actorUserId: string, organizationId: string): Promise<Buffer> {
  const broker = getBrokerForAdmin(actorUserId, organizationId);
  return readPhoto(broker.ownerUserId, "profile");
}

async function readPhoto(userId: string, kind: PhotoKind): Promise<Buffer> {
  const photo = currentPhoto(userId, kind);
  if (!photo) throw new BrokerPhotoError(`${kind === "cover" ? "Cover" : "Profile"} photo not found.`, 404);
  try {
    return await readFile(path.join(photoConfig[kind].directory, photo.storageKey));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      throw new BrokerPhotoError(`${kind === "cover" ? "Cover" : "Profile"} photo not found.`, 404);
    }
    throw error;
  }
}

export async function readStoredBrokerPhoto(storageKey: string): Promise<Buffer | null> {
  try {
    return await readFile(path.join(photoConfig.profile.directory, storageKey));
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function replaceBrokerPhoto(userId: string, file: File): Promise<{ id: string }> {
  return replacePhoto(brokerPhotoAccess(userId), file, "profile");
}

export async function replaceBrokerCoverPhoto(userId: string, file: File): Promise<{ id: string }> {
  return replacePhoto(brokerPhotoAccess(userId), file, "cover");
}

export async function replaceAdminBrokerPhoto(actorUserId: string, organizationId: string, file: File): Promise<{ id: string }> {
  return replacePhoto(adminPhotoAccess(actorUserId, organizationId), file, "profile");
}

async function replacePhoto(access: PhotoAccess, file: File, kind: PhotoKind): Promise<{ id: string }> {
  const config = photoConfig[kind];
  if (!allowedTypes.has(file.type) || file.size < 1 || file.size > config.maxBytes) {
    throw new BrokerPhotoError(`Choose a JPEG, PNG, or WebP image up to ${kind === "cover" ? 8 : 5} MB.`, 400);
  }
  let bytes: Buffer;
  try {
    const processor = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000, failOn: "error" });
    const metadata = await processor.metadata();
    if (!allowedFormats.has(metadata.format ?? "") || (metadata.pages ?? 1) !== 1) {
      throw new BrokerPhotoError("Unsupported image content.", 400);
    }
    bytes = kind === "cover"
      ? await processor.rotate().resize({ width: 2000, height: 900, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()
      : await processor.rotate().resize(512, 512, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
  } catch (error) {
    if (error instanceof BrokerPhotoError) throw error;
    throw new BrokerPhotoError("Image could not be processed.", 400);
  }

  const id = randomUUID();
  const storageKey = `${id}.webp`;
  await mkdir(config.directory, { recursive: true });
  await writeFile(path.join(config.directory, storageKey), bytes, { flag: "wx" });

  let previous: { id: string; storageKey: string } | undefined;
  try {
    db.exec("BEGIN IMMEDIATE");
    access.verify();
    previous = currentPhoto(access.userId, kind);
    db.prepare(`
      INSERT INTO ${config.table} (user_id, image_id, storage_key)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET image_id = excluded.image_id, storage_key = excluded.storage_key,
        updated_at = CURRENT_TIMESTAMP
    `).run(access.userId, id, storageKey);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, ?, 'user', ?, ?)
    `).run(randomUUID(), access.actorUserId, access.organizationId,
      access.actorUserId === access.userId ? kind === "profile" ? "profile.photo_updated" : "profile.cover_updated" : "profile.photo_admin_updated",
      access.userId, JSON.stringify({ previousImageId: previous?.id ?? null, imageId: id }));
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    await unlink(path.join(config.directory, storageKey)).catch(() => {});
    throw error;
  }
  if (previous) await unlink(path.join(config.directory, previous.storageKey));
  return { id };
}

export async function removeBrokerPhoto(userId: string): Promise<void> {
  return removePhoto(brokerPhotoAccess(userId), "profile");
}

export async function removeBrokerCoverPhoto(userId: string): Promise<void> {
  return removePhoto(brokerPhotoAccess(userId), "cover");
}

export async function removeAdminBrokerPhoto(actorUserId: string, organizationId: string): Promise<void> {
  return removePhoto(adminPhotoAccess(actorUserId, organizationId), "profile");
}

async function removePhoto(access: PhotoAccess, kind: PhotoKind): Promise<void> {
  const config = photoConfig[kind];
  let previous: { id: string; storageKey: string } | undefined;
  db.exec("BEGIN IMMEDIATE");
  try {
    access.verify();
    previous = currentPhoto(access.userId, kind);
    if (!previous) throw new BrokerPhotoError(`${kind === "cover" ? "Cover" : "Profile"} photo not found.`, 404);
    db.prepare(`DELETE FROM ${config.table} WHERE user_id = ?`).run(access.userId);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, ?, 'user', ?, ?)
    `).run(randomUUID(), access.actorUserId, access.organizationId,
      access.actorUserId === access.userId ? kind === "profile" ? "profile.photo_removed" : "profile.cover_removed" : "profile.photo_admin_removed",
      access.userId, JSON.stringify({ imageId: previous.id }));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  await unlink(path.join(config.directory, previous.storageKey));
}
