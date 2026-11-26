import { serve } from "@hono/node-server";
import { app } from "./app.ts";
import { db } from "./db/db.ts";
import { acquireDatabaseLock } from "./services/lock.ts";
import { DB_PATH, HOST, PORT } from "./config.ts";

const release = acquireDatabaseLock(DB_PATH);
process.on("exit", release);
db();
const server = serve({ fetch: app.fetch, hostname: HOST, port: PORT }, (info) =>
  console.log(`Family Tree → http://${HOST}:${info.port}`),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    server.close(() => {
      db().close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
