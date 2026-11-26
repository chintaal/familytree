import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

test("root .env configuration is cwd independent and explicit environment wins", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "familytree-config-")));
  const source = join(root, "server", "src");
  mkdirSync(source, { recursive: true });
  copyFileSync(new URL("../src/config.ts", import.meta.url), join(source, "config.ts"));
  writeFileSync(join(root, ".env"), "FT_DB_PATH=data/custom.sqlite\nPORT=9876\n");
  const configUrl = pathToFileURL(join(source, "config.ts")).href;
  const script = `const c = await import(${JSON.stringify(configUrl)}); console.log(JSON.stringify({ root: c.ROOT, db: c.DB_PATH, port: c.PORT }));`;
  const env = { ...process.env };
  delete env.FT_DB_PATH;
  delete env.PORT;
  try {
    const run = (environment: NodeJS.ProcessEnv) =>
      JSON.parse(
        execFileSync(process.execPath, ["--input-type=module", "-e", script], {
          cwd: tmpdir(),
          env: environment,
          encoding: "utf8",
        }),
      );
    assert.deepEqual(run(env), { root, db: join(root, "data", "custom.sqlite"), port: 9876 });
    assert.deepEqual(run({ ...env, FT_DB_PATH: ":memory:", PORT: "9877" }), {
      root,
      db: ":memory:",
      port: 9877,
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
