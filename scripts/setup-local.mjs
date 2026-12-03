import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const target = path.join(process.cwd(), ".env.local");
if (existsSync(target)) {
  console.log(".env.local already exists; no changes made.");
  process.exit(0);
}

const example = readFileSync(path.join(process.cwd(), ".env.example"), "utf8");
const secret = randomBytes(48).toString("base64url");
writeFileSync(target, example.replace("BETTER_AUTH_SECRET=", `BETTER_AUTH_SECRET=${secret}`), { flag: "wx" });
console.log("Created .env.local with a local authentication secret.");
