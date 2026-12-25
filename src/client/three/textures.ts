import * as THREE from "three";

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function createKnurlBumpTexture(): THREE.CanvasTexture {
  const width = 512;
  const height = 128;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, width, height);

    const teeth = 96;
    const step = width / teeth;
    for (let i = 0; i < teeth; i += 1) {
      const x = i * step;
      const grad = ctx.createLinearGradient(x, 0, x + step, 0);
      grad.addColorStop(0, "#404040");
      grad.addColorStop(0.5, "#C8C8C8");
      grad.addColorStop(1, "#404040");
      ctx.fillStyle = grad;
      ctx.fillRect(x, 8, step, height - 16);
    }

    // Subtle horizontal lathe turning lines on top/bottom bands
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    for (let y = 0; y < height; y += 3) {
      ctx.fillRect(0, y, width, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createArchivalPhotoTexture(variant: 0 | 1): THREE.CanvasTexture {
  const w = 256;
  const h = 320;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Tactile bone-paper Polaroid / archival print card
    ctx.fillStyle = "#EDE9DF";
    ctx.fillRect(0, 0, w, h);

    const px = 18;
    const py = 18;
    const pw = w - 36;
    const ph = 224;

    if (variant === 0) {
      // Quiet twilight ridge archival print
      const sky = ctx.createLinearGradient(0, py, 0, py + ph);
      sky.addColorStop(0, "#2B2F37");
      sky.addColorStop(0.56, "#696763");
      sky.addColorStop(1, "#A79C8E");
      ctx.fillStyle = sky;
      ctx.fillRect(px, py, pw, ph);

      ctx.fillStyle = "#1E2026";
      ctx.beginPath();
      ctx.moveTo(px, py + ph);
      ctx.lineTo(px, py + 150);
      ctx.lineTo(px + 68, py + 118);
      ctx.lineTo(px + 145, py + 146);
      ctx.lineTo(px + pw, py + 108);
      ctx.lineTo(px + pw, py + ph);
      ctx.closePath();
      ctx.fill();

      // Tiny warm dusk horizon gleam
      ctx.fillStyle = "rgba(217, 93, 57, 0.36)";
      ctx.beginPath();
      ctx.arc(px + 162, py + 106, 11, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Architectural shadow & window light print
      const wall = ctx.createLinearGradient(px, py, px + pw, py + ph);
      wall.addColorStop(0, "#C7C2B7");
      wall.addColorStop(1, "#8A877F");
      ctx.fillStyle = wall;
      ctx.fillRect(px, py, pw, ph);

      ctx.fillStyle = "rgba(241, 239, 234, 0.62)";
      ctx.beginPath();
      ctx.moveTo(px + 38, py);
      ctx.lineTo(px + 156, py);
      ctx.lineTo(px + 190, py + ph);
      ctx.lineTo(px + 16, py + ph);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#26282D";
      ctx.fillRect(px, py + 168, pw, ph - 168);
    }

    // Fine archival film grain
    const rand = createSeededRandom(variant === 0 ? 101 : 202);
    ctx.fillStyle = "rgba(10, 11, 14, 0.05)";
    for (let i = 0; i < 420; i += 1) {
      ctx.fillRect(px + rand() * pw, py + rand() * ph, 1.5, 1.5);
    }

    // Subtle archival ink stamp on bottom chin
    ctx.fillStyle = "rgba(28, 28, 26, 0.55)";
    ctx.font = "500 11px ui-monospace, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillText(variant === 0 ? "FIG. 01 — 2026" : "FIG. 02 — 2026", 20, 276);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export async function createPhotoTextureFromUrl(
  url: string,
  indexLabel: string,
): Promise<THREE.CanvasTexture> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to load image for 3D print"));
    img.src = url;
  });

  const w = 256;
  const h = 320;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#EDE9DF";
    ctx.fillRect(0, 0, w, h);

    const px = 16;
    const py = 16;
    const pw = w - 32;
    const ph = 228;

    // Cover-crop uploaded photograph into the miniature archival frame
    const imgRatio = img.width / Math.max(img.height, 1);
    const frameRatio = pw / ph;
    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;

    if (imgRatio > frameRatio) {
      sw = img.height * frameRatio;
      sx = (img.width - sw) * 0.5;
    } else {
      sh = img.width / frameRatio;
      sy = (img.height - sh) * 0.5;
    }

    ctx.drawImage(img, sx, sy, sw, sh, px, py, pw, ph);

    ctx.fillStyle = "rgba(28, 28, 26, 0.58)";
    ctx.font = "500 11px ui-monospace, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillText(indexLabel, 18, 276);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createLetterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#EDE9DF";
    ctx.fillRect(0, 0, size, size);

    // Subtle paper fiber
    const rand = createSeededRandom(202702);
    ctx.fillStyle = "rgba(28, 28, 26, 0.035)";
    for (let i = 0; i < 320; i += 1) {
      ctx.fillRect(rand() * size, rand() * size, 2, 1);
    }

    // Subtle fold crease across center
    const crease = ctx.createLinearGradient(0, 122, 0, 134);
    crease.addColorStop(0, "rgba(28, 28, 26, 0)");
    crease.addColorStop(0.5, "rgba(28, 28, 26, 0.14)");
    crease.addColorStop(1, "rgba(28, 28, 26, 0)");
    ctx.fillStyle = crease;
    ctx.fillRect(0, 122, size, 12);

    // Subtle archival rule lines
    ctx.strokeStyle = "rgba(28, 28, 26, 0.12)";
    ctx.lineWidth = 1;
    for (let y = 48; y <= 104; y += 18) {
      ctx.beginPath();
      ctx.moveTo(28, y);
      ctx.lineTo(228, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createFloorFalloffTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Black outer floor ensures alphaMap hits exact 0.0 well before geometry perimeter
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 86);
    grad.addColorStop(0, "rgb(92, 92, 92)");
    grad.addColorStop(0.28, "rgb(48, 48, 48)");
    grad.addColorStop(0.62, "rgb(14, 14, 14)");
    grad.addColorStop(1, "rgb(0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
