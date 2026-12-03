ALTER TABLE listings ADD COLUMN publication_state TEXT NOT NULL DEFAULT 'draft'
  CHECK (publication_state IN ('draft', 'published'));

UPDATE listings SET publication_state = 'published'
WHERE id IN (SELECT DISTINCT listing_id FROM share_links)
  AND id IN (SELECT DISTINCT listing_id FROM listing_images);
