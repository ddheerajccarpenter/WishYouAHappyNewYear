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

    const teeth = 108;
    const step = width / teeth;
    for (let i = 0; i < teeth; i += 1) {
      const x = i * step;
      const grad = ctx.createLinearGradient(x, 0, x + step, 0);
      grad.addColorStop(0, "#383838");
      grad.addColorStop(0.5, "#D6D6D6");
      grad.addColorStop(1, "#383838");
      ctx.fillStyle = grad;
      ctx.fillRect(x, 6, step, height - 12);
    }

    ctx.fillStyle = "rgba(255, 255, 255, 0.09)";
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

export function createDegreeBevelTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#C8C5BC";
    ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const medium = !major && deg % 15 === 0;
      const innerR = major ? 204 : medium ? 214 : 222;
      const outerR = 238;
      ctx.strokeStyle = major
        ? "rgba(22, 24, 29, 0.62)"
        : medium
          ? "rgba(22, 24, 29, 0.38)"
          : "rgba(22, 24, 29, 0.22)";
      ctx.lineWidth = major ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      ctx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createArchivalPhotoTexture(variant: 0 | 1 | 2 = 0): THREE.CanvasTexture {
  const w = 512;
  const h = 640;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#EFECE4";
    ctx.fillRect(0, 0, w, h);

    const px = 32;
    const py = 32;
    const pw = w - 64;
    const ph = 468;

    if (variant === 0) {
      const sky = ctx.createLinearGradient(0, py, 0, py + ph);
      sky.addColorStop(0, "#1E222A");
      sky.addColorStop(0.56, "#65645E");
      sky.addColorStop(1, "#AEA293");
      ctx.fillStyle = sky;
      ctx.fillRect(px, py, pw, ph);

      ctx.fillStyle = "#16181D";
      ctx.beginPath();
      ctx.moveTo(px, py + ph);
      ctx.lineTo(px, py + 296);
      ctx.lineTo(px + 140, py + 228);
      ctx.lineTo(px + 296, py + 288);
      ctx.lineTo(px + pw, py + 212);
      ctx.lineTo(px + pw, py + ph);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(217, 93, 57, 0.5)";
      ctx.beginPath();
      ctx.arc(px + 324, py + 208, 22, 0, Math.PI * 2);
      ctx.fill();
    } else if (variant === 1) {
      const wall = ctx.createLinearGradient(px, py, px + pw, py + ph);
      wall.addColorStop(0, "#D3CEC4");
      wall.addColorStop(1, "#8A877F");
      ctx.fillStyle = wall;
      ctx.fillRect(px, py, pw, ph);

      ctx.fillStyle = "rgba(245, 243, 238, 0.7)";
      ctx.beginPath();
      ctx.moveTo(px + 76, py);
      ctx.lineTo(px + 312, py);
      ctx.lineTo(px + 380, py + ph);
      ctx.lineTo(px + 32, py + ph);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#202228";
      ctx.fillRect(px, py + 336, pw, ph - 336);
    } else {
      const night = ctx.createLinearGradient(0, py, 0, py + ph);
      night.addColorStop(0, "#0E121B");
      night.addColorStop(0.55, "#232B3A");
      night.addColorStop(1, "#12151C");
      ctx.fillStyle = night;
      ctx.fillRect(px, py, pw, ph);

      ctx.fillStyle = "rgba(245, 208, 138, 0.78)";
      ctx.beginPath();
      ctx.arc(px + 230, py + 260, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    const rand = createSeededRandom(variant === 0 ? 101 : variant === 1 ? 202 : 303);
    ctx.fillStyle = "rgba(10, 11, 14, 0.045)";
    for (let i = 0; i < 820; i += 1) {
      ctx.fillRect(px + rand() * pw, py + rand() * ph, 2, 2);
    }

    ctx.fillStyle = "rgba(28, 28, 26, 0.58)";
    ctx.font = "500 20px ui-monospace, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillText(`0${variant + 1} · 2026`, 36, 566);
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

  const w = 512;
  const h = 640;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#EFECE4";
    ctx.fillRect(0, 0, w, h);

    const px = 30;
    const py = 30;
    const pw = w - 60;
    const ph = 472;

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
    ctx.font = "500 20px ui-monospace, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillText(indexLabel, 34, 566);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createArchivalBackTexture(label: string): THREE.CanvasTexture {
  const w = 512;
  const h = 640;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#E6E2D8";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(28, 28, 26, 0.14)";
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 40, w - 80, h - 80);

    ctx.fillStyle = "rgba(28, 28, 26, 0.62)";
    ctx.font = "500 20px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.fillText(label, w * 0.5, 290);
    ctx.fillStyle = "rgba(217, 93, 57, 0.72)";
    ctx.fillText("SEALED · 2027", w * 0.5, 340);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createLetterTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Warm cotton-rag stationery
    ctx.fillStyle = "#EFECE4";
    ctx.fillRect(0, 0, size, size);

    const rand = createSeededRandom(202702);
    ctx.fillStyle = "rgba(28, 28, 26, 0.036)";
    for (let i = 0; i < 900; i += 1) {
      ctx.fillRect(rand() * size, rand() * size, 3, 1.5);
    }

    // Crisp envelope lower pocket folds
    ctx.strokeStyle = "rgba(28, 28, 26, 0.14)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(24, size - 28);
    ctx.lineTo(size * 0.42, size * 0.56);
    ctx.moveTo(size - 24, size - 28);
    ctx.lineTo(size * 0.58, size * 0.56);
    ctx.moveTo(size * 0.42, size * 0.56);
    ctx.lineTo(size * 0.58, size * 0.56);
    ctx.stroke();

    ctx.fillStyle = "rgba(28, 28, 26, 0.46)";
    ctx.font = "500 18px ui-monospace, Menlo, monospace";
    ctx.textAlign = "right";
    ctx.fillText("DEC 2026", size - 36, size - 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createInnerLetterTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 640;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#EFECE4";
    ctx.fillRect(0, 0, w, h);

    const rand = createSeededRandom(202709);
    ctx.fillStyle = "rgba(28, 28, 26, 0.03)";
    for (let i = 0; i < 900; i += 1) {
      ctx.fillRect(rand() * w, rand() * h, 2, 1.5);
    }

    // Fine editorial border & mid-fold crease
    ctx.strokeStyle = "rgba(28, 28, 26, 0.12)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    ctx.strokeStyle = "rgba(28, 28, 26, 0.08)";
    ctx.beginPath();
    ctx.moveTo(28, h * 0.5);
    ctx.lineTo(w - 28, h * 0.5);
    ctx.stroke();

    // Subtle letter header & archival ink lines
    ctx.fillStyle = "rgba(217, 93, 57, 0.72)";
    ctx.font = "600 18px ui-monospace, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillText("CHAMBER 02 · ARCHIVAL NOTE", 52, 82);

    ctx.fillStyle = "rgba(28, 28, 26, 0.22)";
    const lineWidths = [0.76, 0.82, 0.68, 0.79, 0.54, 0.74, 0.62];
    lineWidths.forEach((ratio, idx) => {
      const ly = 148 + idx * 46;
      ctx.fillRect(52, ly, (w - 104) * ratio, 5);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createWaxSealReliefBump(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "#E8E8E8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 48, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#E8E8E8";
    ctx.font = "600 42px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("27", 64, 66);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createRadialContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    // Multi-stop Gaussian-like falloff dropping cleanly to 0 before bounds
    const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 118);
    grad.addColorStop(0.0, "rgba(0, 0, 0, 0.90)");
    grad.addColorStop(0.18, "rgba(0, 0, 0, 0.72)");
    grad.addColorStop(0.42, "rgba(0, 0, 0, 0.34)");
    grad.addColorStop(0.68, "rgba(0, 0, 0, 0.10)");
    grad.addColorStop(0.88, "rgba(0, 0, 0, 0.02)");
    grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
