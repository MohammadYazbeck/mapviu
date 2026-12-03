ALTER TABLE share_links ADD COLUMN token_encrypted TEXT NOT NULL DEFAULT '';

CREATE TABLE share_visits (
  id TEXT PRIMARY KEY,
  share_link_id TEXT NOT NULL REFERENCES share_links(id) ON DELETE CASCADE,
  grant_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX share_visits_link_idx ON share_visits(share_link_id);
