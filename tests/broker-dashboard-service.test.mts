import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-dashboard-test-${randomUUID()}.sqlite`);
const { db } = await import("../src/lib/db");
const { getBrokerDashboard } = await import("../src/lib/broker-dashboard-service");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY, name TEXT, email TEXT)");
db.exec(readFileSync(path.join(process.cwd(), "migrations", "001_foundation.sql"), "utf8"));
db.prepare("INSERT INTO user (id, name, email) VALUES ('owner', 'Owner', 'owner@example.test')").run();
for (const id of ["org-a", "org-b"]) {
  db.prepare("INSERT INTO broker_organizations (id, name, status) VALUES (?, ?, 'active')").run(id, id);
}
for (const [id, organizationId] of [["missing-a", "org-a"], ["ready-a", "org-a"], ["missing-b", "org-b"]]) {
  db.prepare("INSERT INTO listings (id, organization_id, created_by_user_id, title, offer_type) VALUES (?, ?, 'owner', ?, 'sale')")
    .run(id, organizationId, id);
}
db.prepare("INSERT INTO listing_images (id, listing_id, storage_key) VALUES ('photo-a', 'ready-a', 'photo-a.webp')").run();
for (const [id, listingId, expiresAt, revokedAt] of [
  ["soon-a", "ready-a", "2026-11-16T00:00:00.000Z", null],
  ["soon-a-again", "ready-a", "2026-11-16T12:00:00.000Z", null],
  ["late-a", "ready-a", "2026-11-20T00:00:00.000Z", null],
  ["revoked-a", "ready-a", "2026-11-16T00:00:00.000Z", "2026-11-14T00:00:00.000Z"],
  ["soon-b", "missing-b", "2026-11-16T00:00:00.000Z", null],
] as const) {
  db.prepare("INSERT INTO share_links (id, listing_id, token_hash, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, listingId, id, expiresAt, revokedAt);
}
for (const [id, organizationId, listingId] of [
  ["event-a", "org-a", "ready-a"], ["event-b", "org-b", "missing-b"],
] as const) {
  db.prepare("INSERT INTO audit_events (id, organization_id, action, subject_type, subject_id) VALUES (?, ?, 'listing.published', 'listing', ?)")
    .run(id, organizationId, listingId);
}

test("broker dashboard scopes attention and activity to one organization", () => {
  const dashboard = getBrokerDashboard("org-a", new Date("2026-11-15T00:00:00.000Z"));
  assert.deepEqual(dashboard.needsPhotos.map((item) => item.id), ["missing-a"]);
  assert.deepEqual(dashboard.expiringLinks.map((item) => item.listingId), ["ready-a"]);
  assert.equal(dashboard.expiringLinks[0].expiresAt, "2026-11-16T00:00:00.000Z");
  assert.deepEqual(dashboard.activity.map((item) => item.id), ["event-a"]);
  assert.equal(getBrokerDashboard("org-b", new Date("2026-11-15T00:00:00.000Z")).needsPhotos[0].id, "missing-b");
});
