import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-test-${randomUUID()}.sqlite`);

const { db } = await import("../src/lib/db");
const { getBrokerAccess, getBrokerListingForUser, requestBrokerOrganization } = await import("../src/lib/broker-access");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY)");
db.exec(readFileSync(path.join(process.cwd(), "migrations", "001_foundation.sql"), "utf8"));
db.prepare("INSERT INTO user (id) VALUES (?)").run("owner-a");
db.prepare("INSERT INTO user (id) VALUES (?)").run("owner-b");

test("new broker requests remain pending until explicitly approved", () => {
  assert.deepEqual(getBrokerAccess("owner-a"), { state: "none" });
  requestBrokerOrganization("owner-a", "Office A");
  assert.deepEqual(getBrokerAccess("owner-a"), { state: "pending", organizationName: "Office A" });
  assert.throws(() => requestBrokerOrganization("owner-a", "Another Office"));
});

test("invalid organization names do not create accounts", () => {
  assert.throws(() => requestBrokerOrganization("owner-b", " "));
  assert.deepEqual(getBrokerAccess("owner-b"), { state: "none" });
});

test("listing lookup checks active membership and organization ownership", () => {
  requestBrokerOrganization("owner-b", "Office B");
  const organizationA = db.prepare("SELECT organization_id AS id FROM broker_memberships WHERE user_id = ?").get("owner-a") as { id: string };
  const organizationB = db.prepare("SELECT organization_id AS id FROM broker_memberships WHERE user_id = ?").get("owner-b") as { id: string };
  db.prepare("UPDATE broker_organizations SET status = 'active' WHERE id IN (?, ?)").run(organizationA.id, organizationB.id);
  assert.equal(getBrokerAccess("owner-a").state, "expired");
  for (const organizationId of [organizationA.id, organizationB.id]) {
    db.prepare("INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status) VALUES (?, ?, ?, ?, 'active')")
      .run(randomUUID(), organizationId, new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + 86400000).toISOString());
  }
  db.prepare("INSERT INTO listings (id, organization_id, created_by_user_id, title, offer_type) VALUES (?, ?, ?, ?, ?)")
    .run("listing-a", organizationA.id, "owner-a", "Private A", "sale");

  assert.equal(getBrokerListingForUser("owner-a", "listing-a")?.title, "Private A");
  assert.equal(getBrokerListingForUser("owner-b", "listing-a"), undefined);
  db.prepare("UPDATE broker_organizations SET status = 'suspended' WHERE id = ?").run(organizationA.id);
  assert.equal(getBrokerListingForUser("owner-a", "listing-a"), undefined);
});
