import { spawn } from "node:child_process";
import { globSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const patterns = ["src/**/*.{ts,sql}", "../shared/types.ts"];

// Poll the small source tree. Native file watching can fail in sandboxed shells.
function sourceVersion() {
  return globSync(patterns, { cwd })
    .sort()
    .map((file) => {
      const stat = statSync(resolve(cwd, file), { throwIfNoEntry: false });
      return [file, stat?.ino, stat?.size, stat?.mtimeMs].join(":");
    })
    .join("\n");
}

let version = sourceVersion();
let restart = false;
let stopping = false;
let server = start();
const timer = setInterval(() => {
  const next = sourceVersion();
  if (next === version) return;
  version = next;
  if (restart) return;
  restart = true;
  server.kill("SIGTERM");
}, 750);

function start() {
  const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "src/index.ts"], {
    cwd,
    stdio: "inherit",
  });
  child.once("exit", (code, signal) => {
    if (restart && !stopping) {
      restart = false;
      server = start();
      return;
    }
    clearInterval(timer);
    process.exitCode = stopping ? 0 : (code ?? (signal === "SIGINT" ? 130 : 143));
  });
  return child;
}

function stop() {
  stopping = true;
  clearInterval(timer);
  server.kill("SIGTERM");
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
