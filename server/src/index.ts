import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { api } from "./routes/api.ts";
import { db } from "./db/db.ts";
import { ROOT, PORT } from "./config.ts";

db(); // open + ensure schema

const app = new Hono();
app.use("/api/*", cors());
app.route("/api", api);

// serve the built frontend in production (web/dist), if present
const dist = resolve(ROOT, "web", "dist");
if (existsSync(dist)) {
  app.use("/*", serveStatic({ root: "./web/dist" }));
  app.get("/*", serveStatic({ path: "./web/dist/index.html" }));
}

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`\n  Family Tree API → http://localhost:${info.port}/api/health`);
  if (existsSync(dist)) console.log(`  App             → http://localhost:${info.port}/`);
});
