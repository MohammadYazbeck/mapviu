import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-orders-${randomUUID()}.sqlite`);
const { db } = await import("../src/lib/db");
const { createOrder, deleteOrder, getOrderForUser, listOrdersForUser, OrderError, updateOrder } =
  await import("../src/lib/order-service");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY)");
for (const migration of ["001_foundation.sql", "013_broker_orders.sql"]) {
  db.exec(readFileSync(path.join(process.cwd(), "migrations", migration), "utf8"));
}
for (const [userId, orgId] of [["broker-a", "org-a"], ["broker-b", "org-b"]]) {
  db.prepare("INSERT INTO user (id) VALUES (?)").run(userId);
  db.prepare("INSERT INTO broker_organizations (id, name, status) VALUES (?, ?, 'active')").run(orgId, orgId);
  db.prepare("INSERT INTO broker_memberships (user_id, organization_id, role) VALUES (?, ?, 'owner')").run(userId, orgId);
  db.prepare("INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status) VALUES (?, ?, ?, ?, 'active')")
    .run(randomUUID(), orgId, new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + 86_400_000).toISOString());
}

const input = { listingName: "Yafour apartment", requestText: "Client needs a three-bedroom apartment near the main road.",
  ownerName: "Property Owner", ownerPhone: "+963 999 000 000" };

test("orders are private to the broker organization and searchable", () => {
  const created = createOrder("broker-a", input);
  assert.equal(created.listingName, input.listingName);
  assert.equal(created.requestText, input.requestText);
  assert.equal(listOrdersForUser("broker-a", "three-bedroom").count, 1);
  assert.equal(listOrdersForUser("broker-a", "Property Owner").count, 1);
  assert.equal(listOrdersForUser("broker-a", "%").count, 0);
  assert.equal(listOrdersForUser("broker-b").count, 0);
  assert.equal(getOrderForUser("broker-b", created.id), undefined);
  assert.throws(() => updateOrder("broker-b", created.id, created.version, input),
    (error) => error instanceof OrderError && error.status === 404);
  assert.throws(() => deleteOrder("broker-b", created.id, created.version),
    (error) => error instanceof OrderError && error.status === 404);
});

test("editing requires the current version; deleting is audited", () => {
  const created = createOrder("broker-a", input);
  const updated = updateOrder("broker-a", created.id, created.version, { ...input, ownerPhone: "+963 111 111 111" });
  assert.equal(updated.version, created.version + 1);
  assert.equal(updated.ownerPhone, "+963 111 111 111");
  assert.throws(() => updateOrder("broker-a", created.id, created.version, input),
    (error) => error instanceof OrderError && error.status === 409);
  assert.throws(() => deleteOrder("broker-a", created.id, created.version),
    (error) => error instanceof OrderError && error.status === 409);
  deleteOrder("broker-a", created.id, updated.version);
  assert.equal(getOrderForUser("broker-a", created.id), undefined);
  assert.equal(db.prepare("SELECT action FROM audit_events WHERE subject_id = ? ORDER BY rowid DESC LIMIT 1").get(created.id)?.action, "broker_order.deleted");
});

test("all fields are required and expired brokers can only read", () => {
  for (const field of ["listingName", "requestText", "ownerName", "ownerPhone"] as const) {
    assert.throws(() => createOrder("broker-a", { ...input, [field]: "" }),
      (error) => error instanceof OrderError && error.status === 400);
  }
  const created = createOrder("broker-a", input);
  db.prepare("UPDATE subscriptions SET ends_at = ? WHERE organization_id = 'org-a'").run(new Date(Date.now() - 1000).toISOString());
  assert.equal(getOrderForUser("broker-a", created.id)?.id, created.id);
  assert.ok(listOrdersForUser("broker-a").count > 0);
  assert.throws(() => createOrder("broker-a", input), (error) => error instanceof OrderError && error.status === 403);
  assert.throws(() => updateOrder("broker-a", created.id, created.version, input),
    (error) => error instanceof OrderError && error.status === 403);
  assert.throws(() => deleteOrder("broker-a", created.id, created.version),
    (error) => error instanceof OrderError && error.status === 403);
});
