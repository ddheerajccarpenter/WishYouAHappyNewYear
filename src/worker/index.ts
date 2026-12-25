import { Hono } from "hono";
import type { AppEnv } from "./lib/auth";
import { getBackend } from "./lib/backend";
import { ensureSchemaReady } from "./lib/schema";
import { adminRoutes } from "./routes/admin";
import { ownerRoutes } from "./routes/owner";
import { publicRoutes } from "./routes/public";

const app = new Hono<AppEnv>();

app.use("/api/*", async (c, next) => {
  const start = Date.now();
  const backend = getBackend(c.env);
  if (backend.driver === "d1" && c.env.DB) {
    await ensureSchemaReady(c.env.DB, c.env);
  }
  await next();
  console.log(
    JSON.stringify({
      message: "api_request",
      driver: backend.driver,
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      durationMs: Date.now() - start,
    }),
  );
  c.res.headers.set("X-Robots-Tag", "noindex, nofollow");
  c.res.headers.set("Cache-Control", "no-store");
});

app.route("/api", publicRoutes);
app.route("/api/owner", ownerRoutes);
app.route("/api/admin", adminRoutes);

app.all("/api/*", (c) => {
  return c.json({ error: "API endpoint not found.", code: "ENDPOINT_NOT_FOUND" }, 404);
});

app.get("/c/:shareToken", async (c) => {
  const shareToken = c.req.param("shareToken");
  const indexRequest = new Request(new URL("/index.html", c.req.url), {
    method: "GET",
    headers: c.req.raw.headers,
  });
  const assetResponse = await c.env.ASSETS.fetch(indexRequest);
  const contentType = assetResponse.headers.get("Content-Type") ?? "";
  if (!contentType.includes("text/html")) {
    return assetResponse;
  }

  let safeTitle = "New Year 2027 Time Capsule Invitation";
  const safeDescription =
    "You have been invited to leave a 2026 memory, a mystery note, or a wish for New Year 2027.";

  try {
    const backend = getBackend(c.env);
    if (backend.driver === "d1" && c.env.DB) {
      await ensureSchemaReady(c.env.DB, c.env);
    }
    const capsule = await backend.getSafeInvitationMeta(shareToken);
    if (capsule && capsule.share_status === "active" && capsule.is_moderated_hidden === 0) {
      const cleanName = capsule.recipient_name.replace(/[<>"'&]/g, "").slice(0, 60);
      if (cleanName) {
        safeTitle = `Time Capsule for ${cleanName} · New Year 2027`;
      }
    }
  } catch {
    // Fallback to generic invitation metadata if backend is temporarily unreachable
  }

  let html = await assetResponse.text();
  html = html
    .replace(/<title>.*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="noindex, nofollow" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDescription}" />`,
    );

  const headers = new Headers(assetResponse.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Cache-Control", "private, no-store");
  headers.delete("Content-Length");

  return new Response(html, {
    status: assetResponse.status,
    headers,
  });
});

app.get("/meadmindheerajdc", async (c) => {
  const indexRequest = new Request(new URL("/index.html", c.req.url), {
    method: "GET",
    headers: c.req.raw.headers,
  });
  const assetResponse = await c.env.ASSETS.fetch(indexRequest);
  const headers = new Headers(assetResponse.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  headers.set("Cache-Control", "no-store");
  return new Response(assetResponse.body, {
    status: assetResponse.status,
    headers,
  });
});

app.all("*", async (c) => {
  const url = new URL(c.req.url);
  const res = await c.env.ASSETS.fetch(c.req.raw);
  if (res.status === 404 && !url.pathname.split("/").pop()?.includes(".")) {
    return c.env.ASSETS.fetch(new Request(new URL("/index.html", c.req.url), c.req.raw));
  }
  return res;
});

app.onError((error, c) => {
  console.error(
    JSON.stringify({
      message: "unhandled_worker_error",
      path: c.req.path,
      error: error instanceof Error ? error.message : String(error),
    }),
  );
  return c.json({ error: "Internal server error.", code: "INTERNAL_ERROR" }, 500);
});

export default app;
