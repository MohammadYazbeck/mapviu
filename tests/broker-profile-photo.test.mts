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
const { BrokerPhotoError, getAdminBrokerPhotoId, getBrokerPhotoId, getBrokerCoverPhotoId,
  readAdminBrokerPhoto, readBrokerPhoto, readBrokerCoverPhoto, removeAdminBrokerPhoto, removeBrokerPhoto,
  removeBrokerCoverPhoto, replaceAdminBrokerPhoto, replaceBrokerPhoto, replaceBrokerCoverPhoto } =
  await import("../src/lib/broker-profile-photo");
const { AdminActionError } = await import("../src/lib/admin-service");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, loginPhone TEXT)");
for (const name of ["001_foundation.sql", "007_broker_profile.sql", "012_broker_profile_photo.sql", "016_broker_cover_photo.sql"]) {
  db.exec(readFileSync(path.join(process.cwd(), "migrations", name), "utf8"));
}
for (const id of ["broker", "other", "admin"]) {
  db.prepare("INSERT INTO user (id, name, email) VALUES (?, ?, ?)").run(id, id, `${id}@example.test`);
}
db.prepare("INSERT INTO platform_roles (user_id, role) VALUES ('admin', 'super_admin')").run();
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
  assert.equal((db.prepare("SELECT count(*) AS count FROM broker_profile_photos WHERE user_id = 'broker' AND image_id = ?")
    .get(first.id) as { count: number }).count, 0);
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

test("cover photo replacement removes the old record and file", async () => {
  assert.equal(getBrokerCoverPhotoId("broker"), null);
  const first = await replaceBrokerCoverPhoto("broker", await photo("#30776d"));
  const firstPath = path.join(process.env.UPLOADS_PATH!, "covers", `${first.id}.webp`);
  assert.ok(existsSync(firstPath));
  assert.equal(getBrokerCoverPhotoId("broker"), first.id);
  assert.equal((await sharp(await readBrokerCoverPhoto("broker")).metadata()).format, "webp");

  const second = await replaceBrokerCoverPhoto("broker", await photo("#ff5b04"));
  const secondPath = path.join(process.env.UPLOADS_PATH!, "covers", `${second.id}.webp`);
  assert.equal(existsSync(firstPath), false);
  assert.ok(existsSync(secondPath));
  assert.equal(getBrokerCoverPhotoId("broker"), second.id);
  assert.equal((db.prepare("SELECT count(*) AS count FROM broker_cover_photos WHERE user_id = 'broker' AND image_id = ?")
    .get(first.id) as { count: number }).count, 0);
  await assert.rejects(() => readBrokerCoverPhoto("other"),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
  await assert.rejects(() => replaceBrokerCoverPhoto("broker", new File(["bad"], "bad.png", { type: "image/png" })),
    (error) => error instanceof BrokerPhotoError && error.status === 400);

  await removeBrokerCoverPhoto("broker");
  assert.equal(getBrokerCoverPhotoId("broker"), null);
  assert.equal(existsSync(secondPath), false);
});

test("expired brokers can view but cannot change their profile photo", async () => {
  const image = await replaceBrokerPhoto("broker", await photo("#16232b"));
  const cover = await replaceBrokerCoverPhoto("broker", await photo("#30776d"));
  db.prepare("UPDATE subscriptions SET ends_at = ? WHERE id = 'sub'").run(new Date(Date.now() - 1000).toISOString());
  assert.equal(getBrokerPhotoId("broker"), image.id);
  assert.ok((await readBrokerPhoto("broker")).length > 0);
  await assert.rejects(async () => replaceBrokerPhoto("broker", await photo("#30776d")),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
  await assert.rejects(() => removeBrokerPhoto("broker"),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
  assert.equal(getBrokerCoverPhotoId("broker"), cover.id);
  assert.ok((await readBrokerCoverPhoto("broker")).length > 0);
  await assert.rejects(async () => replaceBrokerCoverPhoto("broker", await photo("#ff5b04")),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
  await assert.rejects(() => removeBrokerCoverPhoto("broker"),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
});

test("admin can replace and remove an expired broker's photo without leaving the old file", async () => {
  const previousId = getBrokerPhotoId("broker");
  assert.ok(previousId);
  const previousPath = path.join(process.env.UPLOADS_PATH!, "profiles", `${previousId}.webp`);
  assert.throws(() => getAdminBrokerPhotoId("other", "org"),
    (error) => error instanceof AdminActionError && error.status === 403);
  const unauthorizedFile = await photo("#30776d");
  await assert.rejects(() => replaceAdminBrokerPhoto("other", "org", unauthorizedFile),
    (error) => error instanceof AdminActionError && error.status === 403);
  db.prepare("UPDATE broker_organizations SET status = 'pending' WHERE id = 'org'").run();
  await assert.rejects(() => replaceAdminBrokerPhoto("admin", "org", unauthorizedFile),
    (error) => error instanceof BrokerPhotoError && error.status === 403);
  db.prepare("UPDATE broker_organizations SET status = 'active' WHERE id = 'org'").run();

  const replacement = await replaceAdminBrokerPhoto("admin", "org", await photo("#ff5b04"));
  const replacementPath = path.join(process.env.UPLOADS_PATH!, "profiles", `${replacement.id}.webp`);
  assert.equal(getAdminBrokerPhotoId("admin", "org"), replacement.id);
  assert.equal(existsSync(previousPath), false);
  assert.ok(existsSync(replacementPath));
  assert.equal((await sharp(await readAdminBrokerPhoto("admin", "org")).metadata()).format, "webp");
  const event = db.prepare("SELECT action, actor_user_id FROM audit_events WHERE action = 'profile.photo_admin_updated'").get() as
    { action: string; actor_user_id: string };
  assert.equal(event.actor_user_id, "admin");

  await removeAdminBrokerPhoto("admin", "org");
  assert.equal(getAdminBrokerPhotoId("admin", "org"), null);
  assert.equal(existsSync(replacementPath), false);
  await assert.rejects(() => readAdminBrokerPhoto("admin", "org"),
    (error) => error instanceof BrokerPhotoError && error.status === 404);
});
