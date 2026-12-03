import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";

const testId = randomUUID();
process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-profile-photo-${testId}.sqlite`);
process.env.UPLOADS_PATH = path.join(tmpdir(), `mapviu-profile-photo-${testId}`);

const { db } = await import("../src/lib/db");
const { BrokerPhotoError, getBrokerPhotoId, readBrokerPhoto, removeBrokerPhoto, replaceBrokerPhoto } =
  await import("../src/lib/broker-profile-photo");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY)");
for (const name of ["001_foundation.sql", "007_broker_profile.sql", "012_broker_profile_photo.sql"]) {
  db.exec(readFileSync(path.join(process.cwd(), "migrations", name), "utf8"));
}
for (const id of ["broker", "other"]) db.prepare("INSERT INTO user (id) VALUES (?)").run(id);
db.prepare("INSERT INTO broker_organizations (id, name, status) VALUES ('org', 'Office', 'active')").run();
db.prepare("INSERT INTO broker_memberships (user_id, organization_id, role) VALUES ('broker', 'org', 'owner')").run();
db.prepare("INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status) VALUES ('sub', 'org', ?, ?, 'active')")
  .run(new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + 86400000).toISOString());

async function photo(color: string) {
  const bytes = await sharp({ create: { width: 20, height: 10, channels: 3, background: color } }).png().toBuffer();
  return new File([new Uint8Array(bytes)], "portrait.png", { type: "image/png" });
}

test("replacing a broker photo deletes the old file and keeps it private", async () => {
  assert.equal(getBrokerPhotoId("broker"), null);
  const first = await replaceBrokerPhoto("broker", await photo("#30776d"));
  const firstPath = path.join(process.env.UPLOADS_PATH!, "profiles", `${first.id}.webp`);
  assert.ok(existsSync(firstPath));
  assert.equal(getBrokerPhotoId("broker"), first.id);
  assert.equal((await sharp(await readBrokerPhoto("broker")).metadata()).format, "webp");

  const second = await replaceBrokerPhoto("broker", await photo("#ff5b04"));
  const secondPath = path.join(process.env.UPLOADS_PATH!, "profiles", `${second.id}.webp`);
  assert.equal(existsSync(firstPath), false);
  assert.ok(existsSync(secondPath));
  assert.equal(getBrokerPhotoId("broker"), second.id);
  await assert.rejects(() => readBrokerPhoto("other"),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
  await assert.rejects(() => replaceBrokerPhoto("broker", new File(["bad"], "bad.png", { type: "image/png" })),
    (error) => error instanceof BrokerPhotoError && error.status === 400);
  assert.equal(getBrokerPhotoId("broker"), second.id);
  assert.ok(existsSync(secondPath));

  await removeBrokerPhoto("broker");
  assert.equal(getBrokerPhotoId("broker"), null);
  assert.equal(existsSync(secondPath), false);
});

test("expired brokers can view but cannot change their profile photo", async () => {
  const image = await replaceBrokerPhoto("broker", await photo("#16232b"));
  db.prepare("UPDATE subscriptions SET ends_at = ? WHERE id = 'sub'").run(new Date(Date.now() - 1000).toISOString());
  assert.equal(getBrokerPhotoId("broker"), image.id);
  assert.ok((await readBrokerPhoto("broker")).length > 0);
  await assert.rejects(async () => replaceBrokerPhoto("broker", await photo("#30776d")),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
  await assert.rejects(() => removeBrokerPhoto("broker"),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
});
