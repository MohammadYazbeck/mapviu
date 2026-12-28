import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-listings-test-${randomUUID()}.sqlite`);

const { db } = await import("../src/lib/db");
const { changeListingStatus, createListing, getListingForUser, listListingsForUser, updateListing, publishListing, ListingError } =
  await import("../src/lib/listing-service");
const { nearbyParcels, listingSite, parcelCatalogVersion } = await import("../src/lib/parcel-catalog");
const { duplicateListing, searchListingsForUser } = await import("../src/lib/listing-service");
const { parseFilters } = await import("../src/lib/listing-filters");
const { exchangeRate, setExchangeRate } = await import("../src/lib/exchange-rate");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY, name TEXT, email TEXT)");
for (const migration of ["001_foundation.sql", "002_listing_details.sql", "006_syrian_listings.sql", "008_listing_publication.sql", "009_listing_extras.sql", "010_listing_cover_index.sql", "011_listing_owner.sql"]) {
  db.exec(readFileSync(path.join(process.cwd(), "migrations", migration), "utf8"));
}
for (const userId of ["broker-a", "broker-b", "pending"]) {
  db.prepare("INSERT INTO user (id, name, email) VALUES (?, ?, ?)").run(userId, userId, `${userId}@example.test`);
}
for (const [userId, orgId, status] of [
  ["broker-a", "org-a", "active"], ["broker-b", "org-b", "active"], ["pending", "org-c", "pending"],
]) {
  db.prepare("INSERT INTO broker_organizations (id, name, status) VALUES (?, ?, ?)").run(orgId, orgId, status);
  db.prepare("INSERT INTO broker_memberships (user_id, organization_id, role) VALUES (?, ?, 'owner')").run(userId, orgId);
  if (status === "active") {
    db.prepare("INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status) VALUES (?, ?, ?, ?, 'active')")
      .run(randomUUID(), orgId, new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + 86400000).toISOString());
  }
}

const input = {
  title: "West hillside plot", description: "A corner plot near the road", offerType: "sale", propertyType: "land",
  salePrice: 120000, saleCurrency: "USD", rentPrice: null, rentCurrency: null, rentTermMonths: null,
  areaSquareMeters: 550, governorate: "Damascus", city: "Damascus", neighborhood: "Mazzeh", street: "",
  landUse: "Residential", bedrooms: null, bathrooms: null, floor: null, floorCount: null,
  contactName: "Broker A", contactPhone: "+963000000000", contactWhatsapp: "", contactEmail: "",
};

let listingId = "";

test("active broker can create and search a listing; pending broker cannot", () => {
  assert.throws(() => createListing("pending", input), (error) => error instanceof ListingError && error.status === 403);
  const listing = createListing("broker-a", input);
  listingId = listing.id;
  assert.equal(listing.status, "available");
  assert.equal(listing.publicationState, "draft");
  assert.throws(() => publishListing("broker-a", listing.id, listing.version),
    (error) => error instanceof ListingError && error.status === 400);
  assert.equal(listListingsForUser("broker-a", "hillside", "all", 1).count, 1);
  assert.equal(listListingsForUser("broker-a", "hillside", "all", 1, "draft").count, 1);
  assert.equal(listListingsForUser("broker-a", "hillside", "all", 1, "published").count, 0);
  assert.equal(listListingsForUser("broker-b", "hillside", "all", 1).count, 0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_events WHERE subject_id = ?").get(listingId)?.count, 1);
});

test("list rows select the first cover image within the broker's listings", () => {
  const other = createListing("broker-b", { ...input, title: "Other broker plot" });
  for (const [id, ownerId, position] of [
    ["late-cover", listingId, 2], ["first-cover", listingId, 0], ["other-cover", other.id, 0],
  ] as const) {
    db.prepare("INSERT INTO listing_images (id, listing_id, storage_key, position) VALUES (?, ?, ?, ?)")
      .run(id, ownerId, `test/${id}`, position);
  }
  assert.equal(listListingsForUser("broker-a", "hillside", "all", 1).items[0].coverImageId, "first-cover");
  assert.equal(getListingForUser("broker-a", listingId)?.coverImageId, "first-cover");
  assert.equal(listListingsForUser("broker-b", "", "all", 1).items[0].coverImageId, "other-cover");
  assert.equal(listListingsForUser("broker-a", "Other broker", "all", 1).count, 0);
});

test("sale and rent prices stay separate, with required Syrian fields", () => {
  const both = createListing("broker-a", { ...input, offerType: "both", rentPrice: 500, rentCurrency: "USD", rentTermMonths: 3,
    extras: { roadAccess: true, frontageMeters: 15 } });
  assert.equal(both.offerType, "both");
  assert.deepEqual(both.extras, { roadAccess: true, frontageMeters: 15 });
  assert.equal(both.salePrice, 120000);
  assert.equal(both.rentPrice, 500);
  const rented = changeListingStatus("broker-a", both.id, both.version, "rented");
  assert.equal(rented.saleState, "open");
  assert.equal(rented.rentState, "rented");
  const sold = changeListingStatus("broker-a", both.id, rented.version, "sold");
  assert.equal(sold.saleState, "sold");
  assert.equal(sold.rentState, "rented");
  assert.throws(() => createListing("broker-a", { ...input, governorate: "" }),
    (error) => error instanceof ListingError && error.status === 400);
  assert.throws(() => createListing("broker-a", { ...input, saleCurrency: "JOD" }),
    (error) => error instanceof ListingError && error.status === 400);
  assert.throws(() => createListing("broker-a", { ...input, extras: { unknown: "value" } }),
    (error) => error instanceof ListingError && error.status === 400);
});

test("ownership shares use a sale price and cannot be marked rented", () => {
  const share = createListing("broker-a", { ...input, offerType: "share", title: "Half ownership share" });
  assert.equal(share.offerType, "share");
  assert.equal(share.salePrice, input.salePrice);
  assert.equal(share.rentPrice, null);
  assert.equal(db.prepare("SELECT offer_type FROM listings WHERE id = ?").get(share.id)?.offer_type, "sale");
  assert.throws(() => changeListingStatus("broker-a", share.id, share.version, "rented"),
    (error) => error instanceof ListingError && error.status === 400);
  assert.equal(changeListingStatus("broker-a", share.id, share.version, "sold").status, "sold");
  assert.throws(() => createListing("broker-a", { ...input, offerType: "share", salePrice: null }),
    (error) => error instanceof ListingError && error.status === 400);
});

test("optional property pin is saved and validated as a pair", () => {
  const pinned = createListing("broker-a", { ...input, latitude: 33.5138, longitude: 36.2765 });
  assert.equal(pinned.latitude, 33.5138);
  assert.equal(pinned.longitude, 36.2765);
  assert.throws(() => createListing("broker-a", { ...input, latitude: 33.5138 }),
    (error) => error instanceof ListingError && error.status === 400);
});

test("a broker explicitly attaches a nearby parcel and can remove the link", () => {
  const data = JSON.parse(readFileSync(path.join(process.cwd(), "private/data/parcels_wgs84.geojson"), "utf8"));
  const [west, south, east, north] = data.features[0].bbox as number[];
  const latitude = (south + north) / 2;
  const longitude = (west + east) / 2;
  const parcelKey = nearbyParcels(latitude, longitude).find((parcel) => parcel.number)?.key;
  assert.ok(parcelKey);
  const attached = createListing("broker-a", { ...input, latitude, longitude, parcelKey });
  assert.equal(attached.parcelKey, parcelKey);
  assert.ok(attached.parcelReferenceId);
  assert.equal(db.prepare("SELECT count(*) AS count FROM parcel_references WHERE id = ?").get(attached.parcelReferenceId)?.count, 1);
  assert.throws(() => createListing("broker-a", { ...input, latitude: 33.5138, longitude: 36.2765, parcelKey }),
    (error) => error instanceof ListingError && error.status === 400);
  assert.throws(() => createListing("broker-a", { ...input, latitude, longitude, parcelKey: `deadbeefdeadbeef:${parcelKey.split(":")[1]}` }),
    (error) => error instanceof ListingError && error.status === 400);
  const unlinked = updateListing("broker-a", attached.id, attached.version, { ...input, latitude, longitude, parcelKey: null });
  assert.equal(unlinked.parcelKey, null);
  assert.equal(unlinked.parcelReferenceId, null);
});

test("map creation keeps independent offers linked to the exact drawing feature", () => {
  const key = parcelCatalogVersion() + ":1991";
  const site = listingSite(key);
  assert.ok(site);
  assert.equal(listingSite("deadbeefdeadbeef:1991"), null);
  const first = createListing("broker-a", { ...input, ...site.pin, areaSquareMeters: 300, parcelKey: site.key });
  const second = createListing("broker-a", { ...input, ...site.pin, areaSquareMeters: 150, parcelKey: site.key });
  assert.notEqual(first.id, second.id);
  assert.equal(first.parcelReferenceId, second.parcelReferenceId);
  assert.equal(first.areaSquareMeters, 300);
  assert.equal(second.areaSquareMeters, 150);
  assert.equal(listingSite(key)?.areaSqm, site.areaSqm);
});

test("listing notes can be omitted, short, or cleared", () => {
  const created = createListing("broker-a", { ...input, description: undefined });
  assert.equal(created.description, "");
  const edited = updateListing("broker-a", created.id, created.version, { ...input, description: "By noon" });
  assert.equal(edited.description, "By noon");
  const cleared = updateListing("broker-a", edited.id, edited.version, { ...input, description: "   " });
  assert.equal(cleared.description, "");
  assert.throws(() => createListing("broker-a", { ...input, description: "x".repeat(5001) }), ListingError);
});

test("optional owner details save and update independently of broker contact", () => {
  const created = createListing("broker-a", { ...input, ownerName: "Land Owner", ownerPhone: "+963111111111" });
  assert.equal(created.ownerName, "Land Owner");
  assert.equal(created.ownerPhone, "+963111111111");
  assert.equal(created.contactName, input.contactName);
  const updated = updateListing("broker-a", created.id, created.version, { ...input, ownerName: "", ownerPhone: "" });
  assert.equal(updated.ownerName, "");
  assert.equal(updated.ownerPhone, "");
  assert.throws(() => createListing("broker-a", { ...input, ownerName: "x".repeat(121) }),
    (error) => error instanceof ListingError && error.status === 400);
});

test("another broker cannot read, edit, or change status by guessed ID", () => {
  assert.equal(getListingForUser("broker-b", listingId), undefined);
  assert.throws(() => updateListing("broker-b", listingId, 1, input),
    (error) => error instanceof ListingError && error.status === 404);
  assert.throws(() => changeListingStatus("broker-b", listingId, 1, "archived"),
    (error) => error instanceof ListingError && error.status === 404);
});

test("edits validate fields and reject stale versions", () => {
  assert.throws(() => createListing("broker-a", { ...input, title: "x" }),
    (error) => error instanceof ListingError && error.status === 400);
  const updated = updateListing("broker-a", listingId, 1, { ...input, title: "West hillside plot revised" });
  assert.equal(updated.version, 2);
  assert.throws(() => updateListing("broker-a", listingId, 1, input),
    (error) => error instanceof ListingError && error.status === 409);
});

test("name-only drafts are private and require complete details and a photo to publish", () => {
  const draft = { saveAsDraft: true, title: "Incomplete property" };
  assert.throws(() => createListing("broker-a", { ...draft, title: " " }), ListingError);
  assert.throws(() => createListing("broker-a", { ...draft, areaSquareMeters: -1 }), ListingError);
  const created = createListing("broker-a", draft);
  assert.equal(created.publicationState, "draft");
  assert.equal(created.areaSquareMeters, null);
  assert.equal(created.salePrice, null);
  assert.equal(created.locationText, "");
  const edit = updateListing("broker-a", created.id, created.version, { ...draft, city: "Yafour" });
  assert.equal(edit.city, "Yafour");
  assert.throws(() => updateListing("broker-a", created.id, created.version, draft), /changed/);
  db.prepare("INSERT INTO listing_images (id, listing_id, storage_key) VALUES (?, ?, ?)")
    .run("draft-photo", created.id, "test/draft-photo");
  assert.throws(() => publishListing("broker-a", created.id, edit.version), /price is required/);
  const ready = updateListing("broker-a", created.id, edit.version, input);
  const published = publishListing("broker-a", created.id, ready.version);
  assert.equal(published.publicationState, "published");
  assert.throws(() => updateListing("broker-a", created.id, published.version, draft), /private drafts/);
});

test("owner search normalizes Syrian phones and duplicate detection requires the same property and office", () => {
  const key = parcelCatalogVersion() + ":1991";
  const site = listingSite(key)!;
  const item = createListing("broker-a", { ...input, ...site.pin, parcelKey: key, ownerName: "OwnerTest",
    ownerPhone: "+963 991-234-567", street: "West Avenue", title: "Lot ١٨٧" });
  for (const q of ["OwnerTest", "West Avenue", "٠٩٩١٢٣٤٥٦٧", "00963991234567", "Lot 187"]) {
    assert.equal(listListingsForUser("broker-a", q, "all", 1).items[0]?.id, item.id);
  }
  assert.equal(duplicateListing("broker-a", "0991234567", key)?.id, item.id);
  assert.equal(duplicateListing("broker-a", "0991234567", key, item.id), null);
  assert.equal(duplicateListing("broker-a", "0991234567", key + "1"), null);
  assert.equal(duplicateListing("broker-a", "0991234568", key), null);
  assert.equal(duplicateListing("broker-b", "0991234567", key), null);
  assert.equal(listListingsForUser("broker-b", "0991234567", "all", 1).count, 0);
});

test("price ranges use the selected offer, monthly rent and the admin rate without mutating listings", () => {
  db.exec(readFileSync(path.join("migrations", "022_exchange_rate.sql"), "utf8"));
  db.exec("INSERT INTO user(id) VALUES ('admin'); INSERT INTO platform_roles (user_id, role) VALUES ('admin', 'super_admin')");
  assert.throws(() => setExchangeRate("broker-a", 12000));
  assert.throws(() => setExchangeRate("admin", 0));
  const both = createListing("broker-a", { ...input, title: "FilterSuite 1", offerType: "both",
    saleCurrency: "SYP", salePrice: 1140000000, rentPrice: 18000000, rentCurrency: "SYP", rentTermMonths: 3 });
  const flat = createListing("broker-a", { ...input, title: "FilterSuite 2", propertyType: "apartment",
    salePrice: 100000, floor: 0, bedrooms: 3, bathrooms: 2, areaSquareMeters: 150 });
  const search = (values: Record<string, string>) => searchListingsForUser("broker-a",
    parseFilters({ q: "FilterSuite", ...values }), 1, exchangeRate()?.rate).items.map(row => row.id);
  assert.deepEqual(search({ priceMax: "100000" }), [flat.id]);
  setExchangeRate("admin", 12000);
  assert.deepEqual(search({ priceMin: "٥٠٠", priceMax: "500", offer: "rent" }), [both.id]);
  assert.deepEqual(search({ priceMin: "600", priceMax: "94000" }), []);
  assert.deepEqual(search({ priceMax: "500", offer: "sale" }), []);
  assert.deepEqual(search({ currency: "SYP", priceMin: "1200000000" }), [flat.id]);
  assert.deepEqual(search({ sort: "priceAsc", offer: "sale" }), [both.id, flat.id]);
  assert.deepEqual(search({ sort: "priceDesc", priceMin: "90000" }), [flat.id, both.id]);
  assert.deepEqual(search({ sort: "areaAsc" }), [flat.id, both.id]);
  assert.deepEqual(search({ type: "land", land: "Residential" }), [both.id]);
  assert.deepEqual(search({ type: "apartment", floorMax: "0", bedrooms: "3", bathrooms: "2", unit: "donum", areaMin: "0.15", areaMax: "0.15" }), [flat.id]);
  assert.deepEqual(search({ type: "apartment", bedrooms: "4" }), []);
  setExchangeRate("admin", 10000);
  assert.deepEqual(search({ offer: "sale", priceMax: "100000" }), [flat.id]);
  assert.equal(getListingForUser("broker-a", both.id)?.salePrice, 1140000000);
});

test("sale lifecycle respects offer type and suspension", () => {
  assert.throws(() => changeListingStatus("broker-a", listingId, 2, "rented"),
    (error) => error instanceof ListingError && error.status === 400);
  const sold = changeListingStatus("broker-a", listingId, 2, "sold");
  assert.equal(sold.version, 3);
  assert.throws(() => updateListing("broker-a", listingId, 3, { ...input, offerType: "rent" }),
    (error) => error instanceof ListingError && error.status === 400);
  db.prepare("UPDATE broker_organizations SET status = 'suspended' WHERE id = 'org-a'").run();
  assert.throws(() => getListingForUser("broker-a", listingId),
    (error) => error instanceof ListingError && error.status === 403);
  assert.throws(() => changeListingStatus("broker-a", listingId, 3, "available"),
    (error) => error instanceof ListingError && error.status === 403);
});
