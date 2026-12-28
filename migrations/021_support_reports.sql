CREATE TABLE support_reports (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES broker_organizations(id),
  reporter_id TEXT NOT NULL REFERENCES user(id),
  category TEXT NOT NULL CHECK(category IN ('map','property','listing','account','technical','suggestion','other')),
  description TEXT NOT NULL CHECK(length(description) BETWEEN 1 AND 4000),
  screenshot_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved','declined')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(status = 'pending' OR screenshot_key IS NULL)
);
CREATE INDEX reports_queue ON support_reports(status, created_at DESC);
