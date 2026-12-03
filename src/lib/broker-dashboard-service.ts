import { db } from "@/lib/db";

export type BrokerDashboard = {
  needsPhotos: { id: string; title: string }[];
  expiringLinks: { listingId: string; title: string; expiresAt: string }[];
  activity: { id: string; action: string; listingId: string; title: string; createdAt: string }[];
};

export function getBrokerDashboard(organizationId: string, now = new Date()): BrokerDashboard {
  const soon = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
  const needsPhotos = db.prepare(`
    SELECT l.id, l.title FROM listings l
    WHERE l.organization_id = ? AND l.status != 'archived'
      AND NOT EXISTS (SELECT 1 FROM listing_images i WHERE i.listing_id = l.id)
    ORDER BY l.created_at DESC, l.rowid DESC LIMIT 5
  `).all(organizationId) as BrokerDashboard["needsPhotos"];
  const expiringLinks = db.prepare(`
    SELECT l.id AS listingId, l.title, MIN(s.expires_at) AS expiresAt
    FROM share_links s JOIN listings l ON l.id = s.listing_id
    WHERE l.organization_id = ? AND s.revoked_at IS NULL
      AND s.expires_at > ? AND s.expires_at <= ?
    GROUP BY l.id, l.title
    ORDER BY expiresAt ASC LIMIT 5
  `).all(organizationId, now.toISOString(), soon) as BrokerDashboard["expiringLinks"];
  const activity = db.prepare(`
    SELECT e.id, e.action, e.subject_id AS listingId, l.title, e.created_at AS createdAt
    FROM audit_events e JOIN listings l ON l.id = e.subject_id
    WHERE e.organization_id = ? AND l.organization_id = ?
      AND e.subject_type = 'listing'
      AND e.action IN ('listing.created', 'listing.updated', 'listing.published',
        'listing.status_changed', 'listing.image_added', 'share.created', 'share.revoked')
    ORDER BY e.created_at DESC, e.rowid DESC LIMIT 5
  `).all(organizationId, organizationId) as BrokerDashboard["activity"];
  return { needsPhotos, expiringLinks, activity };
}
