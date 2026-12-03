import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import path from "node:path";

process.loadEnvFile(path.join(process.cwd(), ".env.local"));

const documentPath = path.join(process.cwd(), "TEST_ACCOUNTS.local.md");
if (process.env.NODE_ENV === "production" || !existsSync(documentPath)) {
  throw new Error("Run this only after local test-account setup.");
}

const { auth } = await import("../src/lib/auth");
const { db } = await import("../src/lib/db");
const { isSuperAdmin } = await import("../src/lib/admin-service");
const email = "admin@mapviu.test";
if (db.prepare("SELECT id FROM user WHERE email = ?").get(email)) {
  throw new Error("Local admin already exists; credentials were not changed.");
}

const password = randomBytes(18).toString("base64url");
const result = await auth.api.signUpEmail({ body: { name: "Platform Admin", email, password } });
if (!result?.user?.id) throw new Error("Could not create local admin.");
db.prepare("INSERT INTO platform_roles (user_id, role) VALUES (?, 'super_admin')").run(result.user.id);

const login = await auth.api.signInEmail({ body: { email, password } });
if (!login?.user?.id || !isSuperAdmin(login.user.id)) {
  throw new Error("Local admin verification failed.");
}

appendFileSync(documentPath, [
  "## Admin",
  "",
  `- Email: \`${email}\``,
  `- Password: \`${password}\``,
  "- Access: `/admin` after sign-in. This account is for local testing only.",
  "",
].join("\n"));
console.log("Created and verified local admin. Credentials were added to TEST_ACCOUNTS.local.md.");
