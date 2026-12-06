import path from "node:path";
import { snapshotDatabase } from "../src/lib/database-backup";

const source = process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "mapviu.sqlite");
const destination = process.argv[2];
if (!destination) throw new Error("Usage: npm run backup:snapshot -- <new-snapshot-path>");
await snapshotDatabase(source, destination);
console.log(`Verified database snapshot: ${destination}`);
