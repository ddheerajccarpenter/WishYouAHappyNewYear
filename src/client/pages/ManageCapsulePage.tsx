import React, { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Ban,
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  Unlock,
} from "lucide-react";
import { CANONICAL_URL, LIMITS } from "../../shared/constants";
import type { OwnerCapsuleResponse } from "../../shared/contracts";
import type { CapsuleCustomization } from "../../shared/customization";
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
import { CapsuleViewport } from "../components/CapsuleViewport";
import { CapsuleCustomizer } from "../components/CapsuleCustomizer";
import { CountdownDisplay } from "../components/CountdownDisplay";
import { UnlockedCollectionViewer } from "../components/ContributionFlows";
import { InviteQrCard } from "../components/InviteQrCard";
import { StatusNotice } from "../components/MotionPrimitives";

export function ManageCapsulePage() {
  const [searchParams] = useSearchParams();
  const [checkingSession, setCheckingSession] = useState(true);
  const [recoveryInput, setRecoveryInput] = useState(() => searchParams.get("code") ?? "");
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
  const [revealProgress, setRevealProgress] = useState(0);

  const hydrateDraft = useCallback((data: OwnerCapsuleResponse) => {
    setOwnerData(data);
    setDraftRecipient(data.capsule.recipientName);
    setDraftGreeting(data.capsule.greetingMessage);
    setDraftCustomization(data.capsule.customization);
    setRevealProgress(data.capsule.isUnlocked ? 1 : 0);
  }, []);

  useEffect(() => {
    document.title = "Owner Capsule Management · New Year 2027";
    let active = true;
    fetchOwnerCapsule()
      .then((res) => {
        if (!active) return;
        hydrateDraft(res);
      })
      .catch(() => {
        // No active owner session yet
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [hydrateDraft]);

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
        err instanceof ApiError
          ? err.message
          : "Unable to verify recovery credential.",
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
      setSaveBanner("Customization & capsule settings saved.");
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
      setSaveBanner("Previous invitation link revoked. New link is active.");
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
      setSaveBanner("Invitation link revoked. Visitors can no longer access /c/ link.");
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
      setSaveBanner("Fresh active invitation link generated.");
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

  if (checkingSession) {
    return (
      <section className="page-container narrow-container">
        <div className="skeleton-card" aria-busy="true">
          <div className="skeleton-line short" />
          <div className="skeleton-line title" />
          <div className="skeleton-line" />
        </div>
      </section>
    );
  }

  if (!ownerData || !draftCustomization) {
    return (
      <section className="page-container narrow-container">
        <div className="auth-vault-card">
          <div className="experience-icon">
            <KeyRound size={22} strokeWidth={1.75} />
          </div>
          <p className="eyebrow-tag">Owner Recovery Portal</p>
          <h1 className="section-title">Unlock Private Capsule Controls</h1>
          <p className="muted-copy">
            Enter the private recovery credential generated when your capsule was created. Owner
            credentials are never stored in plain text or exposed in public URLs.
          </p>

          <form onSubmit={handleRecoverSubmit} className="field-stack">
            <label className="field-label">
              <span>Owner Recovery Credential</span>
              <input
                type="text"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
                placeholder="NY27-XXXX-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
              />
            </label>

            {authError && <p className="form-error" role="alert">{authError}</p>}

            <div className="modal-actions">
              <Link to="/create" className="btn btn-secondary">
                Create New Capsule
              </Link>
              <button type="submit" className="btn btn-primary" disabled={submittingAuth}>
                <KeyRound size={15} />
                <span>{submittingAuth ? "Verifying..." : "Access Owner Console"}</span>
              </button>
            </div>
          </form>
        </div>
      </section>
    );
  }

  const shareUrl = `${window.location.origin}/c/${ownerData.shareToken}`;
  const canonicalShareUrl = `${CANONICAL_URL}/c/${ownerData.shareToken}`;

  return (
    <section className="page-container">
      <div className="manage-header">
        <div>
          <p className="eyebrow-tag">
            Private Owner Workspace · Key ending ••••-{ownerData.ownerSecretHint}
          </p>
          <h1 className="section-title">{ownerData.capsule.recipientName}&apos;s Time Capsule</h1>
        </div>
        <div className="header-actions-row">
          <Link to={`/c/${ownerData.shareToken}`} className="btn btn-secondary btn-sm">
            View Invitation Page
          </Link>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {saveBanner && (
        <div className="banner-success" role="status">
          <Check size={16} />
          <span>{saveBanner}</span>
        </div>
      )}
      {actionError && <StatusNotice tone="error" title="Action Error" message={actionError} />}

      <div className="telemetry-grid">
        <div className="telemetry-cell">
          <span>Status</span>
          <strong>
            {ownerData.capsule.isUnlocked ? (
              <span className="inline-status is-unlocked">
                <Unlock size={14} /> Unlocked
              </span>
            ) : (
              <span className="inline-status is-locked">
                <Lock size={14} /> Sealed until 2027
              </span>
            )}
          </strong>
        </div>
        <div className="telemetry-cell">
          <span>Memory Pages</span>
          <strong className="mono-num">
            {ownerData.capsule.counts.memories} ({ownerData.capsule.counts.photos} photos)
          </strong>
        </div>
        <div className="telemetry-cell">
          <span>Mystery Boxes</span>
          <strong className="mono-num">{ownerData.capsule.counts.mysteryBoxes}</strong>
        </div>
        <div className="telemetry-cell">
          <span>Wish Jar Entries</span>
          <strong className="mono-num">{ownerData.capsule.counts.wishes}</strong>
        </div>
      </div>

      <div className="manage-grid">
        <div className="manage-left-col">
          <section className="panel-card">
            <h2>Invitation Link &amp; Cards</h2>
            <p className="muted-copy">
              Current link status:{" "}
              <strong className={ownerData.shareStatus === "active" ? "text-gold" : "text-danger"}>
                {ownerData.shareStatus === "active" ? "Active" : "Revoked"}
              </strong>
            </p>
            <div className="link-box-mono">{shareUrl}</div>

            <div className="credential-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={ownerData.shareStatus !== "active"}
                onClick={async () => {
                  await navigator.clipboard.writeText(shareUrl);
                  setCopiedInvite(true);
                  window.setTimeout(() => setCopiedInvite(false), 1800);
                }}
              >
                <Copy size={14} />
                <span>{copiedInvite ? "Copied" : "Copy Invite Link"}</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  downloadInvitationCard({
                    recipientName: ownerData.capsule.recipientName,
                    creatorName: ownerData.capsule.creatorName,
                    greetingMessage: ownerData.capsule.greetingMessage,
                    invitationUrl: canonicalShareUrl,
                  })
                }
              >
                <Download size={14} />
                <span>Download Invitation Card</span>
              </button>

              {lastVerifiedCode && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    downloadRecoveryCard({
                      capsuleId: ownerData.capsule.id,
                      recipientName: ownerData.capsule.recipientName,
                      recoveryCode: lastVerifiedCode,
                      invitationUrl: canonicalShareUrl,
                    })
                  }
                >
                  <Download size={14} />
                  <span>Recovery Card</span>
                </button>
              )}

              {ownerData.shareStatus === "active" ? (
                <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleRotateLink}>
                    <RefreshCw size={14} />
                    <span>Rotate Link</span>
                  </button>
                  <button type="button" className="btn btn-danger-outline btn-sm" onClick={handleRevokeLink}>
                    <Ban size={14} />
                    <span>Revoke Link</span>
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={handleRestoreLink}>
                  <RotateCcw size={14} />
                  <span>Issue Fresh Link</span>
                </button>
              )}
            </div>
            {ownerData.shareStatus === "active" && (
              <InviteQrCard
                invitationUrl={canonicalShareUrl}
                recipientName={ownerData.capsule.recipientName}
              />
            )}
          </section>

          <section className="panel-card">
            <div className="section-heading-row">
              <h2>Details &amp; 3D Customization</h2>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={saving}
                onClick={handleSaveSettings}
              >
                <Save size={14} />
                <span>{saving ? "Saving..." : "Save Changes"}</span>
              </button>
            </div>

            <div className="field-stack">
              <label className="field-label">
                <span>Recipient Display Name</span>
                <input
                  type="text"
                  maxLength={LIMITS.MAX_NAME_CHARS}
                  value={draftRecipient}
                  onChange={(e) => setDraftRecipient(e.target.value)}
                />
              </label>

              <label className="field-label">
                <span>Personal Greeting</span>
                <textarea
                  rows={3}
                  maxLength={LIMITS.MAX_GREETING_CHARS}
                  value={draftGreeting}
                  onChange={(e) => setDraftGreeting(e.target.value)}
                />
              </label>

              <CapsuleCustomizer value={draftCustomization} onChange={setDraftCustomization} />
            </div>
          </section>
        </div>

        <aside className="manage-right-col">
          <div className="preview-stage-card">
            <CountdownDisplay
              unlockAt={ownerData.capsule.unlockAt}
              serverTimeMs={ownerData.capsule.serverTimeMs}
              compact
            />
            <CapsuleViewport
              customization={draftCustomization}
              recipientName={draftRecipient}
              revealProgress={revealProgress}
              className="create-capsule-viewport"
            />
          </div>
        </aside>
      </div>

      <section className="reveal-collection-section">
        <div className="section-heading-row">
          <div>
            <p className="eyebrow-tag">Collection Vault</p>
            <h2>
              {ownerData.capsule.isUnlocked
                ? "Open & Manage Received Memories"
                : "Sealed Until Release"}
            </h2>
          </div>
        </div>

        {ownerData.capsule.isUnlocked && ownerData.collection ? (
          <UnlockedCollectionViewer
            collection={ownerData.collection}
            memoryPresentation={ownerData.capsule.customization.memoryPresentation}
            isOwner
            onDeleteContribution={handleDeleteContribution}
          />
        ) : (
          <div className="sealed-vault-notice">
            <Lock size={20} strokeWidth={1.75} />
            <div>
              <strong>Contributions Remain Sealed</strong>
              <p>
                {ownerData.capsule.counts.contributors} contributor(s) have sealed items so far.
                Photographic memories, mystery notes, and wishes unlock on January 1, 2027, 12:00 AM
                IST.
              </p>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}
