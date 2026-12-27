export type DeviceTier = "high" | "balanced" | "efficient";

export interface DeviceQualityProfile {
  tier: DeviceTier;
  maxDpr: number;
  pbrTextureSize: 512 | 1024;
  radialSegments: 36 | 48 | 64;
  pmremSize: 128 | 192 | 256;
  dustMoteCount: 16 | 24 | 36;
  maxAnisotropy: number;
  isCoarsePointer: boolean;
  isMobileViewport: boolean;
  reducedMotion: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  gpuRenderer: string;
}

export interface DeviceProbeInput {
  hardwareConcurrency?: number;
  deviceMemoryGb?: number | null;
  devicePixelRatio?: number;
  gpuRenderer?: string;
  isCoarsePointer?: boolean;
  viewportWidth?: number;
  viewportHeight?: number;
  reducedMotion?: boolean;
}

const SOFTWARE_GPU_RE = /swiftshader|llvmpipe|softpipe|microsoft basic/i;
const HIGH_PERF_GPU_RE = /apple m\d|apple gpu|nvidia|geforce|rtx|gtx|radeon rx|radeon pro|arc /i;
const LOW_MOBILE_GPU_RE = /mali-g5|mali-t|adreno\s*\(tm\)\s*5|adreno\s*\(tm\)\s*61|powervr/i;

export function detectDeviceProfile(input: DeviceProbeInput = {}): DeviceQualityProfile {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  const win = typeof window !== "undefined" ? window : undefined;

  const hardwareConcurrency =
    input.hardwareConcurrency ??
    (typeof nav?.hardwareConcurrency === "number" && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : 4);

  const rawMem =
    input.deviceMemoryGb !== undefined
      ? input.deviceMemoryGb
      : typeof (nav as (Navigator & { deviceMemory?: unknown }) | undefined)?.deviceMemory === "number"
        ? ((nav as Navigator & { deviceMemory: number }).deviceMemory ?? null)
        : null;
  const deviceMemoryGb = rawMem !== null && rawMem > 0 ? rawMem : null;

  const dpr = input.devicePixelRatio ?? (win?.devicePixelRatio || 1);
  const gpuRenderer = input.gpuRenderer ?? "";
  const isCoarsePointer =
    input.isCoarsePointer ??
    (win?.matchMedia?.("(pointer: coarse)")?.matches ?? false);
  const viewportWidth = input.viewportWidth ?? (win?.innerWidth || 1440);
  const viewportHeight = input.viewportHeight ?? (win?.innerHeight || 900);
  const isMobileViewport = Math.min(viewportWidth, viewportHeight) < 768;
  const reducedMotion =
    input.reducedMotion ??
    (win?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false);

  const isSoftwareGpu = SOFTWARE_GPU_RE.test(gpuRenderer);
  const isHighPerfGpu = HIGH_PERF_GPU_RE.test(gpuRenderer);
  const isLowMobileGpu = LOW_MOBILE_GPU_RE.test(gpuRenderer);

  let tier: DeviceTier = "balanced";

  if (
    isSoftwareGpu ||
    (deviceMemoryGb !== null && deviceMemoryGb <= 2) ||
    isLowMobileGpu ||
    ((isCoarsePointer || isMobileViewport) && hardwareConcurrency <= 4 && !isHighPerfGpu)
  ) {
    tier = "efficient";
  } else if (
    !isSoftwareGpu &&
    (isHighPerfGpu || hardwareConcurrency >= 8) &&
    (deviceMemoryGb === null || deviceMemoryGb >= 8) &&
    (!isCoarsePointer || isHighPerfGpu)
  ) {
    tier = "high";
  }

  if (tier === "high") {
    return {
      tier,
      maxDpr: Math.min(Math.max(dpr, 1), 1.85),
      pbrTextureSize: 1024,
      radialSegments: 64,
      pmremSize: 256,
      dustMoteCount: 36,
      maxAnisotropy: 8,
      isCoarsePointer,
      isMobileViewport,
      reducedMotion,
      hardwareConcurrency,
      deviceMemoryGb,
      gpuRenderer,
    };
  }

  if (tier === "balanced") {
    return {
      tier,
      maxDpr: Math.min(Math.max(dpr, 1), 1.5),
      pbrTextureSize: 512,
      radialSegments: 48,
      pmremSize: 192,
      dustMoteCount: 24,
      maxAnisotropy: 4,
      isCoarsePointer,
      isMobileViewport,
      reducedMotion,
      hardwareConcurrency,
      deviceMemoryGb,
      gpuRenderer,
    };
  }

  return {
    tier: "efficient",
    maxDpr: isSoftwareGpu ? 1 : Math.min(Math.max(dpr, 1), 1.25),
    pbrTextureSize: 512,
    radialSegments: 36,
    pmremSize: 128,
    dustMoteCount: 16,
    maxAnisotropy: 2,
    isCoarsePointer,
    isMobileViewport,
    reducedMotion,
    hardwareConcurrency,
    deviceMemoryGb,
    gpuRenderer,
  };
}

export function stepAdaptiveDpr(
  currentDpr: number,
  maxDpr: number,
  avgFps: number,
  avgWorkMs: number,
): { nextDpr: number; steppedDown: boolean } {
  if (avgFps < 45 || avgWorkMs > 15) {
    const stepped = Math.max(1, Number((currentDpr - 0.25).toFixed(2)));
    return {
      nextDpr: Math.min(maxDpr, stepped),
      steppedDown: stepped < currentDpr - 0.01,
    };
  }
  return { nextDpr: currentDpr, steppedDown: false };
}

/**
 * Computes two-stage mechanical Swiss horology explode progress:
 * - `0.00 -> 0.15`: bayonet quarter-turn unlock (18° = 0.314 rad) & collar unseat
 * - `0.15 -> 1.00`: smooth axial separation along Y
 */
export function computeExplodeMechanics(progress: number): {
  bayonetPhase: number;
  bayonetAngleRad: number;
  separationPhase: number;
} {
  const clamped = Math.min(1, Math.max(0, progress));
  const bayonetT = Math.min(1, clamped / 0.15);
  const bayonetPhase = bayonetT * bayonetT * (3 - 2 * bayonetT);
  const sepT = clamped <= 0.15 ? 0 : (clamped - 0.15) / 0.85;
  const separationPhase = sepT * sepT * (3 - 2 * sepT);
  return {
    bayonetPhase,
    bayonetAngleRad: bayonetPhase * (Math.PI / 10), // 18 degrees
    separationPhase,
  };
}

export function triggerMicroHaptic(durationMs = 8): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    if (!window.matchMedia?.("(pointer: coarse)")?.matches) return;
    navigator.vibrate?.(durationMs);
  } catch {
    // Ignore vibration errors on unsupported browsers
  }
}
