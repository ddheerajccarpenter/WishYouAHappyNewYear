import {
  DEFAULT_CUSTOMIZATION,
  CustomizationSchema,
  type CapsuleCustomization,
} from "../../shared/customization";
import type {
  ContributionCounts,
  EnvelopeStyle,
  PublicCapsuleSummary,
  StarTone,
  UnlockedCollectionResponse,
  UnlockedMemoryEntry,
  UnlockedMysteryBox,
  UnlockedPhotoItem,
  UnlockedWishEntry,
} from "../../shared/contracts";

export interface CapsuleRow {
  id: string;
  capsule_type: "self" | "gift";
  creator_name: string;
  recipient_name: string;
  greeting_message: string;
  share_token: string;
  share_status: "active" | "revoked";
  owner_secret_hash: string;
  owner_secret_hint: string;
  customization_json: string;
  unlock_at: string;
  is_moderated_hidden: number;
  created_at: string;
  updated_at: string;
}

export function isCapsuleUnlocked(unlockAtIso: string, nowMs = Date.now()): boolean {
  const parsed = Date.parse(unlockAtIso);
  if (Number.isNaN(parsed)) return false;
  return nowMs >= parsed;
}

export function parseCustomization(rawJson: string): CapsuleCustomization {
  try {
    const parsed = JSON.parse(rawJson);
    const validated = CustomizationSchema.safeParse(parsed);
    return validated.success ? validated.data : DEFAULT_CUSTOMIZATION;
  } catch {
    return DEFAULT_CUSTOMIZATION;
  }
}

export async function getContributionCounts(
  db: D1Database,
  capsuleId: string,
): Promise<ContributionCounts> {
  const [memoriesRow, photosRow, mysteryRow, wishesRow, contributorsRow] = await Promise.all([
    db
      .prepare("SELECT COUNT(*) as c FROM memory_entries WHERE capsule_id = ? AND status = 'visible'")
      .bind(capsuleId)
      .first<{ c: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) as c FROM memory_photos mp
         INNER JOIN memory_entries me ON mp.memory_entry_id = me.id
         WHERE mp.capsule_id = ? AND me.status = 'visible'`,
      )
      .bind(capsuleId)
      .first<{ c: number }>(),
    db
      .prepare("SELECT COUNT(*) as c FROM mystery_boxes WHERE capsule_id = ? AND status = 'visible'")
      .bind(capsuleId)
      .first<{ c: number }>(),
    db
      .prepare("SELECT COUNT(*) as c FROM wishes WHERE capsule_id = ? AND status = 'visible'")
      .bind(capsuleId)
      .first<{ c: number }>(),
    db
      .prepare("SELECT COUNT(*) as c FROM contributors WHERE capsule_id = ?")
      .bind(capsuleId)
      .first<{ c: number }>(),
  ]);

  return {
    memories: Number(memoriesRow?.c ?? 0),
    photos: Number(photosRow?.c ?? 0),
    mysteryBoxes: Number(mysteryRow?.c ?? 0),
    wishes: Number(wishesRow?.c ?? 0),
    contributors: Number(contributorsRow?.c ?? 0),
  };
}

export function toPublicCapsuleSummary(
  row: CapsuleRow,
  counts: ContributionCounts,
  nowMs = Date.now(),
): PublicCapsuleSummary {
  return {
    id: row.id,
    capsuleType: row.capsule_type,
    creatorName: row.creator_name,
    recipientName: row.recipient_name,
    greetingMessage: row.greeting_message,
    customization: parseCustomization(row.customization_json),
    unlockAt: row.unlock_at,
    serverTimeMs: nowMs,
    isUnlocked: isCapsuleUnlocked(row.unlock_at, nowMs),
    counts,
    createdAt: row.created_at,
  };
}

export async function fetchUnlockedCollection(
  db: D1Database,
  capsule: CapsuleRow,
  nowMs = Date.now(),
  mediaQueryToken?: string,
): Promise<UnlockedCollectionResponse> {
  const unlocked = isCapsuleUnlocked(capsule.unlock_at, nowMs);
  if (!unlocked) {
    return {
      capsuleId: capsule.id,
      isUnlocked: false,
      unlockAt: capsule.unlock_at,
      serverTimeMs: nowMs,
      memories: [],
      mysteryBoxes: [],
      wishes: [],
    };
  }

  const [entriesResult, photosResult, mysteryResult, wishesResult] = await Promise.all([
    db
      .prepare(
        `SELECT me.id, me.memory_date, me.created_at, c.display_name, c.is_anonymous
         FROM memory_entries me
         INNER JOIN contributors c ON me.contributor_id = c.id
         WHERE me.capsule_id = ? AND me.status = 'visible'
         ORDER BY me.created_at DESC`,
      )
      .bind(capsule.id)
      .all<{
        id: string;
        memory_date: string | null;
        created_at: string;
        display_name: string;
        is_anonymous: number;
      }>(),
    db
      .prepare(
        `SELECT mp.id, mp.memory_entry_id, mp.mime_type, mp.file_size, mp.caption, mp.sort_order
         FROM memory_photos mp
         INNER JOIN memory_entries me ON mp.memory_entry_id = me.id
         WHERE mp.capsule_id = ? AND me.status = 'visible'
         ORDER BY mp.sort_order ASC`,
      )
      .bind(capsule.id)
      .all<{
        id: string;
        memory_entry_id: string;
        mime_type: string;
        file_size: number;
        caption: string;
        sort_order: number;
      }>(),
    db
      .prepare(
        `SELECT mb.id, mb.message, mb.is_anonymous, mb.envelope_style, mb.is_opened, mb.opened_at, mb.created_at, c.display_name
         FROM mystery_boxes mb
         INNER JOIN contributors c ON mb.contributor_id = c.id
         WHERE mb.capsule_id = ? AND mb.status = 'visible'
         ORDER BY mb.created_at DESC`,
      )
      .bind(capsule.id)
      .all<{
        id: string;
        message: string;
        is_anonymous: number;
        envelope_style: EnvelopeStyle;
        is_opened: number;
        opened_at: string | null;
        created_at: string;
        display_name: string;
      }>(),
    db
      .prepare(
        `SELECT w.id, w.wish_text, w.star_tone, w.created_at, c.display_name, c.is_anonymous
         FROM wishes w
         INNER JOIN contributors c ON w.contributor_id = c.id
         WHERE w.capsule_id = ? AND w.status = 'visible'
         ORDER BY w.created_at DESC`,
      )
      .bind(capsule.id)
      .all<{
        id: string;
        wish_text: string;
        star_tone: StarTone;
        created_at: string;
        display_name: string;
        is_anonymous: number;
      }>(),
  ]);

  const photosByEntry = new Map<string, UnlockedPhotoItem[]>();
  const tokenSuffix = mediaQueryToken ? `?token=${encodeURIComponent(mediaQueryToken)}` : "";
  for (const photo of photosResult.results) {
    const list = photosByEntry.get(photo.memory_entry_id) ?? [];
    list.push({
      id: photo.id,
      url: `/api/media/${photo.id}${tokenSuffix}`,
      mimeType: photo.mime_type,
      fileSize: photo.file_size,
      caption: photo.caption,
      sortOrder: photo.sort_order,
    });
    photosByEntry.set(photo.memory_entry_id, list);
  }

  const memories: UnlockedMemoryEntry[] = entriesResult.results.map((entry) => ({
    id: entry.id,
    contributorName: entry.is_anonymous ? "A Friend" : entry.display_name,
    isAnonymous: Boolean(entry.is_anonymous),
    memoryDate: entry.memory_date,
    createdAt: entry.created_at,
    photos: photosByEntry.get(entry.id) ?? [],
  }));

  const mysteryBoxes: UnlockedMysteryBox[] = mysteryResult.results.map((box) => ({
    id: box.id,
    contributorName: box.is_anonymous ? "Anonymous" : box.display_name,
    isAnonymous: Boolean(box.is_anonymous),
    message: box.message,
    envelopeStyle: box.envelope_style,
    isOpened: Boolean(box.is_opened),
    openedAt: box.opened_at,
    createdAt: box.created_at,
  }));

  const wishes: UnlockedWishEntry[] = wishesResult.results.map((wish) => ({
    id: wish.id,
    contributorName: wish.is_anonymous ? "A Friend" : wish.display_name,
    isAnonymous: Boolean(wish.is_anonymous),
    wishText: wish.wish_text,
    starTone: wish.star_tone,
    createdAt: wish.created_at,
  }));

  return {
    capsuleId: capsule.id,
    isUnlocked: true,
    unlockAt: capsule.unlock_at,
    serverTimeMs: nowMs,
    memories,
    mysteryBoxes,
    wishes,
  };
}

export async function writeSecurityLog(
  db: D1Database,
  params: {
    eventType: string;
    actorType: "visitor" | "owner" | "admin" | "system";
    capsuleId?: string | null;
    ipHash?: string | null;
    detail?: Record<string, unknown>;
  },
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO security_logs (id, event_type, actor_type, capsule_id, ip_hash, detail_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      crypto.randomUUID(),
      params.eventType,
      params.actorType,
      params.capsuleId ?? null,
      params.ipHash ?? null,
      JSON.stringify(params.detail ?? {}),
      new Date().toISOString(),
    )
    .run();
}
