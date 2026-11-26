import { createBackup } from "../src/db/backups.ts";
import { db } from "../src/db/db.ts";
try {
  console.log(`Backup saved: ${createBackup().path}`);
} finally {
  db().close();
}
