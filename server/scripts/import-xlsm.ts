import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { importWorkbook } from "../src/excel/import.ts";
import { acquireDatabaseLock } from "../src/services/lock.ts";
import { db } from "../src/db/db.ts";
import { DB_PATH, DEFAULT_XLSM, ROOT } from "../src/config.ts";

const release = acquireDatabaseLock(DB_PATH);
try {
  const path = process.argv[2] ? resolve(ROOT, process.argv[2]) : DEFAULT_XLSM;
  console.log(`Importing: ${path}`);
  const bytes = new Uint8Array(readFileSync(path));
  const report = importWorkbook(bytes, basename(path));

  console.log("\n✓ Import complete");
  console.log(`  persons:          ${report.persons}`);
  console.log(`  marriages:        ${report.marriages}`);
  console.log(`  gender normalized:${report.genderNormalized}`);
  console.log(`  parents as DNA:   ${report.parentsAsDna}`);
  console.log(`  warnings:         ${report.warnings.length}`);
  console.log(`  duration:         ${report.durationMs}ms`);
  if (report.warnings.length) {
    console.log("\n  first 10 warnings:");
    for (const w of report.warnings.slice(0, 10)) console.log(`   - ${w}`);
  }
} finally {
  db().close();
  release();
}
