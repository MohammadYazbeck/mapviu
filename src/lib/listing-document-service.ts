import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";
import { getListingForUser } from "@/lib/listing-service";

const directory = path.resolve(
  /* turbopackIgnore: true */ process.env.UPLOADS_PATH ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads"),
  "documents",
);
const maxBytes = 10 * 1024 * 1024;
const maxDocuments = 5;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const imageFormats = new Set(["jpeg", "png", "webp"]);

export class ListingDocumentError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export type ListingDocument = {
  id: string;
  name: string;
  mimeType: "application/pdf" | "image/webp";
  sizeBytes: number;
  createdAt: string;
};

function organizationForListing(userId: string, listingId: string, write = false): string {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && !(access.state === "expired" && !write)) {
    throw new ListingDocumentError(write ? "A current subscription is required to change documents." : "Broker access required.", 403);
  }
  if (!getListingForUser(userId, listingId)) throw new ListingDocumentError("Listing not found.", 404);
  return access.organizationId;
}

export function listListingDocuments(userId: string, listingId: string): ListingDocument[] {
  organizationForListing(userId, listingId);
  const rows = db.prepare(`
    SELECT id, name, mime_type AS mimeType, size_bytes AS sizeBytes, created_at AS createdAt
    FROM listing_documents WHERE listing_id = ? ORDER BY created_at, rowid
  `).all(listingId) as ListingDocument[];
  return rows.map((row) => ({ ...row }));
}

export async function addListingDocument(userId: string, listingId: string, name: string, file: File): Promise<ListingDocument> {
  organizationForListing(userId, listingId, true);
  const cleanName = name.trim();
  if (cleanName.length < 2 || cleanName.length > 120 || /[\x00-\x1f\x7f]/.test(cleanName)) {
    throw new ListingDocumentError("Enter a document name (2-120 characters).", 400);
  }
  if (file.size < 1 || file.size > maxBytes || !(file.type === "application/pdf" || imageTypes.has(file.type))) {
    throw new ListingDocumentError("Choose a PDF or JPEG, PNG, or WebP image up to 10 MB.", 400);
  }
  const source = Buffer.from(await file.arrayBuffer());
  let bytes: Buffer;
  let mimeType: ListingDocument["mimeType"];
  let extension: string;
  if (file.type === "application/pdf") {
    if (!source.subarray(0, 8).toString("ascii").startsWith("%PDF-") ||
      !source.subarray(-1024).toString("ascii").includes("%%EOF")) {
      throw new ListingDocumentError("Invalid PDF file.", 400);
    }
    bytes = source;
    mimeType = "application/pdf";
    extension = "pdf";
  } else {
    try {
      const processor = sharp(source, { limitInputPixels: 40_000_000, failOn: "error" });
      const metadata = await processor.metadata();
      if (!imageFormats.has(metadata.format ?? "") || (metadata.pages ?? 1) !== 1) throw new Error("Invalid image");
      bytes = await processor.rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 85 }).toBuffer();
    } catch {
      throw new ListingDocumentError("Image could not be processed.", 400);
    }
    mimeType = "image/webp";
    extension = "webp";
  }
  const id = randomUUID();
  const storageKey = `${id}.${extension}`;
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(/* turbopackIgnore: true */ directory, storageKey), bytes, { flag: "wx" });
  try {
    db.exec("BEGIN IMMEDIATE");
    const organizationId = organizationForListing(userId, listingId, true);
    const count = (db.prepare("SELECT count(*) AS count FROM listing_documents WHERE listing_id = ?")
      .get(listingId) as { count: number }).count;
    if (count >= maxDocuments) throw new ListingDocumentError("A listing can have at most 5 documents.", 400);
    db.prepare("INSERT INTO listing_documents (id, listing_id, name, mime_type, storage_key, size_bytes) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, listingId, cleanName, mimeType, storageKey, bytes.length);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'listing.document_added', 'listing', ?, ?)
    `).run(randomUUID(), userId, organizationId, listingId, JSON.stringify({ documentId: id }));
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    await unlink(path.join(/* turbopackIgnore: true */ directory, storageKey)).catch(() => {});
    throw error;
  }
  return { id, name: cleanName, mimeType, sizeBytes: bytes.length, createdAt: new Date().toISOString() };
}

export async function readListingDocument(userId: string, listingId: string, documentId: string): Promise<{ bytes: Buffer; mimeType: ListingDocument["mimeType"]; extension: string }> {
  organizationForListing(userId, listingId);
  const row = db.prepare("SELECT mime_type AS mimeType, storage_key AS storageKey FROM listing_documents WHERE id = ? AND listing_id = ?")
    .get(documentId, listingId) as { mimeType: ListingDocument["mimeType"]; storageKey: string } | undefined;
  if (!row) throw new ListingDocumentError("Document not found.", 404);
  const extension = row.mimeType === "application/pdf" ? "pdf" : "webp";
  if (row.storageKey !== `${documentId}.${extension}`) throw new ListingDocumentError("Document not found.", 404);
  try {
    return { bytes: await readFile(path.join(/* turbopackIgnore: true */ directory, row.storageKey)), mimeType: row.mimeType, extension };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      throw new ListingDocumentError("Document not found.", 404);
    }
    throw error;
  }
}

export async function removeListingDocument(userId: string, listingId: string, documentId: string): Promise<void> {
  let storageKey: string;
  db.exec("BEGIN IMMEDIATE");
  try {
    const organizationId = organizationForListing(userId, listingId, true);
    const row = db.prepare("SELECT storage_key AS storageKey FROM listing_documents WHERE id = ? AND listing_id = ?")
      .get(documentId, listingId) as { storageKey: string } | undefined;
    if (!row) throw new ListingDocumentError("Document not found.", 404);
    storageKey = row.storageKey;
    db.prepare("DELETE FROM listing_documents WHERE id = ? AND listing_id = ?").run(documentId, listingId);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'listing.document_removed', 'listing', ?, ?)
    `).run(randomUUID(), userId, organizationId, listingId, JSON.stringify({ documentId }));
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  await unlink(path.join(/* turbopackIgnore: true */ directory, storageKey)).catch((error: unknown) => {
    if (!error || typeof error !== "object" || !("code" in error) || error.code !== "ENOENT") throw error;
  });
}
