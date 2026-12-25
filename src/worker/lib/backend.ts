import type {
  ContributionCounts,
  EnvelopeStyle,
  StarTone,
  UnlockedCollectionResponse,
} from "../../shared/contracts";
import { createD1Backend } from "./d1Backend";
import { createSupabaseBackend } from "./supabaseBackend";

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

export interface ContributorInsert {
  id: string;
  capsule_id: string;
  display_name: string;
  is_anonymous: number;
  ip_hash: string | null;
  user_agent_summary: string;
  created_at: string;
}

export interface PreparedPhotoInsert {
  id: string;
  r2_key: string;
  mime_type: "image/jpeg" | "image/png" | "image/webp";
  bytes: Uint8Array;
  caption: string;
  sort_order: number;
}

export interface MediaWithCapsuleRow {
  id: string;
  r2_key: string;
  mime_type: string;
  capsule_id: string;
  entry_status: string;
  unlock_at: string;
  share_token: string;
  share_status: string;
  is_moderated_hidden: number;
}

export interface AdminContributorRow {
  id: string;
  capsuleId: string;
  recipientName: string;
  displayName: string;
  isAnonymous: boolean;
  ipHash: string | null;
  createdAt: string;
}

export interface SecurityLogParams {
  eventType: string;
  actorType: "visitor" | "owner" | "admin" | "system";
  capsuleId?: string | null;
  ipHash?: string | null;
  detail?: Record<string, unknown>;
}

export interface AppBackend {
  readonly driver: "supabase" | "d1";

  pingHealth(): Promise<{ dbOk: boolean; r2Ok: boolean; dbLatencyMs: number }>;

  getCapsuleById(id: string): Promise<CapsuleRow | null>;
  getCapsuleByShareToken(shareToken: string): Promise<CapsuleRow | null>;
  getCapsuleBySecretHash(hash: string): Promise<CapsuleRow | null>;
  getSafeInvitationMeta(
    shareToken: string,
  ): Promise<Pick<CapsuleRow, "recipient_name" | "share_status" | "is_moderated_hidden"> | null>;
  isTokenRevoked(token: string): Promise<boolean>;

  insertCapsule(row: CapsuleRow): Promise<void>;
  updateCapsuleOwner(
    id: string,
    patch: {
      recipient_name: string;
      greeting_message: string;
      customization_json: string;
      updated_at: string;
    },
  ): Promise<void>;
  rotateShareToken(
    capsuleId: string,
    oldToken: string,
    newToken: string,
    nowIso: string,
  ): Promise<void>;
  revokeShareToken(capsuleId: string, shareToken: string, nowIso: string): Promise<void>;
  restoreShareToken(capsuleId: string, newToken: string, nowIso: string): Promise<void>;

  getContributionCounts(capsuleId: string): Promise<ContributionCounts>;
  fetchUnlockedCollection(
    capsule: CapsuleRow,
    nowMs: number,
    mediaQueryToken?: string,
  ): Promise<UnlockedCollectionResponse>;

  findDuplicateMysteryBox(capsuleId: string, ipHash: string, message: string): Promise<boolean>;
  findDuplicateWish(capsuleId: string, ipHash: string, wishText: string): Promise<boolean>;

  insertMemorySubmission(params: {
    contributor: ContributorInsert;
    entry: {
      id: string;
      capsule_id: string;
      contributor_id: string;
      memory_date: string | null;
      created_at: string;
    };
    photos: PreparedPhotoInsert[];
  }): Promise<void>;

  insertMysterySubmission(params: {
    contributor: ContributorInsert;
    box: {
      id: string;
      capsule_id: string;
      contributor_id: string;
      message: string;
      is_anonymous: number;
      envelope_style: EnvelopeStyle;
      created_at: string;
    };
  }): Promise<void>;

  insertWishSubmission(params: {
    contributor: ContributorInsert;
    wish: {
      id: string;
      capsule_id: string;
      contributor_id: string;
      wish_text: string;
      star_tone: StarTone;
      created_at: string;
    };
  }): Promise<void>;

  getMediaWithCapsule(photoId: string): Promise<MediaWithCapsuleRow | null>;
  getMediaStream(key: string): Promise<{ body: ReadableStream | ArrayBuffer; contentType?: string } | null>;
  deleteMedia(keys: string[]): Promise<void>;

  markMysteryBoxOpened(boxId: string, capsuleId: string, nowIso: string): Promise<void>;
  deleteOwnerContribution(
    type: "memory" | "mystery" | "wish",
    itemId: string,
    capsuleId: string,
  ): Promise<string[]>;

  writeSecurityLog(params: SecurityLogParams): Promise<void>;

  acquireOrRefreshAdminSlot(params: {
    sessionId: string;
    tabId: string;
    ipHash: string;
    expiresAtIso: string;
    maxPages: number;
    idleTtlMs: number;
  }): Promise<{ allowed: boolean; activePages: number }>;
  deleteAdminSlot(sessionId: string, tabId: string): Promise<void>;
  clearAllAdminSlots(): Promise<void>;

  getAdminOverview(
    nowIso: string,
    yesterdayIso: string,
  ): Promise<{
    totals: {
      capsules: number;
      unlockedCapsules: number;
      revokedInvitations: number;
      contributors: number;
      memoryEntries: number;
      memoryPhotos: number;
      mysteryBoxes: number;
      wishes: number;
      flaggedContributions: number;
      securityEvents24h: number;
    };
    dbOk: boolean;
    r2Ok: boolean;
    dbLatencyMs: number;
  }>;

  listCapsulesAdmin(params: {
    pageSize: number;
    offset: number;
    search: string;
    statusFilter: string;
    lockFilter: string;
    nowIso: string;
  }): Promise<{ total: number; rows: CapsuleRow[] }>;

  patchCapsuleAdmin(
    id: string,
    patch: {
      share_status: "active" | "revoked";
      is_moderated_hidden: number;
      unlock_at: string;
      updated_at: string;
    },
  ): Promise<void>;

  listContributorsAdmin(params: {
    pageSize: number;
    offset: number;
    search: string;
  }): Promise<{ total: number; items: AdminContributorRow[] }>;

  listContributionsAdmin(params: {
    pageSize: number;
    offset: number;
    search: string;
    kind: string;
    status: string;
  }): Promise<{ total: number; items: Array<Record<string, unknown>> }>;

  updateModerationStatus(
    type: "memory" | "mystery" | "wish",
    id: string,
    status: "visible" | "flagged" | "removed",
  ): Promise<void>;

  listSecurityLogsAdmin(params: {
    pageSize: number;
    offset: number;
    search: string;
    eventType: string;
  }): Promise<{ total: number; items: Array<Record<string, unknown>> }>;
}

type EnvWithOptionalSupabase = Cloudflare.Env & {
  SUPABASE_URL?: string;
  VITE_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  DISABLE_SUPABASE?: string;
};

export function getBackend(env: EnvWithOptionalSupabase): AppBackend {
  const supabaseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").trim();
  const serviceRoleKey = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (supabaseUrl && serviceRoleKey && env.DISABLE_SUPABASE !== "true") {
    return createSupabaseBackend(supabaseUrl, serviceRoleKey);
  }

  return createD1Backend(env.DB, env.MEDIA_BUCKET);
}
