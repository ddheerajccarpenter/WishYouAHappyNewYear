import { Hono } from "hono";
import { OwnerRecoverSchema, UpdateOwnerCapsuleSchema } from "../../shared/contracts";
import {
  clearCookieHeader,
  getTokenPepper,
  issueOwnerCookie,
  OWNER_COOKIE_NAME,
  readOwnerSession,
  type AppEnv,
} from "../lib/auth";
import {
  generateShareToken,
  hashClientIp,
  normalizeRecoveryCode,
  sha256Hex,
  timingSafeEqualStrings,
} from "../lib/crypto";
import {
  fetchUnlockedCollection,
  getContributionCounts,
  isCapsuleUnlocked,
  toPublicCapsuleSummary,
  writeSecurityLog,
  type CapsuleRow,
} from "../lib/db";

export const ownerRoutes = new Hono<AppEnv>();

ownerRoutes.post("/recover", async (c) => {
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = OwnerRecoverSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ error: "Enter a valid recovery credential.", code: "VALIDATION_ERROR" }, 400);
  }

  const normalized = normalizeRecoveryCode(parsed.data.recoveryCode);
  const providedHash = await sha256Hex(normalized);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  let row: CapsuleRow | null = null;
  if (parsed.data.capsuleId) {
    row = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
      .bind(parsed.data.capsuleId)
      .first<CapsuleRow>();
  } else {
    row = await c.env.DB.prepare("SELECT * FROM capsules WHERE owner_secret_hash = ?")
      .bind(providedHash)
      .first<CapsuleRow>();
  }

  if (!row || !(await timingSafeEqualStrings(providedHash, row.owner_secret_hash))) {
    c.executionCtx.waitUntil(
      writeSecurityLog(c.env.DB, {
        eventType: "owner.auth_failed",
        actorType: "owner",
        capsuleId: parsed.data.capsuleId ?? null,
        ipHash,
        detail: { reason: "invalid_recovery_code" },
      }),
    );
    return c.json(
      { error: "Recovery credential did not match any Time Capsule.", code: "INVALID_RECOVERY_CODE" },
      401,
    );
  }

  c.executionCtx.waitUntil(
    writeSecurityLog(c.env.DB, {
      eventType: "owner.auth_success",
      actorType: "owner",
      capsuleId: row.id,
      ipHash,
      detail: {},
    }),
  );

  const cookie = await issueOwnerCookie(c, row.id);
  c.header("Set-Cookie", cookie);

  const counts = await getContributionCounts(c.env.DB, row.id);
  const collection = isCapsuleUnlocked(row.unlock_at)
    ? await fetchUnlockedCollection(c.env.DB, row)
    : null;

  return c.json({
    capsule: toPublicCapsuleSummary(row, counts),
    shareToken: row.share_token,
    shareStatus: row.share_status,
    ownerSecretHint: row.owner_secret_hint,
    collection,
  });
});

ownerRoutes.get("/session", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ authenticated: false }, 401);
  }
  return c.json({ authenticated: true, capsuleId: session.capsuleId });
});

ownerRoutes.post("/logout", async (c) => {
  c.header("Set-Cookie", clearCookieHeader(c.req.raw, OWNER_COOKIE_NAME));
  return c.json({ ok: true });
});

ownerRoutes.get("/capsule", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  const row = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
    .bind(session.capsuleId)
    .first<CapsuleRow>();
  if (!row) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const counts = await getContributionCounts(c.env.DB, row.id);
  const collection = isCapsuleUnlocked(row.unlock_at)
    ? await fetchUnlockedCollection(c.env.DB, row)
    : null;

  return c.json({
    capsule: toPublicCapsuleSummary(row, counts),
    shareToken: row.share_token,
    shareStatus: row.share_status,
    ownerSecretHint: row.owner_secret_hint,
    collection,
  });
});

ownerRoutes.patch("/capsule", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = UpdateOwnerCapsuleSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: "Validation failed for capsule settings.", code: "VALIDATION_ERROR", issues: parsed.error.issues },
      400,
    );
  }

  const existing = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
    .bind(session.capsuleId)
    .first<CapsuleRow>();
  if (!existing) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const nextRecipient = parsed.data.recipientName ?? existing.recipient_name;
  const nextGreeting = parsed.data.greetingMessage ?? existing.greeting_message;
  const nextCustomization = parsed.data.customization
    ? JSON.stringify(parsed.data.customization)
    : existing.customization_json;
  const nowIso = new Date().toISOString();

  await c.env.DB.prepare(
    `UPDATE capsules
     SET recipient_name = ?, greeting_message = ?, customization_json = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(nextRecipient, nextGreeting, nextCustomization, nowIso, existing.id)
    .run();

  const updated = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
    .bind(existing.id)
    .first<CapsuleRow>();
  if (!updated) {
    return c.json({ error: "Capsule not found after update.", code: "NOT_FOUND" }, 404);
  }

  const counts = await getContributionCounts(c.env.DB, updated.id);
  const collection = isCapsuleUnlocked(updated.unlock_at)
    ? await fetchUnlockedCollection(c.env.DB, updated)
    : null;

  return c.json({
    capsule: toPublicCapsuleSummary(updated, counts),
    shareToken: updated.share_token,
    shareStatus: updated.share_status,
    ownerSecretHint: updated.owner_secret_hint,
    collection,
  });
});

ownerRoutes.post("/capsule/rotate-link", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  const existing = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
    .bind(session.capsuleId)
    .first<CapsuleRow>();
  if (!existing) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const newToken = generateShareToken(18);
  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT OR IGNORE INTO revoked_tokens (token, capsule_id, revoked_at) VALUES (?, ?, ?)",
    ).bind(existing.share_token, existing.id, nowIso),
    c.env.DB.prepare(
      "UPDATE capsules SET share_token = ?, share_status = 'active', updated_at = ? WHERE id = ?",
    ).bind(newToken, nowIso, existing.id),
  ]);

  c.executionCtx.waitUntil(
    writeSecurityLog(c.env.DB, {
      eventType: "share.rotated",
      actorType: "owner",
      capsuleId: existing.id,
      ipHash,
      detail: {},
    }),
  );

  return c.json({ shareToken: newToken, shareStatus: "active" as const });
});

ownerRoutes.post("/capsule/revoke-link", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  const existing = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
    .bind(session.capsuleId)
    .first<CapsuleRow>();
  if (!existing) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT OR IGNORE INTO revoked_tokens (token, capsule_id, revoked_at) VALUES (?, ?, ?)",
    ).bind(existing.share_token, existing.id, nowIso),
    c.env.DB.prepare(
      "UPDATE capsules SET share_status = 'revoked', updated_at = ? WHERE id = ?",
    ).bind(nowIso, existing.id),
  ]);

  c.executionCtx.waitUntil(
    writeSecurityLog(c.env.DB, {
      eventType: "share.revoked",
      actorType: "owner",
      capsuleId: existing.id,
      ipHash,
      detail: {},
    }),
  );

  return c.json({ shareToken: existing.share_token, shareStatus: "revoked" as const });
});

ownerRoutes.post("/capsule/restore-link", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  const newToken = generateShareToken(18);
  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    "UPDATE capsules SET share_token = ?, share_status = 'active', updated_at = ? WHERE id = ?",
  )
    .bind(newToken, nowIso, session.capsuleId)
    .run();

  return c.json({ shareToken: newToken, shareStatus: "active" as const });
});

ownerRoutes.post("/mystery-boxes/:id/open", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  const boxId = c.req.param("id");
  const capsule = await c.env.DB.prepare("SELECT * FROM capsules WHERE id = ?")
    .bind(session.capsuleId)
    .first<CapsuleRow>();
  if (!capsule) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  if (!isCapsuleUnlocked(capsule.unlock_at)) {
    return c.json({ error: "Sealed until release.", code: "CAPSULE_LOCKED" }, 403);
  }

  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    "UPDATE mystery_boxes SET is_opened = 1, opened_at = COALESCE(opened_at, ?) WHERE id = ? AND capsule_id = ?",
  )
    .bind(nowIso, boxId, session.capsuleId)
    .run();

  return c.json({ ok: true, openedAt: nowIso });
});

ownerRoutes.delete("/contributions/:type/:id", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  const type = c.req.param("type");
  const itemId = c.req.param("id");

  if (type === "memory") {
    const photos = await c.env.DB.prepare(
      "SELECT r2_key FROM memory_photos WHERE memory_entry_id = ? AND capsule_id = ?",
    )
      .bind(itemId, session.capsuleId)
      .all<{ r2_key: string }>();

    await c.env.DB.prepare("DELETE FROM memory_entries WHERE id = ? AND capsule_id = ?")
      .bind(itemId, session.capsuleId)
      .run();

    if (photos.results.length > 0) {
      c.executionCtx.waitUntil(
        Promise.allSettled(photos.results.map((p) => c.env.MEDIA_BUCKET.delete(p.r2_key))),
      );
    }
    return c.json({ ok: true });
  }

  if (type === "mystery") {
    await c.env.DB.prepare("DELETE FROM mystery_boxes WHERE id = ? AND capsule_id = ?")
      .bind(itemId, session.capsuleId)
      .run();
    return c.json({ ok: true });
  }

  if (type === "wish") {
    await c.env.DB.prepare("DELETE FROM wishes WHERE id = ? AND capsule_id = ?")
      .bind(itemId, session.capsuleId)
      .run();
    return c.json({ ok: true });
  }

  return c.json({ error: "Unsupported contribution type.", code: "INVALID_TYPE" }, 400);
});
