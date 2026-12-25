import { Hono } from "hono";
import {
  COMMON_NEW_YEAR_GREETING,
  LIMITS,
  RELEASE_AT_ISO,
  RELEASE_AT_MS,
} from "../../shared/constants";
import {
  CreateCapsuleRequestSchema,
  MysteryBoxInputSchema,
  WishInputSchema,
} from "../../shared/contracts";
import {
  getTokenPepper,
  issueOwnerCookie,
  readAdminSession,
  readOwnerSession,
  type AppEnv,
} from "../lib/auth";
import { getBackend, type CapsuleRow, type PreparedPhotoInsert } from "../lib/backend";
import {
  detectImageMimeFromBytes,
  extensionForMime,
  generateRecoveryCode,
  generateShareToken,
  hashClientIp,
  normalizeRecoveryCode,
  sha256Hex,
  timingSafeEqualStrings,
} from "../lib/crypto";
import { isCapsuleUnlocked, toPublicCapsuleSummary } from "../lib/db";

export const publicRoutes = new Hono<AppEnv>();

async function resolveActiveInvitation(
  env: Cloudflare.Env,
  shareToken: string,
): Promise<
  | { ok: true; capsule: CapsuleRow }
  | { ok: false; status: 404 | 410; code: string; error: string }
> {
  const backend = getBackend(env);
  const capsule = await backend.getCapsuleByShareToken(shareToken);

  if (!capsule) {
    if (await backend.isTokenRevoked(shareToken)) {
      return {
        ok: false,
        status: 410,
        code: "INVITATION_REVOKED",
        error: "This invitation link was revoked or replaced by the capsule owner.",
      };
    }
    return {
      ok: false,
      status: 404,
      code: "INVITATION_INVALID",
      error: "We could not find a Time Capsule matching this invitation link.",
    };
  }

  if (capsule.share_status === "revoked") {
    return {
      ok: false,
      status: 410,
      code: "INVITATION_REVOKED",
      error: "Invitations for this capsule are currently paused by the owner.",
    };
  }

  if (capsule.is_moderated_hidden === 1) {
    return {
      ok: false,
      status: 404,
      code: "INVITATION_UNAVAILABLE",
      error: "This capsule is temporarily unavailable.",
    };
  }

  return { ok: true, capsule };
}

publicRoutes.get("/health", async (c) => {
  const backend = getBackend(c.env);
  const status = await backend.pingHealth();
  return c.json(
    {
      ok: status.dbOk && status.r2Ok,
      driver: backend.driver,
      dbOk: status.dbOk,
      r2Ok: status.r2Ok,
      dbLatencyMs: status.dbLatencyMs,
      releaseAt: RELEASE_AT_ISO,
      releaseAtMs: RELEASE_AT_MS,
      serverTimeMs: Date.now(),
    },
    status.dbOk ? 200 : 503,
  );
});

publicRoutes.get("/public/greeting", async (c) => {
  const nowMs = Date.now();
  return c.json({
    greeting: COMMON_NEW_YEAR_GREETING,
    releaseAt: RELEASE_AT_ISO,
    releaseAtMs: RELEASE_AT_MS,
    serverTimeMs: nowMs,
    isGlobalNewYearReached: nowMs >= RELEASE_AT_MS,
  });
});

publicRoutes.post("/capsules", async (c) => {
  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = CreateCapsuleRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      {
        error: "Please review the capsule details and customization fields.",
        code: "VALIDATION_ERROR",
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const data = parsed.data;
  const recipientName =
    data.capsuleType === "self"
      ? data.recipientName?.trim() || data.creatorName
      : data.recipientName?.trim() || "";

  if (!recipientName) {
    return c.json(
      { error: "Recipient name is required when creating a capsule for someone else.", code: "RECIPIENT_REQUIRED" },
      400,
    );
  }

  const backend = getBackend(c.env);
  const id = crypto.randomUUID();
  const shareToken = generateShareToken(18);
  const ownerRecoveryCode = generateRecoveryCode();
  const normalizedCode = normalizeRecoveryCode(ownerRecoveryCode);
  const ownerSecretHash = await sha256Hex(normalizedCode);
  const ownerSecretHint = ownerRecoveryCode.slice(-4);
  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  const row: CapsuleRow = {
    id,
    capsule_type: data.capsuleType,
    creator_name: data.creatorName,
    recipient_name: recipientName,
    greeting_message: data.greetingMessage,
    share_token: shareToken,
    share_status: "active",
    owner_secret_hash: ownerSecretHash,
    owner_secret_hint: ownerSecretHint,
    customization_json: JSON.stringify(data.customization),
    unlock_at: RELEASE_AT_ISO,
    is_moderated_hidden: 0,
    created_at: nowIso,
    updated_at: nowIso,
  };

  await backend.insertCapsule(row);

  c.executionCtx.waitUntil(
    backend.writeSecurityLog({
      eventType: "capsule.created",
      actorType: "owner",
      capsuleId: row.id,
      ipHash,
      detail: { capsuleType: row.capsule_type },
    }),
  );

  const ownerCookie = await issueOwnerCookie(c, row.id);
  c.header("Set-Cookie", ownerCookie);

  return c.json(
    {
      capsule: toPublicCapsuleSummary(row, {
        memories: 0,
        photos: 0,
        mysteryBoxes: 0,
        wishes: 0,
        contributors: 0,
      }),
      shareToken,
      ownerRecoveryCode,
      ownerSecretHint,
    },
    201,
  );
});

publicRoutes.get("/invitations/:shareToken", async (c) => {
  const shareToken = c.req.param("shareToken");
  const resolution = await resolveActiveInvitation(c.env, shareToken);
  if (!resolution.ok) {
    return c.json({ error: resolution.error, code: resolution.code }, resolution.status);
  }

  const backend = getBackend(c.env);
  const counts = await backend.getContributionCounts(resolution.capsule.id);
  return c.json({
    capsule: toPublicCapsuleSummary(resolution.capsule, counts),
    greeting: COMMON_NEW_YEAR_GREETING,
  });
});

publicRoutes.get("/invitations/:shareToken/collection", async (c) => {
  const shareToken = c.req.param("shareToken");
  const resolution = await resolveActiveInvitation(c.env, shareToken);
  if (!resolution.ok) {
    return c.json({ error: resolution.error, code: resolution.code }, resolution.status);
  }

  const nowMs = Date.now();
  if (!isCapsuleUnlocked(resolution.capsule.unlock_at, nowMs)) {
    return c.json(
      {
        error: "This Time Capsule remains sealed until January 1, 2027, 12:00 AM IST.",
        code: "CAPSULE_LOCKED",
        unlockAt: resolution.capsule.unlock_at,
        serverTimeMs: nowMs,
      },
      403,
    );
  }

  const backend = getBackend(c.env);
  const collection = await backend.fetchUnlockedCollection(resolution.capsule, nowMs, shareToken);
  return c.json(collection);
});

publicRoutes.post("/invitations/:shareToken/memories", async (c) => {
  const shareToken = c.req.param("shareToken");
  const resolution = await resolveActiveInvitation(c.env, shareToken);
  if (!resolution.ok) {
    return c.json({ error: resolution.error, code: resolution.code }, resolution.status);
  }

  let formData: FormData;
  try {
    formData = await c.req.formData();
  } catch {
    return c.json({ error: "Expected multipart form data.", code: "INVALID_MULTIPART" }, 400);
  }

  const isAnonymous = String(formData.get("isAnonymous") ?? "false") === "true";
  const rawDisplayName = String(formData.get("displayName") ?? "").trim();
  const displayName = isAnonymous ? rawDisplayName || "A Friend" : rawDisplayName;

  if (!isAnonymous && displayName.length === 0) {
    return c.json(
      { error: "Please enter your name or choose anonymous contribution.", code: "NAME_REQUIRED" },
      400,
    );
  }
  if (displayName.length > LIMITS.MAX_NAME_CHARS) {
    return c.json({ error: "Name is too long.", code: "NAME_TOO_LONG" }, 400);
  }

  const memoryDateRaw = String(formData.get("memoryDate") ?? "").trim();
  const memoryDate = memoryDateRaw ? memoryDateRaw.slice(0, 32) : null;

  const rawFiles = formData.getAll("photos").filter((item): item is File => item instanceof File);
  if (rawFiles.length === 0 || rawFiles.length > LIMITS.MAX_MEMORY_PHOTOS) {
    return c.json(
      {
        error: `Please upload between 1 and ${LIMITS.MAX_MEMORY_PHOTOS} photos.`,
        code: "INVALID_PHOTO_COUNT",
      },
      400,
    );
  }

  const rawCaptions = formData.getAll("captions").map((v) => String(v ?? "").trim());
  const backend = getBackend(c.env);
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  const preparedPhotos: PreparedPhotoInsert[] = [];

  for (let i = 0; i < rawFiles.length; i += 1) {
    const file = rawFiles[i];
    if (file.size <= 0 || file.size > LIMITS.MAX_PHOTO_SIZE_BYTES) {
      c.executionCtx.waitUntil(
        backend.writeSecurityLog({
          eventType: "upload.rejected",
          actorType: "visitor",
          capsuleId: resolution.capsule.id,
          ipHash,
          detail: { reason: "size_exceeded", size: file.size },
        }),
      );
      return c.json({ error: "Each image must be 8 MB or smaller.", code: "FILE_TOO_LARGE" }, 400);
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const detectedMime = detectImageMimeFromBytes(bytes);
    if (!detectedMime) {
      c.executionCtx.waitUntil(
        backend.writeSecurityLog({
          eventType: "upload.rejected",
          actorType: "visitor",
          capsuleId: resolution.capsule.id,
          ipHash,
          detail: { reason: "invalid_magic_bytes", claimedType: file.type },
        }),
      );
      return c.json(
        { error: "Only JPEG, PNG, and WebP photographs are supported.", code: "UNSUPPORTED_IMAGE" },
        400,
      );
    }

    const photoId = crypto.randomUUID();
    const ext = extensionForMime(detectedMime);
    const caption = (rawCaptions[i] ?? "").slice(0, LIMITS.MAX_CAPTION_CHARS);
    preparedPhotos.push({
      id: photoId,
      r2_key: `capsules/${resolution.capsule.id}/memories/${photoId}.${ext}`,
      mime_type: detectedMime,
      bytes,
      caption,
      sort_order: i,
    });
  }

  const contributorId = crypto.randomUUID();
  const entryId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const uaSummary = (c.req.header("User-Agent") ?? "").slice(0, 120);

  try {
    await backend.insertMemorySubmission({
      contributor: {
        id: contributorId,
        capsule_id: resolution.capsule.id,
        display_name: displayName || "A Friend",
        is_anonymous: isAnonymous ? 1 : 0,
        ip_hash: ipHash,
        user_agent_summary: uaSummary,
        created_at: nowIso,
      },
      entry: {
        id: entryId,
        capsule_id: resolution.capsule.id,
        contributor_id: contributorId,
        memory_date: memoryDate,
        created_at: nowIso,
      },
      photos: preparedPhotos,
    });
  } catch (error) {
    console.error(JSON.stringify({ message: "memory upload failed", error: String(error) }));
    return c.json({ error: "Could not save memory right now.", code: "UPLOAD_FAILED" }, 500);
  }

  const counts = await backend.getContributionCounts(resolution.capsule.id);
  return c.json(
    {
      entryId,
      photoCount: preparedPhotos.length,
      counts,
    },
    201,
  );
});

publicRoutes.post("/invitations/:shareToken/mystery-boxes", async (c) => {
  const shareToken = c.req.param("shareToken");
  const resolution = await resolveActiveInvitation(c.env, shareToken);
  if (!resolution.ok) {
    return c.json({ error: resolution.error, code: resolution.code }, resolution.status);
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = MysteryBoxInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: "Please check your mystery message.", code: "VALIDATION_ERROR", issues: parsed.error.issues },
      400,
    );
  }

  const { displayName, isAnonymous, message, envelopeStyle } = parsed.data;
  const resolvedName = isAnonymous ? displayName?.trim() || "Anonymous" : displayName?.trim() || "";
  if (!isAnonymous && !resolvedName) {
    return c.json(
      { error: "Please enter your name or choose anonymous mode.", code: "NAME_REQUIRED" },
      400,
    );
  }

  const backend = getBackend(c.env);
  const contributorId = crypto.randomUUID();
  const boxId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const uaSummary = (c.req.header("User-Agent") ?? "").slice(0, 120);

  if (await backend.findDuplicateMysteryBox(resolution.capsule.id, ipHash, message)) {
    return c.json(
      { error: "This exact mystery note was already sealed inside this capsule.", code: "DUPLICATE_SUBMISSION" },
      409,
    );
  }

  await backend.insertMysterySubmission({
    contributor: {
      id: contributorId,
      capsule_id: resolution.capsule.id,
      display_name: resolvedName || "Anonymous",
      is_anonymous: isAnonymous ? 1 : 0,
      ip_hash: ipHash,
      user_agent_summary: uaSummary,
      created_at: nowIso,
    },
    box: {
      id: boxId,
      capsule_id: resolution.capsule.id,
      contributor_id: contributorId,
      message,
      is_anonymous: isAnonymous ? 1 : 0,
      envelope_style: envelopeStyle,
      created_at: nowIso,
    },
  });

  const counts = await backend.getContributionCounts(resolution.capsule.id);
  return c.json({ id: boxId, counts }, 201);
});

publicRoutes.post("/invitations/:shareToken/wishes", async (c) => {
  const shareToken = c.req.param("shareToken");
  const resolution = await resolveActiveInvitation(c.env, shareToken);
  if (!resolution.ok) {
    return c.json({ error: resolution.error, code: resolution.code }, resolution.status);
  }

  let rawBody: unknown;
  try {
    rawBody = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON payload.", code: "INVALID_JSON" }, 400);
  }

  const parsed = WishInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { error: "Please check your New Year wish.", code: "VALIDATION_ERROR", issues: parsed.error.issues },
      400,
    );
  }

  const { displayName, isAnonymous, wishText, starTone } = parsed.data;
  const resolvedName = isAnonymous ? displayName?.trim() || "A Friend" : displayName?.trim() || "";
  if (!isAnonymous && !resolvedName) {
    return c.json(
      { error: "Please enter your name or select anonymous mode.", code: "NAME_REQUIRED" },
      400,
    );
  }

  const backend = getBackend(c.env);
  const contributorId = crypto.randomUUID();
  const wishId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const uaSummary = (c.req.header("User-Agent") ?? "").slice(0, 120);

  if (await backend.findDuplicateWish(resolution.capsule.id, ipHash, wishText)) {
    return c.json(
      { error: "You have already placed this wish into the 2027 Wish Jar.", code: "DUPLICATE_SUBMISSION" },
      409,
    );
  }

  await backend.insertWishSubmission({
    contributor: {
      id: contributorId,
      capsule_id: resolution.capsule.id,
      display_name: resolvedName || "A Friend",
      is_anonymous: isAnonymous ? 1 : 0,
      ip_hash: ipHash,
      user_agent_summary: uaSummary,
      created_at: nowIso,
    },
    wish: {
      id: wishId,
      capsule_id: resolution.capsule.id,
      contributor_id: contributorId,
      wish_text: wishText,
      star_tone: starTone,
      created_at: nowIso,
    },
  });

  const counts = await backend.getContributionCounts(resolution.capsule.id);
  return c.json({ id: wishId, counts }, 201);
});

publicRoutes.get("/media/:photoId", async (c) => {
  const photoId = c.req.param("photoId");
  const backend = getBackend(c.env);
  const photoRow = await backend.getMediaWithCapsule(photoId);

  if (!photoRow || photoRow.entry_status !== "visible" || photoRow.is_moderated_hidden === 1) {
    return c.json({ error: "Photograph not found.", code: "MEDIA_NOT_FOUND" }, 404);
  }

  const adminSession = await readAdminSession(c);
  const ownerSession = await readOwnerSession(c);
  const isOwner = ownerSession?.capsuleId === photoRow.capsule_id;
  const queryToken = c.req.query("token") ?? c.req.header("X-Share-Token") ?? "";
  const isTokenHolder =
    photoRow.share_status === "active" &&
    queryToken.length > 0 &&
    (await timingSafeEqualStrings(queryToken, photoRow.share_token));

  if (!adminSession && !isOwner && !isTokenHolder) {
    return c.json({ error: "Authorization required to view this photograph.", code: "UNAUTHORIZED" }, 401);
  }

  if (!adminSession && !isCapsuleUnlocked(photoRow.unlock_at)) {
    return c.json({ error: "Memories stay sealed until release.", code: "CAPSULE_LOCKED" }, 403);
  }

  const object = await backend.getMediaStream(photoRow.r2_key);
  if (!object || !object.body) {
    return c.json({ error: "Stored image file could not be retrieved.", code: "MEDIA_MISSING" }, 404);
  }

  return new Response(object.body, {
    status: 200,
    headers: {
      "Content-Type": photoRow.mime_type,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
});
