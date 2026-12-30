import { z } from "zod";
import { CustomizationSchema, type CapsuleCustomization } from "./customization";
import { LIMITS } from "./constants";

export const CapsuleTypeSchema = z.enum(["self", "gift"]);
export type CapsuleType = z.infer<typeof CapsuleTypeSchema>;

export const EnvelopeStyleSchema = z.enum(["gold-seal", "ivory-wax", "obsidian-folio"]);
export type EnvelopeStyle = z.infer<typeof EnvelopeStyleSchema>;

export const StarToneSchema = z.enum(["champagne-gold", "warm-ivory", "pale-silver"]);
export type StarTone = z.infer<typeof StarToneSchema>;

export const CreateCapsuleRequestSchema = z
  .object({
    capsuleType: CapsuleTypeSchema,
    creatorName: z.string().trim().min(1).max(LIMITS.MAX_NAME_CHARS),
    recipientName: z.string().trim().max(LIMITS.MAX_NAME_CHARS).optional(),
    greetingMessage: z.string().trim().min(4).max(LIMITS.MAX_GREETING_CHARS),
    customization: CustomizationSchema,
  })
  .superRefine((data, ctx) => {
    if (
      data.capsuleType === "gift" &&
      (!data.recipientName || data.recipientName.trim().length < 1)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipientName"],
        message: "Recipient name is required for gift capsules.",
      });
    }
  });

export const MemoryDateSchema = z
  .string()
  .trim()
  .max(32)
  .refine(
    (val) => /^\d{4}-\d{2}-\d{2}(?:T[\d:.+-Z]+)?$/.test(val) && !Number.isNaN(Date.parse(val)),
    "Expected a valid YYYY-MM-DD or ISO date string.",
  );

export type CreateCapsuleRequest = z.infer<typeof CreateCapsuleRequestSchema>;

export const UpdateOwnerCapsuleSchema = z.object({
  recipientName: z.string().trim().min(1).max(LIMITS.MAX_NAME_CHARS).optional(),
  greetingMessage: z.string().trim().min(4).max(LIMITS.MAX_GREETING_CHARS).optional(),
  customization: CustomizationSchema.optional(),
});

export type UpdateOwnerCapsuleRequest = z.infer<typeof UpdateOwnerCapsuleSchema>;

export const MysteryBoxInputSchema = z.object({
  displayName: z.string().trim().max(LIMITS.MAX_NAME_CHARS).optional(),
  isAnonymous: z.boolean().default(false),
  message: z.string().trim().min(1).max(LIMITS.MAX_MYSTERY_CHARS),
  envelopeStyle: EnvelopeStyleSchema.default("gold-seal"),
});

export type MysteryBoxInput = z.infer<typeof MysteryBoxInputSchema>;

export const WishInputSchema = z.object({
  displayName: z.string().trim().max(LIMITS.MAX_NAME_CHARS).optional(),
  isAnonymous: z.boolean().default(false),
  wishText: z.string().trim().min(1).max(LIMITS.MAX_WISH_CHARS),
  starTone: StarToneSchema.default("champagne-gold"),
});

export type WishInput = z.infer<typeof WishInputSchema>;

export const OwnerRecoverSchema = z.object({
  recoveryCode: z.string().trim().min(6).max(64),
  capsuleId: z.string().trim().uuid().optional(),
});

export interface ContributionCounts {
  memories: number;
  photos: number;
  mysteryBoxes: number;
  wishes: number;
  contributors: number;
}

export interface PublicCapsuleSummary {
  id: string;
  capsuleType: CapsuleType;
  creatorName: string;
  recipientName: string;
  greetingMessage: string;
  customization: CapsuleCustomization;
  unlockAt: string;
  serverTimeMs: number;
  isUnlocked: boolean;
  counts: ContributionCounts;
  createdAt: string;
}

export interface CreateCapsuleResponse {
  capsule: PublicCapsuleSummary;
  shareToken: string;
  ownerRecoveryCode: string;
  ownerSecretHint: string;
}

export interface UnlockedPhotoItem {
  id: string;
  url: string;
  mimeType: string;
  fileSize: number;
  caption: string;
  sortOrder: number;
}

export interface UnlockedMemoryEntry {
  id: string;
  contributorName: string;
  isAnonymous: boolean;
  memoryDate: string | null;
  createdAt: string;
  photos: UnlockedPhotoItem[];
}

export interface UnlockedMysteryBox {
  id: string;
  contributorName: string;
  isAnonymous: boolean;
  message: string;
  envelopeStyle: EnvelopeStyle;
  isOpened: boolean;
  openedAt: string | null;
  createdAt: string;
}

export interface UnlockedWishEntry {
  id: string;
  contributorName: string;
  isAnonymous: boolean;
  wishText: string;
  starTone: StarTone;
  createdAt: string;
}

export interface UnlockedCollectionResponse {
  capsuleId: string;
  isUnlocked: boolean;
  unlockAt: string;
  serverTimeMs: number;
  memories: UnlockedMemoryEntry[];
  mysteryBoxes: UnlockedMysteryBox[];
  wishes: UnlockedWishEntry[];
}

export interface OwnerCapsuleResponse {
  capsule: PublicCapsuleSummary;
  shareToken: string;
  shareStatus: "active" | "revoked";
  ownerSecretHint: string;
  collection: UnlockedCollectionResponse | null;
}

export interface AdminOverviewResponse {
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
  health: {
    dbOk: boolean;
    dbLatencyMs: number;
    r2Ok: boolean;
    serverTimeMs: number;
    releaseAt: string;
  };
}
