ALTER TABLE share_links ADD COLUMN show_price INTEGER NOT NULL DEFAULT 1 CHECK (show_price IN (0, 1));
ALTER TABLE share_links ADD COLUMN show_contact INTEGER NOT NULL DEFAULT 1 CHECK (show_contact IN (0, 1));
