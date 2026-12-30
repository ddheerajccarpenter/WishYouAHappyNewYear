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
  normalMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

export interface DegreeBevelMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

export interface VellumMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

export interface WaxSealMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

export interface FrostedLipMaps {
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

export interface MetalPatinaMaps {
  map: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
}

export interface CeramicGlazeMaps {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

export interface DerivedMapOptions {
  repeatX?: number;
  repeatY?: number;
  wrapS?: THREE.Wrapping;
  wrapT?: THREE.Wrapping;
  maxSize?: number;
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
  options: {
    srgb?: boolean;
    repeatX?: number;
    repeatY?: number;
    wrapS?: THREE.Wrapping;
    wrapT?: THREE.Wrapping;
  } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (options.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = options.wrapS ?? THREE.RepeatWrapping;
  tex.wrapT = options.wrapT ?? THREE.RepeatWrapping;
  if (options.repeatX !== undefined || options.repeatY !== undefined) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createFlatDataTexture(
  fill: string,
  anisotropy: number,
  options: DerivedMapOptions = {},
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(4, 4);
  if (ctx) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 4, 4);
  }
  return configureTex(canvas, anisotropy, {
    repeatX: options.repeatX,
    repeatY: options.repeatY,
    wrapS: options.wrapS,
    wrapT: options.wrapT,
  });
}

function extractHeightField(
  heightCanvas: HTMLCanvasElement,
  maxSize: number,
): { data: Uint8ClampedArray; width: number; height: number } | null {
  const longest = Math.max(heightCanvas.width, heightCanvas.height);
  const scale = Math.min(1, maxSize / Math.max(1, longest));
  const width = Math.max(2, Math.round(heightCanvas.width * scale));
  const height = Math.max(2, Math.round(heightCanvas.height * scale));
  const [, ctx] = makeCanvas(width, height);
  if (!ctx) return null;
  ctx.drawImage(heightCanvas, 0, 0, heightCanvas.width, heightCanvas.height, 0, 0, width, height);
  try {
    const image = ctx.getImageData(0, 0, width, height);
    return { data: image.data, width, height };
  } catch {
    return null;
  }
}

/**
 * Derives a tangent-space OpenGL normal map (linear color space, never sRGB) from a
 * grayscale height canvas using a wrap-aware Sobel kernel.
 */
export function createNormalMapFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy = 4,
  options: DerivedMapOptions = {},
): THREE.CanvasTexture {
  const extracted = extractHeightField(heightCanvas, options.maxSize ?? 512);
  if (!extracted) return createFlatDataTexture("#8080FF", anisotropy, options);
  const { data, width, height } = extracted;
  const [canvas, ctx] = makeCanvas(width, height);
  if (!ctx) return createFlatDataTexture("#8080FF", anisotropy, options);

  const heights = new Float32Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    const p = i * 4;
    heights[i] = (data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114) / 255;
  }

  const wrapS = (options.wrapS ?? THREE.RepeatWrapping) !== THREE.ClampToEdgeWrapping;
  const wrapT = (options.wrapT ?? THREE.RepeatWrapping) !== THREE.ClampToEdgeWrapping;
  const sample = (x: number, y: number): number => {
    const sx = wrapS ? ((x % width) + width) % width : x < 0 ? 0 : x >= width ? width - 1 : x;
    const sy = wrapT ? ((y % height) + height) % height : y < 0 ? 0 : y >= height ? height - 1 : y;
    return heights[sy * width + sx];
  };

  const out = ctx.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const tl = sample(x - 1, y - 1);
      const tc = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const ml = sample(x - 1, y);
      const mr = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const bc = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const gx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) / 8;
      const gy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) / 8;
      const nx = -gx * strength;
      const ny = gy * strength;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const p = (y * width + x) * 4;
      out.data[p] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out.data[p + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out.data[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out.data[p + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);

  return configureTex(canvas, anisotropy, {
    repeatX: options.repeatX,
    repeatY: options.repeatY,
    wrapS: options.wrapS,
    wrapT: options.wrapT,
  });
}

/**
 * Derives a linear-space cavity ambient-occlusion map from a height canvas: recessed
 * grooves and pores darken while raised ridges stay at full white.
 */
export function createAoMapFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy = 4,
  options: DerivedMapOptions = {},
): THREE.CanvasTexture {
  const extracted = extractHeightField(heightCanvas, options.maxSize ?? 256);
  if (!extracted) return createFlatDataTexture("#FFFFFF", anisotropy, options);
  const { data, width, height } = extracted;
  const [canvas, ctx] = makeCanvas(width, height);
  if (!ctx) return createFlatDataTexture("#FFFFFF", anisotropy, options);

  const heights = new Float32Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    const p = i * 4;
    heights[i] = (data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114) / 255;
  }

  const wrapS = (options.wrapS ?? THREE.RepeatWrapping) !== THREE.ClampToEdgeWrapping;
  const wrapT = (options.wrapT ?? THREE.RepeatWrapping) !== THREE.ClampToEdgeWrapping;

  const offsets: Array<[number, number]> = [
    [-2, 0],
    [2, 0],
    [0, -2],
    [0, 2],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  const out = ctx.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const center = heights[y * width + x];
      let avg = 0;
      for (const [dx, dy] of offsets) {
        const oy = wrapT ? ((y + dy) % height + height) % height : Math.min(height - 1, Math.max(0, y + dy));
        const ox = wrapS ? ((x + dx) % width + width) % width : Math.min(width - 1, Math.max(0, x + dx));
        avg += heights[oy * width + ox];
      }
      avg /= offsets.length;
      const cavity = Math.max(0, avg - center);
      const ao = Math.max(0.32, 1 - cavity * strength);
      const v = Math.round(ao * 255);
      const p = (y * width + x) * 4;
      out.data[p] = v;
      out.data[p + 1] = v;
      out.data[p + 2] = v;
      out.data[p + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);

  return configureTex(canvas, anisotropy, {
    repeatX: options.repeatX,
    repeatY: options.repeatY,
    wrapS: options.wrapS,
    wrapT: options.wrapT,
  });
}

/**
 * Shared micro-brushed alloy patina maps: an sRGB albedo modulation layer and a
 * linear metalness polishing map for primary metals and trim.
 */
export function createMetalPatinaMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): MetalPatinaMaps {
  const size = Math.min(pbrSize, 512);
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [metalCanvas, mCtx] = makeCanvas(size, size);

  if (aCtx && mCtx) {
    const rand = createSeededRandom(2027311);
    aCtx.fillStyle = "#EFEFEF";
    aCtx.fillRect(0, 0, size, size);
    mCtx.fillStyle = "#F4F4F4";
    mCtx.fillRect(0, 0, size, size);

    // Long faint directional polish streaks
    for (let i = 0; i < Math.round(size * 2.4); i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const len = size * (0.16 + rand() * 0.5);
      const bright = rand() > 0.48;
      aCtx.fillStyle = bright
        ? `rgba(255,255,255,${(0.05 + rand() * 0.08).toFixed(3)})`
        : `rgba(146,144,140,${(0.03 + rand() * 0.05).toFixed(3)})`;
      aCtx.fillRect(x, y, len, 0.9);
      mCtx.fillStyle = bright
        ? `rgba(255,255,255,${(0.06 + rand() * 0.08).toFixed(3)})`
        : `rgba(168,168,168,${(0.05 + rand() * 0.08).toFixed(3)})`;
      mCtx.fillRect(x, y, len, 0.9);
    }

    // Soft workshop handling smudges / oxide clouds
    for (let i = 0; i < 12; i += 1) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = size * (0.08 + rand() * 0.16);
      const dark = rand() > 0.5;
      const grad = aCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, dark ? "rgba(128,126,122,0.10)" : "rgba(255,255,255,0.10)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(cx, cy, r, 0, Math.PI * 2);
      aCtx.fill();

      const mGrad = mCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
      mGrad.addColorStop(0, dark ? "rgba(176,176,176,0.16)" : "rgba(255,255,255,0.12)");
      mGrad.addColorStop(1, "rgba(255,255,255,0)");
      mCtx.fillStyle = mGrad;
      mCtx.beginPath();
      mCtx.arc(cx, cy, r, 0, Math.PI * 2);
      mCtx.fill();
    }

    // Hairline handling scratches
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const ang = rand() * Math.PI;
      const len = size * (0.04 + rand() * 0.1);
      aCtx.strokeStyle = "rgba(255,255,255,0.18)";
      aCtx.lineWidth = 0.7;
      aCtx.beginPath();
      aCtx.moveTo(x, y);
      aCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      aCtx.stroke();

      mCtx.strokeStyle = "rgba(120,120,120,0.35)";
      mCtx.lineWidth = 0.7;
      mCtx.beginPath();
      mCtx.moveTo(x, y);
      mCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      mCtx.stroke();
    }
  }

  return {
    map: configureTex(albedoCanvas, anisotropy, { srgb: true, repeatX: 2, repeatY: 2 }),
    metalnessMap: configureTex(metalCanvas, anisotropy, { repeatX: 2, repeatY: 2 }),
  };
}

/**
 * Glazed stoneware maps for the ceramic capsule finish: warm mineral speckles,
 * hand-thrown throwing rings, glaze pooling roughness, and orange-peel micro relief.
 */
export function createCeramicGlazeMaps(
  pbrSize: 512 | 1024 = 512,
  anisotropy = 4,
): CeramicGlazeMaps {
  const size = Math.min(pbrSize, 512);
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [heightCanvas, hCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (aCtx && hCtx && rCtx) {
    const rand = createSeededRandom(2027321);
    aCtx.fillStyle = "#E9E4D9";
    aCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = "#808080";
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#626262";
    rCtx.fillRect(0, 0, size, size);

    // Subtle horizontal throwing rings
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin((y / size) * Math.PI * 14) * 0.5 + 0.5;
      const alpha = 0.03 + wave * 0.05;
      hCtx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      hCtx.fillRect(0, y, size, 1);
      rCtx.fillStyle = wave > 0.5 ? "rgba(32,32,32,0.35)" : "rgba(255,255,255,0.16)";
      rCtx.fillRect(0, y, size, 1);
    }

    // Mineral iron speckles
    for (let i = 0; i < size * 14; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.6 + rand() * 1.4;
      const warm = rand() > 0.35;
      aCtx.fillStyle = warm
        ? `rgba(122,104,84,${(0.1 + rand() * 0.22).toFixed(3)})`
        : `rgba(255,252,246,${(0.12 + rand() * 0.22).toFixed(3)})`;
      aCtx.beginPath();
      aCtx.arc(x, y, r, 0, Math.PI * 2);
      aCtx.fill();
      hCtx.fillStyle = warm ? "rgba(70,70,70,0.28)" : "rgba(178,178,178,0.22)";
      hCtx.beginPath();
      hCtx.arc(x, y, r, 0, Math.PI * 2);
      hCtx.fill();
      rCtx.fillStyle = warm ? "rgba(255,255,255,0.26)" : "rgba(70,70,70,0.24)";
      rCtx.beginPath();
      rCtx.arc(x, y, r, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Soft glaze pooling clouds
    for (let i = 0; i < 16; i += 1) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = size * (0.06 + rand() * 0.14);
      const bright = rand() > 0.45;
      const grad = rCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, bright ? "rgba(255,255,255,0.28)" : "rgba(30,30,30,0.24)");
      grad.addColorStop(1, "rgba(128,128,128,0)");
      rCtx.fillStyle = grad;
      rCtx.beginPath();
      rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  const repeatOpts: DerivedMapOptions = { repeatX: 2, repeatY: 2 };
  return {
    map: configureTex(albedoCanvas, anisotropy, { srgb: true, repeatX: 2, repeatY: 2 }),
    roughnessMap: configureTex(roughCanvas, anisotropy, { repeatX: 2, repeatY: 2 }),
    normalMap: createNormalMapFromHeight(heightCanvas, 3.2, anisotropy, {
      ...repeatOpts,
      maxSize: 512,
    }),
    aoMap: createAoMapFromHeight(heightCanvas, 2.2, anisotropy, {
      ...repeatOpts,
      maxSize: 256,
    }),
  };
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

  const opts: DerivedMapOptions = {
    repeatX: 2,
    repeatY: 1,
    wrapT: THREE.ClampToEdgeWrapping,
  };
  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, opts),
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 5.2, anisotropy, opts),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.4, anisotropy, opts),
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

  const opts: DerivedMapOptions = { wrapT: THREE.ClampToEdgeWrapping };
  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, opts),
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 6.5, anisotropy, opts),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.6, anisotropy, opts),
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

  const opts: DerivedMapOptions = { repeatX: 2, repeatY: 2 };
  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, opts),
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 6.0, anisotropy, opts),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.4, anisotropy, opts),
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

  const opts: DerivedMapOptions = { repeatX: 2, repeatY: 3 };
  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, opts),
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 5.2, anisotropy, opts),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.2, anisotropy, opts),
  };
}

export function createDegreeBevelMaps(pbrSize: 512 | 1024 = 512, anisotropy = 4): DegreeBevelMaps {
  const size = pbrSize;
  const [albedoCanvas, aCtx] = makeCanvas(size, size);
  const [bumpCanvas, bCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  if (aCtx && bCtx && rCtx) {
    const scale = size / 512;
    aCtx.fillStyle = "#CFCBC2";
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#909090";
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = "#4A4A4A";
    rCtx.fillRect(0, 0, size, size);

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

      const rv = 62 + Math.round(rand() * 34);
      rCtx.strokeStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.lineWidth = scale;
      rCtx.beginPath();
      rCtx.arc(cx, cy, r, 0, Math.PI * 2);
      rCtx.stroke();
    }

    // Fine circular brushing across the whole bevel ring
    for (let r = 0; r <= 255 * scale; r += 3.2 * scale) {
      const rv = 66 + Math.round(rand() * 22);
      rCtx.strokeStyle = `rgba(${rv},${rv},${rv},0.55)`;
      rCtx.lineWidth = scale;
      rCtx.beginPath();
      rCtx.arc(cx, cy, r, 0, Math.PI * 2);
      rCtx.stroke();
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

  const opts: DerivedMapOptions = { wrapT: THREE.ClampToEdgeWrapping };
  return {
    map: configureTex(albedoCanvas, anisotropy, { ...opts, srgb: true }),
    bumpMap: configureTex(bumpCanvas, anisotropy, opts),
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 5.0, anisotropy, opts),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.4, anisotropy, opts),
  };
}

export function createFrostedGlassLipMaps(
  pbrSize: 512 | 1024 = 512,
  anisotropy = 4,
): FrostedLipMaps {
  const size = Math.min(pbrSize, 512);
  const height = 64;
  const [roughCanvas, rCtx] = makeCanvas(size, height);
  const [bumpCanvas, bCtx] = makeCanvas(size, height);
  if (rCtx && bCtx) {
    const rand = createSeededRandom(202751);
    rCtx.fillStyle = "#929292";
    rCtx.fillRect(0, 0, size, height);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, height);
    for (let i = 0; i < size * 6; i += 1) {
      const v = 118 + Math.round(rand() * 72);
      const x = rand() * size;
      const y = rand() * height;
      rCtx.fillStyle = `rgb(${v},${v},${v})`;
      rCtx.fillRect(x, y, 2, 1.5);
      const bv = 112 + Math.round(rand() * 34);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 2, 1.5);
    }
  }
  const opts: DerivedMapOptions = {
    repeatX: 4,
    repeatY: 1,
    wrapT: THREE.ClampToEdgeWrapping,
    maxSize: 512,
  };
  return {
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 3.6, anisotropy, opts),
  };
}

export function createFrostedGlassLipMap(
  pbrSize: 512 | 1024 = 512,
  anisotropy = 4,
): THREE.CanvasTexture {
  return createFrostedGlassLipMaps(pbrSize, anisotropy).roughnessMap;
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

  const opts: DerivedMapOptions = { wrapT: THREE.ClampToEdgeWrapping };
  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, opts),
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 4.5, anisotropy, { ...opts, repeatX: 1, repeatY: 1 }),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.0, anisotropy, { ...opts, repeatX: 1, repeatY: 1 }),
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

  const opts: DerivedMapOptions = { repeatX: 2, repeatY: 2 };
  return {
    bumpMap: configureTex(bumpCanvas, anisotropy, opts),
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 5.0, anisotropy, opts),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.0, anisotropy, opts),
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
    normalMap: createNormalMapFromHeight(bumpCanvas, 5.0, anisotropy),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.0, anisotropy),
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
    normalMap: createNormalMapFromHeight(bumpCanvas, 5.6, anisotropy),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.2, anisotropy),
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

  const opts: DerivedMapOptions = { wrapT: THREE.ClampToEdgeWrapping };
  return {
    map: configureTex(albedoCanvas, anisotropy, { ...opts, srgb: true }),
    bumpMap: configureTex(bumpCanvas, anisotropy, opts),
    roughnessMap: configureTex(roughCanvas, anisotropy, opts),
    normalMap: createNormalMapFromHeight(bumpCanvas, 5.2, anisotropy, opts),
    aoMap: createAoMapFromHeight(bumpCanvas, 2.0, anisotropy, opts),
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
