import { removeTestWorkspace } from "./workspace.ts";
import type { FullConfig } from "@playwright/test";
export default async function teardown(config: FullConfig) {
  removeTestWorkspace(config.metadata.directory, config.metadata.owner);
}
