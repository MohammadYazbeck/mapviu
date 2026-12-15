import { randomBytes, randomUUID } from "node:crypto";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { getBrokerForAdmin, isSuperAdmin } from "@/lib/admin-service";
import { loginPhone } from "@/lib/login-phone";

export async function manageBrokerLogin(actor: string, organization: string, operation: string, input: string) {
  const broker = getBrokerForAdmin(actor, organization);
  const owner = broker.ownerUserId;
  if (isSuperAdmin(owner) || !["active", "pending"].includes(broker.status)) throw Error("Ineligible account");
  const audit = (action: string) => db.prepare(`INSERT INTO audit_events
    (id, actor_user_id, organization_id, action, subject_type, subject_id)
    VALUES (?, ?, ?, ?, 'user', ?)`).run(randomUUID(), actor, organization, action, owner);
  if (operation === "phone") {
    const phone = loginPhone(input);
    if (!phone) throw Error("Invalid phone");
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("UPDATE user SET loginPhone = ? WHERE id = ?").run(phone, owner);
      audit("broker.login_phone_changed");
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return null;
  }
  if (operation !== "reset") throw Error("Invalid operation");
  const { internalAdapter } = await auth.$context;
  const token = randomBytes(32).toString("base64url");
  // Better Auth hashes the identifier and atomically consumes it on password reset.
  db.prepare("DELETE FROM verification WHERE value = ?").run(owner);
  audit("broker.reset_requested");
  await internalAdapter.createVerificationValue({
    identifier: "reset-password:" + token, value: owner, expiresAt: new Date(Date.now() + 15 * 60_000),
  });
  return token;
}
