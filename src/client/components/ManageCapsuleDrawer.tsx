import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Ban,
  Check,
  Copy,
  Download,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Unlock,
} from "lucide-react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { CANONICAL_URL, LIMITS } from "../../shared/constants";
import type { OwnerCapsuleResponse } from "../../shared/contracts";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import {
  ApiError,
  deleteOwnerContribution,
  fetchOwnerCapsule,
  ownerLogout,
  recoverOwnerCapsule,
  restoreOwnerShareLink,
  revokeOwnerShareLink,
  rotateOwnerShareLink,
  updateOwnerCapsule,
} from "../lib/api";
import { downloadInvitationCard, downloadRecoveryCard } from "../lib/cards";
import {
  DANGER_SMOKED_GLASS,
  PRIMARY_VERMILION_GLASS,
  SECONDARY_SMOKED_GLASS,
} from "../lib/glassProps";
import { useThreeStage } from "../three/ThreeStageProvider";
import { CapsuleCustomizer } from "./CapsuleCustomizer";
import { UnlockedCollectionViewer } from "./ContributionFlows";
import { CountdownDisplay } from "./CountdownDisplay";
import { InviteQrCard } from "./InviteQrCard";
import { StatusNotice, StudioDrawer } from "./MotionPrimitives";

export function ManageCapsuleDrawer({
  isOpen,
  initialCode,
  onClose,
}: {
  isOpen: boolean;
  initialCode?: string | null;
  onClose: () => void;
}) {
  const { setCapsuleCustomization, setDrawerOpen } = useThreeStage();
  const wasOpenRef = useRef(false);

  const [checkingSession, setCheckingSession] = useState(true);
  const [recoveryInput, setRecoveryInput] = useState(initialCode ?? "");
  const [lastVerifiedCode, setLastVerifiedCode] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [ownerData, setOwnerData] = useState<OwnerCapsuleResponse | null>(null);
  const [draftRecipient, setDraftRecipient] = useState("");
  const [draftGreeting, setDraftGreeting] = useState("");
  const [draftCustomization, setDraftCustomization] = useState<CapsuleCustomization | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const hydrateDraft = useCallback((data: OwnerCapsuleResponse) => {
    setOwnerData(data);
    setDraftRecipient(data.capsule.recipientName);
    setDraftGreeting(data.capsule.greetingMessage);
    setDraftCustomization(data.capsule.customization);
  }, []);

  useEffect(() => {
    setDrawerOpen(isOpen);
    if (!isOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        setCapsuleCustomization(DEFAULT_CUSTOMIZATION, false, false);
      }
      return;
    }

    wasOpenRef.current = true;
    if (ownerData && draftCustomization) {
      setCapsuleCustomization(
        draftCustomization,
        ownerData.capsule.isUnlocked,
        !ownerData.capsule.isUnlocked,
      );
    }
  }, [isOpen, ownerData, draftCustomization, setCapsuleCustomization, setDrawerOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCheckingSession(true);
    setAuthError(null);

    const bootstrap = async () => {
      if (initialCode && initialCode.trim()) {
        const normalized = initialCode.trim().toUpperCase();
        setRecoveryInput(normalized);
        try {
          const res = await recoverOwnerCapsule(normalized);
          if (!active) return;
          setLastVerifiedCode(normalized);
          hydrateDraft(res);
          return;
        } catch (err) {
          if (!active) return;
          setAuthError(err instanceof ApiError ? err.message : "Could not verify recovery key.");
          return;
        }
      }

      try {
        const res = await fetchOwnerCapsule();
        if (!active) return;
        hydrateDraft(res);
      } catch {
        // No active owner session
      }
    };

    bootstrap().finally(() => {
      if (active) setCheckingSession(false);
    });

    return () => {
      active = false;
    };
  }, [isOpen, initialCode, hydrateDraft]);

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!recoveryInput.trim()) {
      setAuthError("Enter your NY27-XXXX-XXXX-XXXX owner recovery key.");
      return;
    }
    setSubmittingAuth(true);
    try {
      const normalized = recoveryInput.trim().toUpperCase();
      const res = await recoverOwnerCapsule(normalized);
      setLastVerifiedCode(normalized);
      hydrateDraft(res);
    } catch (err) {
      setAuthError(
        err instanceof ApiError ? err.message : "Unable to verify recovery credential.",
      );
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!draftCustomization || !ownerData) return;
    setSaving(true);
    setSaveBanner(null);
    setActionError(null);
    try {
      const updated = await updateOwnerCapsule({
        recipientName: draftRecipient.trim(),
        greetingMessage: draftGreeting.trim(),
        customization: draftCustomization,
      });
      hydrateDraft(updated);
      setSaveBanner("Archival settings & hardware finish saved.");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  };

  const handleRotateLink = async () => {
    setActionError(null);
    try {
      const res = await rotateOwnerShareLink();
      setOwnerData((prev) =>
        prev ? { ...prev, shareToken: res.shareToken, shareStatus: res.shareStatus } : prev,
      );
      setSaveBanner("Previous invitation link revoked. New link active.");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not rotate link.");
    }
  };

  const handleRevokeLink = async () => {
    setActionError(null);
    try {
      const res = await revokeOwnerShareLink();
      setOwnerData((prev) =>
        prev ? { ...prev, shareToken: res.shareToken, shareStatus: res.shareStatus } : prev,
      );
      setSaveBanner("Invitation link revoked.");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not revoke link.");
    }
  };

  const handleRestoreLink = async () => {
    setActionError(null);
    try {
      const res = await restoreOwnerShareLink();
      setOwnerData((prev) =>
        prev ? { ...prev, shareToken: res.shareToken, shareStatus: res.shareStatus } : prev,
      );
      setSaveBanner("Fresh invitation link issued.");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not restore link.");
    }
  };

  const handleDeleteContribution = async (type: "memory" | "mystery" | "wish", id: string) => {
    setActionError(null);
    try {
      await deleteOwnerContribution(type, id);
      const refreshed = await fetchOwnerCapsule();
      hydrateDraft(refreshed);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Failed to remove contribution.");
    }
  };

  const handleLogout = async () => {
    await ownerLogout();
    setOwnerData(null);
    setLastVerifiedCode(null);
    setRecoveryInput("");
  };

  const shareUrl = ownerData ? `${window.location.origin}/c/${ownerData.shareToken}` : "";
  const canonicalShareUrl = ownerData ? `${CANONICAL_URL}/c/${ownerData.shareToken}` : "";

  return (
    <StudioDrawer
      isOpen={isOpen}
      title={ownerData ? `${ownerData.capsule.recipientName} — Owner Archive` : "Owner Controls"}
      subtitle={
        ownerData
          ? `KEY ••••-${ownerData.ownerSecretHint}`
          : "Enter your private NY27 recovery credential."
      }
      onClose={onClose}
    >
      <GlassSurfaceProvider surface="hybrid">
        {checkingSession ? (
          <div className="archival-stack" aria-busy="true">
            <div className="skeleton-line short" />
            <div className="skeleton-line title" />
            <div className="skeleton-line" />
          </div>
        ) : !ownerData || !draftCustomization ? (
          <form onSubmit={handleRecoverSubmit} className="archival-stack">
            <label className="archival-field">
              <span>Owner Recovery Key</span>
              <input
                type="text"
                className="glass-input"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
                placeholder="NY27-XXXX-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                autoFocus
              />
            </label>

            {authError && (
              <p className="form-error" role="alert">
                {authError}
              </p>
            )}

            <div className="modal-actions">
              <GlassButton size="md" {...SECONDARY_SMOKED_GLASS} onClick={onClose}>
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                size="md"
                {...PRIMARY_VERMILION_GLASS}
                disabled={submittingAuth}
              >
                {submittingAuth ? "Verifying..." : "Open Owner Controls →"}
              </GlassButton>
            </div>
          </form>
        ) : (
          <div className="archival-stack">
            <div className="header-actions-row">
              <CountdownDisplay
                unlockAt={ownerData.capsule.unlockAt}
                serverTimeMs={ownerData.capsule.serverTimeMs}
                variant="compact"
              />
              <div className="credential-actions">
                <GlassButton asChild size="sm" {...SECONDARY_SMOKED_GLASS}>
                  <Link to={`/c/${ownerData.shareToken}`} onClick={onClose}>
                    View Invite
                  </Link>
                </GlassButton>
                <GlassButton size="sm" {...SECONDARY_SMOKED_GLASS} onClick={handleLogout}>
                  <LogOut size={13} strokeWidth={1.5} />
                  <span>Sign Out</span>
                </GlassButton>
              </div>
            </div>

            {saveBanner && (
              <div className="archival-banner-ok" role="status">
                <Check size={15} strokeWidth={1.6} />
                <span>{saveBanner}</span>
              </div>
            )}
            {actionError && <StatusNotice tone="error" title="Action error" message={actionError} />}

            <div className="telemetry-grid">
              <div className="telemetry-cell">
                <span>STATUS</span>
                <strong>
                  {ownerData.capsule.isUnlocked ? (
                    <span className="inline-status is-unlocked">
                      <Unlock size={13} strokeWidth={1.5} /> Unlocked
                    </span>
                  ) : (
                    <span className="inline-status">
                      <Lock size={13} strokeWidth={1.5} /> Sealed
                    </span>
                  )}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>01 · PHOTOS</span>
                <strong className="mono-num">{ownerData.capsule.counts.photos}</strong>
              </div>
              <div className="telemetry-cell">
                <span>02 · NOTES</span>
                <strong className="mono-num">{ownerData.capsule.counts.mysteryBoxes}</strong>
              </div>
              <div className="telemetry-cell">
                <span>03 · WISHES</span>
                <strong className="mono-num">{ownerData.capsule.counts.wishes}</strong>
              </div>
            </div>

            <section className="archival-card">
              <div className="credential-head">
                <span className="archival-kicker">INVITATION LINK</span>
                <span className={ownerData.shareStatus === "active" ? "badge-archival" : "badge-vermilion"}>
                  {ownerData.shareStatus === "active" ? "ACTIVE" : "REVOKED"}
                </span>
              </div>
              <div className="credential-value">{shareUrl}</div>
              <div className="credential-actions">
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                  disabled={ownerData.shareStatus !== "active"}
                  onClick={async () => {
                    await navigator.clipboard.writeText(shareUrl);
                    setCopiedInvite(true);
                    window.setTimeout(() => setCopiedInvite(false), 1800);
                  }}
                >
                  <Copy size={13} strokeWidth={1.5} />
                  <span>{copiedInvite ? "Copied" : "Copy Link"}</span>
                </GlassButton>
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                  onClick={() =>
                    downloadInvitationCard({
                      recipientName: ownerData.capsule.recipientName,
                      creatorName: ownerData.capsule.creatorName,
                      greetingMessage: ownerData.capsule.greetingMessage,
                      invitationUrl: canonicalShareUrl,
                    })
                  }
                >
                  <Download size={13} strokeWidth={1.5} />
                  <span>Invite PNG</span>
                </GlassButton>
                {lastVerifiedCode && (
                  <GlassButton
                    size="sm"
                    material="tinted"
                    className="border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                    onClick={() =>
                      downloadRecoveryCard({
                        capsuleId: ownerData.capsule.id,
                        recipientName: ownerData.capsule.recipientName,
                        recoveryCode: lastVerifiedCode,
                        invitationUrl: canonicalShareUrl,
                      })
                    }
                  >
                    <Download size={13} strokeWidth={1.5} />
                    <span>Recovery PNG</span>
                  </GlassButton>
                )}
                {ownerData.shareStatus === "active" ? (
                  <>
                    <GlassButton
                      size="sm"
                      material="tinted"
                      className="border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                      onClick={handleRotateLink}
                    >
                      <RefreshCw size={13} strokeWidth={1.5} />
                      <span>Rotate</span>
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      {...DANGER_SMOKED_GLASS}
                      onClick={handleRevokeLink}
                    >
                      <Ban size={13} strokeWidth={1.5} />
                      <span>Revoke</span>
                    </GlassButton>
                  </>
                ) : (
                  <GlassButton
                    size="sm"
                    {...PRIMARY_VERMILION_GLASS}
                    onClick={handleRestoreLink}
                  >
                    <RotateCcw size={13} strokeWidth={1.5} />
                    <span>Restore Link</span>
                  </GlassButton>
                )}
              </div>
              {ownerData.shareStatus === "active" && (
                <InviteQrCard
                  invitationUrl={canonicalShareUrl}
                  recipientName={ownerData.capsule.recipientName}
                />
              )}
            </section>

            <section className="archival-card">
              <div className="section-heading-row">
                <span className="archival-kicker">EDITION &amp; HARDWARE</span>
                <GlassButton
                  size="sm"
                  {...PRIMARY_VERMILION_GLASS}
                  disabled={saving}
                  onClick={handleSaveSettings}
                >
                  <Save size={13} strokeWidth={1.5} />
                  <span>{saving ? "Saving..." : "Save"}</span>
                </GlassButton>
              </div>

              <div className="archival-stack">
                <label className="archival-field">
                  <span>Recipient Name</span>
                  <input
                    type="text"
                    className="glass-input"
                    maxLength={LIMITS.MAX_NAME_CHARS}
                    value={draftRecipient}
                    onChange={(e) => setDraftRecipient(e.target.value)}
                  />
                </label>

                <label className="archival-field">
                  <span>Opening Greeting</span>
                  <textarea
                    rows={3}
                    className="glass-input"
                    maxLength={LIMITS.MAX_GREETING_CHARS}
                    value={draftGreeting}
                    onChange={(e) => setDraftGreeting(e.target.value)}
                  />
                </label>

                <CapsuleCustomizer value={draftCustomization} onChange={setDraftCustomization} />
              </div>
            </section>

            <section className="archival-card">
              <span className="archival-kicker">
                {ownerData.capsule.isUnlocked ? "UNLOCKED ARCHIVE" : "SEALED UNTIL MIDNIGHT IST"}
              </span>
              {ownerData.capsule.isUnlocked && ownerData.collection ? (
                <UnlockedCollectionViewer
                  collection={ownerData.collection}
                  memoryPresentation={ownerData.capsule.customization.memoryPresentation}
                  isOwner
                  onDeleteContribution={handleDeleteContribution}
                />
              ) : (
                <div className="sealed-vault-notice">
                  <Lock size={16} strokeWidth={1.5} />
                  <p>
                    {ownerData.capsule.counts.contributors} contributor(s) have sealed items so far.
                    Chambers unseal on January 1, 2027, 00:00 IST.
                  </p>
                </div>
              )}
            </section>
          </div>
        )}
      </GlassSurfaceProvider>
    </StudioDrawer>
  );
}
