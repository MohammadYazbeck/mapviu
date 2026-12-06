import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

export async function snapshotDatabase(sourcePath: string, destinationPath: string) {
  const source = path.resolve(sourcePath);
  const destination = path.resolve(destinationPath);
  if (source === destination || !existsSync(source) || existsSync(destination)) {
    throw new Error("Source database must exist and snapshot destination must be new.");
  }
  mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(source);
  try {
    await backup(database, destination);
  } finally {
    database.close();
  }
  const snapshot = new DatabaseSync(destination);
  try {
    const result = snapshot.prepare("PRAGMA integrity_check").get() as { integrity_check: string };
    if (result.integrity_check !== "ok") throw new Error("Database snapshot failed integrity check.");
  } finally {
    snapshot.close();
  }
}
