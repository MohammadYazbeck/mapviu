import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-admin-test-${randomUUID()}.sqlite`);

const { db } = await import("../src/lib/db");
const { AdminActionError, addCalendarMonths, changeOrganizationStatus, extendSubscription, getBrokerForAdmin, updateBrokerProfileForAdmin, getPlatformMetrics, isSuperAdmin, listOrganizations, listRecentAdminEvents, inspectBrokerListing, listBrokerListingsForAdmin } =
  await import("../src/lib/admin-service");
const { getBrokerAccess } = await import("../src/lib/broker-access");
const { getMapOverlayTransform, saveMapOverlayTransform } = await import("../src/lib/map-overlay");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, updatedAt TEXT, loginPhone TEXT)");
db.exec(readFileSync(path.join(process.cwd(), "migrations", "001_foundation.sql"), "utf8"));
db.exec(readFileSync(path.join(process.cwd(), "migrations", "002_listing_details.sql"), "utf8"));
db.exec(readFileSync(path.join(process.cwd(), "migrations", "006_syrian_listings.sql"), "utf8"));
db.exec(readFileSync(path.join(process.cwd(), "migrations", "007_broker_profile.sql"), "utf8"));
db.exec(readFileSync(path.join(process.cwd(), "migrations", "008_listing_publication.sql"), "utf8"));
db.exec(readFileSync(path.join(process.cwd(), "migrations", "009_listing_extras.sql"), "utf8"));
db.exec(readFileSync(path.join(process.cwd(), "migrations", "010_listing_cover_index.sql"), "utf8"));
db.exec(readFileSync(path.join(process.cwd(), "migrations", "011_listing_owner.sql"), "utf8"));
db.exec(readFileSync(path.join(process.cwd(), "migrations", "015_map_overlay.sql"), "utf8"));
db.prepare("INSERT INTO user (id, name, email) VALUES (?, ?, ?)").run("admin", "Admin", "admin@example.test");
db.prepare("INSERT INTO user (id, name, email) VALUES (?, ?, ?)").run("broker", "Broker", "broker@example.test");
db.prepare("INSERT INTO platform_roles (user_id, role) VALUES (?, 'super_admin')").run("admin");
db.prepare("INSERT INTO broker_organizations (id, name) VALUES (?, ?)").run("org-a", "Office A");
db.prepare("INSERT INTO broker_memberships (user_id, organization_id, role) VALUES (?, ?, 'owner')")
  .run("broker", "org-a");

test("only admins can save the global parcel alignment", () => {
  assert.deepEqual(getMapOverlayTransform(), { lat: 0, lng: 0, rotationDeg: 0, scale: 1 });
  const alignment = { lat: 0.0002, lng: -0.0003, rotationDeg: 1.5, scale: 1.002 };
  assert.throws(() => saveMapOverlayTransform("broker", alignment), /Admin access required/);
  assert.throws(() => saveMapOverlayTransform("admin", { ...alignment, scale: 99 }), RangeError);
  assert.deepEqual(saveMapOverlayTransform("admin", alignment), alignment);
  assert.deepEqual(getMapOverlayTransform(), alignment);
});

test("only an explicitly assigned admin may change an organization", () => {
  assert.equal(isSuperAdmin("admin"), true);
  assert.equal(isSuperAdmin("broker"), false);
  assert.throws(
    () => changeOrganizationStatus("broker", "org-a", "pending", "active", ""),
    (error) => error instanceof AdminActionError && error.status === 403,
  );
  assert.throws(
    () => listOrganizations("broker"),
    (error) => error instanceof AdminActionError && error.status === 403,
  );
  assert.throws(
    () => listRecentAdminEvents("broker"),
    (error) => error instanceof AdminActionError && error.status === 403,
  );
  assert.throws(
    () => getPlatformMetrics("broker"),
    (error) => error instanceof AdminActionError && error.status === 403,
  );
  assert.deepEqual(getPlatformMetrics("admin").listings, { available: 0, sold: 0, rented: 0, archived: 0 });
  assert.equal(listOrganizations("admin")[0].status, "pending");
  assert.equal(Object.getPrototypeOf(listOrganizations("admin")[0]), Object.prototype);
  assert.throws(() => updateBrokerProfileForAdmin("admin", "org-a", {
    organizationName: "Office A", ownerName: "Broker", contactName: "", contactPhone: "",
    contactWhatsapp: "", contactEmail: "",
  }), (error) => error instanceof AdminActionError && error.status === 403);
});

test("approval is audited and stale status changes are rejected", () => {
  assert.deepEqual(changeOrganizationStatus("admin", "org-a", "pending", "active", ""), { status: "active" });
  assert.equal(getBrokerAccess("broker").state, "active");
  assert.throws(
    () => changeOrganizationStatus("admin", "org-a", "pending", "banned", "Valid reason"),
    (error) => error instanceof AdminActionError && error.status === 409,
  );
  const event = db.prepare("SELECT action, details_json FROM audit_events WHERE organization_id = ?").get("org-a") as
    { action: string; details_json: string };
  assert.equal(event.action, "organization.active");
  assert.deepEqual(JSON.parse(event.details_json), {
    previousStatus: "pending", nextStatus: "active", reason: "",
  });
  assert.equal(listRecentAdminEvents("admin")[0].organizationId, "org-a");
});

test("admin edits broker identity and contact profile without changing login email", () => {
  assert.throws(() => getBrokerForAdmin("broker", "org-a"),
    (error) => error instanceof AdminActionError && error.status === 403);
  assert.throws(() => getBrokerForAdmin("admin", "missing"),
    (error) => error instanceof AdminActionError && error.status === 404);
  const original = getBrokerForAdmin("admin", "org-a");
  assert.equal(original.contactPhone, "");
  const value = {
    organizationName: "  Office B ", ownerName: " New Owner ",
    contactName: "New Contact", contactPhone: "+963 11 123 4567",
    contactWhatsapp: "", contactEmail: "contact@example.test",
  };
  assert.throws(() => updateBrokerProfileForAdmin("broker", "org-a", value),
    (error) => error instanceof AdminActionError && error.status === 403);
  assert.throws(() => updateBrokerProfileForAdmin("admin", "missing", value),
    (error) => error instanceof AdminActionError && error.status === 404);
  assert.throws(() => updateBrokerProfileForAdmin("admin", "org-a", { ...value, contactPhone: "" }),
    (error) => error instanceof AdminActionError && error.status === 400);
  assert.throws(() => updateBrokerProfileForAdmin("admin", "org-a", { ...value, contactEmail: "invalid" }),
    (error) => error instanceof AdminActionError && error.status === 400);
  assert.equal(getBrokerForAdmin("admin", "org-a").organizationName, original.organizationName);

  const updated = updateBrokerProfileForAdmin("admin", "org-a", value);
  assert.equal(updated.organizationName, "Office B");
  assert.equal(updated.ownerName, "New Owner");
  assert.equal(updated.contactPhone, "+963 11 123 4567");
  assert.equal(updated.ownerEmail, "broker@example.test");
  assert.equal(listOrganizations("admin")[0].ownerName, "New Owner");
  const event = db.prepare("SELECT action, details_json FROM audit_events WHERE action = 'organization.profile_updated'").get() as
    { action: string; details_json: string };
  assert.equal(event.action, "organization.profile_updated");
  assert.deepEqual(JSON.parse(event.details_json), {
    changedFields: ["organizationName", "ownerName", "contactName", "contactPhone", "contactEmail"],
  });
  assert.equal(event.details_json.includes("+963"), false);

  updateBrokerProfileForAdmin("admin", "org-a", value);
  const count = db.prepare("SELECT count(*) AS count FROM audit_events WHERE action = 'organization.profile_updated'")
    .get() as { count: number };
  assert.equal(count.count, 1);
  const cleared = updateBrokerProfileForAdmin("admin", "org-a", {
    ...value, contactName: "", contactPhone: "", contactWhatsapp: "", contactEmail: "",
  });
  assert.equal(cleared.contactName, "");
  assert.equal(db.prepare("SELECT count(*) AS count FROM broker_profiles WHERE user_id = 'broker'").get()?.count, 0);
});

test("admin can extend a calendar-month term; expiry makes broker read-only", () => {
  const before = listOrganizations("admin")[0].subscriptionEndsAt;
  assert(before);
  assert.throws(() => extendSubscription("broker", "org-a", 1),
    (error) => error instanceof AdminActionError && error.status === 403);
  assert.throws(() => extendSubscription("admin", "org-a", 30),
    (error) => error instanceof AdminActionError && error.status === 400);
  const extended = extendSubscription("admin", "org-a", 3);
  assert.equal(extended.endsAt, addCalendarMonths(new Date(before), 3).toISOString());
  db.prepare("UPDATE subscriptions SET ends_at = ? WHERE organization_id = ?")
    .run(new Date(Date.now() - 1000).toISOString(), "org-a");
  assert.equal(getBrokerAccess("broker").state, "expired");
  extendSubscription("admin", "org-a", 1);
  assert.equal(getBrokerAccess("broker").state, "active");
});

test("calendar renewal clamps end-of-month dates", () => {
  assert.equal(addCalendarMonths(new Date("2025-01-31T12:00:00.000Z"), 1).toISOString(), "2025-02-28T12:00:00.000Z");
  assert.equal(addCalendarMonths(new Date("2024-01-31T12:00:00.000Z"), 1).toISOString(), "2024-02-29T12:00:00.000Z");
});

test("admin listing inspection is read-only and audited", () => {
  const { id } = db.prepare(`
    INSERT INTO listings (id, organization_id, created_by_user_id, title, offer_type)
    VALUES ('listing-a', 'org-a', 'broker', 'Sample apartment', 'sale') RETURNING id
  `).get() as { id: string };
  assert.equal(listBrokerListingsForAdmin("admin", "org-a").listings[0].id, id);
  assert.throws(() => inspectBrokerListing("broker", "org-a", id),
    (error) => error instanceof AdminActionError && error.status === 403);
  assert.equal(inspectBrokerListing("admin", "org-a", id).title, "Sample apartment");
  assert.equal(inspectBrokerListing("admin", "org-a", id).ownerName, "");
  const event = db.prepare("SELECT action FROM audit_events WHERE actor_user_id = 'admin' AND subject_id = ?")
    .get(id) as { action: string };
  assert.equal(event.action, "listing.inspected");
});

test("suspension needs a reason, blocks reapproval, and can be reinstated", () => {
  assert.throws(
    () => changeOrganizationStatus("admin", "org-a", "active", "suspended", ""),
    (error) => error instanceof AdminActionError && error.status === 400,
  );
  changeOrganizationStatus("admin", "org-a", "active", "suspended", "Review required");
  assert.throws(
    () => changeOrganizationStatus("admin", "org-a", "suspended", "pending", ""),
    (error) => error instanceof AdminActionError && error.status === 400,
  );
  changeOrganizationStatus("admin", "org-a", "suspended", "active", "");
  assert.equal(listOrganizations("admin")[0].status, "active");
});

test("ban is terminal", () => {
  changeOrganizationStatus("admin", "org-a", "active", "banned", "Repeated policy breach");
  assert.throws(
    () => changeOrganizationStatus("admin", "org-a", "banned", "active", ""),
    (error) => error instanceof AdminActionError && error.status === 400,
  );
});
