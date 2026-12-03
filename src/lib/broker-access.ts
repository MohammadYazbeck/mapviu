import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { hasCurrentSubscription } from "@/lib/subscription-service";

export type BrokerAccess =
  | { state: "none" }
  | { state: "pending" | "suspended" | "banned"; organizationName: string }
  | { state: "expired"; organizationId: string; organizationName: string; role: "owner" | "staff" }
  | { state: "active"; organizationId: string; organizationName: string; role: "owner" | "staff" };

export function getBrokerAccess(userId: string): BrokerAccess {
  const row = db.prepare(`
    SELECT o.id AS organizationId, o.name AS organizationName, o.status, m.role
    FROM broker_memberships m
    JOIN broker_organizations o ON o.id = m.organization_id
    WHERE m.user_id = ?
  `).get(userId) as {
    organizationId: string;
    organizationName: string;
    status: "pending" | "active" | "suspended" | "banned";
    role: "owner" | "staff";
  } | undefined;

  if (!row) return { state: "none" };
  if (row.status !== "active") {
    return { state: row.status, organizationName: row.organizationName };
  }
  if (!hasCurrentSubscription(row.organizationId)) {
    return { state: "expired", organizationId: row.organizationId, organizationName: row.organizationName, role: row.role };
  }
  return {
    state: "active",
    organizationId: row.organizationId,
    organizationName: row.organizationName,
    role: row.role,
  };
}

export function requestBrokerOrganization(userId: string, name: string): void {
  const normalized = name.trim();
  if (normalized.length < 2 || normalized.length > 120) {
    throw new Error("Organization name must be between 2 and 120 characters.");
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    if (getBrokerAccess(userId).state !== "none") {
      throw new Error("This account already has a broker organization.");
    }
    const organizationId = randomUUID();
    db.prepare("INSERT INTO broker_organizations (id, name, status) VALUES (?, ?, 'pending')")
      .run(organizationId, normalized);
    db.prepare("INSERT INTO broker_memberships (user_id, organization_id, role) VALUES (?, ?, 'owner')")
      .run(userId, organizationId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function getBrokerListingForUser(userId: string, listingId: string) {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && access.state !== "expired") return undefined;
  return db.prepare(`
    SELECT id, title, status FROM listings
    WHERE id = ? AND organization_id = ?
  `).get(listingId, access.organizationId);
}
