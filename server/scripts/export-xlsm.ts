import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { exportXlsm } from "../src/excel/export.ts";
import { EXPORT_DIR } from "../src/config.ts";

mkdirSync(EXPORT_DIR, { recursive: true });
const out = resolve(EXPORT_DIR, "family-tree-export.xlsm");
const bytes = exportXlsm();
writeFileSync(out, bytes);
console.log(`✓ Exported ${bytes.length} bytes → ${out}`);
