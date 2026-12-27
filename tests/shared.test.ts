import { describe, expect, it } from "vitest";
import { computeCountdown } from "../src/client/lib/countdown";
import {
  clampPhotoIndex,
  getPreviewChamberContent,
  resolveOpenAttempt,
  stepPhotoIndex,
} from "../src/client/lib/chamberContent";
import {
  computeExplodeMechanics,
  detectDeviceProfile,
  stepAdaptiveDpr,
} from "../src/client/lib/deviceProfile";
import { DEFAULT_CUSTOMIZATION, CustomizationSchema } from "../src/shared/customization";
import { RELEASE_AT_ISO, RELEASE_AT_MS } from "../src/shared/constants";

describe("Shared customization & New Year 2027 countdown", () => {
  it("validates all 9 customization categories cleanly", () => {
    const parsed = CustomizationSchema.safeParse(DEFAULT_CUSTOMIZATION);
    expect(parsed.success).toBe(true);

    const invalid = CustomizationSchema.safeParse({
      ...DEFAULT_CUSTOMIZATION,
      environment: { ...DEFAULT_CUSTOMIZATION.environment, lightIntensity: 9 },
    });
    expect(invalid.success).toBe(false);
  });

  it("computes remaining time until Jan 1, 2027 12:00 AM IST accurately", () => {
    expect(RELEASE_AT_ISO).toBe("2026-12-31T18:30:00.000Z");
    expect(Date.parse("2027-01-01T00:00:00+05:30")).toBe(RELEASE_AT_MS);

    // Simulate server clock exactly 1 day, 2 hours, 3 minutes, 4 seconds before release
    const deltaMs = ((1 * 24 + 2) * 3600 + 3 * 60 + 4) * 1000;
    const simulatedServerNow = RELEASE_AT_MS - deltaMs;
    const offset = simulatedServerNow - Date.now();

    const snap = computeCountdown(RELEASE_AT_ISO, offset);
    expect(snap.isReached).toBe(false);
    expect(snap.days).toBe(1);
    expect(snap.hours).toBe(2);
    expect(snap.minutes).toBe(3);
    expect(snap.seconds).toBe(4);
  });

  it("reports reached with zero non-negative counters once authoritative clock passes release timestamp", () => {
    const offset = RELEASE_AT_MS + 3_725_000 - Date.now();
    const snap = computeCountdown(RELEASE_AT_ISO, offset);
    expect(snap.isReached).toBe(true);
    expect(snap.days).toBe(0);
    expect(snap.hours).toBe(0);
    expect(snap.minutes).toBe(0);
    expect(snap.seconds).toBe(0);
    expect(snap.totalRemainingMs).toBe(0);
  });

  it("enforces time-lock privacy guard and cycles chamber photo indices cleanly", () => {
    const lockedAttempt = resolveOpenAttempt(1, true);
    expect(lockedAttempt.allowed).toBe(false);
    expect(lockedAttempt.nextStage).toBe("inside");
    expect(lockedAttempt.lockMessage).toContain("Jan 1, 2027");

    const unlockedAttempt = resolveOpenAttempt(2, false);
    expect(unlockedAttempt.allowed).toBe(true);
    expect(unlockedAttempt.nextStage).toBe("opened");
    expect(unlockedAttempt.lockMessage).toBeNull();

    expect(resolveOpenAttempt(null, false).nextStage).toBe("overview");

    expect(clampPhotoIndex(-1, 3)).toBe(2);
    expect(stepPhotoIndex(2, 1, 3)).toBe(0);
    expect(stepPhotoIndex(0, -1, 3)).toBe(2);

    const preview = getPreviewChamberContent();
    expect(preview.photos.length).toBe(3);
    expect(preview.notes.length).toBe(1);
    expect(preview.wishes.length).toBe(1);
  });

  it("profiles device tiers, steps adaptive DPR cleanly, and computes two-stage bayonet explode mechanics", () => {
    const highProfile = detectDeviceProfile({
      hardwareConcurrency: 10,
      deviceMemoryGb: 16,
      devicePixelRatio: 2,
      gpuRenderer: "Apple M3 Pro",
      isCoarsePointer: false,
      viewportWidth: 1440,
      viewportHeight: 900,
    });
    expect(highProfile.tier).toBe("high");
    expect(highProfile.maxDpr).toBe(1.85);
    expect(highProfile.pbrTextureSize).toBe(1024);
    expect(highProfile.radialSegments).toBe(64);
    expect(highProfile.dustMoteCount).toBe(36);

    const balancedProfile = detectDeviceProfile({
      hardwareConcurrency: 6,
      deviceMemoryGb: 4,
      devicePixelRatio: 2,
      gpuRenderer: "Intel Iris Plus Graphics",
      isCoarsePointer: false,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(balancedProfile.tier).toBe("balanced");
    expect(balancedProfile.maxDpr).toBe(1.5);
    expect(balancedProfile.pbrTextureSize).toBe(512);
    expect(balancedProfile.radialSegments).toBe(48);
    expect(balancedProfile.dustMoteCount).toBe(24);

    const efficientProfile = detectDeviceProfile({
      hardwareConcurrency: 4,
      deviceMemoryGb: 2,
      devicePixelRatio: 3,
      gpuRenderer: "Mali-G52",
      isCoarsePointer: true,
      viewportWidth: 390,
      viewportHeight: 844,
    });
    expect(efficientProfile.tier).toBe("efficient");
    expect(efficientProfile.maxDpr).toBe(1.25);
    expect(efficientProfile.radialSegments).toBe(36);
    expect(efficientProfile.dustMoteCount).toBe(16);

    const softwareProfile = detectDeviceProfile({
      hardwareConcurrency: 16,
      deviceMemoryGb: 32,
      devicePixelRatio: 2,
      gpuRenderer: "Google SwiftShader",
    });
    expect(softwareProfile.tier).toBe("efficient");
    expect(softwareProfile.maxDpr).toBe(1);

    const stepped = stepAdaptiveDpr(1.75, 1.85, 38, 12);
    expect(stepped.steppedDown).toBe(true);
    expect(stepped.nextDpr).toBe(1.5);

    const steady = stepAdaptiveDpr(1.5, 1.85, 60, 6);
    expect(steady.steppedDown).toBe(false);
    expect(steady.nextDpr).toBe(1.5);

    // 0 -> 15% performs bayonet quarter-turn unlock before separation begins
    const atTenPct = computeExplodeMechanics(0.1);
    expect(atTenPct.bayonetPhase).toBeGreaterThan(0.5);
    expect(atTenPct.bayonetAngleRad).toBeGreaterThan(0);
    expect(atTenPct.separationPhase).toBe(0);

    const atFull = computeExplodeMechanics(1);
    expect(atFull.bayonetPhase).toBe(1);
    expect(atFull.bayonetAngleRad).toBeCloseTo(Math.PI / 10, 5);
    expect(atFull.separationPhase).toBe(1);
  });
});
