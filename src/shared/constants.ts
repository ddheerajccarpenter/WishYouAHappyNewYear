export const CANONICAL_URL = "https://wishyouahappynewyear.pages.dev";

// January 1, 2027, 12:00 AM IST (+05:30) = 2026-12-31T18:30:00.000Z
export const RELEASE_AT_ISO = "2026-12-31T18:30:00.000Z";
export const RELEASE_AT_MS = Date.parse(RELEASE_AT_ISO);
export const RELEASE_DISPLAY_LABEL = "January 1, 2027 · 12:00 AM IST";

export const COMMON_NEW_YEAR_GREETING = {
  headline: "Some moments deserve to stay with us.",
  supportingLine:
    "Keep a piece of 2026. Leave a wish for 2027. Celebrate the people who made the year memorable.",
  sharedNote:
    "As 2026 closes and 2027 begins at midnight IST, may every shared memory, unspoken note, and wish sealed here arrive with warmth.",
} as const;

export const LIMITS = {
  MAX_MEMORY_PHOTOS: 2,
  MAX_PHOTO_SIZE_BYTES: 8 * 1024 * 1024, // 8 MB per image
  MAX_CAPTION_CHARS: 180,
  MAX_MYSTERY_CHARS: 1200,
  MAX_WISH_CHARS: 280,
  MAX_NAME_CHARS: 80,
  MAX_GREETING_CHARS: 480,
  ALLOWED_IMAGE_MIME_TYPES: ["image/jpeg", "image/png", "image/webp"] as const,
} as const;

export const SKETCHFAB_ASSETS = {
  fireInTheSky: {
    title: "...Fire in the sky",
    uid: "06d903f5dc5245699adf38192f77fbb6",
    modelPath: "/models/fire-in-the-sky.glb",
    sketchfabUrl:
      "https://sketchfab.com/3d-models/fire-in-the-sky-06d903f5dc5245699adf38192f77fbb6",
    embedUrl:
      "https://sketchfab.com/models/06d903f5dc5245699adf38192f77fbb6/embed?autostart=1&transparent=1&ui_controls=0&ui_infos=0&ui_watermark=0",
    authorName: "WON",
    authorHandle: "won1",
    authorUrl: "https://sketchfab.com/won1",
    licenseLabel: "CC Attribution 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  },
  chainSpear: {
    title: "Chain Spear",
    uid: "529b62e289264c44840072248281334a",
    modelPath: "/models/chain-spear.glb",
    sketchfabUrl:
      "https://sketchfab.com/3d-models/chain-spear-529b62e289264c44840072248281334a",
    authorName: "photon (that one larry)",
    authorHandle: "Professor_E12",
    authorUrl: "https://sketchfab.com/Professor_E12",
    licenseLabel: "CC Attribution 4.0 (SFM port from Doom: The Dark Ages; personal showcase license note)",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  },
} as const;
