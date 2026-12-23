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
  issueOwnerCookie,
  readAdminSession,
  readOwnerSession,
  type AppEnv,
} from "../lib/auth";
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
import {
  fetchUnlockedCollection,
  getContributionCounts,
  isCapsuleUnlocked,
  toPublicCapsuleSummary,
  writeSecurityLog,
  type CapsuleRow,
} from "../lib/db";
import { getTokenPepper } from "../lib/auth";

export const publicRoutes = new Hono<AppEnv>();

async function resolveActiveInvitation(
  c: { env: Cloudflare.Env },
  shareToken: string,
): Promise<
  | { ok: true; capsule: CapsuleRow }
  | { ok: false; status: 404 | 410; code: string; error: string }
> {
  const capsule = await c.env.DB.prepare("SELECT * FROM capsules WHERE share_token = ?")
    .bind(shareToken)
    .first<CapsuleRow>();

  if (!capsule) {
    const revoked = await c.env.DB.prepare("SELECT token FROM revoked_tokens WHERE token = ?")
      .bind(shareToken)
      .first<{ token: string }>();
    if (revoked) {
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
  const startedAt = Date.now();
  let dbOk = false;
  let r2Ok = false;

  try {
    await c.env.DB.prepare("SELECT 1 as ok").first();
    dbOk = true;
  } catch (err) {
    console.error(JSON.stringify({ message: "healthcheck db failed", error: String(err) }));
  }

  try {
    await c.env.MEDIA_BUCKET.list({ limit: 1 });
    r2Ok = true;
  } catch (err) {
    console.error(JSON.stringify({ message: "healthcheck r2 failed", error: String(err) }));
  }

  return c.json(
    {
      ok: dbOk && r2Ok,
      dbOk,
      r2Ok,
      dbLatencyMs: Date.now() - startedAt,
      releaseAt: RELEASE_AT_ISO,
      releaseAtMs: RELEASE_AT_MS,
      serverTimeMs: Date.now(),
    },
    dbOk ? 200 : 503,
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

  await c.env.DB.prepare(
    `INSERT INTO capsules (
      id, capsule_type, creator_name, recipient_name, greeting_message,
      share_token, share_status, owner_secret_hash, owner_secret_hint,
      customization_json, unlock_at, is_moderated_hidden, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      row.id,
      row.capsule_type,
      row.creator_name,
      row.recipient_name,
      row.greeting_message,
      row.share_token,
      row.share_status,
      row.owner_secret_hash,
      row.owner_secret_hint,
      row.customization_json,
      row.unlock_at,
      row.is_moderated_hidden,
      row.created_at,
      row.updated_at,
    )
    .run();

  c.executionCtx.waitUntil(
    writeSecurityLog(c.env.DB, {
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
  const resolution = await resolveActiveInvitation(c, shareToken);
  if (!resolution.ok) {
    return c.json({ error: resolution.error, code: resolution.code }, resolution.status);
  }

  const counts = await getContributionCounts(c.env.DB, resolution.capsule.id);
  return c.json({
    capsule: toPublicCapsuleSummary(resolution.capsule, counts),
    greeting: COMMON_NEW_YEAR_GREETING,
  });
});

publicRoutes.get("/invitations/:shareToken/collection", async (c) => {
  const shareToken = c.req.param("shareToken");
  const resolution = await resolveActiveInvitation(c, shareToken);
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

  const collection = await fetchUnlockedCollection(
    c.env.DB,
    resolution.capsule,
    nowMs,
    shareToken,
  );
  return c.json(collection);
});

publicRoutes.post("/invitations/:shareToken/memories", async (c) => {
  const shareToken = c.req.param("shareToken");
  const resolution = await resolveActiveInvitation(c, shareToken);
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
  const displayName = isAnonymous
    ? rawDisplayName || "A Friend"
    : rawDisplayName;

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
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);

  const preparedPhotos: Array<{
    id: string;
    r2Key: string;
    mimeType: "image/jpeg" | "image/png" | "image/webp";
    bytes: Uint8Array;
    caption: string;
    sortOrder: number;
  }> = [];

  for (let i = 0; i < rawFiles.length; i += 1) {
    const file = rawFiles[i];
    if (file.size <= 0 || file.size > LIMITS.MAX_PHOTO_SIZE_BYTES) {
      c.executionCtx.waitUntil(
        writeSecurityLog(c.env.DB, {
          eventType: "upload.rejected",
          actorType: "visitor",
          capsuleId: resolution.capsule.id,
          ipHash,
          detail: { reason: "size_exceeded", size: file.size },
        }),
      );
      return c.json(
        { error: "Each image must be 8 MB or smaller.", code: "FILE_TOO_LARGE" },
        400,
      );
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const detectedMime = detectImageMimeFromBytes(bytes);
    if (!detectedMime) {
      c.executionCtx.waitUntil(
        writeSecurityLog(c.env.DB, {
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
      r2Key: `capsules/${resolution.capsule.id}/memories/${photoId}.${ext}`,
      mimeType: detectedMime,
      bytes,
      caption,
      sortOrder: i,
    });
  }

  const contributorId = crypto.randomUUID();
  const entryId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const uaSummary = (c.req.header("User-Agent") ?? "").slice(0, 120);

  const uploadedKeys: string[] = [];
  try {
    for (const photo of preparedPhotos) {
      await c.env.MEDIA_BUCKET.put(photo.r2Key, photo.bytes, {
        httpMetadata: {
          contentType: photo.mimeType,
        },
        customMetadata: {
          capsuleId: resolution.capsule.id,
          memoryEntryId: entryId,
        },
      });
      uploadedKeys.push(photo.r2Key);
    }

    const statements: D1PreparedStatement[] = [
      c.env.DB.prepare(
        `INSERT INTO contributors (id, capsule_id, display_name, is_anonymous, ip_hash, user_agent_summary, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        contributorId,
        resolution.capsule.id,
        displayName || "A Friend",
        isAnonymous ? 1 : 0,
        ipHash,
        uaSummary,
        nowIso,
      ),
      c.env.DB.prepare(
        `INSERT INTO memory_entries (id, capsule_id, contributor_id, memory_date, status, created_at)
         VALUES (?, ?, ?, ?, 'visible', ?)`,
      ).bind(entryId, resolution.capsule.id, contributorId, memoryDate, nowIso),
    ];

    for (const photo of preparedPhotos) {
      statements.push(
        c.env.DB.prepare(
          `INSERT INTO memory_photos (id, memory_entry_id, capsule_id, r2_key, mime_type, file_size, caption, sort_order, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          photo.id,
          entryId,
          resolution.capsule.id,
          photo.r2Key,
          photo.mimeType,
          photo.bytes.byteLength,
          photo.caption,
          photo.sortOrder,
          nowIso,
        ),
      );
    }

    await c.env.DB.batch(statements);
  } catch (error) {
    if (uploadedKeys.length > 0) {
      await Promise.allSettled(uploadedKeys.map((k) => c.env.MEDIA_BUCKET.delete(k)));
    }
    console.error(JSON.stringify({ message: "memory upload failed", error: String(error) }));
    return c.json({ error: "Could not save memory right now.", code: "UPLOAD_FAILED" }, 500);
  }

  const counts = await getContributionCounts(c.env.DB, resolution.capsule.id);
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
  const resolution = await resolveActiveInvitation(c, shareToken);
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

  const contributorId = crypto.randomUUID();
  const boxId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const uaSummary = (c.req.header("User-Agent") ?? "").slice(0, 120);

  const duplicateBox = await c.env.DB.prepare(
    `SELECT mb.id FROM mystery_boxes mb
     INNER JOIN contributors c ON mb.contributor_id = c.id
     WHERE mb.capsule_id = ? AND c.ip_hash = ? AND lower(trim(mb.message)) = lower(trim(?)) AND mb.status = 'visible'`,
  )
    .bind(resolution.capsule.id, ipHash, message)
    .first<{ id: string }>();

  if (duplicateBox) {
    return c.json(
      { error: "This exact mystery note was already sealed inside this capsule.", code: "DUPLICATE_SUBMISSION" },
      409,
    );
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO contributors (id, capsule_id, display_name, is_anonymous, ip_hash, user_agent_summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      contributorId,
      resolution.capsule.id,
      resolvedName || "Anonymous",
      isAnonymous ? 1 : 0,
      ipHash,
      uaSummary,
      nowIso,
    ),
    c.env.DB.prepare(
      `INSERT INTO mystery_boxes (id, capsule_id, contributor_id, message, is_anonymous, envelope_style, is_opened, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 'visible', ?)`,
    ).bind(
      boxId,
      resolution.capsule.id,
      contributorId,
      message,
      isAnonymous ? 1 : 0,
      envelopeStyle,
      nowIso,
    ),
  ]);

  const counts = await getContributionCounts(c.env.DB, resolution.capsule.id);
  return c.json({ id: boxId, counts }, 201);
});

publicRoutes.post("/invitations/:shareToken/wishes", async (c) => {
  const shareToken = c.req.param("shareToken");
  const resolution = await resolveActiveInvitation(c, shareToken);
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

  const contributorId = crypto.randomUUID();
  const wishId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const pepper = getTokenPepper(c.env);
  const ipHash = await hashClientIp(c.req.raw, pepper);
  const uaSummary = (c.req.header("User-Agent") ?? "").slice(0, 120);

  const duplicateWish = await c.env.DB.prepare(
    `SELECT w.id FROM wishes w
     INNER JOIN contributors c ON w.contributor_id = c.id
     WHERE w.capsule_id = ? AND c.ip_hash = ? AND lower(trim(w.wish_text)) = lower(trim(?)) AND w.status = 'visible'`,
  )
    .bind(resolution.capsule.id, ipHash, wishText)
    .first<{ id: string }>();

  if (duplicateWish) {
    return c.json(
      { error: "You have already placed this wish into the 2027 Wish Jar.", code: "DUPLICATE_SUBMISSION" },
      409,
    );
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO contributors (id, capsule_id, display_name, is_anonymous, ip_hash, user_agent_summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      contributorId,
      resolution.capsule.id,
      resolvedName || "A Friend",
      isAnonymous ? 1 : 0,
      ipHash,
      uaSummary,
      nowIso,
    ),
    c.env.DB.prepare(
      `INSERT INTO wishes (id, capsule_id, contributor_id, wish_text, star_tone, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'visible', ?)`,
    ).bind(wishId, resolution.capsule.id, contributorId, wishText, starTone, nowIso),
  ]);

  const counts = await getContributionCounts(c.env.DB, resolution.capsule.id);
  return c.json({ id: wishId, counts }, 201);
});

publicRoutes.get("/media/:photoId", async (c) => {
  const photoId = c.req.param("photoId");
  const photoRow = await c.env.DB.prepare(
    `SELECT mp.id, mp.r2_key, mp.mime_type, mp.capsule_id, me.status as entry_status,
            cap.unlock_at, cap.share_token, cap.share_status, cap.is_moderated_hidden
     FROM memory_photos mp
     INNER JOIN memory_entries me ON mp.memory_entry_id = me.id
     INNER JOIN capsules cap ON mp.capsule_id = cap.id
     WHERE mp.id = ?`,
  )
    .bind(photoId)
    .first<{
      id: string;
      r2_key: string;
      mime_type: string;
      capsule_id: string;
      entry_status: string;
      unlock_at: string;
      share_token: string;
      share_status: string;
      is_moderated_hidden: number;
    }>();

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

  const object = await c.env.MEDIA_BUCKET.get(photoRow.r2_key);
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
