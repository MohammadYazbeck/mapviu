import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-profile-${randomUUID()}.sqlite`);
const { db } = await import("../src/lib/db");
const { getBrokerProfile, saveBrokerProfile, BrokerProfileError } = await import("../src/lib/broker-profile");
db.exec("CREATE TABLE user (id TEXT PRIMARY KEY)");
for (const name of ["001_foundation.sql", "007_broker_profile.sql"]) {
  db.exec(readFileSync(path.join(process.cwd(), "migrations", name), "utf8"));
}
for (const id of ["owner", "other"]) db.prepare("INSERT INTO user (id) VALUES (?)").run(id);
db.prepare("INSERT INTO broker_organizations (id, name, status) VALUES ('org', 'Broker A', 'active')").run();
db.prepare("INSERT INTO broker_memberships (user_id, organization_id, role) VALUES ('owner', 'org', 'owner')").run();
db.prepare("INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status) VALUES ('sub', 'org', ?, ?, 'active')")
  .run(new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + 86400000).toISOString());

test("broker contact profile is private, validated, and pauses after expiry", () => {
  assert.equal(getBrokerProfile("owner"), null);
  const profile = { contactName: "Broker A", contactPhone: "+963000000000", contactWhatsapp: "", contactEmail: "a@example.test" };
  assert.deepEqual(saveBrokerProfile("owner", profile), profile);
  assert.deepEqual(getBrokerProfile("owner"), profile);
  assert.throws(() => getBrokerProfile("other"), (error) => error instanceof BrokerProfileError && error.status === 403);
  db.prepare("UPDATE subscriptions SET ends_at = ? WHERE id = 'sub'").run(new Date(Date.now() - 1000).toISOString());
  assert.deepEqual(getBrokerProfile("owner"), profile);
  assert.throws(() => saveBrokerProfile("owner", profile), (error) => error instanceof BrokerProfileError && error.status === 403);
});
