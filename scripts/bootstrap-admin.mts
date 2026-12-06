import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";

if (process.env.NODE_ENV !== "production" || !process.stdin.isTTY) {
  throw new Error("Run this interactively in the production container.");
}

const { auth } = await import("../src/lib/auth");
const { db } = await import("../src/lib/db");
const { isSuperAdmin } = await import("../src/lib/admin-service");

if (db.prepare("SELECT 1 FROM platform_roles WHERE role = 'super_admin' LIMIT 1").get()) {
  throw new Error("A production administrator already exists.");
}

const prompt = createInterface({ input: process.stdin, output: process.stdout });
let email: string;
try {
  email = (await prompt.question("Administrator email: ")).trim().toLowerCase();
} finally {
  prompt.close();
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
  throw new Error("Enter a valid administrator email address.");
}
if (db.prepare("SELECT 1 FROM user WHERE email = ?").get(email)) {
  throw new Error("This email already belongs to an account; no role was changed.");
}

const password = randomBytes(24).toString("base64url");
const result = await auth.api.signUpEmail({ body: { name: "Platform Admin", email, password } });
if (!result?.user?.id) throw new Error("Administrator account could not be created.");
db.prepare("INSERT INTO platform_roles (user_id, role) VALUES (?, 'super_admin')").run(result.user.id);
if (!isSuperAdmin(result.user.id)) throw new Error("Administrator role verification failed.");

console.log(`Administrator created: ${email}`);
console.log(`Initial password (shown once): ${password}`);
console.log("Store this password in a password manager before closing the terminal.");
