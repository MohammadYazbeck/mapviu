import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";

const testId = randomUUID();
process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-sharing-${testId}.sqlite`);
process.env.UPLOADS_PATH = path.join(tmpdir(), `mapviu-sharing-${testId}`);
process.env.BETTER_AUTH_SECRET = "test-only-secret-at-least-thirty-two-characters";

const { db } = await import("../src/lib/db");
const { createListing, changeListingStatus, getListingForUser, updateListing, publishListing } = await import("../src/lib/listing-service");
const { addListingImage, listListingImages, readListingImage } = await import("../src/lib/image-service");
const { replaceBrokerPhoto } = await import("../src/lib/broker-profile-photo");
const { createShareLink, listShareLinksForUser, consumeShareLink, readSharedImage, readSharedBrokerPhoto, revokeShareLink, ShareError } =
  await import("../src/lib/share-service");
const { nearbyParcels } = await import("../src/lib/parcel-catalog");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY)");
for (const migration of ["001_foundation.sql", "002_listing_details.sql", "003_sharing.sql", "005_share_visibility.sql", "006_syrian_listings.sql", "008_listing_publication.sql", "009_listing_extras.sql", "011_listing_owner.sql", "012_broker_profile_photo.sql"]) {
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
  title: "Share test plot", description: "Private description", offerType: "sale", propertyType: "land",
  salePrice: 50000, saleCurrency: "USD", rentPrice: null, rentCurrency: null, rentTermMonths: null,
  areaSquareMeters: 400, governorate: "Damascus", city: "Damascus", neighborhood: "Mazzeh", street: "",
  landUse: "Residential", bedrooms: null, bathrooms: null, floor: null, floorCount: null,
  contactName: "Broker A", contactPhone: "+963000000000", contactWhatsapp: "", contactEmail: "",
  ownerName: "Private Owner", ownerPhone: "+963111111111",
});
const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#30776d" } }).png().toBuffer();
const image = await addListingImage("owner-a", listing.id, new File([png], "plot.png", { type: "image/png" }));
publishListing("owner-a", listing.id, listing.version);

test("only the owning broker can create, list, and revoke links", () => {
  assert.throws(() => createShareLink("owner-b", listing.id, 24),
    (error) => error instanceof ShareError && error.status === 404);
  const link = createShareLink("owner-a", listing.id, 24, false, false);
  assert.equal(link.token.length, 43);
  assert.equal(listShareLinksForUser("owner-a", listing.id)[0].token, link.token);
  assert.throws(() => listShareLinksForUser("owner-b", listing.id),
    (error) => error instanceof ShareError && error.status === 404);
  assert.throws(() => revokeShareLink("owner-b", listing.id, link.id),
    (error) => error instanceof ShareError && error.status === 404);
});

test("link permits unlimited visits and applies visibility settings", async () => {
  const link = listShareLinksForUser("owner-a", listing.id)[0];
  const visit = consumeShareLink(link.token);
  assert.equal(visit?.listing.title, "Share test plot");
  assert.deepEqual(visit?.imageIds, [image.id]);
  assert.equal(visit?.listing.showPrice, false);
  assert.equal(visit?.listing.showContact, false);
  assert.equal(visit?.listing.priceAmount, null);
  assert.equal(visit?.listing.contactPhone, "");
  assert.equal(visit?.listing.brokerPhotoAvailable, false);
  assert.equal("ownerName" in visit!.listing, false);
  assert.equal("ownerPhone" in visit!.listing, false);
  assert(consumeShareLink(link.token));
  const bytes = await readSharedImage(visit!.grant, image.id);
  assert.equal(await sharp(bytes!).metadata().then((metadata) => metadata.format), "webp");
  assert.equal(await readSharedImage("invalid", image.id), null);
  revokeShareLink("owner-a", listing.id, link.id);
  assert.equal(await readSharedImage(visit!.grant, image.id), null);
});

test("broker photo follows contact visibility and share expiry", async () => {
  await replaceBrokerPhoto("owner-a", new File([png], "broker.png", { type: "image/png" }));
  const hidden = createShareLink("owner-a", listing.id, 24, true, false);
  const hiddenVisit = consumeShareLink(hidden.token)!;
  assert.equal(hiddenVisit.listing.brokerPhotoAvailable, false);
  assert.equal(await readSharedBrokerPhoto(hiddenVisit.grant), null);

  const visible = createShareLink("owner-a", listing.id, 24);
  const visibleVisit = consumeShareLink(visible.token)!;
  assert.equal(visibleVisit.listing.contactName, "Broker A");
  assert.equal(visibleVisit.listing.brokerPhotoAvailable, true);
  assert.equal(await sharp((await readSharedBrokerPhoto(visibleVisit.grant))!).metadata().then((metadata) => metadata.format), "webp");
  assert.equal(await readSharedBrokerPhoto("invalid"), null);
  db.prepare("UPDATE share_visits SET expires_at = ? WHERE grant_hash = ?")
    .run(new Date(Date.now() - 1000).toISOString(), (await import("node:crypto")).createHash("sha256").update(visibleVisit.grant).digest("hex"));
  assert.equal(await readSharedBrokerPhoto(visibleVisit.grant), null);
});

test("shared listing includes only the selected parcel geometry", async () => {
  const geojson = JSON.parse(readFileSync(path.join(process.cwd(), "private/data/parcels_wgs84.geojson"), "utf8"));
  const [west, south, east, north] = geojson.features[0].bbox as number[];
  const latitude = (south + north) / 2;
  const longitude = (west + east) / 2;
  const parcelKey = nearbyParcels(latitude, longitude)[0].key;
  const attached = createListing("owner-a", { ...listing, title: "Attached plot", latitude, longitude, parcelKey });
  await addListingImage("owner-a", attached.id, new File([png], "plot.png", { type: "image/png" }));
  publishListing("owner-a", attached.id, attached.version);
  const link = createShareLink("owner-a", attached.id, 24);
  const shared = consumeShareLink(link.token)?.listing;
  assert.equal(shared?.parcelGeometry?.type, "Polygon");
  assert.equal("parcelKey" in shared!, false);
  assert.equal("parcelNumber" in shared!, false);
});

test("expired, archived, and suspended content is unavailable", () => {
  const expired = createShareLink("owner-a", listing.id, 1);
  db.prepare("UPDATE share_links SET expires_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), expired.id);
  assert.equal(consumeShareLink(expired.token), null);

  const archived = createShareLink("owner-a", listing.id, 24);
  const current = db.prepare("SELECT version FROM listings WHERE id = ?").get(listing.id) as { version: number };
  const afterArchive = changeListingStatus("owner-a", listing.id, current.version, "archived");
  assert.equal(consumeShareLink(archived.token), null);
  changeListingStatus("owner-a", listing.id, afterArchive.version, "available");
  db.prepare("UPDATE broker_organizations SET status = 'suspended' WHERE id = 'org-a'").run();
  assert.equal(consumeShareLink(archived.token), null);
  db.prepare("UPDATE broker_organizations SET status = 'active' WHERE id = 'org-a'").run();
  db.prepare("UPDATE subscriptions SET ends_at = ? WHERE organization_id = 'org-a'")
    .run(new Date(Date.now() - 1000).toISOString());
  assert(consumeShareLink(archived.token));
  assert.equal(getListingForUser("owner-a", listing.id)?.id, listing.id);
  assert.equal(listListingImages("owner-a", listing.id).length, 1);
  assert.equal(listShareLinksForUser("owner-a", listing.id).length, 5);
  assert.throws(() => updateListing("owner-a", listing.id, 1, {}),
    (error) => error instanceof Error && "status" in error && error.status === 403);
  assert.throws(() => createShareLink("owner-a", listing.id, 24),
    (error) => error instanceof ShareError && error.status === 403);
});

test("expired broker can still load their private photo", async () => {
  assert((await readListingImage("owner-a", listing.id, image.id)).length > 0);
});
