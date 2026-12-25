import { Hono } from "hono";
import { z } from "zod";
import { RELEASE_AT_ISO } from "../../shared/constants";
import {
  ADMIN_COOKIE_NAME,
  clearCookieHeader,
  getAdminEmail,
  getAdminPasscode,
  getTokenPepper,
  issueAdminCookie,
  readAdminSession,
  type AppEnv,
} from "../lib/auth";
import { getBackend } from "../lib/backend";
import { hashClientIp, timingSafeEqualStrings } from "../lib/crypto";
import { isCapsuleUnlocked, parseCustomization } from "../lib/db";

export const adminRoutes = new Hono<AppEnv>();

const MAX_CONCURRENT_ADMIN_PAGES = 2;
const ADMIN_TAB_IDLE_TTL_MS = 45_000;

const LoginSchema = z.object({
  email: z.string().trim().email(),
  passcode: z.string().min(1).max(128),
  tabId: z.string().trim().min(4).max(64).optional(),
});

const PatchCapsuleAdminSchema = z.object({
  shareStatus: z.enum(["active", "revoked"]).optional(),
  isModeratedHidden: z.boolean().optional(),
  unlockAt: z.string().datetime().optional(),
});

const PatchModerationSchema = z.object({
  status: z.enum(["visible", "flagged", "removed"]),
});

function resolveTabId(c: { req: { header: (k: string) => string | undefined } }, fallback?: string): string {
  const headerTab = (c.req.header("X-Admin-Tab-Id") ?? "").trim();
  if (headerTab.length >= 4 && headerTab.length <= 64) {
    return headerTab;
  }
  return fallback && fallback.length >= 4 ? fallback : "default-tab";
}

function parsePagination(c: { req: { query: (k: string) => string | undefined } }) {
  const page = Math.max(1, Number.parseInt(c.req.query("page") ?? "1", 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(c.req.query("pageSize") ?? "15", 10) || 15));
  const search = (c.req.query("search") ?? "").trim();
  const offset = (page - 1) * pageSize;
  return { page, pageSize, offset, search };
}

adminRoutes.post("/login", async (c) => {
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = LoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: "Admin ID (email) and password are required.", code: "VALIDATION_ERROR" }, 400);
  }

  const backend = getBackend(c.env);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const expectedEmail = getAdminEmail(c.env);
  const expectedPasscode = getAdminPasscode(c.env);

  const [emailOk, passcodeOk] = await Promise.all([
    timingSafeEqualStrings(parsed.data.email.trim().toLowerCase(), expectedEmail),
    timingSafeEqualStrings(parsed.data.passcode, expectedPasscode),
  ]);

  if (!emailOk || !passcodeOk) {
    c.executionCtx.waitUntil(
      backend.writeSecurityLog({
        eventType: "admin.login_failed",
        actorType: "admin",
        ipHash,
        detail: { reason: "credential_mismatch" },
      }),
    );
    return c.json({ error: "Invalid admin credentials.", code: "INVALID_ADMIN_CREDENTIALS" }, 401);
  }

  const existingSession = await readAdminSession(c);
  const sessionId = existingSession?.sessionId ?? crypto.randomUUID();
  const tabId = resolveTabId(c, parsed.data.tabId);
  const { cookie, expiresAtIso } = await issueAdminCookie(c, sessionId);

  const slot = await backend.acquireOrRefreshAdminSlot({
    sessionId,
    tabId,
    ipHash,
    expiresAtIso,
    maxPages: MAX_CONCURRENT_ADMIN_PAGES,
    idleTtlMs: ADMIN_TAB_IDLE_TTL_MS,
  });

  if (!slot.allowed) {
    c.executionCtx.waitUntil(
      backend.writeSecurityLog({
        eventType: "admin.session_limit_reached",
        actorType: "admin",
        ipHash,
        detail: { maxPages: MAX_CONCURRENT_ADMIN_PAGES },
      }),
    );
    return c.json(
      {
        error: `Only ${MAX_CONCURRENT_ADMIN_PAGES} admin pages can be open at a time. Close an existing admin tab or release stale sessions.`,
        code: "ADMIN_PAGE_LIMIT",
        activePages: slot.activePages,
        maxPages: MAX_CONCURRENT_ADMIN_PAGES,
      },
      429,
    );
  }

  c.executionCtx.waitUntil(
    backend.writeSecurityLog({
      eventType: "admin.login_success",
      actorType: "admin",
      ipHash,
      detail: { activePages: slot.activePages },
    }),
  );

  c.header("Set-Cookie", cookie);
  return c.json({
    authenticated: true,
    activePages: slot.activePages,
    maxPages: MAX_CONCURRENT_ADMIN_PAGES,
  });
});

adminRoutes.post("/release-sessions", async (c) => {
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = LoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: "Verify admin credentials to release active slots.", code: "VALIDATION_ERROR" }, 400);
  }

  const expectedEmail = getAdminEmail(c.env);
  const expectedPasscode = getAdminPasscode(c.env);
  const [emailOk, passcodeOk] = await Promise.all([
    timingSafeEqualStrings(parsed.data.email.trim().toLowerCase(), expectedEmail),
    timingSafeEqualStrings(parsed.data.passcode, expectedPasscode),
  ]);
  if (!emailOk || !passcodeOk) {
    return c.json({ error: "Invalid admin credentials.", code: "INVALID_ADMIN_CREDENTIALS" }, 401);
  }

  const backend = getBackend(c.env);
  await backend.clearAllAdminSlots();

  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const sessionId = crypto.randomUUID();
  const tabId = resolveTabId(c, parsed.data.tabId);
  const { cookie, expiresAtIso } = await issueAdminCookie(c, sessionId);
  const slot = await backend.acquireOrRefreshAdminSlot({
    sessionId,
    tabId,
    ipHash,
    expiresAtIso,
    maxPages: MAX_CONCURRENT_ADMIN_PAGES,
    idleTtlMs: ADMIN_TAB_IDLE_TTL_MS,
  });

  c.header("Set-Cookie", cookie);
  return c.json({
    authenticated: true,
    activePages: slot.activePages,
    maxPages: MAX_CONCURRENT_ADMIN_PAGES,
  });
});

adminRoutes.post("/tab-close", async (c) => {
  const session = await readAdminSession(c);
  if (!session) return c.json({ ok: true });

  let bodyTabId: string | undefined;
  try {
    const raw = (await c.req.json()) as { tabId?: string };
    bodyTabId = raw?.tabId;
  } catch {
    bodyTabId = undefined;
  }
  const tabId = resolveTabId(c, bodyTabId);
  const backend = getBackend(c.env);
  await backend.deleteAdminSlot(session.sessionId, tabId);
  return c.json({ ok: true });
});

adminRoutes.post("/logout", async (c) => {
  const session = await readAdminSession(c);
  if (session) {
    const tabId = resolveTabId(c);
    const backend = getBackend(c.env);
    await backend.deleteAdminSlot(session.sessionId, tabId);
  }
  c.header("Set-Cookie", clearCookieHeader(c.req.raw, ADMIN_COOKIE_NAME));
  return c.json({ ok: true });
});

adminRoutes.get("/session", async (c) => {
  const session = await readAdminSession(c);
  if (!session) {
    return c.json({ authenticated: false }, 401);
  }
  const backend = getBackend(c.env);
  const tabId = resolveTabId(c);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const slot = await backend.acquireOrRefreshAdminSlot({
    sessionId: session.sessionId,
    tabId,
    ipHash,
    expiresAtIso: new Date(session.exp).toISOString(),
    maxPages: MAX_CONCURRENT_ADMIN_PAGES,
    idleTtlMs: ADMIN_TAB_IDLE_TTL_MS,
  });

  if (!slot.allowed) {
    return c.json(
      {
        authenticated: false,
        code: "ADMIN_PAGE_LIMIT",
        error: `Only ${MAX_CONCURRENT_ADMIN_PAGES} admin pages can be open at a time.`,
        activePages: slot.activePages,
        maxPages: MAX_CONCURRENT_ADMIN_PAGES,
      },
      429,
    );
  }

  return c.json({
    authenticated: true,
    activePages: slot.activePages,
    maxPages: MAX_CONCURRENT_ADMIN_PAGES,
  });
});

adminRoutes.post("/heartbeat", async (c) => {
  const session = await readAdminSession(c);
  if (!session) {
    return c.json({ error: "Admin authentication required.", code: "ADMIN_UNAUTHORIZED" }, 401);
  }
  const backend = getBackend(c.env);
  const tabId = resolveTabId(c);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const slot = await backend.acquireOrRefreshAdminSlot({
    sessionId: session.sessionId,
    tabId,
    ipHash,
    expiresAtIso: new Date(session.exp).toISOString(),
    maxPages: MAX_CONCURRENT_ADMIN_PAGES,
    idleTtlMs: ADMIN_TAB_IDLE_TTL_MS,
  });

  if (!slot.allowed) {
    return c.json(
      {
        error: `Only ${MAX_CONCURRENT_ADMIN_PAGES} admin pages can be open at a time.`,
        code: "ADMIN_PAGE_LIMIT",
        activePages: slot.activePages,
        maxPages: MAX_CONCURRENT_ADMIN_PAGES,
      },
      429,
    );
  }

  return c.json({ ok: true, activePages: slot.activePages, maxPages: MAX_CONCURRENT_ADMIN_PAGES });
});

adminRoutes.use("*", async (c, next) => {
  const path = c.req.path;
  if (
    path.endsWith("/login") ||
    path.endsWith("/logout") ||
    path.endsWith("/session") ||
    path.endsWith("/tab-close") ||
    path.endsWith("/heartbeat") ||
    path.endsWith("/release-sessions")
  ) {
    return next();
  }
  const session = await readAdminSession(c);
  if (!session) {
    return c.json({ error: "Admin authentication required.", code: "ADMIN_UNAUTHORIZED" }, 401);
  }

  const backend = getBackend(c.env);
  const tabId = resolveTabId(c);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const slot = await backend.acquireOrRefreshAdminSlot({
    sessionId: session.sessionId,
    tabId,
    ipHash,
    expiresAtIso: new Date(session.exp).toISOString(),
    maxPages: MAX_CONCURRENT_ADMIN_PAGES,
    idleTtlMs: ADMIN_TAB_IDLE_TTL_MS,
  });
  if (!slot.allowed) {
    return c.json(
      {
        error: `Only ${MAX_CONCURRENT_ADMIN_PAGES} admin pages can be open at a time.`,
        code: "ADMIN_PAGE_LIMIT",
        activePages: slot.activePages,
        maxPages: MAX_CONCURRENT_ADMIN_PAGES,
      },
      429,
    );
  }

  return next();
});

adminRoutes.get("/overview", async (c) => {
  const backend = getBackend(c.env);
  const nowIso = new Date().toISOString();
  const yesterdayIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const overview = await backend.getAdminOverview(nowIso, yesterdayIso);

  return c.json({
    totals: overview.totals,
    health: {
      dbOk: overview.dbOk,
      dbLatencyMs: overview.dbLatencyMs,
      r2Ok: overview.r2Ok,
      driver: backend.driver,
      serverTimeMs: Date.now(),
      releaseAt: RELEASE_AT_ISO,
    },
  });
});

adminRoutes.get("/capsules", async (c) => {
  const backend = getBackend(c.env);
  const { page, pageSize, offset, search } = parsePagination(c);
  const statusFilter = c.req.query("status") ?? "all";
  const lockFilter = c.req.query("lock") ?? "all";
  const nowIso = new Date().toISOString();

  const { total, rows } = await backend.listCapsulesAdmin({
    pageSize,
    offset,
    search,
    statusFilter,
    lockFilter,
    nowIso,
  });

  const items = await Promise.all(
    rows.map(async (row) => {
      const counts = await backend.getContributionCounts(row.id);
      return {
        id: row.id,
        capsuleType: row.capsule_type,
        creatorName: row.creator_name,
        recipientName: row.recipient_name,
        shareStatus: row.share_status,
        isModeratedHidden: Boolean(row.is_moderated_hidden),
        unlockAt: row.unlock_at,
        isUnlocked: isCapsuleUnlocked(row.unlock_at),
        counts,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    }),
  );

  return c.json({ page, pageSize, total, items });
});

adminRoutes.get("/capsules/:id", async (c) => {
  const backend = getBackend(c.env);
  const id = c.req.param("id");
  const row = await backend.getCapsuleById(id);
  if (!row) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const counts = await backend.getContributionCounts(row.id);
  return c.json({
    id: row.id,
    capsuleType: row.capsule_type,
    creatorName: row.creator_name,
    recipientName: row.recipient_name,
    greetingMessage: row.greeting_message,
    shareToken: row.share_token,
    shareStatus: row.share_status,
    ownerSecretHint: row.owner_secret_hint,
    isModeratedHidden: Boolean(row.is_moderated_hidden),
    unlockAt: row.unlock_at,
    isUnlocked: isCapsuleUnlocked(row.unlock_at),
    customization: parseCustomization(row.customization_json),
    counts,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
});

adminRoutes.patch("/capsules/:id", async (c) => {
  const id = c.req.param("id");
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = PatchCapsuleAdminSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: "Invalid update fields.", code: "VALIDATION_ERROR" }, 400);
  }

  const backend = getBackend(c.env);
  const existing = await backend.getCapsuleById(id);
  if (!existing) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const nextShareStatus = parsed.data.shareStatus ?? existing.share_status;
  const nextHidden =
    typeof parsed.data.isModeratedHidden === "boolean"
      ? parsed.data.isModeratedHidden
        ? 1
        : 0
      : existing.is_moderated_hidden;
  const nextUnlockAt = parsed.data.unlockAt ?? existing.unlock_at;
  const nowIso = new Date().toISOString();

  await backend.patchCapsuleAdmin(id, {
    share_status: nextShareStatus,
    is_moderated_hidden: nextHidden,
    unlock_at: nextUnlockAt,
    updated_at: nowIso,
  });

  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  c.executionCtx.waitUntil(
    backend.writeSecurityLog({
      eventType: "admin.capsule_updated",
      actorType: "admin",
      capsuleId: id,
      ipHash,
      detail: parsed.data,
    }),
  );

  return c.json({ ok: true });
});

adminRoutes.get("/contributors", async (c) => {
  const backend = getBackend(c.env);
  const { page, pageSize, offset, search } = parsePagination(c);
  const data = await backend.listContributorsAdmin({ pageSize, offset, search });
  return c.json({ page, pageSize, total: data.total, items: data.items });
});

adminRoutes.get("/contributions", async (c) => {
  const backend = getBackend(c.env);
  const { page, pageSize, offset, search } = parsePagination(c);
  const kind = c.req.query("kind") ?? "all";
  const status = c.req.query("status") ?? "all";
  const data = await backend.listContributionsAdmin({ pageSize, offset, search, kind, status });
  return c.json({ page, pageSize, total: data.total, items: data.items });
});

adminRoutes.patch("/contributions/:type/:id", async (c) => {
  const type = c.req.param("type");
  const id = c.req.param("id");
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = PatchModerationSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: "Invalid moderation status.", code: "VALIDATION_ERROR" }, 400);
  }

  if (type !== "memory" && type !== "mystery" && type !== "wish") {
    return c.json({ error: "Invalid contribution type.", code: "INVALID_TYPE" }, 400);
  }

  const backend = getBackend(c.env);
  await backend.updateModerationStatus(type, id, parsed.data.status);

  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  c.executionCtx.waitUntil(
    backend.writeSecurityLog({
      eventType: "moderation.updated",
      actorType: "admin",
      ipHash,
      detail: { type, id, status: parsed.data.status },
    }),
  );

  return c.json({ ok: true });
});

adminRoutes.get("/security-logs", async (c) => {
  const backend = getBackend(c.env);
  const { page, pageSize, offset, search } = parsePagination(c);
  const eventType = (c.req.query("eventType") ?? "").trim();
  const data = await backend.listSecurityLogsAdmin({ pageSize, offset, search, eventType });
  return c.json({ page, pageSize, total: data.total, items: data.items });
});

adminRoutes.get("/health", async (c) => {
  const backend = getBackend(c.env);
  const status = await backend.pingHealth();
  return c.json({
    dbOk: status.dbOk,
    dbLatencyMs: status.dbLatencyMs,
    r2Ok: status.r2Ok,
    driver: backend.driver,
    appEnv: c.env.APP_ENV ?? "unknown",
    releaseAt: RELEASE_AT_ISO,
    serverTimeMs: Date.now(),
  });
});
