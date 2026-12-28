ALTER TABLE share_links ADD COLUMN show_location INTEGER NOT NULL DEFAULT 1
  CHECK (show_location IN (0, 1));
