import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";

process.loadEnvFile(path.join(process.cwd(), ".env.local"));

const [actorEmail, brokerEmail] = process.argv.slice(2);
if (process.env.NODE_ENV === "production") throw new Error("This command is local-only.");
if (!actorEmail || !brokerEmail) {
  throw new Error("Usage: npm run reset:broker-password -- <admin-email> <broker-email>");
}

const { auth } = await import("../src/lib/auth");
const { db } = await import("../src/lib/db");
const { isSuperAdmin } = await import("../src/lib/admin-service");

const actor = db.prepare("SELECT id FROM user WHERE email = ?").get(actorEmail.trim().toLowerCase()) as { id: string } | undefined;
if (!actor || !isSuperAdmin(actor.id)) throw new Error("The actor must be a platform admin.");
const broker = db.prepare(`
  SELECT u.id AS userId, m.organization_id AS organizationId
  FROM user u JOIN broker_memberships m ON m.user_id = u.id
  WHERE u.email = ? AND m.role = 'owner'
`).get(brokerEmail.trim().toLowerCase()) as { userId: string; organizationId: string } | undefined;
if (!broker) throw new Error("Broker account not found.");
const account = db.prepare("SELECT id FROM account WHERE userId = ? AND providerId = 'credential'")
  .get(broker.userId) as { id: string } | undefined;
if (!account) throw new Error("Broker has no password account.");

const temporaryPassword = randomBytes(24).toString("base64url");
const context = await auth.$context;
const passwordHash = await context.password.hash(temporaryPassword);
db.exec("BEGIN IMMEDIATE");
try {
  db.prepare("UPDATE account SET password = ?, updatedAt = ? WHERE id = ?")
    .run(passwordHash, new Date().toISOString(), account.id);
  db.prepare("DELETE FROM session WHERE userId = ?").run(broker.userId);
  db.prepare(`
    INSERT INTO audit_events (id, actor_user_id, organization_id, action, subject_type, subject_id, details_json)
    VALUES (?, ?, ?, 'account.password_reset', 'user', ?, '{}')
  `).run(randomUUID(), actor.id, broker.organizationId, broker.userId);
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}

console.log(`Temporary password for ${brokerEmail}: ${temporaryPassword}`);
console.log("All previous sessions were revoked. Share this password privately and ask the broker to change it after sign-in.");
