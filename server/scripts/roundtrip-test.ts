import { readFileSync } from "node:fs";
import { importWorkbook } from "../src/excel/import.ts";
import { exportXlsm } from "../src/excel/export.ts";
import { allPersons } from "../src/db/db.ts";
import { DEFAULT_XLSM } from "../src/config.ts";

type Snap = Map<string, string>;

function snapshot(): Snap {
  const m: Snap = new Map();
  for (const p of allPersons()) {
    m.set(
      p.pid,
      JSON.stringify([p.name, p.gender, p.fatherPid, p.motherPid, p.spousePid, p.alive, p.whoseSide, p.place]),
    );
  }
  return m;
}

function diff(a: Snap, b: Snap): string[] {
  const issues: string[] = [];
  for (const pid of a.keys()) if (!b.has(pid)) issues.push(`missing after round-trip: ${pid}`);
  for (const pid of b.keys()) if (!a.has(pid)) issues.push(`unexpected after round-trip: ${pid}`);
  for (const [pid, v] of a) {
    if (b.has(pid) && b.get(pid) !== v) issues.push(`changed ${pid}: ${v} -> ${b.get(pid)}`);
  }
  return issues;
}

console.log("Round-trip test: import → export → re-import\n");

const orig = new Uint8Array(readFileSync(DEFAULT_XLSM));
const rep1 = importWorkbook(orig, "original.xlsm");
const snap1 = snapshot();
console.log(`1) imported original:  ${rep1.persons} persons, ${rep1.marriages} marriages`);

const exported = exportXlsm();
console.log(`2) exported .xlsm:     ${exported.length} bytes`);

const rep2 = importWorkbook(exported, "roundtrip.xlsm");
const snap2 = snapshot();
console.log(`3) re-imported export: ${rep2.persons} persons, ${rep2.marriages} marriages`);

const issues = diff(snap1, snap2);
console.log("");
if (issues.length === 0 && snap1.size === snap2.size) {
  console.log(`✓ PASS — ${snap1.size} people round-tripped identically.`);
} else {
  console.log(`✗ FAIL — ${issues.length} differences:`);
  for (const i of issues.slice(0, 25)) console.log(`   - ${i}`);
  process.exitCode = 1;
}

// restore canonical data
importWorkbook(orig, "original.xlsm");
