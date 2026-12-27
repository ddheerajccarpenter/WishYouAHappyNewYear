import { RELEASE_AT_ISO } from "../../shared/constants";
import type { UnlockedCollectionResponse } from "../../shared/contracts";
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

export interface BreakUiDataset {
  mode: BreakUiDatasetMode;
  recipientName: string;
  creatorName: string;
  greetingMessage: string;
  contributorCount: number;
  stageContent: ChamberStageContent;
  collection: UnlockedCollectionResponse;
  recentCapsules: RecentCapsuleEntry[];
}

export function getBreakUiDataset(mode: BreakUiDatasetMode): BreakUiDataset {
  const nowIso = "2027-01-01T00:05:00.000Z";
  const serverTimeMs = Date.parse(nowIso);

  if (mode === "empty") {
    return {
      mode,
      recipientName: "Meera",
      creatorName: "Aarav",
      greetingMessage: "Quiet capsule awaiting first contributions.",
      contributorCount: 0,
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
      collection: {
        capsuleId: "00000000-0000-4000-8000-000000000000",
        isUnlocked: true,
        unlockAt: RELEASE_AT_ISO,
        serverTimeMs,
        memories: [],
        mysteryBoxes: [],
        wishes: [],
      },
      recentCapsules: [],
    };
  }

  if (mode === "one") {
    const preview = getPreviewChamberContent();
    const singlePhoto = preview.photos[0];
    const singleNote = preview.notes[0];
    const singleWish = preview.wishes[0];
    return {
      mode,
      recipientName: "J",
      creatorName: "Jo",
      greetingMessage: "One brief note.",
      contributorCount: 1,
      stageContent: {
        photos: [singlePhoto],
        notes: [singleNote],
        wishes: [singleWish],
      },
      collection: {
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
      },
      recentCapsules: [
        {
          id: "one-recent-1",
          recipientName: "J",
          shareToken: "oneTokenSample01",
          ownerSecretHint: "9A2F",
          createdAt: "2026-12-20T10:00:00.000Z",
        },
      ],
    };
  }

  if (mode === "worst") {
    const longName = "Aleksandra Wiśniewska-Kowalczyk & Christopher Alexander Montgomery III";
    const longEmail = "bartholomew.fitzgerald@northwind-industries-holdings.example.com";
    const longUrl =
      "https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved";
    const longCaption =
      "Q3 Board Deck — FINAL (revised) v12 [approved by legal].pdf · IMG_20250914_183022_HDR_portrait_edited_edited.HEIC · Paramètres de confidentialité et de sécurité";
    const longNote = [
      "Benachrichtigungseinstellungen — <script>alert(1)</script> &amp; **bold** should render literally.",
      `Reference link: ${longUrl}`,
      "Đặng Thị Ngọc Hân, Ólafur Darri Ólafsson, Seán O'Brien-Ó Súilleabháin, and نور الهدى عبد الرحمن celebrated at midnight.",
      "This long archival letter verifies multi-paragraph measure, scroll containment, and unbreakable token wrapping across desktop and 320px viewports. ".repeat(
        6,
      ),
    ].join("\n\n");
    const longWish =
      "May 2027 keep Aleksandra Wiśniewska-Kowalczyk, 👩🏽‍💻 Priya, and bartholomew.fitzgerald@northwind-industries-holdings.example.com connected across every timezone without clipping any diacritics like Đặng Thị Ngọc Hân or <script>alert(1)</script>.";

    return {
      mode,
      recipientName: longName.slice(0, 80),
      creatorName: "Đặng Thị Ngọc Hân · نور الهدى عبد الرحمن",
      greetingMessage:
        "Paramètres de confidentialité et de sécurité · Benachrichtigungseinstellungen · ".repeat(3) +
        longUrl,
      contributorCount: 1284,
      stageContent: {
        photos: [
          {
            id: "worst-photo-1",
            url: PANORAMA_4000X200,
            caption: longCaption.slice(0, 180),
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
            caption: "👩🏽‍💻 Priya · <script>alert(1)</script> &amp; **bold**",
            dateLabel: "2026-12-31T23:30:00-08:00",
            contributorName: "نور الهدى عبد الرحمن",
          },
          {
            id: "worst-photo-4",
            url: getPreviewChamberContent().photos[0].url,
            caption: longUrl,
            dateLabel: "Jan 1, 2027",
            contributorName: "J",
          },
        ],
        notes: [
          {
            id: "worst-note-1",
            message: longNote.slice(0, 1200),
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
            wishText: longWish.slice(0, 280),
            contributorName: "Christopher Alexander Montgomery III",
            starTone: "champagne-gold",
          },
          {
            id: "worst-wish-2",
            wishText: `نور الهدى عبد الرحمن · ${longUrl}`.slice(0, 280),
            contributorName: "👩🏽‍💻 Priya",
            starTone: "warm-ivory",
          },
        ],
      },
      collection: {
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
                caption: longCaption.slice(0, 180),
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
            memoryDate: null,
            createdAt: "2026-11-18T10:00:00.000Z",
            photos: [
              {
                id: "wm-p3",
                url: PORTRAIT_200X4000,
                mimeType: "image/svg+xml",
                fileSize: 4200,
                caption: "<script>alert(1)</script> &amp; **bold**",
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
            message: longNote.slice(0, 1200),
            envelopeStyle: "ivory-wax",
            isOpened: true,
            openedAt: nowIso,
            createdAt: "2026-12-31T22:00:00.000Z",
          },
          {
            id: "worst-box-2",
            contributorName: "Đặng Thị Ngọc Hân",
            isAnonymous: false,
            message: "Unopened sealed box with a very long contributor label.",
            envelopeStyle: "obsidian-folio",
            isOpened: false,
            openedAt: null,
            createdAt: "2026-12-31T21:00:00.000Z",
          },
        ],
        wishes: [
          {
            id: "worst-wish-1",
            contributorName: "Christopher Alexander Montgomery III",
            isAnonymous: false,
            wishText: longWish.slice(0, 280),
            starTone: "champagne-gold",
            createdAt: "2026-12-31T20:00:00.000Z",
          },
          {
            id: "worst-wish-2",
            contributorName: "نور الهدى عبد الرحمن",
            isAnonymous: false,
            wishText: "عام جديد سعيد ومليء بالطمأنينة والإنجاز لعام ٢٠٢٧.",
            starTone: "pale-silver",
            createdAt: "2026-12-31T19:00:00.000Z",
          },
        ],
      },
      recentCapsules: [
        {
          id: "worst-rc-1",
          recipientName: "Aleksandra Wiśniewska-Kowalczyk",
          shareToken: "worstToken01",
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
          recipientName: "J",
          shareToken: "worstToken03",
          ownerSecretHint: "E5F6",
          createdAt: nowIso,
        },
      ],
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

    return {
      mode,
      recipientName: "2027 Community Archive",
      creatorName: "Aarav",
      greetingMessage: "Over one thousand keepsakes gathered across 2026.",
      contributorCount: 1284,
      stageContent: { photos, notes, wishes },
      collection: {
        capsuleId: "22222222-2222-4222-8222-222222222222",
        isUnlocked: true,
        unlockAt: RELEASE_AT_ISO,
        serverTimeMs,
        memories: Array.from({ length: 512 }, (_, idx) => ({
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
      },
      recentCapsules: [
        {
          id: "huge-rc-1",
          recipientName: "2027 Community Archive",
          shareToken: "hugeTokenSample01",
          ownerSecretHint: "1284",
          createdAt: nowIso,
        },
      ],
    };
  }

  // Default: demo
  const preview = getPreviewChamberContent();
  return {
    mode: "demo",
    recipientName: "Meera",
    creatorName: "Aarav",
    greetingMessage: "Here is to the moments of 2026 worth keeping until midnight.",
    contributorCount: 12,
    stageContent: preview,
    collection: {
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
    },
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
  };
}
