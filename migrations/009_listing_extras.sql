CREATE TABLE listing_extra_details (
  listing_id TEXT PRIMARY KEY REFERENCES listings(id) ON DELETE CASCADE,
  extras_json TEXT NOT NULL DEFAULT '{}'
);
