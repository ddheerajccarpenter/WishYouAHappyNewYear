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
import { hashClientIp, timingSafeEqualStrings } from "../lib/crypto";
import {
  getContributionCounts,
  isCapsuleUnlocked,
  parseCustomization,
  writeSecurityLog,
  type CapsuleRow,
} from "../lib/db";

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

function slotKey(sessionId: string, tabId: string): string {
  return `${sessionId}:${tabId}`;
}

async function pruneStaleAdminTabs(db: D1Database, nowMs: number): Promise<void> {
  const staleCutoff = new Date(nowMs - ADMIN_TAB_IDLE_TTL_MS).toISOString();
  const nowIso = new Date(nowMs).toISOString();
  await db
    .prepare("DELETE FROM admin_sessions WHERE last_seen_at < ? OR expires_at <= ?")
    .bind(staleCutoff, nowIso)
    .run();
}

async function countActiveAdminPages(db: D1Database, nowMs: number): Promise<number> {
  const staleCutoff = new Date(nowMs - ADMIN_TAB_IDLE_TTL_MS).toISOString();
  const nowIso = new Date(nowMs).toISOString();
  const row = await db
    .prepare("SELECT COUNT(*) as c FROM admin_sessions WHERE last_seen_at >= ? AND expires_at > ?")
    .bind(staleCutoff, nowIso)
    .first<{ c: number }>();
  return Number(row?.c ?? 0);
}

async function acquireOrRefreshAdminPageSlot(
  db: D1Database,
  params: { sessionId: string; tabId: string; ipHash: string; expiresAtIso: string },
): Promise<{ allowed: boolean; activePages: number }> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  await pruneStaleAdminTabs(db, nowMs);

  const key = slotKey(params.sessionId, params.tabId);
  const existing = await db
    .prepare("SELECT session_id FROM admin_sessions WHERE session_id = ?")
    .bind(key)
    .first<{ session_id: string }>();

  if (existing) {
    await db
      .prepare("UPDATE admin_sessions SET last_seen_at = ?, expires_at = ? WHERE session_id = ?")
      .bind(nowIso, params.expiresAtIso, key)
      .run();
    const activePages = await countActiveAdminPages(db, nowMs);
    return { allowed: true, activePages };
  }

  const activeCount = await countActiveAdminPages(db, nowMs);
  if (activeCount >= MAX_CONCURRENT_ADMIN_PAGES) {
    return { allowed: false, activePages: activeCount };
  }

  await db
    .prepare(
      `INSERT INTO admin_sessions (session_id, tab_id, ip_hash, last_seen_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(key, params.tabId, params.ipHash, nowIso, params.expiresAtIso, nowIso)
    .run();

  const activePages = await countActiveAdminPages(db, nowMs);
  return { allowed: true, activePages };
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
      writeSecurityLog(c.env.DB, {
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

  const slot = await acquireOrRefreshAdminPageSlot(c.env.DB, {
    sessionId,
    tabId,
    ipHash,
    expiresAtIso,
  });

  if (!slot.allowed) {
    c.executionCtx.waitUntil(
      writeSecurityLog(c.env.DB, {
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
    writeSecurityLog(c.env.DB, {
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

  await c.env.DB.prepare("DELETE FROM admin_sessions").run();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const sessionId = crypto.randomUUID();
  const tabId = resolveTabId(c, parsed.data.tabId);
  const { cookie, expiresAtIso } = await issueAdminCookie(c, sessionId);
  const slot = await acquireOrRefreshAdminPageSlot(c.env.DB, {
    sessionId,
    tabId,
    ipHash,
    expiresAtIso,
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
  await c.env.DB.prepare("DELETE FROM admin_sessions WHERE session_id = ?")
    .bind(slotKey(session.sessionId, tabId))
    .run();
  return c.json({ ok: true });
});

adminRoutes.post("/logout", async (c) => {
  const session = await readAdminSession(c);
  if (session) {
    const tabId = resolveTabId(c);
    await c.env.DB.prepare("DELETE FROM admin_sessions WHERE session_id = ?")
      .bind(slotKey(session.sessionId, tabId))
      .run();
  }
  c.header("Set-Cookie", clearCookieHeader(c.req.raw, ADMIN_COOKIE_NAME));
  return c.json({ ok: true });
});

adminRoutes.get("/session", async (c) => {
  const session = await readAdminSession(c);
  if (!session) {
    return c.json({ authenticated: false }, 401);
  }
  const tabId = resolveTabId(c);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const slot = await acquireOrRefreshAdminPageSlot(c.env.DB, {
    sessionId: session.sessionId,
    tabId,
    ipHash,
    expiresAtIso: new Date(session.exp).toISOString(),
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
  const tabId = resolveTabId(c);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const slot = await acquireOrRefreshAdminPageSlot(c.env.DB, {
    sessionId: session.sessionId,
    tabId,
    ipHash,
    expiresAtIso: new Date(session.exp).toISOString(),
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

  const tabId = resolveTabId(c);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const slot = await acquireOrRefreshAdminPageSlot(c.env.DB, {
    sessionId: session.sessionId,
    tabId,
    ipHash,
    expiresAtIso: new Date(session.exp).toISOString(),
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
  const startedAt = Date.now();
  const nowIso = new Date().toISOString();
  const yesterdayIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [
    capsulesCount,
    unlockedCount,
    revokedCount,
    contributorsCount,
    memoriesCount,
    photosCount,
    mysteryCount,
    wishesCount,
    flaggedMem,
    flaggedMys,
    flaggedWish,
    sec24h,
  ] = await Promise.all([
    c.env.DB.prepare("SELECT COUNT(*) as c FROM capsules").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM capsules WHERE unlock_at <= ?").bind(nowIso).first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM revoked_tokens").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM contributors").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM memory_entries").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM memory_photos").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM mystery_boxes").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM wishes").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM memory_entries WHERE status = 'flagged'").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM mystery_boxes WHERE status = 'flagged'").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM wishes WHERE status = 'flagged'").first<{ c: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM security_logs WHERE created_at >= ?").bind(yesterdayIso).first<{ c: number }>(),
  ]);

  let r2Ok = false;
  try {
    await c.env.MEDIA_BUCKET.list({ limit: 1 });
    r2Ok = true;
  } catch {
    r2Ok = false;
  }

  return c.json({
    totals: {
      capsules: Number(capsulesCount?.c ?? 0),
      unlockedCapsules: Number(unlockedCount?.c ?? 0),
      revokedInvitations: Number(revokedCount?.c ?? 0),
      contributors: Number(contributorsCount?.c ?? 0),
      memoryEntries: Number(memoriesCount?.c ?? 0),
      memoryPhotos: Number(photosCount?.c ?? 0),
      mysteryBoxes: Number(mysteryCount?.c ?? 0),
      wishes: Number(wishesCount?.c ?? 0),
      flaggedContributions:
        Number(flaggedMem?.c ?? 0) + Number(flaggedMys?.c ?? 0) + Number(flaggedWish?.c ?? 0),
      securityEvents24h: Number(sec24h?.c ?? 0),
    },
    health: {
      dbOk: true,
      dbLatencyMs: Date.now() - startedAt,
      r2Ok,
      serverTimeMs: Date.now(),
      releaseAt: RELEASE_AT_ISO,
    },
  });
});

adminRoutes.get("/capsules", async (c) => {
  const { page, pageSize, offset, search } = parsePagination(c);
  const statusFilter = c.req.query("status") ?? "all";
  const lockFilter = c.req.query("lock") ?? "all";
  const nowIso = new Date().toISOString();

  const whereParts: string[] = [];
  const params: Array<string | number> = [];

  if (search) {
    whereParts.push("(id LIKE ? OR creator_name LIKE ? OR recipient_name LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (statusFilter === "active" || statusFilter === "revoked") {
    whereParts.push("share_status = ?");
    params.push(statusFilter);
  } else if (statusFilter === "hidden") {
    whereParts.push("is_moderated_hidden = 1");
  }
  if (lockFilter === "unlocked") {
    whereParts.push("unlock_at <= ?");
    params.push(nowIso);
  } else if (lockFilter === "locked") {
    whereParts.push("unlock_at > ?");
    params.push(nowIso);
  }

  const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

  const totalRow = await c.env.DB.prepare(`SELECT COUNT(*) as c FROM capsules ${whereSql}`)
    .bind(...params)
    .first<{ c: number }>();

  const rows = await c.env.DB.prepare(
    `SELECT * FROM capsules ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, pageSize, offset)
    .all<CapsuleRow>();

  const items = await Promise.all(
    rows.results.map(async (row) => {
      const counts = await getContributionCounts(c.env.DB, row.id);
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

  return c.json({
    page,
    pageSize,
    total: Number(totalRow?.c ?? 0),
    items,
  });
});

adminRoutes.get("/capsules/:id", async (c) => {
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
    .bind(id)
    .first<CapsuleRow>();
  if (!row) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const counts = await getContributionCounts(c.env.DB, row.id);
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

  const existing = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
    .bind(id)
    .first<CapsuleRow>();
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

  await c.env.DB.prepare(
    `UPDATE capsules
     SET share_status = ?, is_moderated_hidden = ?, unlock_at = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(nextShareStatus, nextHidden, nextUnlockAt, nowIso, id)
    .run();

  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  c.executionCtx.waitUntil(
    writeSecurityLog(c.env.DB, {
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
  const { page, pageSize, offset, search } = parsePagination(c);
  const whereSql = search ? "WHERE c.display_name LIKE ? OR c.capsule_id LIKE ?" : "";
  const params = search ? [`%${search}%`, `%${search}%`] : [];

  const totalRow = await c.env.DB.prepare(`SELECT COUNT(*) as c FROM contributors c ${whereSql}`)
    .bind(...params)
    .first<{ c: number }>();

  const rows = await c.env.DB.prepare(
    `SELECT c.id, c.capsule_id, c.display_name, c.is_anonymous, c.ip_hash, c.created_at,
            cap.recipient_name
     FROM contributors c
     INNER JOIN capsules cap ON c.capsule_id = cap.id
     ${whereSql}
     ORDER BY c.created_at DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(...params, pageSize, offset)
    .all<{
      id: string;
      capsule_id: string;
      display_name: string;
      is_anonymous: number;
      ip_hash: string | null;
      created_at: string;
      recipient_name: string;
    }>();

  return c.json({
    page,
    pageSize,
    total: Number(totalRow?.c ?? 0),
    items: rows.results.map((r) => ({
      id: r.id,
      capsuleId: r.capsule_id,
      recipientName: r.recipient_name,
      displayName: r.display_name,
      isAnonymous: Boolean(r.is_anonymous),
      ipHash: r.ip_hash,
      createdAt: r.created_at,
    })),
  });
});

adminRoutes.get("/contributions", async (c) => {
  const { page, pageSize, offset, search } = parsePagination(c);
  const kind = c.req.query("kind") ?? "all";
  const status = c.req.query("status") ?? "all";

  const statusClause =
    status !== "all"
      ? `AND status = '${status === "flagged" ? "flagged" : status === "removed" ? "removed" : "visible"}'`
      : "";
  const like = search ? `%${search}%` : null;

  if (kind === "memory") {
    const where = `WHERE 1=1 ${statusClause} ${like ? "AND (c.display_name LIKE ? OR me.capsule_id LIKE ?)" : ""}`;
    const args = like ? [like, like] : [];
    const total = await c.env.DB.prepare(
      `SELECT COUNT(*) as c FROM memory_entries me INNER JOIN contributors c ON me.contributor_id = c.id ${where}`,
    )
      .bind(...args)
      .first<{ c: number }>();

    const rows = await c.env.DB.prepare(
      `SELECT me.id, me.capsule_id, me.memory_date, me.status, me.created_at,
              c.display_name, c.is_anonymous,
              (SELECT COUNT(*) FROM memory_photos mp WHERE mp.memory_entry_id = me.id) as photo_count
       FROM memory_entries me
       INNER JOIN contributors c ON me.contributor_id = c.id
       ${where}
       ORDER BY me.created_at DESC LIMIT ? OFFSET ?`,
    )
      .bind(...args, pageSize, offset)
      .all();

    return c.json({ page, pageSize, total: Number(total?.c ?? 0), items: rows.results });
  }

  if (kind === "mystery") {
    const where = `WHERE 1=1 ${statusClause} ${like ? "AND (c.display_name LIKE ? OR mb.message LIKE ?)" : ""}`;
    const args = like ? [like, like] : [];
    const total = await c.env.DB.prepare(
      `SELECT COUNT(*) as c FROM mystery_boxes mb INNER JOIN contributors c ON mb.contributor_id = c.id ${where}`,
    )
      .bind(...args)
      .first<{ c: number }>();

    const rows = await c.env.DB.prepare(
      `SELECT mb.id, mb.capsule_id, mb.message, mb.envelope_style, mb.is_opened, mb.status, mb.created_at,
              c.display_name, mb.is_anonymous
       FROM mystery_boxes mb
       INNER JOIN contributors c ON mb.contributor_id = c.id
       ${where}
       ORDER BY mb.created_at DESC LIMIT ? OFFSET ?`,
    )
      .bind(...args, pageSize, offset)
      .all();

    return c.json({ page, pageSize, total: Number(total?.c ?? 0), items: rows.results });
  }

  if (kind === "wish") {
    const where = `WHERE 1=1 ${statusClause} ${like ? "AND (c.display_name LIKE ? OR w.wish_text LIKE ?)" : ""}`;
    const args = like ? [like, like] : [];
    const total = await c.env.DB.prepare(
      `SELECT COUNT(*) as c FROM wishes w INNER JOIN contributors c ON w.contributor_id = c.id ${where}`,
    )
      .bind(...args)
      .first<{ c: number }>();

    const rows = await c.env.DB.prepare(
      `SELECT w.id, w.capsule_id, w.wish_text, w.star_tone, w.status, w.created_at,
              c.display_name, c.is_anonymous
       FROM wishes w
       INNER JOIN contributors c ON w.contributor_id = c.id
       ${where}
       ORDER BY w.created_at DESC LIMIT ? OFFSET ?`,
    )
      .bind(...args, pageSize, offset)
      .all();

    return c.json({ page, pageSize, total: Number(total?.c ?? 0), items: rows.results });
  }

  const unionSql = `
    SELECT id, capsule_id, 'memory' as kind, COALESCE(memory_date, 'Photo memory') as preview, status, created_at
    FROM memory_entries
    UNION ALL
    SELECT id, capsule_id, 'mystery' as kind, substr(message, 1, 90) as preview, status, created_at
    FROM mystery_boxes
    UNION ALL
    SELECT id, capsule_id, 'wish' as kind, substr(wish_text, 1, 90) as preview, status, created_at
    FROM wishes
  `;

  const filterParts: string[] = [];
  const params: string[] = [];
  if (status !== "all") {
    filterParts.push("status = ?");
    params.push(status);
  }
  if (like) {
    filterParts.push("(capsule_id LIKE ? OR preview LIKE ?)");
    params.push(like, like);
  }
  const whereClause = filterParts.length > 0 ? `WHERE ${filterParts.join(" AND ")}` : "";

  const total = await c.env.DB.prepare(
    `SELECT COUNT(*) as c FROM (${unionSql}) ${whereClause}`,
  )
    .bind(...params)
    .first<{ c: number }>();

  const rows = await c.env.DB.prepare(
    `SELECT * FROM (${unionSql}) ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, pageSize, offset)
    .all();

  return c.json({ page, pageSize, total: Number(total?.c ?? 0), items: rows.results });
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

  const table =
    type === "memory"
      ? "memory_entries"
      : type === "mystery"
        ? "mystery_boxes"
        : type === "wish"
          ? "wishes"
          : null;
  if (!table) {
    return c.json({ error: "Invalid contribution type.", code: "INVALID_TYPE" }, 400);
  }

  await c.env.DB.prepare(`UPDATE ${table} SET status = ? WHERE id = ?`)
    .bind(parsed.data.status, id)
    .run();

  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  c.executionCtx.waitUntil(
    writeSecurityLog(c.env.DB, {
      eventType: "moderation.updated",
      actorType: "admin",
      ipHash,
      detail: { type, id, status: parsed.data.status },
    }),
  );

  return c.json({ ok: true });
});

adminRoutes.get("/security-logs", async (c) => {
  const { page, pageSize, offset, search } = parsePagination(c);
  const eventType = (c.req.query("eventType") ?? "").trim();

  const whereParts: string[] = [];
  const params: string[] = [];
  if (eventType && eventType !== "all") {
    whereParts.push("event_type = ?");
    params.push(eventType);
  }
  if (search) {
    whereParts.push("(event_type LIKE ? OR capsule_id LIKE ? OR detail_json LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  const whereSql = whereParts.length > 0 ? `WHERE ${whereParts.join(" AND ")}` : "";

  const total = await c.env.DB.prepare(`SELECT COUNT(*) as c FROM security_logs ${whereSql}`)
    .bind(...params)
    .first<{ c: number }>();

  const rows = await c.env.DB.prepare(
    `SELECT * FROM security_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
  )
    .bind(...params, pageSize, offset)
    .all();

  return c.json({ page, pageSize, total: Number(total?.c ?? 0), items: rows.results });
});

adminRoutes.get("/health", async (c) => {
  const startedAt = Date.now();
  let dbOk = false;
  let r2Ok = false;
  try {
    await c.env.DB.prepare("SELECT 1").first();
    dbOk = true;
  } catch {
    dbOk = false;
  }
  const dbLatencyMs = Date.now() - startedAt;

  try {
    await c.env.MEDIA_BUCKET.list({ limit: 1 });
    r2Ok = true;
  } catch {
    r2Ok = false;
  }

  return c.json({
    dbOk,
    dbLatencyMs,
    r2Ok,
    appEnv: c.env.APP_ENV ?? "unknown",
    releaseAt: RELEASE_AT_ISO,
    serverTimeMs: Date.now(),
  });
});
