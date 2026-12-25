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
import { getBackend } from "../lib/backend";
import {
  generateShareToken,
  hashClientIp,
  normalizeRecoveryCode,
  sha256Hex,
  timingSafeEqualStrings,
} from "../lib/crypto";
import { isCapsuleUnlocked, toPublicCapsuleSummary } from "../lib/db";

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

  const backend = getBackend(c.env);
  const normalized = normalizeRecoveryCode(parsed.data.recoveryCode);
  const providedHash = await sha256Hex(normalized);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  const row = parsed.data.capsuleId
    ? await backend.getCapsuleById(parsed.data.capsuleId)
    : await backend.getCapsuleBySecretHash(providedHash);

  if (!row || !(await timingSafeEqualStrings(providedHash, row.owner_secret_hash))) {
    c.executionCtx.waitUntil(
      backend.writeSecurityLog({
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
    backend.writeSecurityLog({
      eventType: "owner.auth_success",
      actorType: "owner",
      capsuleId: row.id,
      ipHash,
      detail: {},
    }),
  );

  const cookie = await issueOwnerCookie(c, row.id);
  c.header("Set-Cookie", cookie);

  const counts = await backend.getContributionCounts(row.id);
  const nowMs = Date.now();
  const collection = isCapsuleUnlocked(row.unlock_at, nowMs)
    ? await backend.fetchUnlockedCollection(row, nowMs)
    : null;

  return c.json({
    capsule: toPublicCapsuleSummary(row, counts, nowMs),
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

  const backend = getBackend(c.env);
  const row = await backend.getCapsuleById(session.capsuleId);
  if (!row) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const counts = await backend.getContributionCounts(row.id);
  const nowMs = Date.now();
  const collection = isCapsuleUnlocked(row.unlock_at, nowMs)
    ? await backend.fetchUnlockedCollection(row, nowMs)
    : null;

  return c.json({
    capsule: toPublicCapsuleSummary(row, counts, nowMs),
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

  const backend = getBackend(c.env);
  const existing = await backend.getCapsuleById(session.capsuleId);
  if (!existing) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const nextRecipient = parsed.data.recipientName ?? existing.recipient_name;
  const nextGreeting = parsed.data.greetingMessage ?? existing.greeting_message;
  const nextCustomization = parsed.data.customization
    ? JSON.stringify(parsed.data.customization)
    : existing.customization_json;
  const nowIso = new Date().toISOString();

  await backend.updateCapsuleOwner(existing.id, {
    recipient_name: nextRecipient,
    greeting_message: nextGreeting,
    customization_json: nextCustomization,
    updated_at: nowIso,
  });

  const updated = await backend.getCapsuleById(existing.id);
  if (!updated) {
    return c.json({ error: "Capsule not found after update.", code: "NOT_FOUND" }, 404);
  }

  const counts = await backend.getContributionCounts(updated.id);
  const nowMs = Date.now();
  const collection = isCapsuleUnlocked(updated.unlock_at, nowMs)
    ? await backend.fetchUnlockedCollection(updated, nowMs)
    : null;

  return c.json({
    capsule: toPublicCapsuleSummary(updated, counts, nowMs),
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

  const backend = getBackend(c.env);
  const existing = await backend.getCapsuleById(session.capsuleId);
  if (!existing) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const newToken = generateShareToken(18);
  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  await backend.rotateShareToken(existing.id, existing.share_token, newToken, nowIso);

  c.executionCtx.waitUntil(
    backend.writeSecurityLog({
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

  const backend = getBackend(c.env);
  const existing = await backend.getCapsuleById(session.capsuleId);
  if (!existing) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  await backend.revokeShareToken(existing.id, existing.share_token, nowIso);

  c.executionCtx.waitUntil(
    backend.writeSecurityLog({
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

  const backend = getBackend(c.env);
  const newToken = generateShareToken(18);
  const nowIso = new Date().toISOString();
  await backend.restoreShareToken(session.capsuleId, newToken, nowIso);

  return c.json({ shareToken: newToken, shareStatus: "active" as const });
});

ownerRoutes.post("/mystery-boxes/:id/open", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  const boxId = c.req.param("id");
  const backend = getBackend(c.env);
  const capsule = await backend.getCapsuleById(session.capsuleId);
  if (!capsule) {
    return c.json({ error: "Capsule not found.", code: "NOT_FOUND" }, 404);
  }

  if (!isCapsuleUnlocked(capsule.unlock_at)) {
    return c.json({ error: "Sealed until release.", code: "CAPSULE_LOCKED" }, 403);
  }

  const nowIso = new Date().toISOString();
  await backend.markMysteryBoxOpened(boxId, session.capsuleId, nowIso);

  return c.json({ ok: true, openedAt: nowIso });
});

ownerRoutes.delete("/contributions/:type/:id", async (c) => {
  const session = await readOwnerSession(c);
  if (!session) {
    return c.json({ error: "Owner recovery session required.", code: "UNAUTHORIZED" }, 401);
  }

  const type = c.req.param("type");
  const itemId = c.req.param("id");
  if (type !== "memory" && type !== "mystery" && type !== "wish") {
    return c.json({ error: "Unsupported contribution type.", code: "INVALID_TYPE" }, 400);
  }

  const backend = getBackend(c.env);
  const deletedKeys = await backend.deleteOwnerContribution(type, itemId, session.capsuleId);
  if (deletedKeys.length > 0) {
    c.executionCtx.waitUntil(backend.deleteMedia(deletedKeys));
  }

  return c.json({ ok: true });
});
