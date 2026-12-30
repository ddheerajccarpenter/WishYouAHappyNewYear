import { RELEASE_AT_ISO } from "../../shared/constants";
import type {
  AdminOverviewResponse,
  OwnerCapsuleResponse,
  PublicCapsuleSummary,
  UnlockedCollectionResponse,
} from "../../shared/contracts";
import { DEFAULT_CUSTOMIZATION } from "../../shared/customization";
import { getPreviewChamberContent, type ChamberStageContent } from "../lib/chamberContent";
import type { RecentCapsuleEntry } from "../lib/recentCapsules";

export type BreakUiDatasetMode = "demo" | "worst" | "empty" | "one" | "huge";

export const BREAK_UI_MODES: Array<{ id: BreakUiDatasetMode; label: string }> = [
  { id: "demo", label: "Demo" },
  { id: "worst", label: "Worst case" },
  { id: "empty", label: "Empty" },
  { id: "one", label: "One" },
  { id: "huge", label: "1,000 rows" },
];

export function parseBreakUiMode(raw: string | null): BreakUiDatasetMode {
  if (raw === "worst" || raw === "empty" || raw === "one" || raw === "huge") {
    return raw;
  }
  return "demo";
}

function makeSvgDataUri(width: number, height: number, label: string, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${bg}"/><line x1="0" y1="0" x2="${width}" y2="${height}" stroke="#d95d39" stroke-width="6"/><text x="50%" y="50%" fill="#f1efea" font-family="sans-serif" font-size="${Math.max(18, Math.min(width, height) * 0.14)}" text-anchor="middle" dominant-baseline="middle">${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const PANORAMA_4000X200 = makeSvgDataUri(4000, 200, "4000 x 200 Panorama", "#18202c");
const PORTRAIT_200X4000 = makeSvgDataUri(200, 4000, "200 x 4000 Tall", "#251c24");
const BROKEN_IMAGE_URL = "https://invalid.example.test/missing-capsule-print-404.jpg";

export interface AdminCapsuleRowFixture {
  id: string;
  capsuleType: "self" | "gift";
  creatorName: string;
  recipientName: string;
  greetingMessage: string;
  shareToken: string;
  shareStatus: "active" | "revoked";
  ownerSecretHint: string;
  isModeratedHidden: boolean;
  unlockAt: string;
  isUnlocked: boolean;
  counts: PublicCapsuleSummary["counts"];
  createdAt: string;
  updatedAt: string;
}

export interface AdminContributorRowFixture {
  id: string;
  capsuleId: string;
  recipientName: string;
  displayName: string;
  isAnonymous: boolean;
  ipHash: string | null;
  createdAt: string;
}

export interface AdminContributionRowFixture {
  id: string;
  kind: "memory" | "mystery" | "wish";
  capsule_id: string;
  status: "visible" | "flagged" | "removed";
  preview: string;
  display_name: string;
}

export interface AdminSecurityLogFixture {
  id: string;
  event_type: string;
  actor_type: string;
  capsule_id: string | null;
  ip_hash: string | null;
  detail_json: string;
  created_at: string;
}

export interface BreakUiDataset {
  mode: BreakUiDatasetMode;
  recipientName: string;
  creatorName: string;
  greetingMessage: string;
  contributorCount: number;
  unlockAt: string;
  errorTitle: string;
  errorMessage: string;
  stageContent: ChamberStageContent;
  collection: UnlockedCollectionResponse;
  recentCapsules: RecentCapsuleEntry[];
  ownerCapsule: OwnerCapsuleResponse;
  admin: {
    overview: AdminOverviewResponse;
    capsules: AdminCapsuleRowFixture[];
    contributors: AdminContributorRowFixture[];
    contributions: AdminContributionRowFixture[];
    securityLogs: AdminSecurityLogFixture[];
  };
}

export function getBreakUiDataset(mode: BreakUiDatasetMode): BreakUiDataset {
  const nowIso = "2027-01-01T00:05:00.000Z";
  const serverTimeMs = Date.parse(nowIso);

  if (mode === "empty") {
    const emptyCounts = {
      memories: 0,
      photos: 0,
      mysteryBoxes: 0,
      wishes: 0,
      contributors: 0,
    };
    const collection: UnlockedCollectionResponse = {
      capsuleId: "00000000-0000-4000-8000-000000000000",
      isUnlocked: true,
      unlockAt: RELEASE_AT_ISO,
      serverTimeMs,
      memories: [],
      mysteryBoxes: [],
      wishes: [],
    };
    return {
      mode,
      recipientName: "Meera",
      creatorName: "Aarav",
      greetingMessage: "Quiet capsule awaiting first contributions.",
      contributorCount: 0,
      unlockAt: RELEASE_AT_ISO,
      errorTitle: "Invitation not found",
      errorMessage: "We could not find a Time Capsule matching this invitation link.",
      stageContent: {
        photos: [],
        notes: [],
        wishes: [],
        emptyLabels: {
          photos: "No photos were sealed in Chamber 01 before midnight.",
          notes: "No notes were sealed in Chamber 02 before midnight.",
          wishes: "No wishes were inscribed in Chamber 03 before midnight.",
        },
      },
      collection,
      recentCapsules: [],
      ownerCapsule: {
        capsule: {
          id: collection.capsuleId,
          capsuleType: "gift",
          creatorName: "Aarav",
          recipientName: "Meera",
          greetingMessage: "Quiet capsule awaiting first contributions.",
          customization: DEFAULT_CUSTOMIZATION,
          unlockAt: RELEASE_AT_ISO,
          serverTimeMs,
          isUnlocked: false,
          counts: emptyCounts,
          createdAt: nowIso,
        },
        shareToken: "emptyShareToken01",
        shareStatus: "active",
        ownerSecretHint: "0000",
        collection: null,
      },
      admin: {
        overview: {
          totals: {
            capsules: 0,
            unlockedCapsules: 0,
            revokedInvitations: 0,
            contributors: 0,
            memoryEntries: 0,
            memoryPhotos: 0,
            mysteryBoxes: 0,
            wishes: 0,
            flaggedContributions: 0,
            securityEvents24h: 0,
          },
          health: {
            dbOk: true,
            dbLatencyMs: 0,
            r2Ok: true,
            serverTimeMs,
            releaseAt: RELEASE_AT_ISO,
          },
        },
        capsules: [],
        contributors: [],
        contributions: [],
        securityLogs: [],
      },
    };
  }

  if (mode === "one") {
    const preview = getPreviewChamberContent();
    const singlePhoto = preview.photos[0];
    const singleNote = preview.notes[0];
    const singleWish = preview.wishes[0];
    const oneCounts = {
      memories: 1,
      photos: 1,
      mysteryBoxes: 1,
      wishes: 1,
      contributors: 1,
    };
    const collection: UnlockedCollectionResponse = {
      capsuleId: "11111111-1111-4111-8111-111111111111",
      isUnlocked: true,
      unlockAt: RELEASE_AT_ISO,
      serverTimeMs,
      memories: [
        {
          id: "one-mem-1",
          contributorName: singlePhoto.contributorName,
          isAnonymous: false,
          memoryDate: "2026-10-12",
          createdAt: "2026-10-12T18:00:00.000Z",
          photos: [
            {
              id: "one-photo-1",
              url: singlePhoto.url,
              mimeType: "image/jpeg",
              fileSize: 204800,
              caption: singlePhoto.caption,
              sortOrder: 0,
            },
          ],
        },
      ],
      mysteryBoxes: [
        {
          id: "one-note-1",
          contributorName: singleNote.contributorName,
          isAnonymous: false,
          message: singleNote.message,
          envelopeStyle: "ivory-wax",
          isOpened: false,
          openedAt: null,
          createdAt: "2026-12-31T18:00:00.000Z",
        },
      ],
      wishes: [
        {
          id: "one-wish-1",
          contributorName: singleWish.contributorName,
          isAnonymous: false,
          wishText: singleWish.wishText,
          starTone: "champagne-gold",
          createdAt: "2026-12-31T18:10:00.000Z",
        },
      ],
    };

    return {
      mode,
      recipientName: "J",
      creatorName: "Jo",
      greetingMessage: "One.",
      contributorCount: 1,
      unlockAt: "2027-01-02T18:30:00.000Z",
      errorTitle: "Invalid",
      errorMessage: "Not found.",
      stageContent: {
        photos: [singlePhoto],
        notes: [singleNote],
        wishes: [singleWish],
      },
      collection,
      recentCapsules: [
        {
          id: "one-recent-1",
          recipientName: "J",
          shareToken: "oneTokenSample01",
          ownerSecretHint: "9A2F",
          createdAt: "2026-12-20T10:00:00.000Z",
        },
      ],
      ownerCapsule: {
        capsule: {
          id: collection.capsuleId,
          capsuleType: "self",
          creatorName: "Jo",
          recipientName: "J",
          greetingMessage: "One.",
          customization: DEFAULT_CUSTOMIZATION,
          unlockAt: RELEASE_AT_ISO,
          serverTimeMs,
          isUnlocked: true,
          counts: oneCounts,
          createdAt: "2026-12-20T10:00:00.000Z",
        },
        shareToken: "oneTokenSample01",
        shareStatus: "active",
        ownerSecretHint: "9A2F",
        collection,
      },
      admin: {
        overview: {
          totals: {
            capsules: 1,
            unlockedCapsules: 1,
            revokedInvitations: 1,
            contributors: 1,
            memoryEntries: 1,
            memoryPhotos: 1,
            mysteryBoxes: 1,
            wishes: 1,
            flaggedContributions: 1,
            securityEvents24h: 1,
          },
          health: {
            dbOk: true,
            dbLatencyMs: 1,
            r2Ok: true,
            serverTimeMs,
            releaseAt: RELEASE_AT_ISO,
          },
        },
        capsules: [
          {
            id: collection.capsuleId,
            capsuleType: "self",
            creatorName: "Jo",
            recipientName: "J",
            greetingMessage: "One.",
            shareToken: "oneTokenSample01",
            shareStatus: "active",
            ownerSecretHint: "9A2F",
            isModeratedHidden: false,
            unlockAt: RELEASE_AT_ISO,
            isUnlocked: true,
            counts: oneCounts,
            createdAt: "2026-12-20T10:00:00.000Z",
            updatedAt: nowIso,
          },
        ],
        contributors: [
          {
            id: "one-contrib-1",
            capsuleId: collection.capsuleId,
            recipientName: "J",
            displayName: "Jo",
            isAnonymous: false,
            ipHash: "a1b2c3d4",
            createdAt: "2026-12-20T10:00:00.000Z",
          },
        ],
        contributions: [
          {
            id: "one-note-1",
            kind: "mystery",
            capsule_id: collection.capsuleId,
            status: "flagged",
            preview: singleNote.message,
            display_name: "Jo",
          },
        ],
        securityLogs: [
          {
            id: "one-sec-1",
            event_type: "capsule.created",
            actor_type: "owner",
            capsule_id: collection.capsuleId,
            ip_hash: "a1b2c3d4",
            detail_json: '{"capsuleType":"self"}',
            created_at: "2026-12-20T10:00:00.000Z",
          },
        ],
      },
    };
  }

  if (mode === "worst") {
    const longCompound = "Benachrichtigungseinstellungen";
    const longEmail = "bartholomew.fitzgerald@northwind-industries-holdings.example.com";
    const longUrl =
      "https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved";
    const longCaption =
      "Q3 Board Deck — FINAL (revised) v12 [approved by legal].pdf · Paramètres de confidentialité et de sécurité · Đặng Thị Ngọc Hân";
    const longNote = [
      `${longCompound} — <script>alert(1)</script> &amp; **bold** should render literally.`,
      `Reference link: ${longUrl}`,
      "Đặng Thị Ngọc Hân, Ólafur Darri Ólafsson, Seán O'Brien-Ó Súilleabháin, María José de la Cruz y Fernández, and نور الهدى عبد الرحمن celebrated at midnight.",
      "This long archival letter verifies multi-paragraph measure, scroll containment, and unbreakable token wrapping across desktop and 320px viewports. ".repeat(
        4,
      ).trim(),
    ].join("\n\n");
    const longWish =
      "May 2027 keep Aleksandra Wiśniewska-Kowalczyk, \u{1F469}\u{1F3FD}\u200D\u{1F4BB} Priya, and Đặng Thị Ngọc Hân connected across every timezone — <script>alert(1)</script> &amp; **bold** without clipping any diacritics or overflowing narrow cards.";
    const longRecipient74 =
      "Aleksandra Wiśniewska-Kowalczyk · Đặng Thị Ngọc Hân · نور الهدى عبد الرحمن";
    const longGreeting460 =
      `Paramètres de confidentialité et de sécurité · ${longCompound} · <script>alert(1)</script> &amp; **bold** · ${longUrl} · Đặng Thị Ngọc Hân, Ólafur Darri Ólafsson, Seán O'Brien-Ó Súilleabháin, María José de la Cruz y Fernández, 王秀英, 🦊 Fox, and \u{1F469}\u{1F3FD}\u200D\u{1F4BB} Priya gathered this archive for 2027.`;

    const preview = getPreviewChamberContent();
    const worstCounts = {
      memories: 1284,
      photos: 2568,
      mysteryBoxes: 1000000,
      wishes: 1284,
      contributors: 1284,
    };

    const collection: UnlockedCollectionResponse = {
      capsuleId: "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
      isUnlocked: true,
      unlockAt: RELEASE_AT_ISO,
      serverTimeMs,
      memories: [
        {
          id: "worst-mem-1",
          contributorName: "Aleksandra Wiśniewska-Kowalczyk",
          isAnonymous: false,
          memoryDate: "2026-12-31",
          createdAt: "2026-12-31T23:30:00-08:00",
          photos: [
            {
              id: "wm-p1",
              url: PANORAMA_4000X200,
              mimeType: "image/svg+xml",
              fileSize: 4200,
              caption: longCaption,
              sortOrder: 0,
            },
            {
              id: "wm-p2",
              url: BROKEN_IMAGE_URL,
              mimeType: "image/jpeg",
              fileSize: 8000000,
              caption: "",
              sortOrder: 1,
            },
          ],
        },
        {
          id: "worst-mem-2",
          contributorName: longEmail,
          isAnonymous: false,
          memoryDate: "1970-01-01",
          createdAt: "1970-01-01T00:00:00.000Z",
          photos: [
            {
              id: "wm-p3",
              url: PORTRAIT_200X4000,
              mimeType: "image/svg+xml",
              fileSize: 4200,
              caption: "\u{1F469}\u{1F3FD}\u200D\u{1F4BB} Priya · <script>alert(1)</script> &amp; **bold**\nLine two caption",
              sortOrder: 0,
            },
          ],
        },
        {
          id: "worst-mem-3",
          contributorName: "نور الهدى عبد الرحمن",
          isAnonymous: false,
          memoryDate: "2026-12-31T23:30:00-08:00",
          createdAt: "2026-12-31T23:30:00-08:00",
          photos: [
            {
              id: "wm-p4",
              url: preview.photos[0].url,
              mimeType: "image/jpeg",
              fileSize: 180000,
              caption: `${longCompound} · ${longUrl}`,
              sortOrder: 0,
            },
            {
              id: "wm-p5",
              url: "",
              mimeType: "image/jpeg",
              fileSize: 1024,
              caption: "   ",
              sortOrder: 1,
            },
          ],
        },
        {
          id: "worst-mem-4",
          contributorName: "J",
          isAnonymous: false,
          memoryDate: null,
          createdAt: "2026-11-18T10:00:00.000Z",
          photos: [
            {
              id: "wm-p6",
              url: preview.photos[1].url,
              mimeType: "image/jpeg",
              fileSize: 180000,
              caption: "Seán O'Brien-Ó Súilleabháin · María José de la Cruz y Fernández · 王秀英",
              sortOrder: 0,
            },
          ],
        },
      ],
      mysteryBoxes: [
        {
          id: "worst-box-1",
          contributorName: longEmail,
          isAnonymous: false,
          message: longNote,
          envelopeStyle: "ivory-wax",
          isOpened: true,
          openedAt: nowIso,
          createdAt: "2026-12-31T22:00:00.000Z",
        },
        {
          id: "worst-box-2",
          contributorName: longCompound,
          isAnonymous: false,
          message: "Unopened sealed box with an unbreakable 30-character German compound contributor name.",
          envelopeStyle: "obsidian-folio",
          isOpened: false,
          openedAt: null,
          createdAt: "2026-12-31T21:00:00.000Z",
        },
        {
          id: "worst-box-3",
          contributorName: "Aleksandra Wiśniewska-Kowalczyk & Christopher Alexander Montgomery III",
          isAnonymous: false,
          message: "Unopened sealed box for wrapping check.",
          envelopeStyle: "gold-seal",
          isOpened: false,
          openedAt: null,
          createdAt: "2026-12-31T20:00:00.000Z",
        },
        {
          id: "worst-box-4",
          contributorName: "نور الهدى عبد الرحمن",
          isAnonymous: false,
          message: "عام جديد سعيد ومليء بالطمأنينة والإنجاز لعام ٢٠٢٧ مع رسالة قصيرة.",
          envelopeStyle: "ivory-wax",
          isOpened: true,
          openedAt: nowIso,
          createdAt: "2026-12-31T19:00:00.000Z",
        },
      ],
      wishes: [
        {
          id: "worst-wish-1",
          contributorName: "Christopher Alexander Montgomery III",
          isAnonymous: false,
          wishText: longWish,
          starTone: "champagne-gold",
          createdAt: "2026-12-31T20:00:00.000Z",
        },
        {
          id: "worst-wish-2",
          contributorName: longEmail,
          isAnonymous: false,
          wishText: `${longCompound} · ${longUrl} · <script>alert(1)</script>`,
          starTone: "warm-ivory",
          createdAt: "2026-12-31T19:30:00.000Z",
        },
        {
          id: "worst-wish-3",
          contributorName: "نور الهدى عبد الرحمن",
          isAnonymous: false,
          wishText: "عام جديد سعيد ومليء بالطمأنينة والإنجاز لعام ٢٠٢٧.",
          starTone: "pale-silver",
          createdAt: "2026-12-31T19:00:00.000Z",
        },
        {
          id: "worst-wish-4",
          contributorName: "王秀英",
          isAnonymous: false,
          wishText: "🦊 Fox & 👩🏽‍💻 Priya — Line one\nLine two",
          starTone: "champagne-gold",
          createdAt: "2026-12-31T18:30:00.000Z",
        },
        {
          id: "worst-wish-5",
          contributorName: "J",
          isAnonymous: false,
          wishText: "2027.",
          starTone: "warm-ivory",
          createdAt: "2026-12-31T18:00:00.000Z",
        },
      ],
    };

    return {
      mode,
      recipientName: longRecipient74,
      creatorName: "Đặng Thị Ngọc Hân · نور الهدى عبد الرحمن · 王秀英",
      greetingMessage: longGreeting460,
      contributorCount: 1284,
      unlockAt: "2030-07-04T18:30:00.000Z",
      errorTitle: "Paramètres de confidentialité et de sécurité — Invitations paused",
      errorMessage: `Cannot resolve capsule ${longUrl} for ${longEmail}. Check connection and retry.`,
      stageContent: {
        photos: [
          {
            id: "worst-photo-1",
            url: PANORAMA_4000X200,
            caption: longCaption,
            dateLabel: "Dec 31, 2026 · 23:59",
            contributorName: "Aleksandra Wiśniewska-Kowalczyk",
          },
          {
            id: "worst-photo-2",
            url: BROKEN_IMAGE_URL,
            caption: "",
            dateLabel: "1970-01-01",
            contributorName: longEmail,
          },
          {
            id: "worst-photo-3",
            url: PORTRAIT_200X4000,
            caption: "\u{1F469}\u{1F3FD}\u200D\u{1F4BB} Priya · <script>alert(1)</script> &amp; **bold**",
            dateLabel: "2026-12-31T23:30:00-08:00",
            contributorName: "نور الهدى عبد الرحمن",
          },
          {
            id: "worst-photo-4",
            url: preview.photos[0].url,
            caption: `${longCompound} — ${longUrl}`,
            dateLabel: "Jan 1, 2027",
            contributorName: "J",
          },
          {
            id: "worst-photo-5",
            url: "",
            caption: "   ",
            dateLabel: "—",
            contributorName: "王秀英",
          },
        ],
        notes: [
          {
            id: "worst-note-1",
            message: longNote,
            contributorName: longEmail,
            dateLabel: "Dec 31, 2026",
            envelopeStyle: "ivory-wax",
          },
          {
            id: "worst-note-2",
            message: "🦊 Fox & 王秀英 — short RTL + CJK mix: نور الهدى عبد الرحمن 2027.",
            contributorName: "Đặng Thị Ngọc Hân",
            dateLabel: "Jan 1, 2027",
            envelopeStyle: "gold-seal",
          },
        ],
        wishes: [
          {
            id: "worst-wish-1",
            wishText: longWish,
            contributorName: "Christopher Alexander Montgomery III",
            starTone: "champagne-gold",
          },
          {
            id: "worst-wish-2",
            wishText: `نور الهدى عبد الرحمن · ${longUrl}`,
            contributorName: "\u{1F469}\u{1F3FD}\u200D\u{1F4BB} Priya",
            starTone: "warm-ivory",
          },
        ],
      },
      collection,
      recentCapsules: [
        {
          id: "worst-rc-1",
          recipientName: "Christopher Alexander Montgomery III",
          shareToken: "worstToken01-long-identifier",
          ownerSecretHint: "A1B2",
          createdAt: nowIso,
        },
        {
          id: "worst-rc-2",
          recipientName: longEmail,
          shareToken: "worstToken02",
          ownerSecretHint: "C3D4",
          createdAt: nowIso,
        },
        {
          id: "worst-rc-3",
          recipientName: longCompound,
          shareToken: "worstToken03",
          ownerSecretHint: "E5F6",
          createdAt: nowIso,
        },
        {
          id: "worst-rc-4",
          recipientName: "نور الهدى عبد الرحمن",
          shareToken: "worstToken04",
          ownerSecretHint: "G7H8",
          createdAt: nowIso,
        },
        {
          id: "worst-rc-5",
          recipientName: "Đặng Thị Ngọc Hân · 王秀英",
          shareToken: "worstToken05",
          ownerSecretHint: "J9K0",
          createdAt: nowIso,
        },
        {
          id: "worst-rc-6",
          recipientName: "J",
          shareToken: "worstToken06",
          ownerSecretHint: "M1N2",
          createdAt: nowIso,
        },
      ],
      ownerCapsule: {
        capsule: {
          id: collection.capsuleId,
          capsuleType: "gift",
          creatorName: "Đặng Thị Ngọc Hân · نور الهدى عبد الرحمن",
          recipientName: longRecipient74,
          greetingMessage: longGreeting460,
          customization: {
            ...DEFAULT_CUSTOMIZATION,
            material: "gold",
            lighting: "colorful",
            memoryPresentation: "polaroid",
          },
          unlockAt: RELEASE_AT_ISO,
          serverTimeMs,
          isUnlocked: true,
          counts: worstCounts,
          createdAt: "2026-12-31T23:30:00-08:00",
        },
        shareToken: "worst-share-token-very-long-9f8e7d6c5b4a3c2d1e0f-example",
        shareStatus: "revoked",
        ownerSecretHint: "9F8E",
        collection,
      },
      admin: {
        overview: {
          totals: {
            capsules: 1284,
            unlockedCapsules: 1000000,
            revokedInvitations: 42,
            contributors: 12345678,
            memoryEntries: 99999,
            memoryPhotos: 199998,
            mysteryBoxes: 12840,
            wishes: 48210,
            flaggedContributions: 17,
            securityEvents24h: 1284,
          },
          health: {
            dbOk: true,
            dbLatencyMs: 1284,
            r2Ok: false,
            serverTimeMs,
            releaseAt: RELEASE_AT_ISO,
          },
        },
        capsules: [
          {
            id: "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
            capsuleType: "gift",
            creatorName: "Đặng Thị Ngọc Hân",
            recipientName: "Aleksandra Wiśniewska-Kowalczyk",
            greetingMessage: longGreeting460,
            shareToken: "worstToken01",
            shareStatus: "active",
            ownerSecretHint: "9F8E",
            isModeratedHidden: false,
            unlockAt: RELEASE_AT_ISO,
            isUnlocked: true,
            counts: worstCounts,
            createdAt: "2026-12-31T23:30:00-08:00",
            updatedAt: nowIso,
          },
          {
            id: "8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d",
            capsuleType: "gift",
            creatorName: longCompound,
            recipientName: longEmail,
            greetingMessage: "Revoked and moderated hidden entry.",
            shareToken: "worstToken02",
            shareStatus: "revoked",
            ownerSecretHint: "A1B2",
            isModeratedHidden: true,
            unlockAt: "2028-01-01T00:00:00.000Z",
            isUnlocked: false,
            counts: { memories: 1, photos: 1, mysteryBoxes: 0, wishes: 1, contributors: 1 },
            createdAt: "1970-01-01T00:00:00.000Z",
            updatedAt: nowIso,
          },
          {
            id: "7c6d5e4f-3a2b-4c1d-8e9f-0a1b2c3d4e5f",
            capsuleType: "self",
            creatorName: "dana",
            recipientName: "J",
            greetingMessage: "Untitled",
            shareToken: "worstToken03",
            shareStatus: "active",
            ownerSecretHint: "C3D4",
            isModeratedHidden: false,
            unlockAt: RELEASE_AT_ISO,
            isUnlocked: true,
            counts: { memories: 0, photos: 0, mysteryBoxes: 0, wishes: 0, contributors: 0 },
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          {
            id: "6b5a4c3d-2e1f-4a9b-8c7d-6e5f4a3b2c1d",
            capsuleType: "gift",
            creatorName: "🦊 Fox",
            recipientName: "نور الهدى عبد الرحمن · 王秀英",
            greetingMessage: "<script>alert(1)</script> &amp; **bold**",
            shareToken: "worstToken04",
            shareStatus: "active",
            ownerSecretHint: "D5E6",
            isModeratedHidden: false,
            unlockAt: RELEASE_AT_ISO,
            isUnlocked: true,
            counts: { memories: 42, photos: 84, mysteryBoxes: 19, wishes: 27, contributors: 31 },
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ],
        contributors: [
          {
            id: "wc-1",
            capsuleId: "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
            recipientName: "Aleksandra Wiśniewska-Kowalczyk",
            displayName: "Christopher Alexander Montgomery III",
            isAnonymous: false,
            ipHash: "e3b0c44298fc1c14",
            createdAt: "2026-12-31T23:30:00-08:00",
          },
          {
            id: "wc-2",
            capsuleId: "8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d",
            recipientName: longEmail,
            displayName: "\u{1F469}\u{1F3FD}\u200D\u{1F4BB} Priya",
            isAnonymous: false,
            ipHash: null,
            createdAt: "1970-01-01T00:00:00.000Z",
          },
          {
            id: "wc-3",
            capsuleId: "7c6d5e4f-3a2b-4c1d-8e9f-0a1b2c3d4e5f",
            recipientName: "J",
            displayName: "Seán O'Brien-Ó Súilleabháin",
            isAnonymous: true,
            ipHash: "first.last+billing@example.com",
            createdAt: nowIso,
          },
          {
            id: "wc-4",
            capsuleId: "6b5a4c3d-2e1f-4a9b-8c7d-6e5f4a3b2c1d",
            recipientName: "نور الهدى عبد الرحمن",
            displayName: "  Sam   Lee ",
            isAnonymous: false,
            ipHash: "9f8e7d6c5b4a3c2d",
            createdAt: nowIso,
          },
        ],
        contributions: [
          {
            id: "mod-1",
            kind: "mystery",
            capsule_id: "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
            status: "flagged",
            preview: `<script>alert(1)</script> &amp; **bold** · ${longUrl}`,
            display_name: longEmail,
          },
          {
            id: "mod-2",
            kind: "memory",
            capsule_id: "8a7b6c5d-4e3f-4a2b-9c1d-0e9f8a7b6c5d",
            status: "visible",
            preview: "Q3 Board Deck — FINAL (revised) v12 [approved by legal].pdf · Line one\nLine two",
            display_name: "Đặng Thị Ngọc Hân",
          },
          {
            id: "mod-3",
            kind: "wish",
            capsule_id: "7c6d5e4f-3a2b-4c1d-8e9f-0a1b2c3d4e5f",
            status: "removed",
            preview: longCompound,
            display_name: "نور الهدى عبد الرحمن",
          },
        ],
        securityLogs: [
          {
            id: "sec-1",
            event_type: "upload.rejected",
            actor_type: "visitor",
            capsule_id: "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
            ip_hash: "9f8e7d6c5b4a3c2d",
            detail_json: JSON.stringify({
              reason: "invalid_magic_bytes",
              filename: "IMG_20250914_183022_HDR_portrait_edited_edited.HEIC",
              url: longUrl,
            }),
            created_at: "2026-12-31T23:30:00-08:00",
          },
          {
            id: "sec-2",
            event_type: "admin.session_limit_reached",
            actor_type: "admin",
            capsule_id: null,
            ip_hash: null,
            detail_json: '{"maxPages":2}',
            created_at: "1970-01-01T00:00:00.000Z",
          },
        ],
      },
    };
  }

  if (mode === "huge") {
    const preview = getPreviewChamberContent();
    const basePhotoUrl = preview.photos[0].url;
    const total = 1024;
    const photos = Array.from({ length: total }, (_, idx) => ({
      id: `huge-photo-${idx}`,
      url: preview.photos[idx % preview.photos.length].url,
      caption: `Evening frame #${idx + 1} from 2026 archive`,
      dateLabel: `Print ${idx + 1}`,
      contributorName: idx % 3 === 0 ? "Aleksandra Wiśniewska-Kowalczyk" : `Contributor ${idx + 1}`,
    }));
    const notes = Array.from({ length: total }, (_, idx) => ({
      id: `huge-note-${idx}`,
      message: `Sealed note #${idx + 1}: wishing calm mornings and clear paths in 2027.`,
      contributorName: `Friend ${idx + 1}`,
      dateLabel: "Dec 31, 2026",
      envelopeStyle: "obsidian-folio" as const,
    }));
    const wishes = Array.from({ length: total }, (_, idx) => ({
      id: `huge-wish-${idx}`,
      wishText: `Wish #${idx + 1}: health, steady curiosity, and bright weekends in 2027.`,
      contributorName: `Friend ${idx + 1}`,
      starTone: "champagne-gold" as const,
    }));

    const collection: UnlockedCollectionResponse = {
      capsuleId: "22222222-2222-4222-8222-222222222222",
      isUnlocked: true,
      unlockAt: RELEASE_AT_ISO,
      serverTimeMs,
      memories: Array.from({ length: total }, (_, idx) => ({
        id: `huge-mem-${idx}`,
        contributorName: idx === 0 ? "Aleksandra Wiśniewska-Kowalczyk" : `Contributor ${idx + 1}`,
        isAnonymous: false,
        memoryDate: "2026-12-31",
        createdAt: "2026-12-31T18:00:00.000Z",
        photos: [
          {
            id: `huge-mp-${idx}-a`,
            url: basePhotoUrl,
            mimeType: "image/jpeg",
            fileSize: 102400,
            caption: `Memory print ${idx * 2 + 1}`,
            sortOrder: 0,
          },
          {
            id: `huge-mp-${idx}-b`,
            url: preview.photos[(idx + 1) % preview.photos.length].url,
            mimeType: "image/jpeg",
            fileSize: 102400,
            caption: `Memory print ${idx * 2 + 2}`,
            sortOrder: 1,
          },
        ],
      })),
      mysteryBoxes: notes.map((n) => ({
        id: n.id,
        contributorName: n.contributorName,
        isAnonymous: false,
        message: n.message,
        envelopeStyle: n.envelopeStyle,
        isOpened: false,
        openedAt: null,
        createdAt: "2026-12-31T18:00:00.000Z",
      })),
      wishes: wishes.map((w) => ({
        id: w.id,
        contributorName: w.contributorName,
        isAnonymous: false,
        wishText: w.wishText,
        starTone: w.starTone,
        createdAt: "2026-12-31T18:00:00.000Z",
      })),
    };

    const hugeCounts = {
      memories: total,
      photos: total * 2,
      mysteryBoxes: total,
      wishes: total,
      contributors: 1284,
    };

    return {
      mode,
      recipientName: "2027 Community Archive",
      creatorName: "Aarav",
      greetingMessage: "Over one thousand keepsakes gathered across 2026.",
      contributorCount: 1284,
      unlockAt: RELEASE_AT_ISO,
      errorTitle: "Rate limit exceeded",
      errorMessage: "Showing 24 of 1,024 entries.",
      stageContent: { photos, notes, wishes },
      collection,
      recentCapsules: Array.from({ length: 6 }, (_, idx) => ({
        id: `huge-rc-${idx + 1}`,
        recipientName: idx === 0 ? "2027 Community Archive" : `Archive Group ${idx + 1}`,
        shareToken: `hugeTokenSample0${idx + 1}`,
        ownerSecretHint: String(1284 + idx),
        createdAt: nowIso,
      })),
      ownerCapsule: {
        capsule: {
          id: collection.capsuleId,
          capsuleType: "gift",
          creatorName: "Aarav",
          recipientName: "2027 Community Archive",
          greetingMessage: "Over one thousand keepsakes gathered across 2026.",
          customization: DEFAULT_CUSTOMIZATION,
          unlockAt: RELEASE_AT_ISO,
          serverTimeMs,
          isUnlocked: true,
          counts: hugeCounts,
          createdAt: nowIso,
        },
        shareToken: "hugeTokenSample01",
        shareStatus: "active",
        ownerSecretHint: "1284",
        collection,
      },
      admin: {
        overview: {
          totals: {
            capsules: 1024,
            unlockedCapsules: 512,
            revokedInvitations: 18,
            contributors: 4096,
            memoryEntries: 1024,
            memoryPhotos: 2048,
            mysteryBoxes: 1024,
            wishes: 1024,
            flaggedContributions: 12,
            securityEvents24h: 1024,
          },
          health: {
            dbOk: true,
            dbLatencyMs: 42,
            r2Ok: true,
            serverTimeMs,
            releaseAt: RELEASE_AT_ISO,
          },
        },
        capsules: Array.from({ length: total }, (_, idx) => ({
          id: `22222222-2222-4222-8222-${String(idx + 1).padStart(12, "0")}`,
          capsuleType: idx % 2 === 0 ? "gift" : "self",
          creatorName: `Creator ${idx + 1}`,
          recipientName: `Recipient ${idx + 1}`,
          greetingMessage: "Over one thousand keepsakes gathered across 2026.",
          shareToken: `hugeToken${idx + 1}`,
          shareStatus: idx % 5 === 0 ? "revoked" : "active",
          ownerSecretHint: String(1000 + idx).slice(-4),
          isModeratedHidden: idx % 10 === 0,
          unlockAt: RELEASE_AT_ISO,
          isUnlocked: idx % 2 === 0,
          counts: { memories: 3, photos: 6, mysteryBoxes: 4, wishes: 5, contributors: 8 },
          createdAt: nowIso,
          updatedAt: nowIso,
        })),
        contributors: Array.from({ length: total }, (_, idx) => ({
          id: `huge-c-${idx + 1}`,
          capsuleId: collection.capsuleId,
          recipientName: "2027 Community Archive",
          displayName: `Contributor ${idx + 1}`,
          isAnonymous: idx % 4 === 0,
          ipHash: `hash${idx + 1}`,
          createdAt: nowIso,
        })),
        contributions: Array.from({ length: total }, (_, idx) => ({
          id: `huge-mod-${idx + 1}`,
          kind: idx % 3 === 0 ? "memory" : idx % 3 === 1 ? "mystery" : "wish",
          capsule_id: collection.capsuleId,
          status: idx % 7 === 0 ? "flagged" : "visible",
          preview: `Entry #${idx + 1} content preview`,
          display_name: `Contributor ${idx + 1}`,
        })),
        securityLogs: Array.from({ length: total }, (_, idx) => ({
          id: `huge-sec-${idx + 1}`,
          event_type: idx % 2 === 0 ? "capsule.created" : "owner.auth_success",
          actor_type: "owner",
          capsule_id: collection.capsuleId,
          ip_hash: `hash${idx + 1}`,
          detail_json: `{"index":${idx + 1}}`,
          created_at: nowIso,
        })),
      },
    };
  }

  // Default: demo
  const preview = getPreviewChamberContent();
  const demoCounts = {
    memories: 1,
    photos: 2,
    mysteryBoxes: preview.notes.length,
    wishes: preview.wishes.length,
    contributors: 12,
  };
  const collection: UnlockedCollectionResponse = {
    capsuleId: "33333333-3333-4333-8333-333333333333",
    isUnlocked: true,
    unlockAt: RELEASE_AT_ISO,
    serverTimeMs,
    memories: [
      {
        id: "demo-mem-1",
        contributorName: "Aarav",
        isAnonymous: false,
        memoryDate: "2026-10-14",
        createdAt: "2026-10-14T18:00:00.000Z",
        photos: [
          {
            id: "demo-p1",
            url: preview.photos[0].url,
            mimeType: "image/jpeg",
            fileSize: 180000,
            caption: preview.photos[0].caption,
            sortOrder: 0,
          },
          {
            id: "demo-p2",
            url: preview.photos[1].url,
            mimeType: "image/jpeg",
            fileSize: 180000,
            caption: preview.photos[1].caption,
            sortOrder: 1,
          },
        ],
      },
    ],
    mysteryBoxes: preview.notes.map((n) => ({
      id: n.id,
      contributorName: n.contributorName,
      isAnonymous: false,
      message: n.message,
      envelopeStyle: n.envelopeStyle,
      isOpened: false,
      openedAt: null,
      createdAt: "2026-12-31T18:00:00.000Z",
    })),
    wishes: preview.wishes.map((w) => ({
      id: w.id,
      contributorName: w.contributorName,
      isAnonymous: false,
      wishText: w.wishText,
      starTone: w.starTone,
      createdAt: "2026-12-31T18:00:00.000Z",
    })),
  };

  return {
    mode: "demo",
    recipientName: "Meera",
    creatorName: "Aarav",
    greetingMessage: "Here is to the moments of 2026 worth keeping until midnight.",
    contributorCount: 12,
    unlockAt: RELEASE_AT_ISO,
    errorTitle: "Connection interrupted",
    errorMessage: "Unable to connect to the capsule server.",
    stageContent: preview,
    collection,
    recentCapsules: [
      {
        id: "demo-rc-1",
        recipientName: "Meera",
        shareToken: "demoToken01",
        ownerSecretHint: "4F9C",
        createdAt: nowIso,
      },
      {
        id: "demo-rc-2",
        recipientName: "Kabir",
        shareToken: "demoToken02",
        ownerSecretHint: "8D12",
        createdAt: nowIso,
      },
    ],
    ownerCapsule: {
      capsule: {
        id: collection.capsuleId,
        capsuleType: "gift",
        creatorName: "Aarav",
        recipientName: "Meera",
        greetingMessage: "Here is to the moments of 2026 worth keeping until midnight.",
        customization: DEFAULT_CUSTOMIZATION,
        unlockAt: RELEASE_AT_ISO,
        serverTimeMs,
        isUnlocked: true,
        counts: demoCounts,
        createdAt: nowIso,
      },
      shareToken: "demoToken01",
      shareStatus: "active",
      ownerSecretHint: "4F9C",
      collection,
    },
    admin: {
      overview: {
        totals: {
          capsules: 12,
          unlockedCapsules: 3,
          revokedInvitations: 1,
          contributors: 48,
          memoryEntries: 24,
          memoryPhotos: 42,
          mysteryBoxes: 18,
          wishes: 30,
          flaggedContributions: 0,
          securityEvents24h: 14,
        },
        health: {
          dbOk: true,
          dbLatencyMs: 6,
          r2Ok: true,
          serverTimeMs,
          releaseAt: RELEASE_AT_ISO,
        },
      },
      capsules: [
        {
          id: collection.capsuleId,
          capsuleType: "gift",
          creatorName: "Aarav",
          recipientName: "Meera",
          greetingMessage: "Here is to the moments of 2026 worth keeping until midnight.",
          shareToken: "demoToken01",
          shareStatus: "active",
          ownerSecretHint: "4F9C",
          isModeratedHidden: false,
          unlockAt: RELEASE_AT_ISO,
          isUnlocked: true,
          counts: demoCounts,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ],
      contributors: [
        {
          id: "demo-c-1",
          capsuleId: collection.capsuleId,
          recipientName: "Meera",
          displayName: "Aarav",
          isAnonymous: false,
          ipHash: "e3b0c442",
          createdAt: nowIso,
        },
      ],
      contributions: [
        {
          id: "demo-note-1",
          kind: "mystery",
          capsule_id: collection.capsuleId,
          status: "visible",
          preview: preview.notes[0].message,
          display_name: "Aarav",
        },
      ],
      securityLogs: [
        {
          id: "demo-sec-1",
          event_type: "capsule.created",
          actor_type: "owner",
          capsule_id: collection.capsuleId,
          ip_hash: "e3b0c442",
          detail_json: '{"capsuleType":"gift"}',
          created_at: nowIso,
        },
      ],
    },
  };
}
