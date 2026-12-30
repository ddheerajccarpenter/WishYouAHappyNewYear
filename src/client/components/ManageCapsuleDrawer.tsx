import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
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
import { formatCount, formatNumber } from "../lib/format";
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
  const authErrorRef = useRef<HTMLParagraphElement | null>(null);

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
  const [confirmingRevoke, setConfirmingRevoke] = useState(false);

  const hydrateDraft = useCallback((data: OwnerCapsuleResponse) => {
    setOwnerData(data);
    setDraftRecipient(data.capsule.recipientName);
    setDraftGreeting(data.capsule.greetingMessage);
    setDraftCustomization(data.capsule.customization);
  }, []);

  useEffect(() => {
    if (authError) {
      authErrorRef.current?.focus();
    }
  }, [authError]);

  useEffect(() => {
    setDrawerOpen(isOpen);
    if (!isOpen) {
      setConfirmingRevoke(false);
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

  const hasUnsavedChanges = useMemo(() => {
    if (!ownerData || !draftCustomization) return false;
    return (
      draftRecipient.trim() !== ownerData.capsule.recipientName ||
      draftGreeting.trim() !== ownerData.capsule.greetingMessage ||
      JSON.stringify(draftCustomization) !== JSON.stringify(ownerData.capsule.customization)
    );
  }, [ownerData, draftRecipient, draftGreeting, draftCustomization]);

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
    setSaveBanner(null);
    setActionError(null);

    if (!draftRecipient.trim()) {
      setActionError("Recipient name cannot be empty.");
      return;
    }
    if (draftGreeting.trim().length < 4) {
      setActionError("Opening greeting must be at least 4 characters.");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateOwnerCapsule({
        recipientName: draftRecipient.trim(),
        greetingMessage: draftGreeting.trim(),
        customization: draftCustomization,
      });
      hydrateDraft(updated);
      setSaveBanner("Archival settings and hardware finish saved.");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  };

  const handleRotateLink = async () => {
    setActionError(null);
    setConfirmingRevoke(false);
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
    setConfirmingRevoke(false);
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
      title={
        ownerData ? (
          <>
            <bdi dir="auto">{ownerData.capsule.recipientName}</bdi>{" "}
            <span className="opacity-65 font-sans text-[0.7em] align-middle">
              · Owner Archive
            </span>
          </>
        ) : (
          "Owner Controls"
        )
      }
      accessibleTitle={
        ownerData ? `${ownerData.capsule.recipientName} — Owner Archive` : "Owner Controls"
      }
      subtitle={
        ownerData
          ? `Key ••••-${ownerData.ownerSecretHint}`
          : "Enter your private NY27 recovery key"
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
              <span>Owner recovery key</span>
              <input
                type="text"
                className="glass-input"
                maxLength={32}
                value={recoveryInput}
                onChange={(e) => {
                  setRecoveryInput(e.target.value);
                  if (authError) setAuthError(null);
                }}
                placeholder="NY27-XXXX-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                autoFocus
              />
            </label>

            {authError && (
              <p ref={authErrorRef} tabIndex={-1} className="form-error focus:outline-none" role="alert">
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
                icon={
                  !submittingAuth ? (
                    <ArrowRight
                      size={15}
                      strokeWidth={2}
                      absoluteStrokeWidth
                      className="rtl:-scale-x-100"
                      aria-hidden="true"
                    />
                  ) : undefined
                }
                iconPosition="end"
              >
                {submittingAuth ? "Verifying…" : "Open owner controls"}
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
                    View invite
                  </Link>
                </GlassButton>
                <GlassButton
                  size="sm"
                  {...SECONDARY_SMOKED_GLASS}
                  icon={<LogOut size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={handleLogout}
                >
                  Sign out
                </GlassButton>
              </div>
            </div>

            {saveBanner && (
              <div className="archival-banner-ok" role="status">
                <Check size={15} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                <span>{saveBanner}</span>
              </div>
            )}
            {actionError && <StatusNotice tone="error" title="Action error" message={actionError} />}

            <div className="telemetry-grid">
              <div className="telemetry-cell">
                <span>Status</span>
                <strong>
                  {ownerData.capsule.isUnlocked ? (
                    <span className="inline-status is-unlocked">
                      <Unlock size={13} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                      <span>Unlocked</span>
                    </span>
                  ) : (
                    <span className="inline-status">
                      <Lock size={13} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                      <span>Sealed</span>
                    </span>
                  )}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>01 · Photos</span>
                <strong className="mono-num">{formatNumber(ownerData.capsule.counts.photos)}</strong>
              </div>
              <div className="telemetry-cell">
                <span>02 · Notes</span>
                <strong className="mono-num">
                  {formatNumber(ownerData.capsule.counts.mysteryBoxes)}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>03 · Wishes</span>
                <strong className="mono-num">{formatNumber(ownerData.capsule.counts.wishes)}</strong>
              </div>
            </div>

            <section className="archival-card">
              <div className="credential-head">
                <span className="archival-kicker">Invitation link</span>
                <span className={ownerData.shareStatus === "active" ? "badge-archival" : "badge-vermilion"}>
                  {ownerData.shareStatus === "active" ? "Active" : "Revoked"}
                </span>
              </div>
              <div className="credential-value" dir="ltr">
                {shareUrl}
              </div>
              <div className="credential-actions">
                <GlassButton
                  size="sm"
                  {...SECONDARY_SMOKED_GLASS}
                  disabled={ownerData.shareStatus !== "active"}
                  icon={<Copy size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareUrl);
                      setCopiedInvite(true);
                      window.setTimeout(() => setCopiedInvite(false), 1800);
                    } catch {
                      // Ignore clipboard failures
                    }
                  }}
                >
                  {copiedInvite ? "Copied" : "Copy link"}
                </GlassButton>
                <GlassButton
                  size="sm"
                  {...SECONDARY_SMOKED_GLASS}
                  icon={<Download size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={() =>
                    downloadInvitationCard({
                      recipientName: ownerData.capsule.recipientName,
                      creatorName: ownerData.capsule.creatorName,
                      greetingMessage: ownerData.capsule.greetingMessage,
                      invitationUrl: canonicalShareUrl,
                    })
                  }
                >
                  Invite PNG
                </GlassButton>
                {lastVerifiedCode && (
                  <GlassButton
                    size="sm"
                    {...SECONDARY_SMOKED_GLASS}
                    icon={<Download size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                    iconPosition="start"
                    onClick={() =>
                      downloadRecoveryCard({
                        capsuleId: ownerData.capsule.id,
                        recipientName: ownerData.capsule.recipientName,
                        recoveryCode: lastVerifiedCode,
                        invitationUrl: canonicalShareUrl,
                      })
                    }
                  >
                    Recovery PNG
                  </GlassButton>
                )}
                {ownerData.shareStatus === "active" ? (
                  <>
                    <GlassButton
                      size="sm"
                      {...SECONDARY_SMOKED_GLASS}
                      icon={<RefreshCw size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                      iconPosition="start"
                      onClick={handleRotateLink}
                    >
                      Rotate
                    </GlassButton>
                    {!confirmingRevoke ? (
                      <GlassButton
                        size="sm"
                        {...DANGER_SMOKED_GLASS}
                        icon={<Ban size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                        iconPosition="start"
                        onClick={() => setConfirmingRevoke(true)}
                      >
                        Revoke
                      </GlassButton>
                    ) : (
                      <>
                        <GlassButton
                          size="sm"
                          {...DANGER_SMOKED_GLASS}
                          icon={<Ban size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                          iconPosition="start"
                          onClick={handleRevokeLink}
                        >
                          Confirm revoke
                        </GlassButton>
                        <GlassButton
                          size="sm"
                          {...SECONDARY_SMOKED_GLASS}
                          onClick={() => setConfirmingRevoke(false)}
                        >
                          Cancel
                        </GlassButton>
                      </>
                    )}
                  </>
                ) : (
                  <GlassButton
                    size="sm"
                    {...PRIMARY_VERMILION_GLASS}
                    icon={<RotateCcw size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                    iconPosition="start"
                    onClick={handleRestoreLink}
                  >
                    Restore link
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
                <div className="flex items-center gap-2 min-w-0">
                  <span className="archival-kicker">Edition &amp; hardware</span>
                  {hasUnsavedChanges && (
                    <span className="badge-vermilion">Unsaved</span>
                  )}
                </div>
                <GlassButton
                  size="sm"
                  {...PRIMARY_VERMILION_GLASS}
                  disabled={saving}
                  icon={<Save size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={handleSaveSettings}
                >
                  {saving ? "Saving…" : "Save"}
                </GlassButton>
              </div>

              <div className="archival-stack">
                <label className="archival-field">
                  <span>Recipient name</span>
                  <input
                    type="text"
                    className="glass-input"
                    maxLength={LIMITS.MAX_NAME_CHARS}
                    value={draftRecipient}
                    onChange={(e) => {
                      setDraftRecipient(e.target.value);
                      if (actionError) setActionError(null);
                    }}
                  />
                </label>

                <label className="archival-field">
                  <span>Opening greeting</span>
                  <textarea
                    rows={3}
                    className="glass-input"
                    maxLength={LIMITS.MAX_GREETING_CHARS}
                    value={draftGreeting}
                    onChange={(e) => {
                      setDraftGreeting(e.target.value);
                      if (actionError) setActionError(null);
                    }}
                  />
                </label>

                <CapsuleCustomizer value={draftCustomization} onChange={setDraftCustomization} />
              </div>
            </section>

            <section className="archival-card">
              <span className="archival-kicker">
                {ownerData.capsule.isUnlocked ? "Unlocked archive" : "Sealed until midnight IST"}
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
                  <Lock size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                  <p>
                    {formatCount(
                      ownerData.capsule.counts.contributors,
                      "contributor has",
                      "contributors have",
                    )}{" "}
                    sealed items so far. Chambers unseal on January 1, 2027, 00:00 IST.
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
