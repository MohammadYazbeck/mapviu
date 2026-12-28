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
const { createListing, changeListingStatus, getListingForUser, updateListing, publishListing, mapListingsForUser } = await import("../src/lib/listing-service");
const { addListingImage, listListingImages, readListingImage } = await import("../src/lib/image-service");
const { replaceBrokerPhoto } = await import("../src/lib/broker-profile-photo");
const { createShareLink, listShareLinksForUser, consumeShareLink, previewShare, readSharedImage, readSharedBrokerPhoto, revokeShareLink, ShareError } =
  await import("../src/lib/share-service");
const { nearbyParcels } = await import("../src/lib/parcel-catalog");
const { collectionWorkspace, changeCollection, publicCollection, collectionImage, previewCollection } = await import("../src/lib/collection-service");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY)");
for (const migration of ["001_foundation.sql", "002_listing_details.sql", "003_sharing.sql", "005_share_visibility.sql", "006_syrian_listings.sql", "008_listing_publication.sql", "009_listing_extras.sql", "011_listing_owner.sql", "012_broker_profile_photo.sql", "019_share_location.sql"]) {
  db.exec(readFileSync(path.join(process.cwd(), "migrations", migration), "utf8"));
}
for (const migration of ["013_broker_orders.sql", "018_order_preferences.sql", "020_property_collections.sql"]) {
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

test("quick share descriptions respect each link without recording visits", async () => {
  const property = createListing("owner-a", { ...listing, title: "Yafour home", propertyType: "apartment",
    bedrooms: 3, bathrooms: 2, floor: 0, offerType: "both", rentPrice: 1500, rentCurrency: "USD",
    rentTermMonths: 3, street: "Private lane", latitude: 33.51234, longitude: 36.12345 });
  await addListingImage("owner-a", property.id, new File([png], "property.png", { type: "image/png" }));
  publishListing("owner-a", property.id, property.version);
  const hidden = createShareLink("owner-a", property.id, 24, false, false, false);
  const visible = createShareLink("owner-a", property.id, 24);
  for (const text of Object.values(hidden.descriptions)) {
    assert.match(text, /Yafour home/);
    assert.match(text, /Mazzeh/);
    assert.doesNotMatch(text, /USD|50,000|1,500|Private|963|Broker A|33\.51234/);
  }
  assert.match(visible.descriptions.en, /Bedrooms: 3/);
  assert.match(visible.descriptions.ar, /غرف النوم: 3/);
  assert.match(visible.descriptions.en, /Floor: 0/);
  assert.match(visible.descriptions.en, /50,000 USD/);
  assert.match(visible.descriptions.en, /1,500 USD per 3 months/);
  assert.match(visible.descriptions.en, /Broker A/);
  assert.match(visible.descriptions.en, /Private lane/);
  assert.doesNotMatch(visible.descriptions.en, /Private Owner|Private description|963111|https:/);
  const links = listShareLinksForUser("owner-a", property.id);
  assert.deepEqual(links.find(link => link.id === hidden.id)?.descriptions, hidden.descriptions);
  assert(links.every(link => link.viewCount === 0));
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

test("collections enforce ownership, privacy, live membership, expiry and permanent revocation", async () => {
  const second = createListing("owner-a", { ...listing, latitude: 33.51234, longitude: 36.12345 });
  const photo = await addListingImage("owner-a", second.id, new File([png], "two.png", { type: "image/png" }));
  publishListing("owner-a", second.id, second.version);
  db.exec(`INSERT INTO broker_orders(id, organization_id, created_by_user_id, listing_name, request_text, owner_name, owner_phone)
    VALUES ('private-request','org-a','owner-a','request','text','name','phone')`);
  const draft = { title: "", orderId: "private-request", visibility: { showContact: false, showLocation: false, showPrice: false },
    items: [{ listingId: listing.id, overrides: { showPrice: true } }, { listingId: second.id, overrides: {} }] };
  const create = { action: "create", hours: 24, draft };
  assert.throws(() => changeCollection("owner-b", create), ShareError);
  assert.throws(() => changeCollection("owner-b", { ...create, draft: { ...draft, orderId: null } }), ShareError);
  for (const items of [[], [...draft.items, draft.items[0]], Array(11).fill(draft.items[0])]) {
    assert.throws(() => changeCollection("owner-a", { ...create, draft: { ...draft, items } }), ShareError);
  }
  const preview = await previewCollection("owner-a", draft);
  assert.equal(collectionWorkspace("owner-a").collections.length, 0);
  const c = changeCollection("owner-a", create);
  assert.equal(collectionWorkspace("owner-a").collections[0].token, c.token);
  assert.equal(collectionWorkspace("owner-b").collections.length, 0);
  const result = publicCollection(c.token)!;
  assert(!JSON.stringify(result).includes("private-request"));
  assert.deepEqual(result.items.map(i => i.listing), preview.items.map(i => i.listing));
  assert.equal(result.items[0].listing.salePrice, 50000);
  assert.equal(result.items[1].listing.salePrice, null);
  assert.equal(result.items[1].listing.latitude, null);
  assert.equal(result.items[1].listing.contactPhone, "");
  assert.equal(await collectionImage(c.token, listing.id, "broker"), null);
  assert.equal(await collectionImage(c.token, listing.id, photo.id), null);
  assert(await collectionImage(c.token, second.id, photo.id));
  const edit = { id: c.id, version: c.version, action: "edit", draft: { ...draft, items: draft.items.slice().reverse() } };
  assert.throws(() => changeCollection("owner-b", edit), ShareError);
  const edited = changeCollection("owner-a", edit);
  assert.equal(edited.token, c.token);
  assert.equal(edited.expiresAt, c.expiresAt);
  assert.throws(() => changeCollection("owner-a", edit), ShareError);
  assert.equal(publicCollection(c.token)?.items[0].id, second.id);
  for (const status of ["sold", "rented", "archived"]) {
    db.prepare("UPDATE listings SET status = ? WHERE id = ?").run(status, second.id);
    assert.equal(publicCollection(c.token)?.items.length, 1);
    assert.equal(publicCollection(c.token, second.id)?.items.length, 0);
    assert.equal(await collectionImage(c.token, second.id, photo.id), null);
  }
  db.prepare("UPDATE property_collections SET expires_at = '2000-01-01' WHERE id = ?").run(c.id);
  assert.equal(publicCollection(c.token), null);
  assert.equal(await collectionImage(c.token, listing.id, image.id), null);
  const renew = { id: c.id, version: edited.version, action: "extend", hours: 168 };
  assert.throws(() => changeCollection("owner-a", { ...renew, hours: 169 }), ShareError);
  const renewed = changeCollection("owner-a", renew);
  assert.equal(renewed.token, c.token);
  assert(publicCollection(c.token));
  const revoked = changeCollection("owner-a", { ...renew, action: "revoke", version: renewed.version });
  assert.equal(publicCollection(c.token), null);
  assert.equal(await collectionImage(c.token, listing.id, image.id), null);
  assert.throws(() => changeCollection("owner-a", { ...renew, version: revoked.version }), ShareError);
});

test("private preview and live shares apply the same area-only policy without a preview visit", async () => {
  const property = createListing("owner-a", { ...listing, latitude: 33.51234, longitude: 36.12345, street: "Private lane" });
  await addListingImage("owner-a", property.id, new File([png], "property.png", { type: "image/png" }));
  const flags = { showPrice: false, showContact: false, showLocation: false };
  const counts = () => db.prepare(`SELECT (SELECT count(*) FROM share_links) AS links,
    (SELECT count(*) FROM share_visits) AS visits, (SELECT sum(view_count) FROM share_links) AS views`).get();
  const before = counts();
  await assert.rejects(previewShare("owner-b", property.id, flags), ShareError);
  const preview = await previewShare("owner-a", property.id, flags);
  assert.deepEqual(counts(), before);
  assert.equal(getListingForUser("owner-a", property.id)?.publicationState, "draft");
  assert.match(preview.images[0], /^\/api\/broker\/listings\//);
  assert.equal(preview.brokerPhoto, null);
  assert.equal(preview.listing.latitude, null);
  assert.equal(preview.listing.longitude, null);
  assert.equal(preview.listing.street, "");
  assert.equal(preview.listing.locationText, "Mazzeh, Damascus, Damascus");
  assert.equal(preview.listing.contactPhone, "");
  assert.equal(preview.listing.salePrice, null);
  publishListing("owner-a", property.id, property.version);
  const hidden = createShareLink("owner-a", property.id, 24, false, false, false);
  assert.equal(listShareLinksForUser("owner-a", property.id)[0].showLocation, false);
  assert.deepEqual(consumeShareLink(hidden.token)?.listing, preview.listing);
  const visible = await previewShare("owner-a", property.id, { showPrice: true, showContact: true, showLocation: true });
  assert.equal(visible.listing.latitude, property.latitude);
  assert.match(visible.brokerPhoto ?? "", /^data:image\/webp/);
});

test("the office map keeps the parcel link, while clients get only the pin", async () => {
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
  assert.equal(shared?.latitude, latitude);
  assert.equal(shared?.longitude, longitude);
  assert.equal("parcelGeometry" in shared!, false);
  assert.equal("parcelIndex" in shared!, false);
  assert.equal("parcelReferenceId" in shared!, false);
  const pin = mapListingsForUser("owner-a").find(item => item.id === attached.id);
  assert.equal(pin?.parcelIndex, Number(parcelKey.split(":")[1]));
  assert.equal(pin?.latitude, latitude);
  assert.equal(mapListingsForUser("owner-b").some(item => item.id === attached.id), false);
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
