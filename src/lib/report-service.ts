import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "./db";
import { getBrokerAccess } from "./broker-access";
import { isSuperAdmin } from "./admin-service";
import { categories, descriptionLimit, screenshotLimit, type ReportStatus } from "./reports";

const uploads = path.resolve(
  /* turbopackIgnore: true */ process.env.UPLOADS_PATH ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "uploads"),
);
const directory = path.join(uploads, "reports");

export class ReportError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function organization(userId: string) {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && access.state !== "expired") throw new ReportError(403, "Broker access required");
  return access.organizationId;
}

function admin(userId: string) {
  if (!isSuperAdmin(userId)) throw new ReportError(403, "Admin access required");
}

async function screenshot(file: File) {
  if (!file.size || file.size > screenshotLimit || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new ReportError(415, "Invalid screenshot");
  }
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 25000000, failOn: "error" });
    const metadata = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(metadata.format) || (metadata.pages ?? 1) !== 1) throw Error();
    return await image.rotate().resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  } catch {
    throw new ReportError(415, "Invalid screenshot");
  }
}

export async function submitReport(userId: string, form: FormData) {
  const org = organization(userId);
  const category = form.get("category");
  const description = form.get("description");
  if (typeof category !== "string" || !Object.hasOwn(categories, category) ||
    typeof description !== "string" || !description.trim() || description.length > descriptionLimit) {
    throw new ReportError(400, "Invalid report");
  }
  const files = Array.from(form.values()).filter((value): value is File => typeof value !== "string");
  const file = form.get("screenshot");
  if (files.length > 1 || typeof file === "string" || (files.length && !file)) throw new ReportError(415, "Invalid screenshot");
  const id = randomUUID();
  let key = null;
  if (file && (file.name || file.size)) {
    const bytes = await screenshot(file);
    key = id + ".webp";
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, key), bytes, { flag: "wx" });
  }
  try {
    if (organization(userId) !== org) throw new ReportError(403, "Account changed");
    db.prepare(`INSERT INTO support_reports (id, organization_id, reporter_id, category, description, screenshot_key)
      VALUES (?, ?, ?, ?, ?, ?)`).run(id, org, userId, category, description.trim(), key);
    return id;
  } catch (error) {
    if (key) await rm(path.join(directory, key), { force: true });
    throw error;
  }
}

export function pendingReports(userId: string) {
  admin(userId);
  return (db.prepare("SELECT COUNT(*) AS n FROM support_reports WHERE status = 'pending'").get() as { n: number }).n;
}

export function listReports(userId: string, status: ReportStatus, page: number) {
  admin(userId);
  return db.prepare(`SELECT r.id, r.category, r.description, r.version, r.created_at AS createdAt,
    r.screenshot_key IS NOT NULL AS attached, o.name AS organization, o.id AS organizationId,
    u.name AS reporter, coalesce(nullif(p.contact_phone,''), u.loginPhone) AS phone,
    coalesce(nullif(p.contact_email,''), CASE WHEN u.loginPhone IS NULL THEN u.email END) AS email
    FROM support_reports r JOIN user u ON u.id = r.reporter_id
    JOIN broker_organizations o ON o.id = r.organization_id LEFT JOIN broker_profiles p ON p.user_id = u.id
    WHERE r.status = ? ORDER BY r.created_at DESC, r.rowid DESC LIMIT 21 OFFSET ?`).all(status, (page - 1) * 20) as {
      id: string; category: keyof typeof categories; description: string; version: number; createdAt: string;
      attached: number; organization: string; organizationId: string; reporter: string; phone: string | null; email: string | null;
    }[];
}

export async function reportScreenshot(userId: string, id: string) {
  admin(userId);
  const row = db.prepare("SELECT screenshot_key AS key FROM support_reports WHERE id = ? AND status = 'pending'").get(id);
  if (!row?.key) return null;
  try { return await readFile(path.join(directory, String(row.key))); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export function changeReportStatus(userId: string, id: string, version: unknown, status: unknown) {
  admin(userId);
  if (status !== "pending" && status !== "resolved" && status !== "declined") throw new ReportError(400, "Invalid status");
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db.prepare("SELECT status, version, organization_id, screenshot_key FROM support_reports WHERE id = ?").get(id);
    if (!row) throw new ReportError(404, "Report not found");
    if (row.version !== version || (row.status === "pending") === (status === "pending")) {
      throw new ReportError(409, "Report has changed");
    }
    db.prepare("UPDATE support_reports SET status = ?, version = version + 1, screenshot_key = NULL WHERE id = ?").run(status, id);
    db.prepare(`INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id)
      VALUES (?, ?, ?, ?, 'report', ?)`).run(randomUUID(), userId, row.organization_id, "report." + status, id);
    // Keep the transaction synchronous. Failed removal must leave the report pending for retry.
    if (row.screenshot_key) rmSync(path.join(directory, String(row.screenshot_key)), { force: true });
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
