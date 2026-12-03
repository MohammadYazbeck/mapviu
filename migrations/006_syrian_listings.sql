ALTER TABLE listings ADD COLUMN property_type TEXT NOT NULL DEFAULT 'other';
ALTER TABLE listings ADD COLUMN offer_mode TEXT NOT NULL DEFAULT 'sale';
ALTER TABLE listings ADD COLUMN sale_price INTEGER;
ALTER TABLE listings ADD COLUMN sale_currency TEXT;
ALTER TABLE listings ADD COLUMN rent_price INTEGER;
ALTER TABLE listings ADD COLUMN rent_currency TEXT;
ALTER TABLE listings ADD COLUMN rent_term_months INTEGER;
ALTER TABLE listings ADD COLUMN sale_state TEXT NOT NULL DEFAULT 'open';
ALTER TABLE listings ADD COLUMN rent_state TEXT NOT NULL DEFAULT 'open';
ALTER TABLE listings ADD COLUMN governorate TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN city TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN neighborhood TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN street TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN land_use TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN bedrooms INTEGER;
ALTER TABLE listings ADD COLUMN bathrooms INTEGER;
ALTER TABLE listings ADD COLUMN floor INTEGER;
ALTER TABLE listings ADD COLUMN floor_count INTEGER;
ALTER TABLE listings ADD COLUMN contact_whatsapp TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN contact_email TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN data_version INTEGER NOT NULL DEFAULT 0;

UPDATE listings SET offer_mode = offer_type,
  sale_price = CASE WHEN offer_type = 'sale' THEN price_amount END,
  sale_currency = CASE WHEN offer_type = 'sale' THEN currency END,
  rent_price = CASE WHEN offer_type = 'rent' THEN price_amount END,
  rent_currency = CASE WHEN offer_type = 'rent' THEN currency END,
  sale_state = CASE WHEN status = 'sold' THEN 'sold' ELSE 'open' END,
  rent_state = CASE WHEN status = 'rented' THEN 'rented' ELSE 'open' END;
