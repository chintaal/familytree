import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";

const MARKER = ".familytree-test-workspace";
export function createTestWorkspace() {
  const inherited = process.env.FT_E2E_OWNED_DIRECTORY;
  const owner = process.env.FT_E2E_OWNER;
  if (inherited && owner && ownsWorkspace(inherited, owner)) return { directory: inherited, owner };
  const directory = mkdtempSync(join(tmpdir(), "familytree-e2e-"));
  const token = randomUUID();
  writeFileSync(join(directory, MARKER), token, { flag: "wx" });
  process.env.FT_E2E_OWNED_DIRECTORY = directory;
  process.env.FT_E2E_OWNER = token;
  return { directory, owner: token };
}
function ownsWorkspace(directory: string, owner: string) {
  return (
    /^familytree-e2e-/.test(basename(directory)) &&
    existsSync(join(directory, MARKER)) &&
    readFileSync(join(directory, MARKER), "utf8") === owner
  );
}
export function removeTestWorkspace(directory: string, owner: string) {
  if (ownsWorkspace(directory, owner)) rmSync(directory, { recursive: true, force: true });
}
