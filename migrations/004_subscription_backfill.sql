INSERT INTO subscriptions (id, organization_id, starts_at, ends_at, status)
SELECT lower(hex(randomblob(16))), o.id,
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+30 days'),
  'active'
FROM broker_organizations o
WHERE o.status = 'active'
  AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.organization_id = o.id);
