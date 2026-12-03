import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { getMigrations } from "better-auth/db/migration";
import { auth } from "../src/lib/auth";
import { db } from "../src/lib/db";

async function main() {
  db.exec("PRAGMA journal_mode = WAL;");
  const authMigrations = await getMigrations(auth.options);
  await authMigrations.runMigrations();

  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  const directory = path.join(process.cwd(), "migrations");
  for (const filename of readdirSync(directory).filter((file) => file.endsWith(".sql")).sort()) {
    const exists = db.prepare("SELECT 1 FROM schema_migrations WHERE filename = ?").get(filename);
    if (exists) continue;
    const sql = readFileSync(path.join(directory, filename), "utf8");
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(sql);
      db.prepare("INSERT INTO schema_migrations (filename) VALUES (?)").run(filename);
      db.exec("COMMIT");
      console.log(`Applied ${filename}`);
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
