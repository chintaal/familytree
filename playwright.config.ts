import { defineConfig } from "@playwright/test";
import { join } from "node:path";
import { createTestWorkspace } from "./e2e/workspace.ts";

const port = Number(process.env.FT_E2E_PORT ?? 8799);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("FT_E2E_PORT must be an integer between 1024 and 65535");
const baseURL = `http://127.0.0.1:${port}`;
const { directory, owner } = createTestWorkspace();
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  use: {
    baseURL,
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  metadata: { directory, owner },
  outputDir: join("test-results", owner),
  globalTeardown: "./e2e/teardown.ts",
  webServer: {
    command: "pnpm build && pnpm start",
    url: `${baseURL}/api/health`,
    timeout: 120000,
    reuseExistingServer: false,
    env: {
      PORT: String(port),
      HOST: "127.0.0.1",
      FT_DB_PATH: join(directory, "e2e.sqlite"),
      FT_BACKUP_DIR: join(directory, "backups"),
    },
  },
});
