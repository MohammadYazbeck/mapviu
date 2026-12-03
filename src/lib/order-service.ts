import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";

export type OrderInput = { listingName: string; requestText: string; ownerName: string; ownerPhone: string };
export type BrokerOrder = OrderInput & { id: string; version: number; createdAt: string; updatedAt: string };

export class OrderError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

function organizationFor(userId: string, write = false): string {
  const access = getBrokerAccess(userId);
  if (access.state === "active" || (access.state === "expired" && !write)) return access.organizationId;
  throw new OrderError(write ? "A current subscription is required to change orders." : "Broker access required.", 403);
}

function field(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== "string") throw new OrderError(`${label} is required.`, 400);
  const text = value.trim();
  if (text.length < min || text.length > max) throw new OrderError(`${label} must be ${min}-${max} characters.`, 400);
  return text;
}

export function parseOrderInput(value: unknown): OrderInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new OrderError("Invalid order data.", 400);
  const input = value as Record<string, unknown>;
  return {
    listingName: field(input.listingName, "Listing name", 2, 120),
    requestText: field(input.requestText, "Order details", 1, 5000),
    ownerName: field(input.ownerName, "Owner name", 2, 120),
    ownerPhone: field(input.ownerPhone, "Owner phone", 5, 40),
  };
}

const select = `SELECT id, listing_name AS listingName, request_text AS requestText,
  owner_name AS ownerName, owner_phone AS ownerPhone, version,
  created_at AS createdAt, updated_at AS updatedAt FROM broker_orders`;

function audit(userId: string, organizationId: string, orderId: string, action: string) {
  db.prepare(`INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id)
    VALUES (?, ?, ?, ?, 'broker_order', ?)`).run(randomUUID(), userId, organizationId, action, orderId);
}

export function getOrderForUser(userId: string, orderId: string): BrokerOrder | undefined {
  const organizationId = organizationFor(userId);
  const row = db.prepare(`${select} WHERE id = ? AND organization_id = ?`).get(orderId, organizationId) as BrokerOrder | undefined;
  return row ? { ...row } : undefined;
}

export function listOrdersForUser(userId: string, query = "", page = 1) {
  const organizationId = organizationFor(userId);
  const normalized = query.trim().slice(0, 100);
  const pattern = `%${normalized.replace(/[\\%_]/g, "\\$&")}%`;
  const safePage = Number.isInteger(page) && page > 0 ? Math.min(page, 10_000) : 1;
  const where = `organization_id = ? AND (listing_name LIKE ? ESCAPE '\\' OR request_text LIKE ? ESCAPE '\\'
    OR owner_name LIKE ? ESCAPE '\\' OR owner_phone LIKE ? ESCAPE '\\')`;
  const params = [organizationId, pattern, pattern, pattern, pattern];
  const count = (db.prepare(`SELECT count(*) AS count FROM broker_orders WHERE ${where}`).get(...params) as { count: number }).count;
  const rows = db.prepare(`${select} WHERE ${where} ORDER BY updated_at DESC, rowid DESC LIMIT 20 OFFSET ?`)
    .all(...params, (safePage - 1) * 20) as BrokerOrder[];
  return { items: rows.map((row) => ({ ...row })), count, page: safePage, pageCount: Math.max(1, Math.ceil(count / 20)) };
}

export function createOrder(userId: string, value: unknown): BrokerOrder {
  const organizationId = organizationFor(userId, true);
  const input = parseOrderInput(value);
  const id = randomUUID();
  db.exec("BEGIN IMMEDIATE");
  try {
    organizationFor(userId, true);
    db.prepare(`INSERT INTO broker_orders (id, organization_id, created_by_user_id, listing_name, request_text, owner_name, owner_phone)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, organizationId, userId, input.listingName, input.requestText, input.ownerName, input.ownerPhone);
    audit(userId, organizationId, id, "broker_order.created");
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
  return getOrderForUser(userId, id)!;
}

export function updateOrder(userId: string, orderId: string, expectedVersion: number, value: unknown): BrokerOrder {
  const organizationId = organizationFor(userId, true);
  const input = parseOrderInput(value);
  db.exec("BEGIN IMMEDIATE");
  try {
    organizationFor(userId, true);
    const current = db.prepare("SELECT version FROM broker_orders WHERE id = ? AND organization_id = ?")
      .get(orderId, organizationId) as { version: number } | undefined;
    if (!current) throw new OrderError("Order not found.", 404);
    if (current.version !== expectedVersion) throw new OrderError("Order changed. Refresh and try again.", 409);
    db.prepare(`UPDATE broker_orders SET listing_name = ?, request_text = ?, owner_name = ?, owner_phone = ?,
      version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ?`)
      .run(input.listingName, input.requestText, input.ownerName, input.ownerPhone, orderId, organizationId);
    audit(userId, organizationId, orderId, "broker_order.updated");
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
  return getOrderForUser(userId, orderId)!;
}

export function deleteOrder(userId: string, orderId: string, expectedVersion: number): void {
  const organizationId = organizationFor(userId, true);
  db.exec("BEGIN IMMEDIATE");
  try {
    organizationFor(userId, true);
    const current = db.prepare("SELECT version FROM broker_orders WHERE id = ? AND organization_id = ?")
      .get(orderId, organizationId) as { version: number } | undefined;
    if (!current) throw new OrderError("Order not found.", 404);
    if (current.version !== expectedVersion) throw new OrderError("Order changed. Refresh and try again.", 409);
    db.prepare("DELETE FROM broker_orders WHERE id = ? AND organization_id = ?").run(orderId, organizationId);
    audit(userId, organizationId, orderId, "broker_order.deleted");
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
}
