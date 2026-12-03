CREATE TABLE broker_organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'banned')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE broker_memberships (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  organization_id TEXT NOT NULL REFERENCES broker_organizations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'staff')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX broker_memberships_organization_idx ON broker_memberships(organization_id);

CREATE TABLE platform_roles (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role = 'super_admin')
);

CREATE TABLE parcel_references (
  id TEXT PRIMARY KEY,
  source_file TEXT NOT NULL,
  parcel_key TEXT NOT NULL,
  parcel_number TEXT,
  geometry_version TEXT NOT NULL,
  UNIQUE (source_file, parcel_key, geometry_version)
);
CREATE INDEX parcel_references_number_idx ON parcel_references(parcel_number);

CREATE TABLE listings (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES broker_organizations(id) ON DELETE CASCADE,
  created_by_user_id TEXT NOT NULL REFERENCES user(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  offer_type TEXT NOT NULL CHECK (offer_type IN ('sale', 'rent')),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'sold', 'rented', 'archived')),
  price_amount INTEGER CHECK (price_amount >= 0),
  currency TEXT,
  area_square_meters REAL CHECK (area_square_meters > 0),
  parcel_reference_id TEXT REFERENCES parcel_references(id),
  latitude REAL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL CHECK (longitude BETWEEN -180 AND 180),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX listings_organization_status_idx ON listings(organization_id, status, created_at);

CREATE TABLE listing_images (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE share_links (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT,
  max_views INTEGER CHECK (max_views > 0),
  view_count INTEGER NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES broker_organizations(id) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX subscriptions_organization_idx ON subscriptions(organization_id, ends_at);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES user(id),
  organization_id TEXT REFERENCES broker_organizations(id),
  action TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX audit_events_organization_idx ON audit_events(organization_id, created_at);
