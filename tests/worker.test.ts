import { describe, expect, it } from "vitest";
import { SELF } from "cloudflare:test";
import { DEFAULT_CUSTOMIZATION } from "../src/shared/customization";
import { RELEASE_AT_ISO } from "../src/shared/constants";

// Minimal valid 1x1 PNG bytes
const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

function extractCookie(setCookieHeader: string | null, name: string): string | null {
  if (!setCookieHeader) return null;
  const parts = setCookieHeader.split(",");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return trimmed.split(";")[0];
    }
  }
  return null;
}

describe("Wish You a Happy New Year 2027 — Worker API", () => {
  it("serves healthcheck and authoritative New Year 2027 greeting", async () => {
    const healthRes = await SELF.fetch("https://example.com/api/health");
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as { ok: boolean; dbOk: boolean; r2Ok: boolean; releaseAt: string };
    expect(health.ok).toBe(true);
    expect(health.dbOk).toBe(true);
    expect(health.r2Ok).toBe(true);
    expect(health.releaseAt).toBe(RELEASE_AT_ISO);

    const greetingRes = await SELF.fetch("https://example.com/api/public/greeting");
    expect(greetingRes.status).toBe(200);
    const greeting = (await greetingRes.json()) as { greeting: { headline: string } };
    expect(greeting.greeting.headline).toContain("Some moments deserve to stay");
  });

  it("enforces full capsule lifecycle, privacy gating, R2 media uploads, owner recovery, and admin reveal", { timeout: 75_000 }, async () => {
    // 1. Create capsule without user account
    const createRes = await SELF.fetch("https://example.com/api/capsules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        capsuleType: "gift",
        creatorName: "Aarav",
        recipientName: "Meera",
        greetingMessage: "To all the golden evenings of 2026.",
        customization: DEFAULT_CUSTOMIZATION,
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      capsule: { id: string; recipientName: string; isUnlocked: boolean };
      shareToken: string;
      ownerRecoveryCode: string;
    };
    expect(created.capsule.recipientName).toBe("Meera");
    expect(created.capsule.isUnlocked).toBe(false);
    expect(created.ownerRecoveryCode).toMatch(/^NY27-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    // 2. Public invitation hides owner secret & private collection before release
    const inviteRes = await SELF.fetch(`https://example.com/api/invitations/${created.shareToken}`);
    expect(inviteRes.status).toBe(200);
    const inviteText = await inviteRes.text();
    expect(inviteText).not.toContain(created.ownerRecoveryCode);

    const lockedCollectionRes = await SELF.fetch(
      `https://example.com/api/invitations/${created.shareToken}/collection`,
    );
    expect(lockedCollectionRes.status).toBe(403);
    const lockedJson = (await lockedCollectionRes.json()) as { code: string };
    expect(lockedJson.code).toBe("CAPSULE_LOCKED");

    // 3. Reject invalid fake image bytes on memory upload
    const badForm = new FormData();
    badForm.append("displayName", "Kabir");
    badForm.append("isAnonymous", "false");
    badForm.append("photos", new File([new TextEncoder().encode("not-an-image")], "fake.png", { type: "image/png" }));
    const badUploadRes = await SELF.fetch(
      `https://example.com/api/invitations/${created.shareToken}/memories`,
      { method: "POST", body: badForm },
    );
    expect(badUploadRes.status).toBe(400);

    // 4. Reject > 2 photos on memory upload
    const tooManyForm = new FormData();
    tooManyForm.append("displayName", "Kabir");
    tooManyForm.append("photos", new File([VALID_PNG_BYTES], "1.png", { type: "image/png" }));
    tooManyForm.append("photos", new File([VALID_PNG_BYTES], "2.png", { type: "image/png" }));
    tooManyForm.append("photos", new File([VALID_PNG_BYTES], "3.png", { type: "image/png" }));
    const tooManyRes = await SELF.fetch(
      `https://example.com/api/invitations/${created.shareToken}/memories`,
      { method: "POST", body: tooManyForm },
    );
    expect(tooManyRes.status).toBe(400);

    // 5. Submit valid 2-photo Memory Page, Mystery Box, and Wish Jar entry
    const goodForm = new FormData();
    goodForm.append("displayName", "Kabir");
    goodForm.append("isAnonymous", "false");
    goodForm.append("memoryDate", "2026-11-14");
    goodForm.append("photos", new File([VALID_PNG_BYTES], "lake.png", { type: "image/png" }));
    goodForm.append("captions", "Evening lights by the lake");
    goodForm.append("photos", new File([VALID_PNG_BYTES], "coffee.png", { type: "image/png" }));
    goodForm.append("captions", "Late November coffee");

    const memRes = await SELF.fetch(
      `https://example.com/api/invitations/${created.shareToken}/memories`,
      { method: "POST", body: goodForm },
    );
    expect(memRes.status).toBe(201);
    const memData = (await memRes.json()) as { photoCount: number; counts: { memories: number; photos: number } };
    expect(memData.photoCount).toBe(2);
    expect(memData.counts.photos).toBe(2);

    const mysteryRes = await SELF.fetch(
      `https://example.com/api/invitations/${created.shareToken}/mystery-boxes`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: "Riya",
          isAnonymous: true,
          message: "Keep smiling into 2027!",
          envelopeStyle: "gold-seal",
        }),
      },
    );
    expect(mysteryRes.status).toBe(201);

    // Reject duplicate Mystery Box submission from the same contributor/message
    const dupMysteryRes = await SELF.fetch(
      `https://example.com/api/invitations/${created.shareToken}/mystery-boxes`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: "Riya",
          isAnonymous: true,
          message: "Keep smiling into 2027!",
          envelopeStyle: "gold-seal",
        }),
      },
    );
    expect(dupMysteryRes.status).toBe(409);
    const dupMysteryJson = (await dupMysteryRes.json()) as { code: string };
    expect(dupMysteryJson.code).toBe("DUPLICATE_SUBMISSION");

    const wishRes = await SELF.fetch(
      `https://example.com/api/invitations/${created.shareToken}/wishes`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: "Dev",
          isAnonymous: false,
          wishText: "May 2027 bring calm mornings and bold journeys.",
          starTone: "champagne-gold",
        }),
      },
    );
    expect(wishRes.status).toBe(201);

    // Reject duplicate Wish submission from the same contributor/text
    const dupWishRes = await SELF.fetch(
      `https://example.com/api/invitations/${created.shareToken}/wishes`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: "Dev",
          isAnonymous: false,
          wishText: "May 2027 bring calm mornings and bold journeys.",
          starTone: "champagne-gold",
        }),
      },
    );
    expect(dupWishRes.status).toBe(409);
    const dupWishJson = (await dupWishRes.json()) as { code: string };
    expect(dupWishJson.code).toBe("DUPLICATE_SUBMISSION");

    // 6. Owner recovery with wrong key fails, right key authenticates & updates customization
    const badRecover = await SELF.fetch("https://example.com/api/owner/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recoveryCode: "NY27-AAAA-BBBB-CCCC" }),
    });
    expect(badRecover.status).toBe(401);

    const goodRecover = await SELF.fetch("https://example.com/api/owner/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recoveryCode: created.ownerRecoveryCode }),
    });
    expect(goodRecover.status).toBe(200);
    const ownerCookie = extractCookie(goodRecover.headers.get("Set-Cookie"), "ny27_owner");
    expect(ownerCookie).toBeTruthy();

    const ownerPatch = await SELF.fetch("https://example.com/api/owner/capsule", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: ownerCookie!,
      },
      body: JSON.stringify({
        customization: {
          ...DEFAULT_CUSTOMIZATION,
          material: "silver",
          memoryPresentation: "polaroid",
        },
      }),
    });
    expect(ownerPatch.status).toBe(200);

    // 7. Rotate share token -> old token explicitly returns 410 INVITATION_REVOKED, bogus returns 404
    const rotateRes = await SELF.fetch("https://example.com/api/owner/capsule/rotate-link", {
      method: "POST",
      headers: { Cookie: ownerCookie! },
    });
    expect(rotateRes.status).toBe(200);
    const rotated = (await rotateRes.json()) as { shareToken: string };
    expect(rotated.shareToken).not.toBe(created.shareToken);

    const oldInviteRes = await SELF.fetch(`https://example.com/api/invitations/${created.shareToken}`);
    expect(oldInviteRes.status).toBe(410);
    const oldInviteJson = (await oldInviteRes.json()) as { code: string };
    expect(oldInviteJson.code).toBe("INVITATION_REVOKED");

    const invalidInviteRes = await SELF.fetch("https://example.com/api/invitations/nonexistent-token-xyz");
    expect(invalidInviteRes.status).toBe(404);
    const invalidInviteJson = (await invalidInviteRes.json()) as { code: string };
    expect(invalidInviteJson.code).toBe("INVITATION_INVALID");

    // 8. Admin login (email + passcode + max 2 concurrent pages), overview, security logs, and post-release R2 media
    const unauthAdmin = await SELF.fetch("https://example.com/api/admin/overview");
    expect(unauthAdmin.status).toBe(401);

    const badAdminLogin = await SELF.fetch("https://example.com/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Tab-Id": "tab-bad" },
      body: JSON.stringify({ email: "wrong@carpenter.com", passcode: "dheerajcarpenter@c", tabId: "tab-bad" }),
    });
    expect(badAdminLogin.status).toBe(401);

    const adminLoginRes = await SELF.fetch("https://example.com/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Admin-Tab-Id": "tab-1" },
      body: JSON.stringify({
        email: "dheeraj@carpenter.com",
        passcode: "dheerajcarpenter@c",
        tabId: "tab-1",
      }),
    });
    expect(adminLoginRes.status).toBe(200);
    const adminLoginJson = (await adminLoginRes.json()) as {
      authenticated: boolean;
      activePages: number;
      maxPages: number;
    };
    expect(adminLoginJson.authenticated).toBe(true);
    expect(adminLoginJson.activePages).toBe(1);
    expect(adminLoginJson.maxPages).toBe(2);
    const adminCookie = extractCookie(adminLoginRes.headers.get("Set-Cookie"), "ny27_admin");
    expect(adminCookie).toBeTruthy();

    // Second admin page succeeds
    const tab2LoginRes = await SELF.fetch("https://example.com/api/admin/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie!,
        "X-Admin-Tab-Id": "tab-2",
      },
      body: JSON.stringify({
        email: "dheeraj@carpenter.com",
        passcode: "dheerajcarpenter@c",
        tabId: "tab-2",
      }),
    });
    expect(tab2LoginRes.status).toBe(200);
    const tab2Json = (await tab2LoginRes.json()) as { activePages: number };
    expect(tab2Json.activePages).toBe(2);

    // Third concurrent admin page is blocked with 429 ADMIN_PAGE_LIMIT
    const tab3BlockedRes = await SELF.fetch("https://example.com/api/admin/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Tab-Id": "tab-3",
      },
      body: JSON.stringify({
        email: "dheeraj@carpenter.com",
        passcode: "dheerajcarpenter@c",
        tabId: "tab-3",
      }),
    });
    expect(tab3BlockedRes.status).toBe(429);
    const tab3BlockedJson = (await tab3BlockedRes.json()) as { code: string; maxPages: number };
    expect(tab3BlockedJson.code).toBe("ADMIN_PAGE_LIMIT");
    expect(tab3BlockedJson.maxPages).toBe(2);

    // Closing tab-2 frees a slot so tab-3 can open
    const closeTab2Res = await SELF.fetch("https://example.com/api/admin/tab-close", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie!,
        "X-Admin-Tab-Id": "tab-2",
      },
      body: JSON.stringify({ tabId: "tab-2" }),
    });
    expect(closeTab2Res.status).toBe(200);

    const tab3RetryRes = await SELF.fetch("https://example.com/api/admin/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie!,
        "X-Admin-Tab-Id": "tab-3",
      },
      body: JSON.stringify({
        email: "dheeraj@carpenter.com",
        passcode: "dheerajcarpenter@c",
        tabId: "tab-3",
      }),
    });
    expect(tab3RetryRes.status).toBe(200);

    const overviewRes = await SELF.fetch("https://example.com/api/admin/overview", {
      headers: { Cookie: adminCookie!, "X-Admin-Tab-Id": "tab-1" },
    });
    expect(overviewRes.status).toBe(200);
    const overview = (await overviewRes.json()) as {
      totals: { capsules: number; memoryPhotos: number; mysteryBoxes: number; wishes: number };
    };
    expect(overview.totals.capsules).toBeGreaterThanOrEqual(1);
    expect(overview.totals.memoryPhotos).toBeGreaterThanOrEqual(2);
    expect(overview.totals.mysteryBoxes).toBeGreaterThanOrEqual(1);
    expect(overview.totals.wishes).toBeGreaterThanOrEqual(1);

    // Unlock capsule via Admin QA control to verify post-release collection & R2 image streaming
    const unlockPatch = await SELF.fetch(`https://example.com/api/admin/capsules/${created.capsule.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie!,
        "X-Admin-Tab-Id": "tab-1",
      },
      body: JSON.stringify({ unlockAt: new Date(Date.now() - 60_000).toISOString() }),
    });
    expect(unlockPatch.status).toBe(200);

    const unlockedRes = await SELF.fetch(
      `https://example.com/api/invitations/${rotated.shareToken}/collection`,
    );
    expect(unlockedRes.status).toBe(200);
    const collection = (await unlockedRes.json()) as {
      isUnlocked: boolean;
      memories: Array<{ photos: Array<{ url: string; caption: string }> }>;
      mysteryBoxes: Array<{ contributorName: string; message: string }>;
      wishes: Array<{ wishText: string }>;
    };
    expect(collection.isUnlocked).toBe(true);
    expect(collection.memories[0].photos.length).toBe(2);
    expect(collection.mysteryBoxes[0].contributorName).toBe("Anonymous");
    expect(collection.mysteryBoxes[0].message).toBe("Keep smiling into 2027!");
    expect(collection.wishes[0].wishText).toContain("2027");

    // Fetch streamed PNG directly from R2 via release-gated media endpoint
    const mediaRes = await SELF.fetch(`https://example.com${collection.memories[0].photos[0].url}`);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get("Content-Type")).toBe("image/png");
    const streamedBytes = new Uint8Array(await mediaRes.arrayBuffer());
    expect(streamedBytes.byteLength).toBe(VALID_PNG_BYTES.byteLength);

    // Check security logs captured auth & upload events
    const logsRes = await SELF.fetch("https://example.com/api/admin/security-logs", {
      headers: { Cookie: adminCookie!, "X-Admin-Tab-Id": "tab-1" },
    });
    expect(logsRes.status).toBe(200);
    const logsData = (await logsRes.json()) as { items: Array<{ event_type: string }> };
    const eventTypes = new Set(logsData.items.map((l) => l.event_type));
    expect(eventTypes.has("capsule.created")).toBe(true);
    expect(eventTypes.has("owner.auth_failed")).toBe(true);
    expect(eventTypes.has("owner.auth_success")).toBe(true);
    expect(eventTypes.has("upload.rejected")).toBe(true);
  });
});
