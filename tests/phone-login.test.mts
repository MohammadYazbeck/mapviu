import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { getMigrations } from "better-auth/db/migration";

process.env.DATABASE_PATH = path.join(tmpdir(), randomUUID() + ".sqlite");
process.env.BETTER_AUTH_SECRET = randomUUID() + randomUUID();
const origin = process.env.BETTER_AUTH_URL = "http://localhost:3000";
const { auth } = await import("../src/lib/auth");
const { db } = await import("../src/lib/db");
const { manageBrokerLogin } = await import("../src/lib/broker-login");
const { requestBrokerOrganization } = await import("../src/lib/broker-access");
const post = (route: string, body: object) => auth.handler(new Request(origin + "/api/auth/" + route, {
  method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body),
}));

test("phone registration, login and verified admin recovery", async () => {
  await (await getMigrations(auth.options)).runMigrations();
  for (const file of readdirSync("migrations").filter(f => f.endsWith(".sql")).sort())
    db.exec(readFileSync(path.join("migrations", file), "utf8"));
  const password = randomUUID();
  const body = { name: "Test", email: randomUUID() + "@phone.invalid", phone: "٠٩١٢٣٤٥٦٧٨", password };
  const registered = await post("sign-up/email", body);
  assert.equal(registered.status, 200);
  const { user } = await registered.json();
  assert.equal(user.loginPhone, "+963912345678");
  assert.equal((await post("sign-up/email", { ...body, email: "other@example.com", phone: "+963912345678" })).ok, false);
  const login = (value: string) => post("sign-in/email", { email: "0912345678", password: value });
  assert.ok((await login(password)).ok);
  requestBrokerOrganization(user.id, "Test office");
  const org = db.prepare("SELECT id FROM broker_organizations").get()!.id as string;
  const admin = await auth.api.signUpEmail({ body: { email: "admin@example.com", name: "Admin", password } });
  db.prepare("INSERT INTO platform_roles (user_id, role) VALUES (?, 'super_admin')").run(admin.user.id);
  await assert.rejects(manageBrokerLogin(user.id, org, "reset", ""));
  const issue = () => manageBrokerLogin(admin.user.id, org, "reset", "");
  const newPassword = randomUUID();
  const reset = (token: string | null) => post("reset-password", { token, newPassword });
  const expired = await issue();
  db.exec("UPDATE verification SET expiresAt = '2000-01-01T00:00:00.000Z'");
  assert.equal((await reset(expired)).ok, false);
  const previous = await issue();
  const token = await issue();
  assert.equal((await reset(previous)).ok, false);
  assert.ok((await reset(token)).ok);
  assert.equal((await reset(token)).ok, false);
  assert.equal(db.prepare("SELECT 1 FROM session WHERE userId = ?").get(user.id), undefined);
  assert.equal((await login(password)).ok, false);
  assert.ok((await login(newPassword)).ok);
});
