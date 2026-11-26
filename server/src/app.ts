import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { ZodError } from "zod";
import { api } from "./routes/api.ts";
import { ROOT, PORT, MAX_UPLOAD_BYTES } from "./config.ts";

/** Construct the HTTP app without opening a port; tests can supply an isolated bundle. */
export function createApp(dist = resolve(ROOT, "web", "dist")) {
  const app = new Hono();
  const allowedOrigins = new Set([
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    ...(process.env.FT_ALLOWED_ORIGINS ?? "").split(",").filter(Boolean),
  ]);
  const allowedHosts = new Set([
    "localhost",
    "127.0.0.1",
    "[::1]",
    ...[...allowedOrigins].map((s) => new URL(s).hostname),
  ]);
  app.use("*", async (c, next) => {
    const requestUrl = new URL(c.req.url);
    if (!allowedHosts.has(requestUrl.hostname))
      return c.json({ error: "Host is not allowed" }, 403);
    const origin = c.req.header("Origin");
    if (origin && !allowedOrigins.has(origin))
      return c.json({ error: "Origin is not allowed" }, 403);
    if (origin) {
      c.header("Access-Control-Allow-Origin", origin);
      c.header("Vary", "Origin");
    }
    if (c.req.method === "OPTIONS") {
      c.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      c.header("Access-Control-Allow-Headers", "Content-Type");
      return c.body(null, 204);
    }
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    c.header(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    );
    if (c.req.path.startsWith("/api")) c.header("Cache-Control", "no-store");
    await next();
  });
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: MAX_UPLOAD_BYTES + 64 * 1024,
      onError: (c) => c.json({ error: "Upload exceeds the 25 MB request limit" }, 413),
    }),
  );
  app.route("/api", api);
  app.all("/api/*", (c) => c.json({ error: "API route not found" }, 404));
  app.onError((err, c) => {
    if (err instanceof ZodError)
      return c.json(
        { error: err.issues.map((i) => `${i.path.join(".") || "Input"}: ${i.message}`).join("; ") },
        400,
      );
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    if (err instanceof SyntaxError) return c.json({ error: "Invalid request data" }, 400);
    if ("code" in err) {
      console.error("Database or system error", err);
      return c.json({ error: "The operation failed; your data was kept" }, 500);
    }
    return c.json({ error: err.message }, 400);
  });
  if (existsSync(dist)) {
    app.use("/*", serveStatic({ root: dist }));
    app.get("/*", serveStatic({ path: resolve(dist, "index.html") }));
  }
  return app;
}

export const app = createApp();
