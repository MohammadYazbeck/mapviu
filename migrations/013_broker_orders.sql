CREATE TABLE broker_orders (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES broker_organizations(id) ON DELETE CASCADE,
  created_by_user_id TEXT NOT NULL REFERENCES user(id),
  listing_name TEXT NOT NULL,
  request_text TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  owner_phone TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX broker_orders_organization_updated_idx ON broker_orders(organization_id, updated_at DESC);
