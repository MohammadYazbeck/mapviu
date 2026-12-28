CREATE TABLE exchange_rate (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  syp_per_usd REAL NOT NULL CHECK(syp_per_usd > 0),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by TEXT NOT NULL REFERENCES user(id)
);
CREATE INDEX listings_org_parcel ON listings(organization_id, parcel_reference_id);
