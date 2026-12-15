import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";

export type OrganizationStatus = "pending" | "active" | "suspended" | "banned";

const transitions: Record<OrganizationStatus, readonly OrganizationStatus[]> = {
  pending: ["active", "banned"],
  active: ["suspended", "banned"],
  suspended: ["active", "banned"],
  banned: [],
};

export class AdminActionError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export function isSuperAdmin(userId: string): boolean {
  return Boolean(db.prepare("SELECT 1 FROM platform_roles WHERE user_id = ? AND role = 'super_admin'").get(userId));
}

export function listOrganizations(actorUserId: string) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  const rows = db.prepare(`
    SELECT o.id, o.name, o.status, o.created_at AS createdAt,
      u.name AS ownerName, u.email AS ownerEmail, u.loginPhone,
      (SELECT count(*) FROM listings l WHERE l.organization_id = o.id) AS listingCount,
      (SELECT max(s.ends_at) FROM subscriptions s WHERE s.organization_id = o.id AND s.status = 'active') AS subscriptionEndsAt
    FROM broker_organizations o
    JOIN broker_memberships m ON m.organization_id = o.id AND m.role = 'owner'
    JOIN user u ON u.id = m.user_id
    ORDER BY CASE o.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 WHEN 'suspended' THEN 2 ELSE 3 END,
      o.created_at DESC
  `).all() as {
    id: string;
    name: string;
    status: OrganizationStatus;
    createdAt: string;
    ownerName: string;
    ownerEmail: string;
    loginPhone: string | null;
    listingCount: number;
    subscriptionEndsAt: string | null;
  }[];
  return rows.map((row) => ({ ...row,
    subscriptionExpired: row.subscriptionEndsAt !== null && Date.parse(row.subscriptionEndsAt) <= Date.now(),
  }));
}

export type AdminBrokerProfile = {
  id: string;
  organizationName: string;
  status: OrganizationStatus;
  ownerUserId: string;
  ownerName: string;
  ownerEmail: string;
  loginPhone: string | null;
  contactName: string;
  contactPhone: string;
  contactWhatsapp: string;
  contactEmail: string;
};

export function getBrokerForAdmin(actorUserId: string, organizationId: string): AdminBrokerProfile {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  const row = db.prepare(`
    SELECT o.id, o.name AS organizationName, o.status,
      u.id AS ownerUserId, u.name AS ownerName, u.email AS ownerEmail, u.loginPhone,
      p.contact_name AS contactName, p.contact_phone AS contactPhone,
      p.contact_whatsapp AS contactWhatsapp, p.contact_email AS contactEmail
    FROM broker_organizations o
    JOIN broker_memberships m ON m.organization_id = o.id AND m.role = 'owner'
    JOIN user u ON u.id = m.user_id
    LEFT JOIN broker_profiles p ON p.user_id = u.id
    WHERE o.id = ? LIMIT 1
  `).get(organizationId) as (Omit<AdminBrokerProfile, "contactName" | "contactPhone" | "contactWhatsapp" | "contactEmail"> & {
    contactName: string | null; contactPhone: string | null;
    contactWhatsapp: string | null; contactEmail: string | null;
  }) | undefined;
  if (!row) throw new AdminActionError("Broker not found.", 404);
  return {
    ...row,
    contactName: row.contactName ?? "",
    contactPhone: row.contactPhone ?? "",
    contactWhatsapp: row.contactWhatsapp ?? "",
    contactEmail: row.contactEmail ?? "",
  };
}

export function updateBrokerProfileForAdmin(actorUserId: string, organizationId: string, value: unknown): AdminBrokerProfile {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  if (!value || typeof value !== "object") throw new AdminActionError("Invalid broker profile.", 400);
  const data = value as Record<string, unknown>;
  const field = (name: string, max: number, min = 0) => {
    if (typeof data[name] !== "string") throw new AdminActionError(`Invalid ${name}.`, 400);
    const text = data[name].trim();
    if (text.length < min || text.length > max) throw new AdminActionError(`Invalid ${name}.`, 400);
    return text;
  };
  const next = {
    organizationName: field("organizationName", 120, 2),
    ownerName: field("ownerName", 120, 2),
    contactName: field("contactName", 120),
    contactPhone: field("contactPhone", 40),
    contactWhatsapp: field("contactWhatsapp", 40),
    contactEmail: field("contactEmail", 254),
  };
  const hasContact = Boolean(next.contactName || next.contactPhone || next.contactWhatsapp || next.contactEmail);
  if (hasContact && (next.contactName.length < 2 || next.contactPhone.length < 5)) {
    throw new AdminActionError("Contact name and phone are required together.", 400);
  }
  if (next.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.contactEmail)) {
    throw new AdminActionError("Invalid contact email.", 400);
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const previous = getBrokerForAdmin(actorUserId, organizationId);
    if (previous.status !== "active" && previous.status !== "suspended") {
      throw new AdminActionError("Approve the broker before editing the profile.", 403);
    }
    const changedFields = (Object.keys(next) as (keyof typeof next)[]).filter((key) => previous[key] !== next[key]);
    if (changedFields.length > 0) {
      if (changedFields.includes("organizationName")) {
        db.prepare("UPDATE broker_organizations SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
          .run(next.organizationName, organizationId);
      }
      if (changedFields.includes("ownerName")) {
        db.prepare("UPDATE user SET name = ?, updatedAt = ? WHERE id = ?")
          .run(next.ownerName, new Date().toISOString(), previous.ownerUserId);
      }
      if (changedFields.some((key) => key.startsWith("contact"))) {
        if (hasContact) {
          db.prepare(`
            INSERT INTO broker_profiles (user_id, contact_name, contact_phone, contact_whatsapp, contact_email)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET contact_name = excluded.contact_name,
              contact_phone = excluded.contact_phone, contact_whatsapp = excluded.contact_whatsapp,
              contact_email = excluded.contact_email, updated_at = CURRENT_TIMESTAMP
          `).run(previous.ownerUserId, next.contactName, next.contactPhone, next.contactWhatsapp, next.contactEmail);
        } else {
          db.prepare("DELETE FROM broker_profiles WHERE user_id = ?").run(previous.ownerUserId);
        }
      }
      db.prepare(`
        INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
        VALUES (?, ?, ?, 'organization.profile_updated', 'broker_organization', ?, ?)
      `).run(randomUUID(), actorUserId, organizationId, organizationId, JSON.stringify({ changedFields }));
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return getBrokerForAdmin(actorUserId, organizationId);
}

export function listRecentAdminEvents(actorUserId: string) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  return db.prepare(`
    SELECT e.id, e.action, e.organization_id AS organizationId, e.details_json AS detailsJson, e.created_at AS createdAt,
      o.name AS organizationName, u.email AS actorEmail
    FROM audit_events e
    LEFT JOIN broker_organizations o ON o.id = e.organization_id
    LEFT JOIN user u ON u.id = e.actor_user_id
    WHERE e.subject_type = 'broker_organization'
    ORDER BY e.created_at DESC, e.rowid DESC
    LIMIT 20
  `).all() as {
    id: string;
    action: string;
    organizationId: string | null;
    detailsJson: string;
    createdAt: string;
    organizationName: string | null;
    actorEmail: string | null;
  }[];
}

export function listBrokerListingsForAdmin(actorUserId: string, organizationId: string) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  const organization = db.prepare("SELECT id, name FROM broker_organizations WHERE id = ?")
    .get(organizationId) as { id: string; name: string } | undefined;
  if (!organization) throw new AdminActionError("Broker not found.", 404);
  const listings = db.prepare(`
    SELECT id, title, status, publication_state AS publicationState,
      offer_mode AS offerType, property_type AS propertyType, data_version AS dataVersion,
      sale_price AS salePrice, sale_currency AS saleCurrency,
      rent_price AS rentPrice, rent_currency AS rentCurrency, rent_term_months AS rentTermMonths,
      price_amount AS priceAmount, currency, area_square_meters AS areaSquareMeters,
      bedrooms, bathrooms, floor, floor_count AS floorCount,
      location_text AS locationText, created_at AS createdAt,
      (SELECT id FROM listing_images WHERE listing_id = listings.id ORDER BY position, created_at, rowid LIMIT 1) AS coverImageId
    FROM listings WHERE organization_id = ? ORDER BY created_at DESC, rowid DESC
  `).all(organizationId) as {
    id: string; title: string; status: string; publicationState: string;
    offerType: string; propertyType: string; dataVersion: number;
    salePrice: number | null; saleCurrency: string | null; rentPrice: number | null;
    rentCurrency: string | null; rentTermMonths: number | null;
    priceAmount: number | null; currency: string | null; areaSquareMeters: number | null;
    bedrooms: number | null; bathrooms: number | null; floor: number | null; floorCount: number | null;
    locationText: string; createdAt: string; coverImageId: string | null;
  }[];
  return { organization, listings };
}

export function inspectBrokerListing(actorUserId: string, organizationId: string, listingId: string) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  db.exec("BEGIN IMMEDIATE");
  try {
    const listing = db.prepare(`
      SELECT l.id, l.title, l.description, l.status, l.offer_mode AS offerType,
        l.property_type AS propertyType, l.sale_price AS salePrice, l.sale_currency AS saleCurrency,
        l.rent_price AS rentPrice, l.rent_currency AS rentCurrency, l.rent_term_months AS rentTermMonths,
        l.sale_state AS saleState, l.rent_state AS rentState,
        l.price_amount AS priceAmount, l.currency, l.area_square_meters AS areaSquareMeters,
        l.location_text AS locationText, l.contact_name AS contactName, l.contact_phone AS contactPhone,
        l.owner_name AS ownerName, l.owner_phone AS ownerPhone,
        l.contact_whatsapp AS contactWhatsapp, l.contact_email AS contactEmail,
        l.latitude, l.longitude,
        l.land_use AS landUse, l.bedrooms, l.bathrooms, l.floor, l.floor_count AS floorCount,
        (SELECT extras_json FROM listing_extra_details WHERE listing_id = l.id) AS extrasJson,
        l.created_at AS createdAt, o.name AS organizationName
      FROM listings l JOIN broker_organizations o ON o.id = l.organization_id
      WHERE l.id = ? AND l.organization_id = ?
    `).get(listingId, organizationId) as {
      id: string; title: string; description: string; status: string; offerType: string; propertyType: string;
      salePrice: number | null; saleCurrency: string | null; rentPrice: number | null; rentCurrency: string | null;
      rentTermMonths: number | null; saleState: string; rentState: string;
      priceAmount: number | null; currency: string | null; areaSquareMeters: number | null;
      locationText: string; contactName: string; contactPhone: string; contactWhatsapp: string; contactEmail: string;
      ownerName: string; ownerPhone: string;
      landUse: string; bedrooms: number | null; bathrooms: number | null; floor: number | null; floorCount: number | null;
      latitude: number | null; longitude: number | null;
      extrasJson: string | null;
      createdAt: string;
      organizationName: string;
    } | undefined;
    if (!listing) throw new AdminActionError("Listing not found.", 404);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'listing.inspected', 'listing', ?, '{}')
    `).run(randomUUID(), actorUserId, organizationId, listingId);
    db.exec("COMMIT");
    return listing;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function listAdminListingImages(actorUserId: string, organizationId: string, listingId: string) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  return db.prepare(`
    SELECT i.id FROM listing_images i JOIN listings l ON l.id = i.listing_id
    WHERE l.id = ? AND l.organization_id = ? ORDER BY i.position, i.created_at, i.rowid
  `).all(listingId, organizationId) as { id: string }[];
}

export function getAdminListingImageKey(actorUserId: string, organizationId: string, listingId: string, imageId: string) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  const row = db.prepare(`
    SELECT i.storage_key AS storageKey FROM listing_images i
    JOIN listings l ON l.id = i.listing_id
    WHERE l.id = ? AND l.organization_id = ? AND i.id = ?
  `).get(listingId, organizationId, imageId) as { storageKey: string } | undefined;
  if (!row) throw new AdminActionError("Photo not found.", 404);
  return row.storageKey;
}

export function getPlatformMetrics(actorUserId: string) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  const rows = db.prepare("SELECT status, count(*) AS count FROM listings GROUP BY status").all() as
    { status: "available" | "sold" | "rented" | "archived"; count: number }[];
  const listings = { available: 0, sold: 0, rented: 0, archived: 0 };
  for (const row of rows) listings[row.status] = row.count;
  return { listings };
}

export function changeOrganizationStatus(
  actorUserId: string,
  organizationId: string,
  expectedStatus: OrganizationStatus,
  nextStatus: OrganizationStatus,
  reason: string,
) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  const normalizedReason = reason.trim();
  if (normalizedReason.length > 500) throw new AdminActionError("Reason is too long.", 400);
  if ((nextStatus === "suspended" || nextStatus === "banned") && normalizedReason.length < 5) {
    throw new AdminActionError("A reason of at least 5 characters is required.", 400);
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db.prepare("SELECT status FROM broker_organizations WHERE id = ?").get(organizationId) as
      | { status: OrganizationStatus }
      | undefined;
    if (!row) throw new AdminActionError("Organization not found.", 404);
    if (row.status !== expectedStatus) throw new AdminActionError("Status changed. Refresh and try again.", 409);
    if (!transitions[row.status].includes(nextStatus)) {
      throw new AdminActionError("This status change is not allowed.", 400);
    }

    db.prepare("UPDATE broker_organizations SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(nextStatus, organizationId);
    if (row.status === "pending" && nextStatus === "active") {
      const startsAt = new Date();
      const endsAt = new Date(startsAt.getTime() + 30 * 24 * 60 * 60 * 1000);
      db.prepare("INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status) VALUES (?, ?, ?, ?, 'active')")
        .run(randomUUID(), organizationId, startsAt.toISOString(), endsAt.toISOString());
    }
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, ?, 'broker_organization', ?, ?)
    `).run(
      randomUUID(), actorUserId, organizationId, `organization.${nextStatus}`, organizationId,
      JSON.stringify({ previousStatus: row.status, nextStatus, reason: normalizedReason }),
    );
    db.exec("COMMIT");
    return { status: nextStatus };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function addCalendarMonths(date: Date, months: number): Date {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1,
    date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds()));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target;
}

export function extendSubscription(actorUserId: string, organizationId: string, months: number) {
  if (!isSuperAdmin(actorUserId)) throw new AdminActionError("Admin access required.", 403);
  if (![1, 3, 6, 12].includes(months)) throw new AdminActionError("Choose a valid term.", 400);
  db.exec("BEGIN IMMEDIATE");
  try {
    const organization = db.prepare("SELECT status FROM broker_organizations WHERE id = ?").get(organizationId) as
      { status: OrganizationStatus } | undefined;
    if (!organization) throw new AdminActionError("Organization not found.", 404);
    if (organization.status !== "active" && organization.status !== "suspended") {
      throw new AdminActionError("This organization cannot be renewed.", 400);
    }
    const latest = db.prepare("SELECT max(ends_at) AS endsAt FROM subscriptions WHERE organization_id = ? AND status = 'active'")
      .get(organizationId) as { endsAt: string | null };
    const startsAt = new Date(Math.max(Date.now(), latest.endsAt ? Date.parse(latest.endsAt) : 0));
    const endsAt = addCalendarMonths(startsAt, months);
    db.prepare("INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status) VALUES (?, ?, ?, ?, 'active')")
      .run(randomUUID(), organizationId, startsAt.toISOString(), endsAt.toISOString());
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'subscription.extended', 'broker_organization', ?, ?)
    `).run(randomUUID(), actorUserId, organizationId, organizationId, JSON.stringify({ months, endsAt: endsAt.toISOString() }));
    db.exec("COMMIT");
    return { endsAt: endsAt.toISOString() };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
