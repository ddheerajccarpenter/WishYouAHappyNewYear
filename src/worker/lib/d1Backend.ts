import type { ContributionCounts } from "../../shared/contracts";
import type {
  AppBackend,
  CapsuleRow,
  MediaWithCapsuleRow,
  SecurityLogParams,
} from "./backend";
import { fetchUnlockedCollection } from "./db";

export function createD1Backend(db: D1Database, bucket: R2Bucket): AppBackend {
  async function countActiveAdminPages(nowMs: number, idleTtlMs: number): Promise<number> {
    const staleCutoff = new Date(nowMs - idleTtlMs).toISOString();
    const nowIso = new Date(nowMs).toISOString();
    const row = await db
      .prepare("SELECT COUNT(*) as c FROM admin_sessions WHERE last_seen_at >= ? AND expires_at > ?")
      .bind(staleCutoff, nowIso)
      .first<{ c: number }>();
    return Number(row?.c ?? 0);
  }

  return {
    driver: "d1",

    async pingHealth() {
      const startedAt = Date.now();
      let dbOk = false;
      let r2Ok = false;
      try {
        await db.prepare("SELECT 1 as ok").first();
        dbOk = true;
      } catch (err) {
        console.error(JSON.stringify({ message: "healthcheck db failed", error: String(err) }));
      }
      const dbLatencyMs = Date.now() - startedAt;

      try {
        await bucket.list({ limit: 1 });
        r2Ok = true;
      } catch (err) {
        console.error(JSON.stringify({ message: "healthcheck r2 failed", error: String(err) }));
      }

      return { dbOk, r2Ok, dbLatencyMs };
    },

    async getCapsuleById(id) {
      return db.prepare("SELECT * FROM capsules WHERE id = ?").bind(id).first<CapsuleRow>();
    },

    async getCapsuleByShareToken(shareToken) {
      return db
        .prepare("SELECT * FROM capsules WHERE share_token = ?")
        .bind(shareToken)
        .first<CapsuleRow>();
    },

    async getCapsuleBySecretHash(hash) {
      return db
        .prepare("SELECT * FROM capsules WHERE owner_secret_hash = ?")
        .bind(hash)
        .first<CapsuleRow>();
    },

    async getSafeInvitationMeta(shareToken) {
      return db
        .prepare(
          "SELECT recipient_name, share_status, is_moderated_hidden FROM capsules WHERE share_token = ?",
        )
        .bind(shareToken)
        .first<Pick<CapsuleRow, "recipient_name" | "share_status" | "is_moderated_hidden">>();
    },

    async isTokenRevoked(token) {
      const row = await db
        .prepare("SELECT token FROM revoked_tokens WHERE token = ?")
        .bind(token)
        .first<{ token: string }>();
      return Boolean(row);
    },

    async insertCapsule(row) {
      await db
        .prepare(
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
    },

    async updateCapsuleOwner(id, patch) {
      await db
        .prepare(
          `UPDATE capsules
           SET recipient_name = ?, greeting_message = ?, customization_json = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(
          patch.recipient_name,
          patch.greeting_message,
          patch.customization_json,
          patch.updated_at,
          id,
        )
        .run();
    },

    async rotateShareToken(capsuleId, oldToken, newToken, nowIso) {
      await db.batch([
        db
          .prepare("INSERT OR IGNORE INTO revoked_tokens (token, capsule_id, revoked_at) VALUES (?, ?, ?)")
          .bind(oldToken, capsuleId, nowIso),
        db
          .prepare("UPDATE capsules SET share_token = ?, share_status = 'active', updated_at = ? WHERE id = ?")
          .bind(newToken, nowIso, capsuleId),
      ]);
    },

    async revokeShareToken(capsuleId, shareToken, nowIso) {
      await db.batch([
        db
          .prepare("INSERT OR IGNORE INTO revoked_tokens (token, capsule_id, revoked_at) VALUES (?, ?, ?)")
          .bind(shareToken, capsuleId, nowIso),
        db
          .prepare("UPDATE capsules SET share_status = 'revoked', updated_at = ? WHERE id = ?")
          .bind(nowIso, capsuleId),
      ]);
    },

    async restoreShareToken(capsuleId, newToken, nowIso) {
      await db
        .prepare("UPDATE capsules SET share_token = ?, share_status = 'active', updated_at = ? WHERE id = ?")
        .bind(newToken, nowIso, capsuleId)
        .run();
    },

    async getContributionCounts(capsuleId): Promise<ContributionCounts> {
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
    },

    async fetchUnlockedCollection(capsule, nowMs, mediaQueryToken) {
      return fetchUnlockedCollection(db, capsule, nowMs, mediaQueryToken);
    },

    async findDuplicateMysteryBox(capsuleId, ipHash, message) {
      const duplicate = await db
        .prepare(
          `SELECT mb.id FROM mystery_boxes mb
           INNER JOIN contributors c ON mb.contributor_id = c.id
           WHERE mb.capsule_id = ? AND c.ip_hash = ? AND lower(trim(mb.message)) = lower(trim(?)) AND mb.status = 'visible'`,
        )
        .bind(capsuleId, ipHash, message)
        .first<{ id: string }>();
      return Boolean(duplicate);
    },

    async findDuplicateWish(capsuleId, ipHash, wishText) {
      const duplicate = await db
        .prepare(
          `SELECT w.id FROM wishes w
           INNER JOIN contributors c ON w.contributor_id = c.id
           WHERE w.capsule_id = ? AND c.ip_hash = ? AND lower(trim(w.wish_text)) = lower(trim(?)) AND w.status = 'visible'`,
        )
        .bind(capsuleId, ipHash, wishText)
        .first<{ id: string }>();
      return Boolean(duplicate);
    },

    async insertMemorySubmission({ contributor, entry, photos }) {
      const uploadedKeys: string[] = [];
      try {
        for (const photo of photos) {
          await bucket.put(photo.r2_key, photo.bytes, {
            httpMetadata: { contentType: photo.mime_type },
            customMetadata: {
              capsuleId: entry.capsule_id,
              memoryEntryId: entry.id,
            },
          });
          uploadedKeys.push(photo.r2_key);
        }

        const statements: D1PreparedStatement[] = [
          db
            .prepare(
              `INSERT INTO contributors (id, capsule_id, display_name, is_anonymous, ip_hash, user_agent_summary, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              contributor.id,
              contributor.capsule_id,
              contributor.display_name,
              contributor.is_anonymous,
              contributor.ip_hash,
              contributor.user_agent_summary,
              contributor.created_at,
            ),
          db
            .prepare(
              `INSERT INTO memory_entries (id, capsule_id, contributor_id, memory_date, status, created_at)
               VALUES (?, ?, ?, ?, 'visible', ?)`,
            )
            .bind(
              entry.id,
              entry.capsule_id,
              entry.contributor_id,
              entry.memory_date,
              entry.created_at,
            ),
        ];

        for (const photo of photos) {
          statements.push(
            db
              .prepare(
                `INSERT INTO memory_photos (id, memory_entry_id, capsule_id, r2_key, mime_type, file_size, caption, sort_order, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              )
              .bind(
                photo.id,
                entry.id,
                entry.capsule_id,
                photo.r2_key,
                photo.mime_type,
                photo.bytes.byteLength,
                photo.caption,
                photo.sort_order,
                entry.created_at,
              ),
          );
        }

        await db.batch(statements);
      } catch (err) {
        if (uploadedKeys.length > 0) {
          await Promise.allSettled(uploadedKeys.map((k) => bucket.delete(k)));
        }
        throw err;
      }
    },

    async insertMysterySubmission({ contributor, box }) {
      await db.batch([
        db
          .prepare(
            `INSERT INTO contributors (id, capsule_id, display_name, is_anonymous, ip_hash, user_agent_summary, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            contributor.id,
            contributor.capsule_id,
            contributor.display_name,
            contributor.is_anonymous,
            contributor.ip_hash,
            contributor.user_agent_summary,
            contributor.created_at,
          ),
        db
          .prepare(
            `INSERT INTO mystery_boxes (id, capsule_id, contributor_id, message, is_anonymous, envelope_style, is_opened, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 0, 'visible', ?)`,
          )
          .bind(
            box.id,
            box.capsule_id,
            box.contributor_id,
            box.message,
            box.is_anonymous,
            box.envelope_style,
            box.created_at,
          ),
      ]);
    },

    async insertWishSubmission({ contributor, wish }) {
      await db.batch([
        db
          .prepare(
            `INSERT INTO contributors (id, capsule_id, display_name, is_anonymous, ip_hash, user_agent_summary, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            contributor.id,
            contributor.capsule_id,
            contributor.display_name,
            contributor.is_anonymous,
            contributor.ip_hash,
            contributor.user_agent_summary,
            contributor.created_at,
          ),
        db
          .prepare(
            `INSERT INTO wishes (id, capsule_id, contributor_id, wish_text, star_tone, status, created_at)
             VALUES (?, ?, ?, ?, ?, 'visible', ?)`,
          )
          .bind(
            wish.id,
            wish.capsule_id,
            wish.contributor_id,
            wish.wish_text,
            wish.star_tone,
            wish.created_at,
          ),
      ]);
    },

    async getMediaWithCapsule(photoId) {
      return db
        .prepare(
          `SELECT mp.id, mp.r2_key, mp.mime_type, mp.capsule_id, me.status as entry_status,
                  cap.unlock_at, cap.share_token, cap.share_status, cap.is_moderated_hidden
           FROM memory_photos mp
           INNER JOIN memory_entries me ON mp.memory_entry_id = me.id
           INNER JOIN capsules cap ON mp.capsule_id = cap.id
           WHERE mp.id = ?`,
        )
        .bind(photoId)
        .first<MediaWithCapsuleRow>();
    },

    async getMediaStream(key) {
      const obj = await bucket.get(key);
      if (!obj || !obj.body) return null;
      return {
        body: obj.body,
        contentType: obj.httpMetadata?.contentType,
      };
    },

    async deleteMedia(keys) {
      if (keys.length === 0) return;
      await Promise.allSettled(keys.map((k) => bucket.delete(k)));
    },

    async markMysteryBoxOpened(boxId, capsuleId, nowIso) {
      await db
        .prepare(
          "UPDATE mystery_boxes SET is_opened = 1, opened_at = COALESCE(opened_at, ?) WHERE id = ? AND capsule_id = ?",
        )
        .bind(nowIso, boxId, capsuleId)
        .run();
    },

    async deleteOwnerContribution(type, itemId, capsuleId) {
      if (type === "memory") {
        const photos = await db
          .prepare("SELECT r2_key FROM memory_photos WHERE memory_entry_id = ? AND capsule_id = ?")
          .bind(itemId, capsuleId)
          .all<{ r2_key: string }>();

        await db
          .prepare("DELETE FROM memory_entries WHERE id = ? AND capsule_id = ?")
          .bind(itemId, capsuleId)
          .run();

        return photos.results.map((p) => p.r2_key);
      }

      if (type === "mystery") {
        await db
          .prepare("DELETE FROM mystery_boxes WHERE id = ? AND capsule_id = ?")
          .bind(itemId, capsuleId)
          .run();
        return [];
      }

      await db
        .prepare("DELETE FROM wishes WHERE id = ? AND capsule_id = ?")
        .bind(itemId, capsuleId)
        .run();
      return [];
    },

    async writeSecurityLog(params: SecurityLogParams) {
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
    },

    async acquireOrRefreshAdminSlot(params) {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const staleCutoff = new Date(nowMs - params.idleTtlMs).toISOString();

      await db
        .prepare("DELETE FROM admin_sessions WHERE last_seen_at < ? OR expires_at <= ?")
        .bind(staleCutoff, nowIso)
        .run();

      const key = `${params.sessionId}:${params.tabId}`;
      const existing = await db
        .prepare("SELECT session_id FROM admin_sessions WHERE session_id = ?")
        .bind(key)
        .first<{ session_id: string }>();

      if (existing) {
        await db
          .prepare("UPDATE admin_sessions SET last_seen_at = ?, expires_at = ? WHERE session_id = ?")
          .bind(nowIso, params.expiresAtIso, key)
          .run();
        const activePages = await countActiveAdminPages(nowMs, params.idleTtlMs);
        return { allowed: true, activePages };
      }

      const activeCount = await countActiveAdminPages(nowMs, params.idleTtlMs);
      if (activeCount >= params.maxPages) {
        return { allowed: false, activePages: activeCount };
      }

      await db
        .prepare(
          `INSERT INTO admin_sessions (session_id, tab_id, ip_hash, last_seen_at, expires_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(key, params.tabId, params.ipHash, nowIso, params.expiresAtIso, nowIso)
        .run();

      const activePages = await countActiveAdminPages(nowMs, params.idleTtlMs);
      return { allowed: true, activePages };
    },

    async deleteAdminSlot(sessionId, tabId) {
      await db
        .prepare("DELETE FROM admin_sessions WHERE session_id = ?")
        .bind(`${sessionId}:${tabId}`)
        .run();
    },

    async clearAllAdminSlots() {
      await db.prepare("DELETE FROM admin_sessions").run();
    },

    async getAdminOverview(nowIso, yesterdayIso) {
      const startedAt = Date.now();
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
        db.prepare("SELECT COUNT(*) as c FROM capsules").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM capsules WHERE unlock_at <= ?").bind(nowIso).first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM revoked_tokens").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM contributors").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM memory_entries").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM memory_photos").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM mystery_boxes").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM wishes").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM memory_entries WHERE status = 'flagged'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM mystery_boxes WHERE status = 'flagged'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM wishes WHERE status = 'flagged'").first<{ c: number }>(),
        db.prepare("SELECT COUNT(*) as c FROM security_logs WHERE created_at >= ?").bind(yesterdayIso).first<{ c: number }>(),
      ]);

      let r2Ok = false;
      try {
        await bucket.list({ limit: 1 });
        r2Ok = true;
      } catch {
        r2Ok = false;
      }

      return {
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
        dbOk: true,
        r2Ok,
        dbLatencyMs: Date.now() - startedAt,
      };
    },

    async listCapsulesAdmin({ pageSize, offset, search, statusFilter, lockFilter, nowIso }) {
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
      const totalRow = await db
        .prepare(`SELECT COUNT(*) as c FROM capsules ${whereSql}`)
        .bind(...params)
        .first<{ c: number }>();

      const rows = await db
        .prepare(`SELECT * FROM capsules ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .bind(...params, pageSize, offset)
        .all<CapsuleRow>();

      return { total: Number(totalRow?.c ?? 0), rows: rows.results };
    },

    async patchCapsuleAdmin(id, patch) {
      await db
        .prepare(
          `UPDATE capsules
           SET share_status = ?, is_moderated_hidden = ?, unlock_at = ?, updated_at = ?
           WHERE id = ?`,
        )
        .bind(patch.share_status, patch.is_moderated_hidden, patch.unlock_at, patch.updated_at, id)
        .run();
    },

    async listContributorsAdmin({ pageSize, offset, search }) {
      const whereSql = search ? "WHERE c.display_name LIKE ? OR c.capsule_id LIKE ?" : "";
      const params = search ? [`%${search}%`, `%${search}%`] : [];

      const totalRow = await db
        .prepare(`SELECT COUNT(*) as c FROM contributors c ${whereSql}`)
        .bind(...params)
        .first<{ c: number }>();

      const rows = await db
        .prepare(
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

      return {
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
      };
    },

    async listContributionsAdmin({ pageSize, offset, search, kind, status }) {
      const statusClause =
        status !== "all"
          ? `AND status = '${status === "flagged" ? "flagged" : status === "removed" ? "removed" : "visible"}'`
          : "";
      const like = search ? `%${search}%` : null;

      if (kind === "memory") {
        const where = `WHERE 1=1 ${statusClause} ${like ? "AND (c.display_name LIKE ? OR me.capsule_id LIKE ?)" : ""}`;
        const args = like ? [like, like] : [];
        const total = await db
          .prepare(
            `SELECT COUNT(*) as c FROM memory_entries me INNER JOIN contributors c ON me.contributor_id = c.id ${where}`,
          )
          .bind(...args)
          .first<{ c: number }>();

        const rows = await db
          .prepare(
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

        return { total: Number(total?.c ?? 0), items: rows.results };
      }

      if (kind === "mystery") {
        const where = `WHERE 1=1 ${statusClause} ${like ? "AND (c.display_name LIKE ? OR mb.message LIKE ?)" : ""}`;
        const args = like ? [like, like] : [];
        const total = await db
          .prepare(
            `SELECT COUNT(*) as c FROM mystery_boxes mb INNER JOIN contributors c ON mb.contributor_id = c.id ${where}`,
          )
          .bind(...args)
          .first<{ c: number }>();

        const rows = await db
          .prepare(
            `SELECT mb.id, mb.capsule_id, mb.message, mb.envelope_style, mb.is_opened, mb.status, mb.created_at,
                    c.display_name, mb.is_anonymous
             FROM mystery_boxes mb
             INNER JOIN contributors c ON mb.contributor_id = c.id
             ${where}
             ORDER BY mb.created_at DESC LIMIT ? OFFSET ?`,
          )
          .bind(...args, pageSize, offset)
          .all();

        return { total: Number(total?.c ?? 0), items: rows.results };
      }

      if (kind === "wish") {
        const where = `WHERE 1=1 ${statusClause} ${like ? "AND (c.display_name LIKE ? OR w.wish_text LIKE ?)" : ""}`;
        const args = like ? [like, like] : [];
        const total = await db
          .prepare(
            `SELECT COUNT(*) as c FROM wishes w INNER JOIN contributors c ON w.contributor_id = c.id ${where}`,
          )
          .bind(...args)
          .first<{ c: number }>();

        const rows = await db
          .prepare(
            `SELECT w.id, w.capsule_id, w.wish_text, w.star_tone, w.status, w.created_at,
                    c.display_name, c.is_anonymous
             FROM wishes w
             INNER JOIN contributors c ON w.contributor_id = c.id
             ${where}
             ORDER BY w.created_at DESC LIMIT ? OFFSET ?`,
          )
          .bind(...args, pageSize, offset)
          .all();

        return { total: Number(total?.c ?? 0), items: rows.results };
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

      const total = await db
        .prepare(`SELECT COUNT(*) as c FROM (${unionSql}) ${whereClause}`)
        .bind(...params)
        .first<{ c: number }>();

      const rows = await db
        .prepare(`SELECT * FROM (${unionSql}) ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .bind(...params, pageSize, offset)
        .all();

      return { total: Number(total?.c ?? 0), items: rows.results };
    },

    async updateModerationStatus(type, id, status) {
      const table =
        type === "memory"
          ? "memory_entries"
          : type === "mystery"
            ? "mystery_boxes"
            : "wishes";
      await db.prepare(`UPDATE ${table} SET status = ? WHERE id = ?`).bind(status, id).run();
    },

    async listSecurityLogsAdmin({ pageSize, offset, search, eventType }) {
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

      const total = await db
        .prepare(`SELECT COUNT(*) as c FROM security_logs ${whereSql}`)
        .bind(...params)
        .first<{ c: number }>();

      const rows = await db
        .prepare(`SELECT * FROM security_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .bind(...params, pageSize, offset)
        .all();

      return { total: Number(total?.c ?? 0), items: rows.results };
    },
  };
}
