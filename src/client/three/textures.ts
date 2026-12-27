import * as THREE from "three";

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export interface PbrMapPair {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface DegreeBevelMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export interface VellumMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export interface WaxSealMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext("2d")];
}

function configureTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  options: { srgb?: boolean; repeatX?: number; repeatY?: number; wrapT?: THREE.Wrapping } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (options.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = options.wrapT ?? THREE.RepeatWrapping;
  if (options.repeatX !== undefined || options.repeatY !== undefined) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createDiamondKnurlMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): PbrMapPair {
  const w = pbrSize;
  const h = Math.round(pbrSize / 4);
  const [bumpCanvas, bCtx] = makeCanvas(w, h);
  const [roughCanvas, rCtx] = makeCanvas(w, h);

  if (bCtx && rCtx) {
    bCtx.fillStyle = "#525252";
    bCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = "#8C8C8C";
    rCtx.fillRect(0, 0, w, h);

    // Diamond cross-hatch knurl grid
    const pitch = w / 72;
    bCtx.lineWidth = Math.max(1.5, pitch * 0.32);
    rCtx.lineWidth = Math.max(1.5, pitch * 0.3);

    for (let x = -h; x < w + h; x += pitch) {
      bCtx.strokeStyle = "#DBDBDB";
      bCtx.beginPath();
      bCtx.moveTo(x, 0);
      bCtx.lineTo(x + h, h);
      bCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(x + h, 0);
      bCtx.lineTo(x, h);
      bCtx.stroke();

      // Raised diamond peaks catch specular polish (darker roughness = glossier peaks)
      rCtx.strokeStyle = "#3E3E3E";
      rCtx.beginPath();
      rCtx.moveTo(x, 0);
      rCtx.lineTo(x + h, h);
      rCtx.stroke();

      rCtx.beginPath();
      rCtx.moveTo(x + h, 0);
      rCtx.lineTo(x, h);
      rCtx.stroke();
    }

    // Fine circumferential lathe micro-grooves
    bCtx.fillStyle = "rgba(255, 255, 255, 0.08)";
    for (let y = 0; y < h; y += 3) {
      bCtx.fillRect(0, y, w, 1);
    }
  }

  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, {
      repeatX: 2,
      repeatY: 1,
      wrapT: THREE.ClampToEdgeWrapping,
    }),
    roughnessMap: configureTex(roughCanvas, anisotropy, {
      repeatX: 2,
      repeatY: 1,
      wrapT: THREE.ClampToEdgeWrapping,
    }),
  };
}

export function createRadialLatheMetalMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): PbrMapPair {
  const size = pbrSize;
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (bCtx && rCtx) {
    const cx = size / 2;
    const cy = size / 2;
    const rand = createSeededRandom(202711);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#565656";
    rCtx.fillRect(0, 0, size, size);

    const ringCount = size >= 1024 ? 260 : 150;
    for (let i = 1; i < ringCount; i += 1) {
      const r = (i / ringCount) * (size * 0.49);
      const tone = 110 + Math.round(rand() * 42);
      const rTone = 62 + Math.round(rand() * 46);
      bCtx.strokeStyle = `rgb(${tone},${tone},${tone})`;
      bCtx.lineWidth = 1 + rand() * 0.8;
      bCtx.beginPath();
      bCtx.arc(cx, cy, r, 0, Math.PI * 2);
      bCtx.stroke();

      rCtx.strokeStyle = `rgb(${rTone},${rTone},${rTone})`;
      rCtx.lineWidth = 1;
      rCtx.beginPath();
      rCtx.arc(cx, cy, r, 0, Math.PI * 2);
      rCtx.stroke();
    }
  }

  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, { wrapT: THREE.ClampToEdgeWrapping }),
    roughnessMap: configureTex(roughCanvas, anisotropy, { wrapT: THREE.ClampToEdgeWrapping }),
  };
}

export function createBeadblastedMetalMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): PbrMapPair {
  const size = Math.min(pbrSize, 512);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (bCtx && rCtx) {
    const rand = createSeededRandom(202721);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#626262";
    rCtx.fillRect(0, 0, size, size);

    const specks = size * 18;
    for (let i = 0; i < specks; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const v = 104 + Math.round(rand() * 48);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(x, y, 1.5, 1.5);

      const rv = 78 + Math.round(rand() * 48);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, 1.5, 1.5);
    }

    // Subtle circumferential lathe sheen for crown cylinder feel
    for (let y = 0; y < size; y += 3) {
      const alpha = 0.04 + rand() * 0.04;
      bCtx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      bCtx.fillRect(0, y, size, 1);
    }
  }

  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, { repeatX: 2, repeatY: 2 }),
    roughnessMap: configureTex(roughCanvas, anisotropy, { repeatX: 2, repeatY: 2 }),
  };
}

export function createLinearBrushedMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): PbrMapPair {
  const size = Math.min(pbrSize, 512);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (bCtx && rCtx) {
    const rand = createSeededRandom(202731);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#484848";
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < size * 2; i += 1) {
      const x = rand() * size;
      const len = 40 + rand() * (size * 0.7);
      const y = rand() * size;
      const b = 104 + Math.round(rand() * 48);
      const r = 46 + Math.round(rand() * 44);
      bCtx.fillStyle = `rgb(${b},${b},${b})`;
      bCtx.fillRect(x, y, 1, len);
      rCtx.fillStyle = `rgb(${r},${r},${r})`;
      rCtx.fillRect(x, y, 1, len);
    }
  }

  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, { repeatX: 2, repeatY: 3 }),
    roughnessMap: configureTex(roughCanvas, anisotropy, { repeatX: 2, repeatY: 3 }),
  };
}

export function createDegreeBevelMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): DegreeBevelMaps {
  const size = pbrSize;
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);

  if (aCtx && bCtx) {
    const scale = size / 512;
    aCtx.fillStyle = "#CFCBC2";
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#909090";
    bCtx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;

    // Fine radial brushed grain on visible bevel band (r ~ 206..256 out of 256)
    const rand = createSeededRandom(202741);
    for (let r = 205 * scale; r <= 255 * scale; r += 1.8 * scale) {
      const v = 198 + Math.round(rand() * 16);
      aCtx.strokeStyle = `rgb(${v},${v - 2},${v - 6})`;
      aCtx.lineWidth = scale;
      aCtx.beginPath();
      aCtx.arc(cx, cy, r, 0, Math.PI * 2);
      aCtx.stroke();
    }

    // Precision horological degree ticks mapped inside RingGeometry radial band
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const medium = !major && deg % 15 === 0;
      const innerR = (major ? 228 : medium ? 235 : 241) * scale;
      const outerR = 252 * scale;

      aCtx.strokeStyle = major
        ? "rgba(18, 20, 26, 0.82)"
        : medium
          ? "rgba(18, 20, 26, 0.56)"
          : "rgba(18, 20, 26, 0.34)";
      aCtx.lineWidth = (major ? 2.1 : 1.15) * scale;
      aCtx.beginPath();
      aCtx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      aCtx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      aCtx.stroke();

      // Recessed etched bump lines
      bCtx.strokeStyle = major ? "#2C2C2C" : medium ? "#4D4D4D" : "#6A6A6A";
      bCtx.lineWidth = (major ? 2.2 : 1.2) * scale;
      bCtx.beginPath();
      bCtx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      bCtx.lineTo(cx + Math.cos(rad) * outerR, cy + Math.sin(rad) * outerR);
      bCtx.stroke();
    }

    // Etched cardinal indices: 00, 15, 30, 45 & 2026 -> 2027 inscription
    const labels: Array<[number, string]> = [
      [0, "15"],
      [90, "30"],
      [180, "45"],
      [270, "00"],
    ];
    aCtx.font = `600 ${Math.round(11 * scale)}px ui-monospace, Menlo, monospace`;
    aCtx.textAlign = "center";
    aCtx.textBaseline = "middle";
    bCtx.font = aCtx.font;
    bCtx.textAlign = "center";
    bCtx.textBaseline = "middle";

    for (const [deg, txt] of labels) {
      const rad = (deg * Math.PI) / 180;
      const r = 219 * scale;
      const tx = cx + Math.cos(rad) * r;
      const ty = cy + Math.sin(rad) * r;
      aCtx.save();
      aCtx.translate(tx, ty);
      aCtx.rotate(rad + Math.PI / 2);
      aCtx.fillStyle = "rgba(18, 20, 26, 0.84)";
      aCtx.fillText(txt, 0, 0);
      aCtx.restore();

      bCtx.save();
      bCtx.translate(tx, ty);
      bCtx.rotate(rad + Math.PI / 2);
      bCtx.fillStyle = "#2E2E2E";
      bCtx.fillText(txt, 0, 0);
      bCtx.restore();
    }

    // Micro inscription at 45 deg & 225 deg
    const inscriptions: Array<[number, string]> = [
      [45, "2026 → 2027"],
      [225, "IST 00:00"],
    ];
    aCtx.font = `600 ${Math.round(8.5 * scale)}px ui-monospace, Menlo, monospace`;
    bCtx.font = aCtx.font;
    for (const [deg, txt] of inscriptions) {
      const rad = (deg * Math.PI) / 180;
      const r = 220 * scale;
      aCtx.save();
      aCtx.translate(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
      aCtx.rotate(rad + Math.PI / 2);
      aCtx.fillStyle = "rgba(24, 26, 32, 0.68)";
      aCtx.fillText(txt, 0, 0);
      aCtx.restore();

      bCtx.save();
      bCtx.translate(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
      bCtx.rotate(rad + Math.PI / 2);
      bCtx.fillStyle = "#3E3E3E";
      bCtx.fillText(txt, 0, 0);
      bCtx.restore();
    }
  }

  return {
    map: configureTex(albedoCanvas, anisotropy, {
      srgb: true,
      wrapT: THREE.ClampToEdgeWrapping,
    }),
    bumpMap: configureTex(bumpCanvas, anisotropy, {
      wrapT: THREE.ClampToEdgeWrapping,
    }),
  };
}

export function createFrostedGlassLipMap(pbrSize: 512 | 1024 = 512, anisotropy = 4): THREE.CanvasTexture {
  const size = Math.min(pbrSize, 512);
  const [canvas, ctx] = makeCanvas(size, 64);
  if (ctx) {
    const rand = createSeededRandom(202751);
    ctx.fillStyle = "#929292";
    ctx.fillRect(0, 0, size, 64);
    for (let i = 0; i < size * 6; i += 1) {
      const v = 118 + Math.round(rand() * 72);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(rand() * size, rand() * 64, 2, 1.5);
    }
  }
  return configureTex(canvas, anisotropy, {
    repeatX: 4,
    repeatY: 1,
    wrapT: THREE.ClampToEdgeWrapping,
  });
}

export function createPhotoPaperPbrMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): PbrMapPair {
  const w = pbrSize;
  const h = Math.round(pbrSize * 1.25);
  const [bumpCanvas, bCtx] = makeCanvas(w, h);
  const [roughCanvas, rCtx] = makeCanvas(w, h);

  if (bCtx && rCtx) {
    const scale = w / 512;
    const rand = createSeededRandom(202761);

    // Outer cotton-paper border: tactile grain & high matte roughness (~0.88)
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = "#DFDFDF";
    rCtx.fillRect(0, 0, w, h);

    const fiberCount = Math.round(2800 * scale);
    for (let i = 0; i < fiberCount; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const v = 108 + Math.round(rand() * 44);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(x, y, 2 * scale, 1.4 * scale);
    }

    // Inner photo emulsion window: much smoother satin sheen (~0.28 roughness)
    const px = 30 * scale;
    const py = 30 * scale;
    const pw = w - 60 * scale;
    const ph = 472 * scale;
    rCtx.fillStyle = "#484848";
    rCtx.fillRect(px, py, pw, ph);

    // Subtle inset emulsion plate step on bump
    bCtx.strokeStyle = "#5C5C5C";
    bCtx.lineWidth = 2 * scale;
    bCtx.strokeRect(px, py, pw, ph);
  }

  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, { wrapT: THREE.ClampToEdgeWrapping }),
    roughnessMap: configureTex(roughCanvas, anisotropy, { wrapT: THREE.ClampToEdgeWrapping }),
  };
}

export function createLaidLinenMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): PbrMapPair {
  const size = Math.min(pbrSize, 512);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (bCtx && rCtx) {
    const rand = createSeededRandom(202771);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#DCDCDC";
    rCtx.fillRect(0, 0, size, size);

    // Fine horizontal laid-linen ribs + vertical chain lines
    for (let y = 0; y < size; y += 4) {
      bCtx.fillStyle = y % 8 === 0 ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.09)";
      bCtx.fillRect(0, y, size, 1.5);
    }
    for (let x = 0; x < size; x += 28) {
      bCtx.fillStyle = "rgba(255,255,255,0.08)";
      bCtx.fillRect(x, 0, 1.5, size);
    }
    for (let i = 0; i < 1600; i += 1) {
      const v = 114 + Math.round(rand() * 32);
      bCtx.fillStyle = `rgb(${v},${v},${v})`;
      bCtx.fillRect(rand() * size, rand() * size, 3, 1);
      const rv = 195 + Math.round(rand() * 45);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(rand() * size, rand() * size, 3, 1);
    }
  }

  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, { repeatX: 2, repeatY: 2 }),
    roughnessMap: configureTex(roughCanvas, anisotropy, { repeatX: 2, repeatY: 2 }),
  };
}

export function createVellumFiberMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): VellumMaps {
  const size = Math.min(pbrSize, 512);
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (aCtx && bCtx && rCtx) {
    const rand = createSeededRandom(202781);
    aCtx.fillStyle = "#F4EFE5";
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#B8B8B8";
    rCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1200; i += 1) {
      const x1 = rand() * size;
      const y1 = rand() * size;
      const len = 8 + rand() * 22;
      const ang = rand() * Math.PI * 2;
      const x2 = x1 + Math.cos(ang) * len;
      const y2 = y1 + Math.sin(ang) * len;

      aCtx.strokeStyle = rand() > 0.5 ? "rgba(255,255,255,0.22)" : "rgba(182,168,144,0.16)";
      aCtx.lineWidth = 0.9;
      aCtx.beginPath();
      aCtx.moveTo(x1, y1);
      aCtx.lineTo(x2, y2);
      aCtx.stroke();

      const bv = 114 + Math.round(rand() * 32);
      bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      bCtx.moveTo(x1, y1);
      bCtx.lineTo(x2, y2);
      bCtx.stroke();
    }
  }

  return {
    map: configureTex(albedoCanvas, anisotropy, { srgb: true }),
    bumpMap: configureTex(bumpCanvas, anisotropy),
    roughnessMap: configureTex(roughCanvas, anisotropy),
  };
}

export function createSpunBrassMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): PbrMapPair {
  const size = Math.min(pbrSize, 512);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (bCtx && rCtx) {
    const cx = size / 2;
    const cy = size / 2;
    const rand = createSeededRandom(202791);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#4A4A4A";
    rCtx.fillRect(0, 0, size, size);

    for (let r = 4; r < size * 0.49; r += 2.5) {
      const b = 112 + Math.round(rand() * 32);
      const rg = 46 + Math.round(rand() * 38);
      bCtx.strokeStyle = `rgb(${b},${b},${b})`;
      bCtx.lineWidth = 1.1;
      bCtx.beginPath();
      bCtx.arc(cx, cy, r, 0, Math.PI * 2);
      bCtx.stroke();

      rCtx.strokeStyle = `rgb(${rg},${rg},${rg})`;
      rCtx.lineWidth = 1.1;
      rCtx.beginPath();
      rCtx.arc(cx, cy, r, 0, Math.PI * 2);
      rCtx.stroke();
    }
  }

  return {
    bumpMap: configureTex(bumpCanvas, anisotropy),
    roughnessMap: configureTex(roughCanvas, anisotropy),
  };
}

export function createWaxSealMaps(anisotropy = 4): WaxSealMaps {
  const size = 256;
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (aCtx && bCtx && rCtx) {
    // Grayscale relief albedo multiplied by vermilion #D95D39 material color
    aCtx.fillStyle = "#C6C6C6";
    aCtx.fillRect(0, 0, size, size);
    const basinGrad = aCtx.createRadialGradient(128, 128, 18, 128, 128, 92);
    basinGrad.addColorStop(0.0, "#B2B2B2");
    basinGrad.addColorStop(0.82, "#A0A0A0");
    basinGrad.addColorStop(1.0, "#DCDCDC");
    aCtx.fillStyle = basinGrad;
    aCtx.beginPath();
    aCtx.arc(128, 128, 92, 0, Math.PI * 2);
    aCtx.fill();

    bCtx.fillStyle = "#484848";
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#686868";
    rCtx.fillRect(0, 0, size, size);

    // Outer raised wax lip + sculpted inner ring
    aCtx.strokeStyle = "#F4F4F4";
    aCtx.lineWidth = 14;
    aCtx.beginPath();
    aCtx.arc(128, 128, 102, 0, Math.PI * 2);
    aCtx.stroke();

    aCtx.strokeStyle = "#E4E4E4";
    aCtx.lineWidth = 5;
    aCtx.beginPath();
    aCtx.arc(128, 128, 78, 0, Math.PI * 2);
    aCtx.stroke();

    bCtx.strokeStyle = "#F8F8F8";
    bCtx.lineWidth = 14;
    bCtx.beginPath();
    bCtx.arc(128, 128, 102, 0, Math.PI * 2);
    bCtx.stroke();

    bCtx.strokeStyle = "#D4D4D4";
    bCtx.lineWidth = 5;
    bCtx.beginPath();
    bCtx.arc(128, 128, 78, 0, Math.PI * 2);
    bCtx.stroke();

    // Raised crest ridges are glossier (lower roughness) than recessed basin
    rCtx.strokeStyle = "#202020";
    rCtx.lineWidth = 14;
    rCtx.beginPath();
    rCtx.arc(128, 128, 102, 0, Math.PI * 2);
    rCtx.stroke();

    aCtx.font = "600 84px Georgia, serif";
    aCtx.textAlign = "center";
    aCtx.textBaseline = "middle";
    // Subtle dark embossed shadow under 27 relief
    aCtx.fillStyle = "#7D7D7D";
    aCtx.fillText("27", 130, 135);
    aCtx.fillStyle = "#FAFAFA";
    aCtx.fillText("27", 128, 132);

    bCtx.fillStyle = "#FFFFFF";
    bCtx.font = aCtx.font;
    bCtx.textAlign = "center";
    bCtx.textBaseline = "middle";
    bCtx.fillText("27", 128, 132);

    rCtx.fillStyle = "#1B1B1B";
    rCtx.font = aCtx.font;
    rCtx.textAlign = "center";
    rCtx.textBaseline = "middle";
    rCtx.fillText("27", 128, 132);
  }

  return {
    map: configureTex(albedoCanvas, anisotropy, { srgb: true, wrapT: THREE.ClampToEdgeWrapping }),
    bumpMap: configureTex(bumpCanvas, anisotropy, { wrapT: THREE.ClampToEdgeWrapping }),
    roughnessMap: configureTex(roughCanvas, anisotropy, { wrapT: THREE.ClampToEdgeWrapping }),
  };
}

export function createDustMoteTexture(): THREE.CanvasTexture {
  const size = 64;
  const [canvas, ctx] = makeCanvas(size, size);
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    grad.addColorStop(0.0, "rgba(241, 239, 234, 1.0)");
    grad.addColorStop(0.35, "rgba(220, 228, 240, 0.52)");
    grad.addColorStop(0.75, "rgba(200, 212, 230, 0.12)");
    grad.addColorStop(1.0, "rgba(200, 212, 230, 0.0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createArchivalPhotoTexture(variant: 0 | 1 | 2 = 0, anisotropy = 4): THREE.CanvasTexture {
  const w = 512;
  const h = 640;
  const [canvas, ctx] = makeCanvas(w, h);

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

  return configureTex(canvas, anisotropy, { srgb: true, wrapT: THREE.ClampToEdgeWrapping });
}

export async function createPhotoTextureFromUrl(
  url: string,
  indexLabel: string,
  anisotropy = 4,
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
  const [canvas, ctx] = makeCanvas(w, h);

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

  return configureTex(canvas, anisotropy, { srgb: true, wrapT: THREE.ClampToEdgeWrapping });
}

export function createArchivalBackTexture(label: string, anisotropy = 4): THREE.CanvasTexture {
  const w = 512;
  const h = 640;
  const [canvas, ctx] = makeCanvas(w, h);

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

  return configureTex(canvas, anisotropy, { srgb: true, wrapT: THREE.ClampToEdgeWrapping });
}

export function createLetterTexture(pbrSize: 512 | 1024 = 512, anisotropy = 4): THREE.CanvasTexture {
  const size = pbrSize;
  const [canvas, ctx] = makeCanvas(size, size);

  if (ctx) {
    const scale = size / 512;
    ctx.fillStyle = "#EFECE4";
    ctx.fillRect(0, 0, size, size);

    const rand = createSeededRandom(202702);
    ctx.fillStyle = "rgba(28, 28, 26, 0.036)";
    for (let i = 0; i < 1100 * scale; i += 1) {
      ctx.fillRect(rand() * size, rand() * size, 3 * scale, 1.5 * scale);
    }

    // Realistic folded V-flap shadow cast onto the lower stationery pocket
    const shadowGrad = ctx.createLinearGradient(0, 0, 0, size * 0.56);
    shadowGrad.addColorStop(0.0, "rgba(22, 22, 24, 0.08)");
    shadowGrad.addColorStop(0.65, "rgba(22, 22, 24, 0.03)");
    shadowGrad.addColorStop(1.0, "rgba(22, 22, 24, 0.0)");
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size * 0.5, size * 0.56);
    ctx.lineTo(size, 0);
    ctx.closePath();
    ctx.fill();

    // Crisp envelope lower pocket folds
    ctx.strokeStyle = "rgba(28, 28, 26, 0.16)";
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.moveTo(24 * scale, size - 28 * scale);
    ctx.lineTo(size * 0.42, size * 0.56);
    ctx.moveTo(size - 24 * scale, size - 28 * scale);
    ctx.lineTo(size * 0.58, size * 0.56);
    ctx.moveTo(size * 0.42, size * 0.56);
    ctx.lineTo(size * 0.58, size * 0.56);
    ctx.stroke();

    ctx.fillStyle = "rgba(28, 28, 26, 0.48)";
    ctx.font = `500 ${Math.round(18 * scale)}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = "right";
    ctx.fillText("DEC 2026", size - 36 * scale, size - 34 * scale);
  }

  return configureTex(canvas, anisotropy, { srgb: true, wrapT: THREE.ClampToEdgeWrapping });
}

export function createInnerLetterTexture(pbrSize: 512 | 1024 = 512, anisotropy = 4): THREE.CanvasTexture {
  const w = pbrSize;
  const h = Math.round(pbrSize * 1.25);
  const [canvas, ctx] = makeCanvas(w, h);

  if (ctx) {
    const scale = w / 512;
    ctx.fillStyle = "#EFECE4";
    ctx.fillRect(0, 0, w, h);

    const rand = createSeededRandom(202709);
    ctx.fillStyle = "rgba(28, 28, 26, 0.03)";
    for (let i = 0; i < 900 * scale; i += 1) {
      ctx.fillRect(rand() * w, rand() * h, 2 * scale, 1.5 * scale);
    }

    ctx.strokeStyle = "rgba(28, 28, 26, 0.12)";
    ctx.lineWidth = 1.5 * scale;
    ctx.strokeRect(28 * scale, 28 * scale, w - 56 * scale, h - 56 * scale);

    ctx.strokeStyle = "rgba(28, 28, 26, 0.09)";
    ctx.beginPath();
    ctx.moveTo(28 * scale, h * 0.5);
    ctx.lineTo(w - 28 * scale, h * 0.5);
    ctx.stroke();

    ctx.fillStyle = "rgba(217, 93, 57, 0.72)";
    ctx.font = `600 ${Math.round(18 * scale)}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = "left";
    ctx.fillText("CHAMBER 02 · ARCHIVAL NOTE", 52 * scale, 82 * scale);

    ctx.fillStyle = "rgba(28, 28, 26, 0.22)";
    const lineWidths = [0.76, 0.82, 0.68, 0.79, 0.54, 0.74, 0.62];
    lineWidths.forEach((ratio, idx) => {
      const ly = (148 + idx * 46) * scale;
      ctx.fillRect(52 * scale, ly, (w - 104 * scale) * ratio, 5 * scale);
    });
  }

  return configureTex(canvas, anisotropy, { srgb: true, wrapT: THREE.ClampToEdgeWrapping });
}

export function createRadialContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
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
