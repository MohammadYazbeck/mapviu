import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { getBrokerAccess } from "@/lib/broker-access";

export type BrokerProfile = {
  contactName: string;
  contactPhone: string;
  contactWhatsapp: string;
  contactEmail: string;
};

export class BrokerProfileError extends Error {
  constructor(message: string, public readonly status: number) { super(message); }
}

export function getBrokerProfile(userId: string): BrokerProfile | null {
  const access = getBrokerAccess(userId);
  if (access.state !== "active" && access.state !== "expired") throw new BrokerProfileError("Broker access required.", 403);
  const row = db.prepare(`
    SELECT contact_name AS contactName, contact_phone AS contactPhone,
      contact_whatsapp AS contactWhatsapp, contact_email AS contactEmail
    FROM broker_profiles WHERE user_id = ?
  `).get(userId) as BrokerProfile | undefined;
  return row ? { ...row } : null;
}

export function saveBrokerProfile(userId: string, value: unknown): BrokerProfile {
  const access = getBrokerAccess(userId);
  if (access.state !== "active") throw new BrokerProfileError("A current subscription is required.", 403);
  if (!value || typeof value !== "object") throw new BrokerProfileError("Invalid profile.", 400);
  const data = value as Record<string, unknown>;
  const field = (name: string, max: number, min = 0) => {
    if (typeof data[name] !== "string") throw new BrokerProfileError(`Invalid ${name}.`, 400);
    const text = data[name].trim();
    if (text.length < min || text.length > max) throw new BrokerProfileError(`Invalid ${name}.`, 400);
    return text;
  };
  const profile = {
    contactName: field("contactName", 120, 2), contactPhone: field("contactPhone", 40, 5),
    contactWhatsapp: field("contactWhatsapp", 40), contactEmail: field("contactEmail", 254),
  };
  if (profile.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.contactEmail)) {
    throw new BrokerProfileError("Invalid contact email.", 400);
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    if (getBrokerAccess(userId).state !== "active") throw new BrokerProfileError("A current subscription is required.", 403);
    db.prepare(`
      INSERT INTO broker_profiles (user_id, contact_name, contact_phone, contact_whatsapp, contact_email)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET contact_name = excluded.contact_name, contact_phone = excluded.contact_phone,
        contact_whatsapp = excluded.contact_whatsapp, contact_email = excluded.contact_email, updated_at = CURRENT_TIMESTAMP
    `).run(userId, profile.contactName, profile.contactPhone, profile.contactWhatsapp, profile.contactEmail);
    db.prepare(`
      INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
      VALUES (?, ?, ?, 'profile.updated', 'user', ?, '{}')
    `).run(randomUUID(), userId, access.organizationId, userId);
    db.exec("COMMIT");
    return profile;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
