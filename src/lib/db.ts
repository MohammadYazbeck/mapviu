import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const databasePath = path.resolve(
  /* turbopackIgnore: true */ process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "mapviu.sqlite"),
);

mkdirSync(path.dirname(databasePath), { recursive: true });

const globalDatabase = globalThis as typeof globalThis & { mapviuDatabase?: DatabaseSync };

export const db = globalDatabase.mapviuDatabase ?? new DatabaseSync(databasePath);
db.exec("PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");

if (process.env.NODE_ENV !== "production") {
  globalDatabase.mapviuDatabase = db;
}
