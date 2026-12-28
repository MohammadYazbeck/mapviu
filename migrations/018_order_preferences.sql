ALTER TABLE broker_orders ADD COLUMN client_name TEXT NOT NULL DEFAULT '';
ALTER TABLE broker_orders ADD COLUMN client_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE broker_orders ADD COLUMN request_status TEXT NOT NULL DEFAULT 'open'
  CHECK (request_status IN ('open', 'fulfilled', 'closed'));
ALTER TABLE broker_orders ADD COLUMN preferences_json TEXT;
