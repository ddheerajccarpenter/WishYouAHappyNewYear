export type StagePhase = "overview" | "inside" | "opened";

export function clampPhotoIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return ((index % count) + count) % count;
}

export function stepPhotoIndex(current: number, delta: 1 | -1, count: number): number {
  if (count <= 0) return 0;
  return clampPhotoIndex(current + delta, count);
}

export function resolveOpenAttempt(
  activeChamber: 1 | 2 | 3 | null,
  isTimeLocked: boolean,
): { allowed: boolean; nextStage: StagePhase; lockMessage: string | null } {
  if (activeChamber === null) {
    return { allowed: false, nextStage: "overview", lockMessage: null };
  }
  if (isTimeLocked) {
    return {
      allowed: false,
      nextStage: "inside",
      lockMessage: "Unlocks Jan 1, 2027 · 00:00 IST",
    };
  }
  return { allowed: true, nextStage: "opened", lockMessage: null };
}

export interface ChamberPhotoItem {
  id: string;
  url: string;
  caption: string;
  dateLabel: string;
  contributorName: string;
}

export interface ChamberNoteItem {
  id: string;
  message: string;
  contributorName: string;
  dateLabel: string;
  envelopeStyle: "gold-seal" | "ivory-wax" | "obsidian-folio";
}

export interface ChamberWishItem {
  id: string;
  wishText: string;
  contributorName: string;
  starTone: "champagne-gold" | "warm-ivory" | "pale-silver";
}

export interface ChamberStageContent {
  photos: ChamberPhotoItem[];
  notes: ChamberNoteItem[];
  wishes: ChamberWishItem[];
  emptyLabels?: {
    photos?: string;
    notes?: string;
    wishes?: string;
  };
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function renderSamplePrintDataUrl(variant: 0 | 1 | 2): string {
  if (typeof document === "undefined") return "";
  const w = 720;
  const h = 900;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  if (variant === 0) {
    // Twilight mountain ridge with warm vermilion dusk glow
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#141820");
    sky.addColorStop(0.45, "#333945");
    sky.addColorStop(0.72, "#7E7266");
    sky.addColorStop(1, "#C4A383");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const sunGlow = ctx.createRadialGradient(w * 0.68, h * 0.52, 8, w * 0.68, h * 0.52, 220);
    sunGlow.addColorStop(0, "rgba(217, 93, 57, 0.58)");
    sunGlow.addColorStop(0.45, "rgba(245, 208, 138, 0.22)");
    sunGlow.addColorStop(1, "rgba(217, 93, 57, 0)");
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "rgba(217, 93, 57, 0.68)";
    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.52, 30, 0, Math.PI * 2);
    ctx.fill();

    // Distant ridge
    ctx.fillStyle = "#242730";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.66);
    ctx.lineTo(w * 0.24, h * 0.55);
    ctx.lineTo(w * 0.5, h * 0.63);
    ctx.lineTo(w * 0.78, h * 0.51);
    ctx.lineTo(w, h * 0.59);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Foreground ridge
    ctx.fillStyle = "#111318";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.76);
    ctx.lineTo(w * 0.34, h * 0.68);
    ctx.lineTo(w * 0.64, h * 0.78);
    ctx.lineTo(w, h * 0.7);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 1) {
    // Sunlit architectural plaster shadow study
    const wall = ctx.createLinearGradient(0, 0, w, h);
    wall.addColorStop(0, "#D8D2C6");
    wall.addColorStop(0.55, "#B0A99D");
    wall.addColorStop(1, "#79746C");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "rgba(246, 243, 236, 0.74)";
    ctx.beginPath();
    ctx.moveTo(w * 0.14, 0);
    ctx.lineTo(w * 0.64, 0);
    ctx.lineTo(w * 0.84, h * 0.76);
    ctx.lineTo(w * 0.06, h * 0.76);
    ctx.closePath();
    ctx.fill();

    // Window mullion shadow
    ctx.fillStyle = "rgba(28, 30, 36, 0.18)";
    ctx.beginPath();
    ctx.moveTo(w * 0.38, 0);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(w * 0.5, h * 0.76);
    ctx.lineTo(w * 0.44, h * 0.76);
    ctx.closePath();
    ctx.fill();

    // Dark plinth table line
    ctx.fillStyle = "#1D1F25";
    ctx.fillRect(0, h * 0.74, w, h * 0.26);

    // Subtle champagne ceramic vessel silhouette
    ctx.fillStyle = "#C9B07A";
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.74, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2A2D34";
    ctx.beginPath();
    ctx.roundRect(w * 0.48, h * 0.62, 58, 108, 12);
    ctx.fill();
  } else {
    // Midnight harbor reflection before countdown
    const night = ctx.createLinearGradient(0, 0, 0, h);
    night.addColorStop(0, "#0A0C12");
    night.addColorStop(0.55, "#18202D");
    night.addColorStop(0.58, "#29313F");
    night.addColorStop(1, "#0D1017");
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, w, h);

    // Distant pier lights & reflections
    const lights = [
      { x: 0.22, r: 8, c: "rgba(245, 208, 138, 0.85)" },
      { x: 0.35, r: 6, c: "rgba(241, 239, 234, 0.7)" },
      { x: 0.54, r: 9, c: "rgba(217, 93, 57, 0.85)" },
      { x: 0.71, r: 7, c: "rgba(245, 208, 138, 0.8)" },
      { x: 0.82, r: 5, c: "rgba(241, 239, 234, 0.6)" },
    ];
    for (const pt of lights) {
      const lx = w * pt.x;
      const ly = h * 0.56;
      const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 65);
      glow.addColorStop(0, pt.c);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(lx - 70, ly - 70, 140, 140);

      ctx.fillStyle = pt.c;
      for (let step = 0; step < 18; step += 1) {
        const ry = ly + 18 + step * 14;
        const rw = Math.max(4, pt.r * 2.4 - step * 0.6);
        ctx.globalAlpha = Math.max(0.06, 0.42 - step * 0.02);
        ctx.fillRect(lx - rw * 0.5, ry, rw, 4);
      }
      ctx.globalAlpha = 1;
    }

    // Subtle mist crescent moon
    ctx.fillStyle = "rgba(241, 239, 234, 0.82)";
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.22, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0F131C";
    ctx.beginPath();
    ctx.arc(w * 0.796, h * 0.212, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine archival silver-gelatin film grain
  const rand = createSeededRandom(202700 + variant * 31);
  ctx.fillStyle = "rgba(255, 255, 255, 0.032)";
  for (let i = 0; i < 2400; i += 1) {
    ctx.fillRect(rand() * w, rand() * h, 1.8, 1.8);
  }
  ctx.fillStyle = "rgba(10, 11, 14, 0.045)";
  for (let i = 0; i < 2400; i += 1) {
    ctx.fillRect(rand() * w, rand() * h, 1.8, 1.8);
  }

  return canvas.toDataURL("image/jpeg", 0.9);
}

let cachedPreviewContent: ChamberStageContent | null = null;

export function getPreviewChamberContent(): ChamberStageContent {
  if (cachedPreviewContent) return cachedPreviewContent;

  const photos: ChamberPhotoItem[] = [
    {
      id: "preview-photo-1",
      url: renderSamplePrintDataUrl(0),
      caption: "Dusk above the valley ridge",
      dateLabel: "01 · OCT 2026",
      contributorName: "Aarav",
    },
    {
      id: "preview-photo-2",
      url: renderSamplePrintDataUrl(1),
      caption: "Afternoon window light, atelier",
      dateLabel: "02 · NOV 2026",
      contributorName: "Meera",
    },
    {
      id: "preview-photo-3",
      url: renderSamplePrintDataUrl(2),
      caption: "Harbor reflections before midnight",
      dateLabel: "03 · DEC 2026",
      contributorName: "Kabir",
    },
  ];

  const notes: ChamberNoteItem[] = [
    {
      id: "preview-note-1",
      contributorName: "Aarav",
      dateLabel: "DEC 31 · 2026",
      envelopeStyle: "ivory-wax",
      message:
        "To the evenings we lingered longer than planned, the quiet walks home, and the small promises that carried us through 2026. ✨\n\nKeep this tucked somewhere safe—we made it to midnight.",
    },
  ];

  const wishes: ChamberWishItem[] = [
    {
      id: "preview-wish-1",
      contributorName: "Meera",
      starTone: "champagne-gold",
      wishText:
        "May 2027 bring unhurried mornings, honest creative work, and a table full of people who feel like home.",
    },
  ];

  cachedPreviewContent = { photos, notes, wishes };
  return cachedPreviewContent;
}
