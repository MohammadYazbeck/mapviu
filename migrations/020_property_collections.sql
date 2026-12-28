CREATE TABLE property_collections (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES broker_organizations(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES user(id),
  order_id TEXT REFERENCES broker_orders(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT '',
  visibility_json TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  token_encrypted TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX collections_org_updated ON property_collections(organization_id, updated_at DESC);
CREATE INDEX collections_request ON property_collections(order_id);
CREATE TABLE property_collection_items (
  collection_id TEXT NOT NULL REFERENCES property_collections(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 9),
  overrides_json TEXT NOT NULL,
  PRIMARY KEY(collection_id, listing_id),
  UNIQUE(collection_id, position)
);
CREATE INDEX collection_items_listing ON property_collection_items(listing_id);
