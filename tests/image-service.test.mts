import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";

const testId = randomUUID();
process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-images-${testId}.sqlite`);
process.env.UPLOADS_PATH = path.join(tmpdir(), `mapviu-images-${testId}`);

const { db } = await import("../src/lib/db");
const { createListing } = await import("../src/lib/listing-service");
const { addListingImage, listListingImages, readListingImage, removeListingImage, ImageError } =
  await import("../src/lib/image-service");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY)");
for (const migration of ["001_foundation.sql", "002_listing_details.sql", "006_syrian_listings.sql", "008_listing_publication.sql", "009_listing_extras.sql", "011_listing_owner.sql"]) {
  db.exec(readFileSync(path.join(process.cwd(), "migrations", migration), "utf8"));
}
for (const [userId, orgId] of [["owner-a", "org-a"], ["owner-b", "org-b"]]) {
  db.prepare("INSERT INTO user (id) VALUES (?)").run(userId);
  db.prepare("INSERT INTO broker_organizations (id, name, status) VALUES (?, ?, 'active')").run(orgId, orgId);
  db.prepare("INSERT INTO broker_memberships (user_id, organization_id, role) VALUES (?, ?, 'owner')").run(userId, orgId);
  db.prepare("INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status) VALUES (?, ?, ?, ?, 'active')")
    .run(randomUUID(), orgId, new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + 86400000).toISOString());
}
const listing = createListing("owner-a", {
  title: "Image test plot", description: "An image test plot", offerType: "sale", propertyType: "land",
  salePrice: 50000, saleCurrency: "USD", rentPrice: null, rentCurrency: null, rentTermMonths: null,
  areaSquareMeters: 400, governorate: "Damascus", city: "Damascus", neighborhood: "Mazzeh", street: "",
  landUse: "Residential", bedrooms: null, bathrooms: null, floor: null, floorCount: null,
  contactName: "Owner A", contactPhone: "+963000000000", contactWhatsapp: "", contactEmail: "",
});
const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: "#ff5b04" } })
  .png().toBuffer();
const validFile = new File([png], "test.png", { type: "image/png" });

test("photo is re-encoded and private to its broker", async () => {
  const image = await addListingImage("owner-a", listing.id, validFile);
  const imagePath = path.join(process.env.UPLOADS_PATH!, `${image.id}.webp`);
  assert.ok(existsSync(imagePath));
  assert.deepEqual(listListingImages("owner-a", listing.id), [image]);
  const bytes = await readListingImage("owner-a", listing.id, image.id);
  assert.equal(await sharp(bytes).metadata().then((metadata) => metadata.format), "webp");
  await assert.rejects(() => readListingImage("owner-b", listing.id, image.id));
  await assert.rejects(() => removeListingImage("owner-b", listing.id, image.id));
  await removeListingImage("owner-a", listing.id, image.id);
  assert.deepEqual(listListingImages("owner-a", listing.id), []);
  assert.equal((db.prepare("SELECT count(*) AS count FROM listing_images WHERE id = ?").get(image.id) as { count: number }).count, 0);
  assert.equal(existsSync(imagePath), false);
});

test("invalid and oversized uploads are rejected", async () => {
  await assert.rejects(
    () => addListingImage("owner-a", listing.id, new File(["not an image"], "fake.png", { type: "image/png" })),
    (error) => error instanceof ImageError && error.status === 400,
  );
  await assert.rejects(
    () => addListingImage("owner-a", listing.id, new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.png", { type: "image/png" })),
    (error) => error instanceof ImageError && error.status === 400,
  );
});
