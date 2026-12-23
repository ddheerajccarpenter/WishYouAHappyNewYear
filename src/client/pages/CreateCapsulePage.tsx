import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Gift,
  KeyRound,
  Loader2,
  User,
} from "lucide-react";
import { CANONICAL_URL, LIMITS, RELEASE_DISPLAY_LABEL } from "../../shared/constants";
import type { CapsuleType, CreateCapsuleResponse } from "../../shared/contracts";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import { ApiError, createCapsule } from "../lib/api";
import { downloadInvitationCard, downloadRecoveryCard } from "../lib/cards";
import { CapsuleViewport } from "../components/CapsuleViewport";
import { CapsuleCustomizer } from "../components/CapsuleCustomizer";
import { InviteQrCard } from "../components/InviteQrCard";

const STEPS = [
  "Recipient",
  "Greeting",
  "Customize 3D",
  "Preview",
  "Seal Capsule",
] as const;

export function CreateCapsulePage() {
  const [step, setStep] = useState(0);
  const [capsuleType, setCapsuleType] = useState<CapsuleType>("gift");
  const [creatorName, setCreatorName] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [greetingMessage, setGreetingMessage] = useState(
    "Here is to the memories of 2026 that we want to carry with us into 2027.",
  );
  const [customization, setCustomization] = useState<CapsuleCustomization>(DEFAULT_CUSTOMIZATION);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreateCapsuleResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<"invite" | "recovery" | null>(null);

  useEffect(() => {
    document.title = "Create a New Year 2027 Time Capsule";
  }, []);

  const effectiveRecipient =
    capsuleType === "self" ? creatorName.trim() || "Me" : recipientName.trim() || "Your Friend";

  const canAdvanceFromStep = () => {
    if (step === 1) {
      if (!creatorName.trim()) {
        setError("Please enter your display name.");
        return false;
      }
      if (capsuleType === "gift" && !recipientName.trim()) {
        setError("Please enter the recipient's display name.");
        return false;
      }
      if (greetingMessage.trim().length < 4) {
        setError("Please write a short greeting for your capsule.");
        return false;
      }
    }
    setError(null);
    return true;
  };

  const handleNext = () => {
    if (!canAdvanceFromStep()) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleCreate = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await createCapsule({
        capsuleType,
        creatorName: creatorName.trim(),
        recipientName: capsuleType === "self" ? creatorName.trim() : recipientName.trim(),
        greetingMessage: greetingMessage.trim(),
        customization,
      });
      setCreated(result);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not create your Time Capsule. Please verify your connection and retry.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = async (text: string, kind: "invite" | "recovery") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  if (created) {
    const shareUrl = `${window.location.origin}/c/${created.shareToken}`;
    const canonicalShareUrl = `${CANONICAL_URL}/c/${created.shareToken}`;

    return (
      <section className="page-container narrow-container">
        <div className="vault-confirmation-card">
          <div className="confirmation-badge">
            <Check size={22} strokeWidth={2} />
          </div>
          <p className="eyebrow-tag">Capsule Confirmed by Server</p>
          <h1 className="section-title">
            {created.capsule.recipientName}&apos;s 2027 Time Capsule is Sealed
          </h1>
          <p className="muted-copy">
            UUID <code>{created.capsule.id}</code> is locked until{" "}
            <strong>{RELEASE_DISPLAY_LABEL}</strong>. Share only the public invitation link with
            friends; keep the recovery credential strictly private.
          </p>

          <div className="credential-vault-grid">
            <article className="credential-box">
              <div className="credential-head">
                <strong>Public Friend Invitation Link</strong>
                <span className="badge-subtle">Account-free contributing</span>
              </div>
              <p className="credential-value">{shareUrl}</p>
              <div className="credential-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyText(shareUrl, "invite")}
                >
                  <Copy size={14} />
                  <span>{copiedKey === "invite" ? "Copied" : "Copy Link"}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    downloadInvitationCard({
                      recipientName: created.capsule.recipientName,
                      creatorName: created.capsule.creatorName,
                      greetingMessage: created.capsule.greetingMessage,
                      invitationUrl: canonicalShareUrl,
                    })
                  }
                >
                  <Download size={14} />
                  <span>Invitation Card (PNG)</span>
                </button>
                <Link to={`/c/${created.shareToken}`} className="btn btn-primary btn-sm">
                  <span>Open Invitation</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
              <InviteQrCard
                invitationUrl={canonicalShareUrl}
                recipientName={created.capsule.recipientName}
              />
            </article>

            <article className="credential-box credential-box--private">
              <div className="credential-head">
                <strong>Private Owner Recovery Key</strong>
                <span className="badge-gold">Shown Once</span>
              </div>
              <p className="recovery-code-display">{created.ownerRecoveryCode}</p>
              <p className="muted-copy">
                Never included in public links. Save or download this card to manage decorations,
                revoke links, or unlock memories in 2027.
              </p>
              <div className="credential-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyText(created.ownerRecoveryCode, "recovery")}
                >
                  <Copy size={14} />
                  <span>{copiedKey === "recovery" ? "Copied" : "Copy Key"}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    downloadRecoveryCard({
                      capsuleId: created.capsule.id,
                      recipientName: created.capsule.recipientName,
                      recoveryCode: created.ownerRecoveryCode,
                      invitationUrl: canonicalShareUrl,
                    })
                  }
                >
                  <Download size={14} />
                  <span>Recovery Card (PNG)</span>
                </button>
                <Link to="/manage" className="btn btn-primary btn-sm">
                  <KeyRound size={14} />
                  <span>Owner Workspace</span>
                </Link>
              </div>
            </article>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="page-container">
      <div className="create-header">
        <div>
          <p className="eyebrow-tag">Guided Creation</p>
          <h1 className="section-title">Craft Your 2027 Time Capsule</h1>
        </div>
        <ol className="step-rail" aria-label="Creation steps">
          {STEPS.map((label, idx) => (
            <li
              key={label}
              className={`step-pill ${idx === step ? "is-current" : ""} ${idx < step ? "is-done" : ""}`}
            >
              <span className="mono-num">0{idx + 1}</span>
              <span>{label}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="create-workspace">
        <div className="create-form-panel">
          {step === 0 && (
            <div className="field-stack">
              <h2>Who is this Time Capsule for?</h2>
              <p className="muted-copy">
                Collect 2026 memories for yourself, or invite friends to contribute secretly for
                someone you care about.
              </p>
              <div className="choice-grid-2">
                <button
                  type="button"
                  className={`choice-tile ${capsuleType === "gift" ? "is-selected" : ""}`}
                  onClick={() => setCapsuleType("gift")}
                >
                  <Gift size={20} strokeWidth={1.75} />
                  <strong>For Someone Else</strong>
                  <span>Surprise a friend, partner, or sibling at midnight on Jan 1, 2027.</span>
                </button>
                <button
                  type="button"
                  className={`choice-tile ${capsuleType === "self" ? "is-selected" : ""}`}
                  onClick={() => setCapsuleType("self")}
                >
                  <User size={20} strokeWidth={1.75} />
                  <strong>For Myself</strong>
                  <span>Gather memories, sealed notes, and 2027 wishes from people in your life.</span>
                </button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="field-stack">
              <h2>Personalize the Greeting</h2>
              <label className="field-label">
                <span>Your Display Name</span>
                <input
                  type="text"
                  maxLength={LIMITS.MAX_NAME_CHARS}
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="Your name"
                />
              </label>

              {capsuleType === "gift" && (
                <label className="field-label">
                  <span>Recipient&apos;s Name</span>
                  <input
                    type="text"
                    maxLength={LIMITS.MAX_NAME_CHARS}
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Who will open this capsule?"
                  />
                </label>
              )}

              <label className="field-label">
                <div className="label-split">
                  <span>Invitation Greeting</span>
                  <span className="mono-num">
                    {greetingMessage.length}/{LIMITS.MAX_GREETING_CHARS}
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={LIMITS.MAX_GREETING_CHARS}
                  value={greetingMessage}
                  onChange={(e) => setGreetingMessage(e.target.value)}
                  placeholder="Write the opening message shown on the invitation..."
                />
              </label>
            </div>
          )}

          {step === 2 && (
            <div className="field-stack">
              <h2>Customize Capsule Materials &amp; Stage</h2>
              <CapsuleCustomizer value={customization} onChange={setCustomization} />
            </div>
          )}

          {step === 3 && (
            <div className="field-stack">
              <h2>Review Before Sealing</h2>
              <div className="review-summary-box">
                <div className="review-row">
                  <span>Mode</span>
                  <strong>{capsuleType === "self" ? "Personal Capsule" : "Gift Capsule"}</strong>
                </div>
                <div className="review-row">
                  <span>Creator</span>
                  <strong>{creatorName.trim()}</strong>
                </div>
                <div className="review-row">
                  <span>Recipient</span>
                  <strong>{effectiveRecipient}</strong>
                </div>
                <div className="review-row">
                  <span>Centerpiece &amp; Finish</span>
                  <strong>
                    {customization.base.replace("_", " ")} · {customization.material}
                  </strong>
                </div>
                <div className="review-row">
                  <span>Gallery Mode</span>
                  <strong>{customization.memoryPresentation.replace("_", " ")}</strong>
                </div>
                <div className="review-row">
                  <span>Release Date</span>
                  <strong>{RELEASE_DISPLAY_LABEL}</strong>
                </div>
              </div>
              <p className="muted-copy">
                Inspect the live 3D capsule on the right. Once you confirm, our backend provisions
                your UUID, invitation link, and private recovery credential.
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="field-stack">
              <h2>Confirm &amp; Mint Capsule Credentials</h2>
              <p className="muted-copy">
                Ready to generate your secure capsule record in Cloudflare D1. You will receive both
                a public friend invitation link and a one-time owner recovery credential.
              </p>
              {submitting && (
                <div className="loading-inline" role="status">
                  <Loader2 size={18} className="spin-icon" />
                  <span>Generating UUID and cryptographic owner credentials...</span>
                </div>
              )}
            </div>
          )}

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="wizard-nav">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={step === 0 || submitting}
              onClick={() => {
                setError(null);
                setStep((s) => Math.max(0, s - 1));
              }}
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>

            {step < STEPS.length - 1 ? (
              <button type="button" className="btn btn-primary" onClick={handleNext}>
                <span>Continue</span>
                <ArrowRight size={15} />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={handleCreate}
              >
                {submitting ? (
                  <>
                    <Loader2 size={15} className="spin-icon" />
                    <span>Creating Capsule...</span>
                  </>
                ) : (
                  <>
                    <Check size={15} />
                    <span>Create Time Capsule</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <aside className="create-preview-panel">
          <div className="preview-stage-card">
            <div className="preview-stage-head">
              <span className="eyebrow-tag">Live 3D Preview</span>
              <strong>{effectiveRecipient}</strong>
            </div>
            <CapsuleViewport
              customization={customization}
              recipientName={effectiveRecipient}
              className="create-capsule-viewport"
              ariaLabel={`Live preview of ${effectiveRecipient}'s customized 3D capsule`}
            />
            <p className="preview-quote">&ldquo;{greetingMessage}&rdquo;</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
