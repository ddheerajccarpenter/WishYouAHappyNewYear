import { describe, expect, it } from "vitest";
import { computeCountdown } from "../src/client/lib/countdown";
import {
  clampPhotoIndex,
  getPreviewChamberContent,
  resolveOpenAttempt,
  stepPhotoIndex,
} from "../src/client/lib/chamberContent";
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
});
