import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { snapshotDatabase } from "../src/lib/database-backup";

test("online snapshot includes uncheckpointed WAL data and verifies integrity", async () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), "mapivu-backup-"));
  try {
    const sourcePath = path.join(directory, "live.sqlite");
    const snapshotPath = path.join(directory, "snapshot", "mapviu.sqlite");
    const database = new DatabaseSync(sourcePath);
    try {
      database.exec("PRAGMA journal_mode = WAL; CREATE TABLE example (value TEXT); INSERT INTO example VALUES ('retained');");
      await snapshotDatabase(sourcePath, snapshotPath);
      const restored = new DatabaseSync(snapshotPath);
      try {
        assert.equal((restored.prepare("SELECT value FROM example").get() as { value: string }).value, "retained");
      } finally {
        restored.close();
      }
      await assert.rejects(snapshotDatabase(sourcePath, snapshotPath), /destination must be new/);
    } finally {
      database.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
