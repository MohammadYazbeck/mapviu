import { db } from "@/lib/db";

export function hasCurrentSubscription(organizationId: string): boolean {
  const now = new Date().toISOString();
  return Boolean(db.prepare(`
    SELECT 1 FROM subscriptions
    WHERE organization_id = ? AND status = 'active' AND starts_at <= ? AND ends_at > ?
    LIMIT 1
  `).get(organizationId, now, now));
}
