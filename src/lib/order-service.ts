import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";
import { orderStatuses, propertyTypes, type OrderPreferences } from "./order-preferences";
import type { ListingSummaryData } from "@/components/listing-summary-row";

export type OrderInput = {
  listingName: string; requestText: string; ownerName: string; ownerPhone: string;
  clientName: string; clientPhone: string; status: keyof typeof orderStatuses; preferences: OrderPreferences | null;
};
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

function preferences(value: unknown): OrderPreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new OrderError("Invalid preferences.", 400);
  const data = value as Record<string, unknown>;
  const { intent, currency, propertyType, rentTermMonths } = data;
  if ((intent !== "buy" && intent !== "rent") || (currency !== "SYP" && currency !== "USD") ||
    typeof propertyType !== "string" || (propertyType && !Object.hasOwn(propertyTypes, propertyType)) ||
    typeof rentTermMonths !== "number" || ![1, 3, 6, 12, 24, 36].includes(rentTermMonths)) {
    throw new OrderError("Invalid preferences.", 400);
  }
  function amount(key: string, limit: number) {
    const n = data[key];
    if (n == null) return null;
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > limit) throw new OrderError("Invalid range.", 400);
    return n;
  }
  const minArea = amount("minArea", 1e9), maxArea = amount("maxArea", 1e9);
  const minBudget = amount("minBudget", 2e12), maxBudget = amount("maxBudget", 2e12);
  if ((maxArea !== null && (minArea ?? 0) > maxArea) || (maxBudget !== null && (minBudget ?? 0) > maxBudget)) {
    throw new OrderError("Minimum cannot exceed maximum.", 400);
  }
  return { intent, currency, propertyType, rentTermMonths, minArea, maxArea, minBudget, maxBudget,
    location: field(data.location, "Location", 0, 100) };
}

export function parseOrderInput(value: unknown): OrderInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new OrderError("Invalid order data.", 400);
  const input = value as Record<string, unknown>;
  const structured = input.preferences != null;
  const status = input.status ?? "open";
  if (typeof status !== "string" || !Object.hasOwn(orderStatuses, status)) throw new OrderError("Invalid status.", 400);
  const clientName = field(input.clientName ?? "", "Client name", 0, 120);
  const clientPhone = field(input.clientPhone ?? "", "Client phone", 0, 40);
  if ((clientName || clientPhone) && (clientName.length < 2 || clientPhone.length < 5)) {
    throw new OrderError("Enter both client name and phone.", 400);
  }
  return {
    clientName, clientPhone, status: status as OrderInput["status"],
    preferences: structured ? preferences(input.preferences) : null,
    listingName: field(input.listingName || clientName, "Listing name", 2, 120),
    requestText: field(input.requestText ?? "", "Order details", structured ? 0 : 1, 5000),
    ownerName: field(input.ownerName ?? "", "Owner name", structured && clientName ? 0 : 2, 120),
    ownerPhone: field(input.ownerPhone ?? "", "Owner phone", structured && clientPhone ? 0 : 5, 40),
  };
}

type OrderRow = Omit<BrokerOrder, "preferences"> & { preferencesJson: string | null };
function fromRow({ preferencesJson, ...row }: OrderRow): BrokerOrder {
  return { ...row, preferences: preferencesJson ? JSON.parse(preferencesJson) : null };
}
const select = `SELECT id, listing_name AS listingName, request_text AS requestText,
  client_name AS clientName, client_phone AS clientPhone, request_status AS status, preferences_json AS preferencesJson,
  owner_name AS ownerName, owner_phone AS ownerPhone, version,
  created_at AS createdAt, updated_at AS updatedAt FROM broker_orders`;

function audit(userId: string, organizationId: string, orderId: string, action: string) {
  db.prepare(`INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id)
    VALUES (?, ?, ?, ?, 'broker_order', ?)`).run(randomUUID(), userId, organizationId, action, orderId);
}

export function getOrderForUser(userId: string, orderId: string): BrokerOrder | undefined {
  const organizationId = organizationFor(userId);
  const row = db.prepare(`${select} WHERE id = ? AND organization_id = ?`).get(orderId, organizationId) as OrderRow | undefined;
  return row ? fromRow(row) : undefined;
}

export function listOrdersForUser(userId: string, query = "", page = 1) {
  const organizationId = organizationFor(userId);
  const normalized = query.trim().slice(0, 100);
  const pattern = `%${normalized.replace(/[\\%_]/g, "\\$&")}%`;
  const safePage = Number.isInteger(page) && page > 0 ? Math.min(page, 10_000) : 1;
  const where = `organization_id = ? AND (listing_name LIKE ? ESCAPE '\\' OR request_text LIKE ? ESCAPE '\\'
    OR owner_name LIKE ? ESCAPE '\\' OR owner_phone LIKE ? ESCAPE '\\'
    OR client_name LIKE ? ESCAPE '\\' OR client_phone LIKE ? ESCAPE '\\'
    OR json_extract(preferences_json, '$.location') LIKE ? ESCAPE '\\')`;
  const params = [organizationId, ...Array(7).fill(pattern)];
  const count = (db.prepare(`SELECT count(*) AS count FROM broker_orders WHERE ${where}`).get(...params) as { count: number }).count;
  const rows = db.prepare(`${select} WHERE ${where} ORDER BY updated_at DESC, rowid DESC LIMIT 20 OFFSET ?`)
    .all(...params, (safePage - 1) * 20) as OrderRow[];
  return { items: rows.map(fromRow), count, page: safePage, pageCount: Math.max(1, Math.ceil(count / 20)) };
}

export function matchOrderProperties(userId: string, value: unknown, page = 1) {
  const organizationId = organizationFor(userId);
  const p = preferences(value);
  if (!Number.isInteger(page) || page < 1 || page > 10000) throw new OrderError("Invalid page.", 400);
  const rent = p.intent === "rent";
  const price = rent ? "rent_price" : "sale_price";
  const filters = ["organization_id = ?", "status = 'available'", "offer_mode IN (?, 'both')"];
  const args: (string | number)[] = [organizationId, rent ? "rent" : "sale"];
  if (p.propertyType) { filters.push("property_type = ?"); args.push(p.propertyType); }
  if (p.location) {
    filters.push("instr(lower(location_text || ' ' || street), lower(?)) > 0");
    args.push(p.location);
  }
  if (rent) { filters.push("rent_term_months = ?"); args.push(p.rentTermMonths); }
  if (p.minBudget !== null || p.maxBudget !== null) {
    filters.push(rent ? "rent_currency = ?" : "sale_currency = ?");
    args.push(p.currency);
  }
  if (p.minBudget !== null) { filters.push(`${price} >= ?`); args.push(p.minBudget); }
  if (p.maxBudget !== null) { filters.push(`${price} <= ?`); args.push(p.maxBudget); }
  if (p.minArea !== null) { filters.push("area_square_meters >= ?"); args.push(p.minArea); }
  if (p.maxArea !== null) { filters.push("area_square_meters <= ?"); args.push(p.maxArea); }
  const items = db.prepare(`SELECT id, title, status, publication_state AS publicationState, property_type AS propertyType,
    offer_mode AS offerType, sale_price AS salePrice, sale_currency AS saleCurrency, rent_price AS rentPrice,
    rent_currency AS rentCurrency, rent_term_months AS rentTermMonths, price_amount AS priceAmount, currency,
    area_square_meters AS areaSquareMeters, bedrooms, bathrooms, location_text AS locationText, data_version AS dataVersion,
    (SELECT id FROM listing_images WHERE listing_id = listings.id ORDER BY position, created_at, rowid LIMIT 1) AS coverImageId
    FROM listings WHERE ${filters.join(" AND ")} ORDER BY updated_at DESC, id LIMIT 11 OFFSET ?`)
    .all(...args, (page - 1) * 10) as ListingSummaryData[];
  return { items: items.slice(0, 10), page, hasMore: items.length > 10 };
}

export function createOrder(userId: string, value: unknown): BrokerOrder {
  const organizationId = organizationFor(userId, true);
  const input = parseOrderInput(value);
  const id = randomUUID();
  db.exec("BEGIN IMMEDIATE");
  try {
    organizationFor(userId, true);
    db.prepare(`INSERT INTO broker_orders (id, organization_id, created_by_user_id, listing_name, request_text, owner_name, owner_phone,
      client_name, client_phone, request_status, preferences_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, organizationId, userId, input.listingName, input.requestText,
      input.ownerName, input.ownerPhone, input.clientName, input.clientPhone, input.status, JSON.stringify(input.preferences));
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
      client_name = ?, client_phone = ?, request_status = ?, preferences_json = ?,
      version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND organization_id = ?`)
      .run(input.listingName, input.requestText, input.ownerName, input.ownerPhone, input.clientName, input.clientPhone,
        input.status, JSON.stringify(input.preferences), orderId, organizationId);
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
