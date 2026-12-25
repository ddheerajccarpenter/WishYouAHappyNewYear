import type {
  ContributionCounts,
  EnvelopeStyle,
  StarTone,
  UnlockedCollectionResponse,
  UnlockedMemoryEntry,
  UnlockedMysteryBox,
  UnlockedPhotoItem,
  UnlockedWishEntry,
} from "../../shared/contracts";
import type {
  AdminContributorRow,
  AppBackend,
  CapsuleRow,
  MediaWithCapsuleRow,
  SecurityLogParams,
} from "./backend";
import { isCapsuleUnlocked } from "./db";

const MEDIA_BUCKET_NAME = "capsule-media";

function sanitizeLikePattern(raw: string): string {
  return raw.replace(/[,()*%\\]/g, " ").trim();
}

function encodeStorageKey(key: string): string {
  return key
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function parseContentRangeTotal(header: string | null): number {
  if (!header) return 0;
  const slash = header.lastIndexOf("/");
  if (slash === -1) return 0;
  const tail = header.slice(slash + 1).trim();
  if (tail === "*") return 0;
  const parsed = Number.parseInt(tail, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function createSupabaseBackend(rawUrl: string, serviceRoleKey: string): AppBackend {
  const baseUrl = rawUrl.replace(/\/+$/, "");

  const baseHeaders = (extra?: Record<string, string>): HeadersInit => ({
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    ...extra,
  });

  async function restJson<T>(
    pathAndQuery: string,
    init: RequestInit & { expectCount?: boolean } = {},
  ): Promise<{ data: T; count: number }> {
    const { expectCount, headers, ...restInit } = init;
    const res = await fetch(`${baseUrl}/rest/v1/${pathAndQuery}`, {
      ...restInit,
      headers: {
        ...baseHeaders(),
        "Content-Type": "application/json",
        ...(expectCount ? { Prefer: "count=exact" } : {}),
        ...(headers as Record<string, string> | undefined),
      },
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase REST ${res.status} on ${pathAndQuery}: ${errText}`);
    }

    const total = expectCount ? parseContentRangeTotal(res.headers.get("Content-Range")) : 0;
    const text = await res.text();
    const data = text ? (JSON.parse(text) as T) : (null as T);
    return { data, count: total };
  }

  async function restCount(pathAndQuery: string): Promise<number> {
    const sep = pathAndQuery.includes("?") ? "&" : "?";
    const res = await fetch(`${baseUrl}/rest/v1/${pathAndQuery}${sep}select=id&limit=1`, {
      method: "GET",
      headers: baseHeaders({ Prefer: "count=exact" }),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase count ${res.status} on ${pathAndQuery}: ${errText}`);
    }
    return parseContentRangeTotal(res.headers.get("Content-Range"));
  }

  async function countHead(
    tableAndFilter: string,
    col = "id",
    selectOverride?: string,
  ): Promise<number> {
    const sep = tableAndFilter.includes("?") ? "&" : "?";
    const selectParam = selectOverride ?? col;
    const res = await fetch(
      `${baseUrl}/rest/v1/${tableAndFilter}${sep}select=${selectParam}&limit=1`,
      {
        method: "GET",
        headers: baseHeaders({ Prefer: "count=exact" }),
      },
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Supabase count ${res.status} on ${tableAndFilter}: ${errText}`);
    }
    return parseContentRangeTotal(res.headers.get("Content-Range"));
  }

  async function deleteStorageKeys(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    await fetch(`${baseUrl}/storage/v1/object/${MEDIA_BUCKET_NAME}`, {
      method: "DELETE",
      headers: baseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ prefixes: keys }),
    });
  }

  async function countAdminActive(nowIso: string, staleCutoffIso: string): Promise<number> {
    return countHead(
      `admin_sessions?last_seen_at=gte.${encodeURIComponent(staleCutoffIso)}&expires_at=gt.${encodeURIComponent(nowIso)}`,
      "session_id",
    );
  }

  return {
    driver: "supabase",

    async pingHealth() {
      const startedAt = Date.now();
      let dbOk = false;
      let r2Ok = false;

      try {
        await restJson("capsules?select=id&limit=1");
        dbOk = true;
      } catch (err) {
        console.error(JSON.stringify({ message: "supabase db health failed", error: String(err) }));
      }
      const dbLatencyMs = Date.now() - startedAt;

      try {
        const res = await fetch(`${baseUrl}/storage/v1/bucket/${MEDIA_BUCKET_NAME}`, {
          method: "GET",
          headers: baseHeaders(),
        });
        r2Ok = res.ok;
      } catch (err) {
        console.error(JSON.stringify({ message: "supabase storage health failed", error: String(err) }));
      }

      return { dbOk, r2Ok, dbLatencyMs };
    },

    async getCapsuleById(id) {
      const { data } = await restJson<CapsuleRow[]>(
        `capsules?id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
      );
      return data[0] ?? null;
    },

    async getCapsuleByShareToken(shareToken) {
      const { data } = await restJson<CapsuleRow[]>(
        `capsules?share_token=eq.${encodeURIComponent(shareToken)}&select=*&limit=1`,
      );
      return data[0] ?? null;
    },

    async getCapsuleBySecretHash(hash) {
      const { data } = await restJson<CapsuleRow[]>(
        `capsules?owner_secret_hash=eq.${encodeURIComponent(hash)}&select=*&limit=1`,
      );
      return data[0] ?? null;
    },

    async getSafeInvitationMeta(shareToken) {
      const { data } = await restJson<
        Array<Pick<CapsuleRow, "recipient_name" | "share_status" | "is_moderated_hidden">>
      >(
        `capsules?share_token=eq.${encodeURIComponent(shareToken)}&select=recipient_name,share_status,is_moderated_hidden&limit=1`,
      );
      return data[0] ?? null;
    },

    async isTokenRevoked(token) {
      const { data } = await restJson<Array<{ token: string }>>(
        `revoked_tokens?token=eq.${encodeURIComponent(token)}&select=token&limit=1`,
      );
      return Boolean(data[0]);
    },

    async insertCapsule(row) {
      await restJson("capsules", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(row),
      });
    },

    async updateCapsuleOwner(id, patch) {
      await restJson(`capsules?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(patch),
      });
    },

    async rotateShareToken(capsuleId, oldToken, newToken, nowIso) {
      await restJson("revoked_tokens?on_conflict=token", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify({
          token: oldToken,
          capsule_id: capsuleId,
          revoked_at: nowIso,
        }),
      });
      await restJson(`capsules?id=eq.${encodeURIComponent(capsuleId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          share_token: newToken,
          share_status: "active",
          updated_at: nowIso,
        }),
      });
    },

    async revokeShareToken(capsuleId, shareToken, nowIso) {
      await restJson("revoked_tokens?on_conflict=token", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify({
          token: shareToken,
          capsule_id: capsuleId,
          revoked_at: nowIso,
        }),
      });
      await restJson(`capsules?id=eq.${encodeURIComponent(capsuleId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          share_status: "revoked",
          updated_at: nowIso,
        }),
      });
    },

    async restoreShareToken(capsuleId, newToken, nowIso) {
      await restJson(`capsules?id=eq.${encodeURIComponent(capsuleId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          share_token: newToken,
          share_status: "active",
          updated_at: nowIso,
        }),
      });
    },

    async getContributionCounts(capsuleId): Promise<ContributionCounts> {
      const encId = encodeURIComponent(capsuleId);
      const [memories, photos, mysteryBoxes, wishes, contributors] = await Promise.all([
        countHead(`memory_entries?capsule_id=eq.${encId}&status=eq.visible`),
        countHead(
          `memory_photos?capsule_id=eq.${encId}&memory_entries.status=eq.visible`,
          "id",
          "id,memory_entries!inner(status)",
        ),
        countHead(`mystery_boxes?capsule_id=eq.${encId}&status=eq.visible`),
        countHead(`wishes?capsule_id=eq.${encId}&status=eq.visible`),
        countHead(`contributors?capsule_id=eq.${encId}`),
      ]);

      return { memories, photos, mysteryBoxes, wishes, contributors };
    },

    async fetchUnlockedCollection(
      capsule,
      nowMs,
      mediaQueryToken,
    ): Promise<UnlockedCollectionResponse> {
      if (!isCapsuleUnlocked(capsule.unlock_at, nowMs)) {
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

      const encId = encodeURIComponent(capsule.id);
      const [entriesRes, photosRes, mysteryRes, wishesRes] = await Promise.all([
        restJson<
          Array<{
            id: string;
            memory_date: string | null;
            created_at: string;
            contributors: { display_name: string; is_anonymous: number } | null;
          }>
        >(
          `memory_entries?capsule_id=eq.${encId}&status=eq.visible&select=id,memory_date,created_at,contributors(display_name,is_anonymous)&order=created_at.desc`,
        ),
        restJson<
          Array<{
            id: string;
            memory_entry_id: string;
            mime_type: string;
            file_size: number;
            caption: string;
            sort_order: number;
          }>
        >(
          `memory_photos?capsule_id=eq.${encId}&select=id,memory_entry_id,mime_type,file_size,caption,sort_order,memory_entries!inner(status)&memory_entries.status=eq.visible&order=sort_order.asc`,
        ),
        restJson<
          Array<{
            id: string;
            message: string;
            is_anonymous: number;
            envelope_style: EnvelopeStyle;
            is_opened: number;
            opened_at: string | null;
            created_at: string;
            contributors: { display_name: string } | null;
          }>
        >(
          `mystery_boxes?capsule_id=eq.${encId}&status=eq.visible&select=id,message,is_anonymous,envelope_style,is_opened,opened_at,created_at,contributors(display_name)&order=created_at.desc`,
        ),
        restJson<
          Array<{
            id: string;
            wish_text: string;
            star_tone: StarTone;
            created_at: string;
            contributors: { display_name: string; is_anonymous: number } | null;
          }>
        >(
          `wishes?capsule_id=eq.${encId}&status=eq.visible&select=id,wish_text,star_tone,created_at,contributors(display_name,is_anonymous)&order=created_at.desc`,
        ),
      ]);

      const photosByEntry = new Map<string, UnlockedPhotoItem[]>();
      const tokenSuffix = mediaQueryToken ? `?token=${encodeURIComponent(mediaQueryToken)}` : "";
      for (const photo of photosRes.data) {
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

      const memories: UnlockedMemoryEntry[] = entriesRes.data.map((entry) => {
        const isAnon = Boolean(entry.contributors?.is_anonymous);
        return {
          id: entry.id,
          contributorName: isAnon ? "A Friend" : entry.contributors?.display_name ?? "A Friend",
          isAnonymous: isAnon,
          memoryDate: entry.memory_date,
          createdAt: entry.created_at,
          photos: photosByEntry.get(entry.id) ?? [],
        };
      });

      const mysteryBoxes: UnlockedMysteryBox[] = mysteryRes.data.map((box) => {
        const isAnon = Boolean(box.is_anonymous);
        return {
          id: box.id,
          contributorName: isAnon ? "Anonymous" : box.contributors?.display_name ?? "Anonymous",
          isAnonymous: isAnon,
          message: box.message,
          envelopeStyle: box.envelope_style,
          isOpened: Boolean(box.is_opened),
          openedAt: box.opened_at,
          createdAt: box.created_at,
        };
      });

      const wishes: UnlockedWishEntry[] = wishesRes.data.map((wish) => {
        const isAnon = Boolean(wish.contributors?.is_anonymous);
        return {
          id: wish.id,
          contributorName: isAnon ? "A Friend" : wish.contributors?.display_name ?? "A Friend",
          isAnonymous: isAnon,
          wishText: wish.wish_text,
          starTone: wish.star_tone,
          createdAt: wish.created_at,
        };
      });

      return {
        capsuleId: capsule.id,
        isUnlocked: true,
        unlockAt: capsule.unlock_at,
        serverTimeMs: nowMs,
        memories,
        mysteryBoxes,
        wishes,
      };
    },

    async findDuplicateMysteryBox(capsuleId, ipHash, message) {
      const normalized = message.trim().toLowerCase();
      const { data } = await restJson<Array<{ id: string; message: string }>>(
        `mystery_boxes?capsule_id=eq.${encodeURIComponent(capsuleId)}&status=eq.visible&select=id,message,contributors!inner(ip_hash)&contributors.ip_hash=eq.${encodeURIComponent(ipHash)}`,
      );
      return data.some((row) => row.message.trim().toLowerCase() === normalized);
    },

    async findDuplicateWish(capsuleId, ipHash, wishText) {
      const normalized = wishText.trim().toLowerCase();
      const { data } = await restJson<Array<{ id: string; wish_text: string }>>(
        `wishes?capsule_id=eq.${encodeURIComponent(capsuleId)}&status=eq.visible&select=id,wish_text,contributors!inner(ip_hash)&contributors.ip_hash=eq.${encodeURIComponent(ipHash)}`,
      );
      return data.some((row) => row.wish_text.trim().toLowerCase() === normalized);
    },

    async insertMemorySubmission({ contributor, entry, photos }) {
      const uploadedKeys: string[] = [];
      let contributorInserted = false;
      let entryInserted = false;

      try {
        for (const photo of photos) {
          const uploadRes = await fetch(
            `${baseUrl}/storage/v1/object/${MEDIA_BUCKET_NAME}/${encodeStorageKey(photo.r2_key)}`,
            {
              method: "POST",
              headers: baseHeaders({
                "Content-Type": photo.mime_type,
                "x-upsert": "true",
              }),
              body: photo.bytes as unknown as BodyInit,
            },
          );
          if (!uploadRes.ok) {
            throw new Error(`Storage upload ${uploadRes.status}: ${await uploadRes.text()}`);
          }
          uploadedKeys.push(photo.r2_key);
        }

        await restJson("contributors", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify(contributor),
        });
        contributorInserted = true;

        await restJson("memory_entries", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            id: entry.id,
            capsule_id: entry.capsule_id,
            contributor_id: entry.contributor_id,
            memory_date: entry.memory_date,
            status: "visible",
            created_at: entry.created_at,
          }),
        });
        entryInserted = true;

        await restJson("memory_photos", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify(
            photos.map((photo) => ({
              id: photo.id,
              memory_entry_id: entry.id,
              capsule_id: entry.capsule_id,
              r2_key: photo.r2_key,
              mime_type: photo.mime_type,
              file_size: photo.bytes.byteLength,
              caption: photo.caption,
              sort_order: photo.sort_order,
              created_at: entry.created_at,
            })),
          ),
        });
      } catch (err) {
        if (entryInserted) {
          await restJson(`memory_entries?id=eq.${encodeURIComponent(entry.id)}`, {
            method: "DELETE",
          }).catch(() => {});
        }
        if (contributorInserted) {
          await restJson(`contributors?id=eq.${encodeURIComponent(contributor.id)}`, {
            method: "DELETE",
          }).catch(() => {});
        }
        await deleteStorageKeys(uploadedKeys).catch(() => {});
        throw err;
      }
    },

    async insertMysterySubmission({ contributor, box }) {
      await restJson("contributors", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(contributor),
      });
      try {
        await restJson("mystery_boxes", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            ...box,
            is_opened: 0,
            status: "visible",
          }),
        });
      } catch (err) {
        await restJson(`contributors?id=eq.${encodeURIComponent(contributor.id)}`, {
          method: "DELETE",
        }).catch(() => {});
        throw err;
      }
    },

    async insertWishSubmission({ contributor, wish }) {
      await restJson("contributors", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(contributor),
      });
      try {
        await restJson("wishes", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            ...wish,
            status: "visible",
          }),
        });
      } catch (err) {
        await restJson(`contributors?id=eq.${encodeURIComponent(contributor.id)}`, {
          method: "DELETE",
        }).catch(() => {});
        throw err;
      }
    },

    async getMediaWithCapsule(photoId): Promise<MediaWithCapsuleRow | null> {
      const { data } = await restJson<
        Array<{
          id: string;
          r2_key: string;
          mime_type: string;
          capsule_id: string;
          memory_entries: { status: string } | null;
          capsules: {
            unlock_at: string;
            share_token: string;
            share_status: string;
            is_moderated_hidden: number;
          } | null;
        }>
      >(
        `memory_photos?id=eq.${encodeURIComponent(photoId)}&select=id,r2_key,mime_type,capsule_id,memory_entries!inner(status),capsules!inner(unlock_at,share_token,share_status,is_moderated_hidden)&limit=1`,
      );
      const row = data[0];
      if (!row || !row.memory_entries || !row.capsules) return null;
      return {
        id: row.id,
        r2_key: row.r2_key,
        mime_type: row.mime_type,
        capsule_id: row.capsule_id,
        entry_status: row.memory_entries.status,
        unlock_at: row.capsules.unlock_at,
        share_token: row.capsules.share_token,
        share_status: row.capsules.share_status,
        is_moderated_hidden: row.capsules.is_moderated_hidden,
      };
    },

    async getMediaStream(key) {
      const res = await fetch(
        `${baseUrl}/storage/v1/object/${MEDIA_BUCKET_NAME}/${encodeStorageKey(key)}`,
        {
          method: "GET",
          headers: baseHeaders(),
        },
      );
      if (!res.ok || !res.body) return null;
      return {
        body: res.body,
        contentType: res.headers.get("Content-Type") ?? undefined,
      };
    },

    async deleteMedia(keys) {
      await deleteStorageKeys(keys);
    },

    async markMysteryBoxOpened(boxId, capsuleId, nowIso) {
      const { data } = await restJson<Array<{ opened_at: string | null }>>(
        `mystery_boxes?id=eq.${encodeURIComponent(boxId)}&capsule_id=eq.${encodeURIComponent(capsuleId)}&select=opened_at&limit=1`,
      );
      const existing = data[0];
      if (!existing) return;
      await restJson(
        `mystery_boxes?id=eq.${encodeURIComponent(boxId)}&capsule_id=eq.${encodeURIComponent(capsuleId)}`,
        {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            is_opened: 1,
            opened_at: existing.opened_at ?? nowIso,
          }),
        },
      );
    },

    async deleteOwnerContribution(type, itemId, capsuleId) {
      if (type === "memory") {
        const { data: photos } = await restJson<Array<{ r2_key: string }>>(
          `memory_photos?memory_entry_id=eq.${encodeURIComponent(itemId)}&capsule_id=eq.${encodeURIComponent(capsuleId)}&select=r2_key`,
        );
        await restJson(
          `memory_entries?id=eq.${encodeURIComponent(itemId)}&capsule_id=eq.${encodeURIComponent(capsuleId)}`,
          { method: "DELETE" },
        );
        return photos.map((p) => p.r2_key);
      }

      if (type === "mystery") {
        await restJson(
          `mystery_boxes?id=eq.${encodeURIComponent(itemId)}&capsule_id=eq.${encodeURIComponent(capsuleId)}`,
          { method: "DELETE" },
        );
        return [];
      }

      await restJson(
        `wishes?id=eq.${encodeURIComponent(itemId)}&capsule_id=eq.${encodeURIComponent(capsuleId)}`,
        { method: "DELETE" },
      );
      return [];
    },

    async writeSecurityLog(params: SecurityLogParams) {
      await restJson("security_logs", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          id: crypto.randomUUID(),
          event_type: params.eventType,
          actor_type: params.actorType,
          capsule_id: params.capsuleId ?? null,
          ip_hash: params.ipHash ?? null,
          detail_json: JSON.stringify(params.detail ?? {}),
          created_at: new Date().toISOString(),
        }),
      });
    },

    async acquireOrRefreshAdminSlot(params) {
      const nowIso = new Date().toISOString();
      const staleCutoffIso = new Date(Date.now() - params.idleTtlMs).toISOString();

      await Promise.all([
        restJson(`admin_sessions?last_seen_at=lt.${encodeURIComponent(staleCutoffIso)}`, {
          method: "DELETE",
        }),
        restJson(`admin_sessions?expires_at=lte.${encodeURIComponent(nowIso)}`, {
          method: "DELETE",
        }),
      ]);

      const slotKey = `${params.sessionId}:${params.tabId}`;
      const { data: existing } = await restJson<Array<{ session_id: string }>>(
        `admin_sessions?session_id=eq.${encodeURIComponent(slotKey)}&select=session_id&limit=1`,
      );

      if (existing[0]) {
        await restJson(`admin_sessions?session_id=eq.${encodeURIComponent(slotKey)}`, {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({
            last_seen_at: nowIso,
            expires_at: params.expiresAtIso,
          }),
        });
        const activePages = await countAdminActive(nowIso, staleCutoffIso);
        return { allowed: true, activePages };
      }

      const activeCount = await countAdminActive(nowIso, staleCutoffIso);
      if (activeCount >= params.maxPages) {
        return { allowed: false, activePages: activeCount };
      }

      await restJson("admin_sessions", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          session_id: slotKey,
          tab_id: params.tabId,
          ip_hash: params.ipHash,
          last_seen_at: nowIso,
          expires_at: params.expiresAtIso,
          created_at: nowIso,
        }),
      });

      const activePages = await countAdminActive(nowIso, staleCutoffIso);
      return { allowed: true, activePages };
    },

    async deleteAdminSlot(sessionId, tabId) {
      const slotKey = `${sessionId}:${tabId}`;
      await restJson(`admin_sessions?session_id=eq.${encodeURIComponent(slotKey)}`, {
        method: "DELETE",
      });
    },

    async clearAllAdminSlots() {
      await restJson("admin_sessions?session_id=neq.__none__", { method: "DELETE" });
    },

    async getAdminOverview(nowIso, yesterdayIso) {
      const startedAt = Date.now();
      const [
        capsules,
        unlockedCapsules,
        revokedInvitations,
        contributors,
        memoryEntries,
        memoryPhotos,
        mysteryBoxes,
        wishes,
        flaggedMem,
        flaggedMys,
        flaggedWish,
        securityEvents24h,
        bucketRes,
      ] = await Promise.all([
        restCount("capsules"),
        restCount(`capsules?unlock_at=lte.${encodeURIComponent(nowIso)}`),
        countHead("revoked_tokens", "token"),
        restCount("contributors"),
        restCount("memory_entries"),
        restCount("memory_photos"),
        restCount("mystery_boxes"),
        restCount("wishes"),
        restCount("memory_entries?status=eq.flagged"),
        restCount("mystery_boxes?status=eq.flagged"),
        restCount("wishes?status=eq.flagged"),
        restCount(`security_logs?created_at=gte.${encodeURIComponent(yesterdayIso)}`),
        fetch(`${baseUrl}/storage/v1/bucket/${MEDIA_BUCKET_NAME}`, {
          method: "GET",
          headers: baseHeaders(),
        }).catch(() => null),
      ]);

      return {
        totals: {
          capsules,
          unlockedCapsules,
          revokedInvitations,
          contributors,
          memoryEntries,
          memoryPhotos,
          mysteryBoxes,
          wishes,
          flaggedContributions: flaggedMem + flaggedMys + flaggedWish,
          securityEvents24h,
        },
        dbOk: true,
        r2Ok: Boolean(bucketRes?.ok),
        dbLatencyMs: Date.now() - startedAt,
      };
    },

    async listCapsulesAdmin({ pageSize, offset, search, statusFilter, lockFilter, nowIso }) {
      const params: string[] = [
        "select=*",
        "order=created_at.desc",
        `limit=${pageSize}`,
        `offset=${offset}`,
      ];
      const safeSearch = sanitizeLikePattern(search);
      if (safeSearch) {
        const pattern = `*${safeSearch}*`;
        params.push(
          `or=(id.ilike.${encodeURIComponent(pattern)},creator_name.ilike.${encodeURIComponent(pattern)},recipient_name.ilike.${encodeURIComponent(pattern)})`,
        );
      }
      if (statusFilter === "active" || statusFilter === "revoked") {
        params.push(`share_status=eq.${statusFilter}`);
      } else if (statusFilter === "hidden") {
        params.push("is_moderated_hidden=eq.1");
      }
      if (lockFilter === "unlocked") {
        params.push(`unlock_at=lte.${encodeURIComponent(nowIso)}`);
      } else if (lockFilter === "locked") {
        params.push(`unlock_at=gt.${encodeURIComponent(nowIso)}`);
      }

      const { data, count } = await restJson<CapsuleRow[]>(`capsules?${params.join("&")}`, {
        expectCount: true,
      });
      return { total: count, rows: data };
    },

    async patchCapsuleAdmin(id, patch) {
      await restJson(`capsules?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(patch),
      });
    },

    async listContributorsAdmin({ pageSize, offset, search }) {
      const params: string[] = [
        "select=id,capsule_id,display_name,is_anonymous,ip_hash,created_at,capsules(recipient_name)",
        "order=created_at.desc",
        `limit=${pageSize}`,
        `offset=${offset}`,
      ];
      const safeSearch = sanitizeLikePattern(search);
      if (safeSearch) {
        const pattern = `*${safeSearch}*`;
        params.push(
          `or=(display_name.ilike.${encodeURIComponent(pattern)},capsule_id.ilike.${encodeURIComponent(pattern)})`,
        );
      }

      const { data, count } = await restJson<
        Array<{
          id: string;
          capsule_id: string;
          display_name: string;
          is_anonymous: number;
          ip_hash: string | null;
          created_at: string;
          capsules: { recipient_name: string } | null;
        }>
      >(`contributors?${params.join("&")}`, { expectCount: true });

      const items: AdminContributorRow[] = data.map((r) => ({
        id: r.id,
        capsuleId: r.capsule_id,
        recipientName: r.capsules?.recipient_name ?? "—",
        displayName: r.display_name,
        isAnonymous: Boolean(r.is_anonymous),
        ipHash: r.ip_hash,
        createdAt: r.created_at,
      }));
      return { total: count, items };
    },

    async listContributionsAdmin({ pageSize, offset, search, kind, status }) {
      const safeSearch = sanitizeLikePattern(search);
      const statusParam =
        status === "visible" || status === "flagged" || status === "removed"
          ? `status=eq.${status}`
          : null;

      if (kind === "memory") {
        const params = [
          "select=id,capsule_id,memory_date,status,created_at,contributors!inner(display_name,is_anonymous),memory_photos(id)",
          "order=created_at.desc",
          `limit=${pageSize}`,
          `offset=${offset}`,
        ];
        if (statusParam) params.push(statusParam);
        if (safeSearch) {
          const pattern = encodeURIComponent(`*${safeSearch}*`);
          params.push(`or=(capsule_id.ilike.${pattern},memory_date.ilike.${pattern})`);
        }
        const { data, count } = await restJson<
          Array<{
            id: string;
            capsule_id: string;
            memory_date: string | null;
            status: string;
            created_at: string;
            contributors: { display_name: string; is_anonymous: number };
            memory_photos: Array<{ id: string }>;
          }>
        >(`memory_entries?${params.join("&")}`, { expectCount: true });

        return {
          total: count,
          items: data.map((r) => ({
            id: r.id,
            capsule_id: r.capsule_id,
            memory_date: r.memory_date,
            status: r.status,
            created_at: r.created_at,
            display_name: r.contributors.display_name,
            is_anonymous: r.contributors.is_anonymous,
            photo_count: r.memory_photos.length,
          })),
        };
      }

      if (kind === "mystery") {
        const params = [
          "select=id,capsule_id,message,envelope_style,is_opened,is_anonymous,status,created_at,contributors!inner(display_name)",
          "order=created_at.desc",
          `limit=${pageSize}`,
          `offset=${offset}`,
        ];
        if (statusParam) params.push(statusParam);
        if (safeSearch) {
          const pattern = encodeURIComponent(`*${safeSearch}*`);
          params.push(`or=(capsule_id.ilike.${pattern},message.ilike.${pattern})`);
        }
        const { data, count } = await restJson<
          Array<{
            id: string;
            capsule_id: string;
            message: string;
            envelope_style: string;
            is_opened: number;
            is_anonymous: number;
            status: string;
            created_at: string;
            contributors: { display_name: string };
          }>
        >(`mystery_boxes?${params.join("&")}`, { expectCount: true });

        return {
          total: count,
          items: data.map((r) => ({
            id: r.id,
            capsule_id: r.capsule_id,
            message: r.message,
            envelope_style: r.envelope_style,
            is_opened: r.is_opened,
            is_anonymous: r.is_anonymous,
            status: r.status,
            created_at: r.created_at,
            display_name: r.contributors.display_name,
          })),
        };
      }

      if (kind === "wish") {
        const params = [
          "select=id,capsule_id,wish_text,star_tone,status,created_at,contributors!inner(display_name,is_anonymous)",
          "order=created_at.desc",
          `limit=${pageSize}`,
          `offset=${offset}`,
        ];
        if (statusParam) params.push(statusParam);
        if (safeSearch) {
          const pattern = encodeURIComponent(`*${safeSearch}*`);
          params.push(`or=(capsule_id.ilike.${pattern},wish_text.ilike.${pattern})`);
        }
        const { data, count } = await restJson<
          Array<{
            id: string;
            capsule_id: string;
            wish_text: string;
            star_tone: string;
            status: string;
            created_at: string;
            contributors: { display_name: string; is_anonymous: number };
          }>
        >(`wishes?${params.join("&")}`, { expectCount: true });

        return {
          total: count,
          items: data.map((r) => ({
            id: r.id,
            capsule_id: r.capsule_id,
            wish_text: r.wish_text,
            star_tone: r.star_tone,
            status: r.status,
            created_at: r.created_at,
            display_name: r.contributors.display_name,
            is_anonymous: r.contributors.is_anonymous,
          })),
        };
      }

      // Combined feed across all three tables
      const fetchWindow = offset + pageSize;
      const pattern = safeSearch ? `*${safeSearch}*` : null;

      const memParams = [
        "select=id,capsule_id,memory_date,status,created_at",
        "order=created_at.desc",
        `limit=${fetchWindow}`,
      ];
      const mysParams = [
        "select=id,capsule_id,message,status,created_at",
        "order=created_at.desc",
        `limit=${fetchWindow}`,
      ];
      const wishParams = [
        "select=id,capsule_id,wish_text,status,created_at",
        "order=created_at.desc",
        `limit=${fetchWindow}`,
      ];

      if (statusParam) {
        memParams.push(statusParam);
        mysParams.push(statusParam);
        wishParams.push(statusParam);
      }
      if (pattern) {
        const encPat = encodeURIComponent(pattern);
        memParams.push(`or=(capsule_id.ilike.${encPat},memory_date.ilike.${encPat})`);
        mysParams.push(`or=(capsule_id.ilike.${encPat},message.ilike.${encPat})`);
        wishParams.push(`or=(capsule_id.ilike.${encPat},wish_text.ilike.${encPat})`);
      }

      const [memRes, mysRes, wishRes] = await Promise.all([
        restJson<
          Array<{
            id: string;
            capsule_id: string;
            memory_date: string | null;
            status: string;
            created_at: string;
          }>
        >(`memory_entries?${memParams.join("&")}`, { expectCount: true }),
        restJson<
          Array<{
            id: string;
            capsule_id: string;
            message: string;
            status: string;
            created_at: string;
          }>
        >(`mystery_boxes?${mysParams.join("&")}`, { expectCount: true }),
        restJson<
          Array<{
            id: string;
            capsule_id: string;
            wish_text: string;
            status: string;
            created_at: string;
          }>
        >(`wishes?${wishParams.join("&")}`, { expectCount: true }),
      ]);

      const merged = [
        ...memRes.data.map((r) => ({
          id: r.id,
          capsule_id: r.capsule_id,
          kind: "memory",
          preview: r.memory_date || "Photo memory",
          status: r.status,
          created_at: r.created_at,
        })),
        ...mysRes.data.map((r) => ({
          id: r.id,
          capsule_id: r.capsule_id,
          kind: "mystery",
          preview: r.message.slice(0, 90),
          status: r.status,
          created_at: r.created_at,
        })),
        ...wishRes.data.map((r) => ({
          id: r.id,
          capsule_id: r.capsule_id,
          kind: "wish",
          preview: r.wish_text.slice(0, 90),
          status: r.status,
          created_at: r.created_at,
        })),
      ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

      return {
        total: memRes.count + mysRes.count + wishRes.count,
        items: merged.slice(offset, offset + pageSize),
      };
    },

    async updateModerationStatus(type, id, status) {
      const table =
        type === "memory"
          ? "memory_entries"
          : type === "mystery"
            ? "mystery_boxes"
            : "wishes";
      await restJson(`${table}?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ status }),
      });
    },

    async listSecurityLogsAdmin({ pageSize, offset, search, eventType }) {
      const params = [
        "select=*",
        "order=created_at.desc",
        `limit=${pageSize}`,
        `offset=${offset}`,
      ];
      if (eventType && eventType !== "all") {
        params.push(`event_type=eq.${encodeURIComponent(eventType)}`);
      }
      const safeSearch = sanitizeLikePattern(search);
      if (safeSearch) {
        const pattern = encodeURIComponent(`*${safeSearch}*`);
        params.push(
          `or=(event_type.ilike.${pattern},capsule_id.ilike.${pattern},detail_json.ilike.${pattern})`,
        );
      }
      const { data, count } = await restJson<Array<Record<string, unknown>>>(
        `security_logs?${params.join("&")}`,
        { expectCount: true },
      );
      return { total: count, items: data };
    },
  };
}
