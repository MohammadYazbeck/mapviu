import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";

const testId = randomUUID();
process.env.DATABASE_PATH = path.join(tmpdir(), `mapviu-documents-${testId}.sqlite`);
process.env.UPLOADS_PATH = path.join(tmpdir(), `mapviu-documents-${testId}`);

const { db } = await import("../src/lib/db");
const { createListing } = await import("../src/lib/listing-service");
const { addListingDocument, listListingDocuments, readListingDocument, removeListingDocument, ListingDocumentError } =
  await import("../src/lib/listing-document-service");

db.exec("CREATE TABLE user (id TEXT PRIMARY KEY)");
for (const migration of ["001_foundation.sql", "002_listing_details.sql", "006_syrian_listings.sql", "008_listing_publication.sql", "009_listing_extras.sql", "011_listing_owner.sql", "014_listing_documents.sql"]) {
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
  title: "Document test plot", description: "Private document listing", offerType: "sale", propertyType: "land",
  salePrice: 50000, saleCurrency: "USD", rentPrice: null, rentCurrency: null, rentTermMonths: null,
  areaSquareMeters: 400, governorate: "Damascus", city: "Damascus", neighborhood: "Mazzeh", street: "",
  landUse: "Residential", bedrooms: null, bathrooms: null, floor: null, floorCount: null,
  contactName: "Owner A", contactPhone: "+963000000000", contactWhatsapp: "", contactEmail: "",
});
const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: "#30776d" } }).png().toBuffer();
const image = () => new File([png], "deed.png", { type: "image/png" });
const pdf = () => new File(["%PDF-1.4\n1 0 obj\nendobj\n%%EOF"], "deed.pdf", { type: "application/pdf" });

test("named PDF and image documents stay private and can be removed", async () => {
  const deed = await addListingDocument("owner-a", listing.id, "Title deed", pdf());
  const plan = await addListingDocument("owner-a", listing.id, "Site plan", image());
  assert.equal(deed.mimeType, "application/pdf");
  assert.equal(plan.mimeType, "image/webp");
  assert.deepEqual(listListingDocuments("owner-a", listing.id).map((item) => item.name), ["Title deed", "Site plan"]);
  assert.equal((await readListingDocument("owner-a", listing.id, deed.id)).bytes.toString("ascii").startsWith("%PDF-"), true);
  assert.equal(await sharp((await readListingDocument("owner-a", listing.id, plan.id)).bytes).metadata().then((m) => m.format), "webp");
  assert.throws(() => listListingDocuments("owner-b", listing.id), (error) => error instanceof ListingDocumentError && error.status === 404);
  await assert.rejects(() => readListingDocument("owner-b", listing.id, deed.id));
  await assert.rejects(() => removeListingDocument("owner-b", listing.id, deed.id));
  await removeListingDocument("owner-a", listing.id, deed.id);
  await assert.rejects(() => readListingDocument("owner-a", listing.id, deed.id));
});

test("invalid files, missing names, and sixth documents are rejected", async () => {
  await assert.rejects(() => addListingDocument("owner-a", listing.id, " ", pdf()),
    (error) => error instanceof ListingDocumentError && error.status === 400);
  await assert.rejects(() => addListingDocument("owner-a", listing.id, "Fake PDF", new File(["not pdf"], "fake.pdf", { type: "application/pdf" })),
    (error) => error instanceof ListingDocumentError && error.status === 400);
  await assert.rejects(() => addListingDocument("owner-a", listing.id, "Fake image", new File(["not image"], "fake.png", { type: "image/png" })),
    (error) => error instanceof ListingDocumentError && error.status === 400);
  for (let i = 0; i < 4; i++) await addListingDocument("owner-a", listing.id, `Document ${i}`, pdf());
  assert.equal(listListingDocuments("owner-a", listing.id).length, 5);
  await assert.rejects(() => addListingDocument("owner-a", listing.id, "Too many", pdf()),
    (error) => error instanceof ListingDocumentError && error.status === 400);
});

test("expired subscriptions can download documents but cannot change them", async () => {
  db.prepare("UPDATE subscriptions SET ends_at = ? WHERE organization_id = 'org-a'")
    .run(new Date(Date.now() - 1000).toISOString());
  const documents = listListingDocuments("owner-a", listing.id);
  assert.equal(documents.length, 5);
  assert((await readListingDocument("owner-a", listing.id, documents[0].id)).bytes.length > 0);
  await assert.rejects(() => addListingDocument("owner-a", listing.id, "Blocked", pdf()),
    (error) => error instanceof ListingDocumentError && error.status === 403);
  await assert.rejects(() => removeListingDocument("owner-a", listing.id, documents[0].id),
    (error) => error instanceof ListingDocumentError && error.status === 403);
});
