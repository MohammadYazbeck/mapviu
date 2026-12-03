import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";

process.loadEnvFile(path.join(process.cwd(), ".env.local"));

const documentPath = path.join(process.cwd(), "TEST_ACCOUNTS.local.md");
if (process.env.NODE_ENV === "production" || existsSync(documentPath)) {
  throw new Error("Test accounts can only be seeded locally, once per workspace.");
}

const { auth } = await import("../src/lib/auth");
const { db } = await import("../src/lib/db");
const { getBrokerAccess } = await import("../src/lib/broker-access");

const accounts = [
  { name: "Broker Alpha", email: "broker.alpha@mapviu.test", organization: "Alpha Realty", status: "active" },
  { name: "Broker Beta", email: "broker.beta@mapviu.test", organization: "Beta Properties", status: "active" },
  { name: "Broker Pending", email: "broker.pending@mapviu.test", organization: "Pending Office", status: "pending" },
] as const;

for (const account of accounts) {
  if (db.prepare("SELECT id FROM user WHERE email = ?").get(account.email)) {
    throw new Error(`${account.email} already exists. Test accounts were not changed.`);
  }
}

const credentials: { name: string; email: string; password: string; organization: string; status: string }[] = [];

for (const account of accounts) {
  const password = randomBytes(18).toString("base64url");
  const result = await auth.api.signUpEmail({
    body: { name: account.name, email: account.email, password },
  });
  if (!result?.user?.id) throw new Error(`Could not create ${account.email}`);

  const organizationId = randomUUID();
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("INSERT INTO broker_organizations (id, name, status) VALUES (?, ?, ?)")
      .run(organizationId, account.organization, account.status);
    db.prepare("INSERT INTO broker_memberships (user_id, organization_id, role) VALUES (?, ?, 'owner')")
      .run(result.user.id, organizationId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  const login = await auth.api.signInEmail({ body: { email: account.email, password } });
  if (!login?.user?.id || getBrokerAccess(login.user.id).state !== account.status) {
    throw new Error(`Verification failed for ${account.email}`);
  }
  credentials.push({ ...account, password });
}

const lines = [
  "# MAPVIU local test accounts",
  "",
  "Development only. This file contains passwords and is ignored by Git. Do not use these accounts on a public deployment.",
  "",
  "Open http://localhost:3000/sign-in and use one account at a time.",
  "",
  "| Account | Email | Password | Organization | Expected access |",
  "| --- | --- | --- | --- | --- |",
  ...credentials.map((account) => `| ${account.name} | \`${account.email}\` | \`${account.password}\` | ${account.organization} | ${account.status} |`),
  "",
  "Alpha and Beta have separate active organizations. The pending account can sign in but cannot access listings. Listing management and admin approval screens are not implemented yet.",
  "",
];
writeFileSync(documentPath, lines.join("\n"), { flag: "wx", mode: 0o600 });
console.log("Created and verified three local accounts. Credentials are in TEST_ACCOUNTS.local.md.");
