import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Check,
  Copy,
  Download,
  ImagePlus,
  KeyRound,
  Loader2,
  Trash2,
} from "lucide-react";
import { GlassSlideToConfirm } from "@/components/liquid-glass/glass-slide-to-confirm";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { CANONICAL_URL, LIMITS, RELEASE_DISPLAY_LABEL } from "../../shared/constants";
import type { CapsuleType, CreateCapsuleResponse, EnvelopeStyle, StarTone } from "../../shared/contracts";
import { DEFAULT_CUSTOMIZATION, type CapsuleCustomization } from "../../shared/customization";
import {
  ApiError,
  createCapsule,
  submitMemoryEntry,
  submitMysteryBox,
  submitWish,
} from "../lib/api";
import { downloadInvitationCard, downloadRecoveryCard } from "../lib/cards";
import { rememberCreatedCapsule } from "../lib/recentCapsules";
import { getPreviewChamberContent } from "../lib/chamberContent";
import { useThreeStage } from "../three/ThreeStageProvider";
import { CapsuleCustomizer } from "./CapsuleCustomizer";
import { InviteQrCard } from "./InviteQrCard";
import { StudioDrawer } from "./MotionPrimitives";

interface StagedCreatePhoto {
  id: string;
  file: File;
  previewUrl: string;
  caption: string;
}

const STEPS = [
  { code: "00", label: "Recipient" },
  { code: "01", label: "Memory Slide" },
  { code: "02", label: "Sealed Note" },
  { code: "03", label: "Wish Core" },
  { code: "04", label: "Seal" },
] as const;

export function CreateCapsuleDrawer({
  isOpen,
  initialStep = 0,
  onClose,
  onOpenOwnerConsole,
}: {
  isOpen: boolean;
  initialStep?: number;
  onClose: () => void;
  onOpenOwnerConsole: (recoveryCode: string) => void;
}) {
  const {
    setCapsuleCustomization,
    setActiveChamber,
    setExploded,
    setLiveBindings,
    setStageContent,
    triggerSealSequence,
    setDrawerOpen,
  } = useThreeStage();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  const [step, setStep] = useState(initialStep);
  const [capsuleType, setCapsuleType] = useState<CapsuleType>("gift");
  const [creatorName, setCreatorName] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [greetingMessage, setGreetingMessage] = useState(
    "Here is to the moments of 2026 worth keeping until midnight.",
  );
  const [customization, setCustomization] = useState<CapsuleCustomization>(DEFAULT_CUSTOMIZATION);
  const [showAdvancedFinish, setShowAdvancedFinish] = useState(false);

  // Live-bound Chamber 01, 02, 03 staged keepsakes
  const [stagedPhotos, setStagedPhotos] = useState<StagedCreatePhoto[]>([]);
  const [noteMessage, setNoteMessage] = useState("");
  const [envelopeStyle, setEnvelopeStyle] = useState<EnvelopeStyle>("obsidian-folio");
  const [wishText, setWishText] = useState("");
  const [starTone, setStarTone] = useState<StarTone>("champagne-gold");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreateCapsuleResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<"invite" | "recovery" | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep(initialStep);
    }
  }, [isOpen, initialStep]);

  // Keep 3D capsule shifted left and customized in real time while drawer is open
  useEffect(() => {
    setDrawerOpen(isOpen);
    if (!isOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const preview = getPreviewChamberContent();
        setCapsuleCustomization(DEFAULT_CUSTOMIZATION, false, false);
        setStageContent(preview);
        setLiveBindings({
          photoUrls: preview.photos.map((p) => p.url),
          noteHasText: false,
          wishHasText: false,
        });
      }
      return;
    }

    wasOpenRef.current = true;
    setCapsuleCustomization(customization, false, false);
  }, [isOpen, customization, setCapsuleCustomization, setDrawerOpen, setLiveBindings, setStageContent]);

  // Sync Chamber focus & live textures during Steps 1, 2, 3
  useEffect(() => {
    if (!isOpen || created) return;
    if (step === 1) {
      setActiveChamber(1);
    } else if (step === 2) {
      setActiveChamber(2);
    } else if (step === 3) {
      setActiveChamber(3);
    } else if (step === 4) {
      setActiveChamber(null);
      setExploded(true);
    }
  }, [isOpen, step, created, setActiveChamber, setExploded]);

  useEffect(() => {
    if (!isOpen) return;
    const preview = getPreviewChamberContent();
    setLiveBindings({
      photoUrls: stagedPhotos.map((p) => p.previewUrl),
      noteHasText: noteMessage.trim().length > 0,
      wishHasText: wishText.trim().length > 0,
    });
    setStageContent({
      photos:
        stagedPhotos.length > 0
          ? stagedPhotos.map((p, idx) => ({
              id: p.id,
              url: p.previewUrl,
              caption: p.caption.trim() || `Mounted print 0${idx + 1}`,
              dateLabel: `0${idx + 1} · 2026`,
              contributorName: creatorName.trim() || "You",
            }))
          : preview.photos,
      notes: noteMessage.trim()
        ? [
            {
              id: "live-note",
              message: noteMessage.trim(),
              contributorName: creatorName.trim() || "You",
              dateLabel: "DEC 2026",
              envelopeStyle,
            },
          ]
        : preview.notes,
      wishes: wishText.trim()
        ? [
            {
              id: "live-wish",
              wishText: wishText.trim(),
              contributorName: creatorName.trim() || "You",
              starTone,
            },
          ]
        : preview.wishes,
    });
  }, [
    isOpen,
    stagedPhotos,
    noteMessage,
    wishText,
    creatorName,
    envelopeStyle,
    starTone,
    setLiveBindings,
    setStageContent,
  ]);

  useEffect(() => {
    return () => {
      stagedPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, [stagedPhotos]);

  const effectiveRecipient =
    capsuleType === "self" ? creatorName.trim() || "Me" : recipientName.trim() || "Your Friend";

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    setError(null);
    const next = [...stagedPhotos];
    for (const file of Array.from(files)) {
      if (next.length >= LIMITS.MAX_MEMORY_PHOTOS) {
        setError(`Maximum ${LIMITS.MAX_MEMORY_PHOTOS} photos in Chamber 01.`);
        break;
      }
      if (!LIMITS.ALLOWED_IMAGE_MIME_TYPES.includes(file.type as "image/jpeg" | "image/png" | "image/webp")) {
        setError("Only JPEG, PNG, and WebP photos are supported.");
        continue;
      }
      if (file.size > LIMITS.MAX_PHOTO_SIZE_BYTES) {
        setError("Each photo must be 8 MB or smaller.");
        continue;
      }
      next.push({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        caption: "",
      });
    }
    setStagedPhotos(next);
  };

  const removePhoto = (id: string) => {
    setStagedPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const validateStep0 = () => {
    if (!creatorName.trim()) {
      setError("Enter your display name.");
      return false;
    }
    if (capsuleType === "gift" && !recipientName.trim()) {
      setError("Enter the recipient's display name.");
      return false;
    }
    if (greetingMessage.trim().length < 4) {
      setError("Write a short opening greeting (at least 4 characters).");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    setError(null);
    if (step === 0 && !validateStep0()) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleSealCapsule = async () => {
    setError(null);
    if (!validateStep0()) {
      setStep(0);
      throw new Error("Missing creator or recipient details.");
    }

    setSubmitting(true);
    triggerSealSequence();

    try {
      const result = await createCapsule({
        capsuleType,
        creatorName: creatorName.trim(),
        recipientName: capsuleType === "self" ? creatorName.trim() : recipientName.trim(),
        greetingMessage: greetingMessage.trim(),
        customization,
      });

      const senderLabel = creatorName.trim();
      const followUps: Array<Promise<unknown>> = [];

      if (stagedPhotos.length > 0) {
        const formData = new FormData();
        formData.append("displayName", senderLabel);
        formData.append("isAnonymous", "false");
        for (const item of stagedPhotos) {
          formData.append("photos", item.file);
          formData.append("captions", item.caption.trim());
        }
        followUps.push(submitMemoryEntry(result.shareToken, formData, () => {}));
      }

      if (noteMessage.trim()) {
        followUps.push(
          submitMysteryBox(result.shareToken, {
            displayName: senderLabel,
            isAnonymous: false,
            envelopeStyle,
            message: noteMessage.trim(),
          }),
        );
      }

      if (wishText.trim()) {
        followUps.push(
          submitWish(result.shareToken, {
            displayName: senderLabel,
            isAnonymous: false,
            starTone,
            wishText: wishText.trim(),
          }),
        );
      }

      if (followUps.length > 0) {
        await Promise.all(followUps);
      }

      rememberCreatedCapsule({
        id: result.capsule.id,
        recipientName: result.capsule.recipientName,
        shareToken: result.shareToken,
        ownerSecretHint: result.ownerSecretHint,
        createdAt: result.capsule.createdAt,
      });

      await new Promise((resolve) => window.setTimeout(resolve, 340));
      setCreated(result);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Could not seal your capsule right now. Check connection and retry.";
      setError(msg);
      throw err;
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
      // Ignore clipboard failures
    }
  };

  const handleClose = () => {
    stagedPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setStagedPhotos([]);
    setNoteMessage("");
    setWishText("");
    setCreated(null);
    setStep(0);
    setError(null);
    setActiveChamber(null);
    setExploded(false);
    onClose();
  };

  return (
    <StudioDrawer
      isOpen={isOpen}
      title={created ? `${created.capsule.recipientName} — Sealed` : "Seal a 2027 Capsule"}
      subtitle={
        created
          ? `Unlocks ${RELEASE_DISPLAY_LABEL}`
          : "Add opening keepsakes or seal an empty capsule for friends to fill."
      }
      onClose={handleClose}
    >
      {created ? (
        <div className="archival-stack">
          <div className="archival-banner-ok">
            <Check size={16} strokeWidth={1.6} />
            <span>Capsule locked until midnight IST on January 1, 2027.</span>
          </div>

          <article className="archival-card">
            <div className="credential-head">
              <span className="archival-kicker">PUBLIC INVITATION LINK</span>
              <span className="badge-archival">ACCOUNT-FREE</span>
            </div>
            <p className="credential-value">{`${window.location.origin}/c/${created.shareToken}`}</p>
            <div className="credential-actions">
              <button
                type="button"
                className="btn-hairline btn-sm"
                onClick={() =>
                  copyText(`${window.location.origin}/c/${created.shareToken}`, "invite")
                }
              >
                <Copy size={13} strokeWidth={1.5} />
                <span>{copiedKey === "invite" ? "Copied" : "Copy Link"}</span>
              </button>
              <button
                type="button"
                className="btn-hairline btn-sm"
                onClick={() =>
                  downloadInvitationCard({
                    recipientName: created.capsule.recipientName,
                    creatorName: created.capsule.creatorName,
                    greetingMessage: created.capsule.greetingMessage,
                    invitationUrl: `${CANONICAL_URL}/c/${created.shareToken}`,
                  })
                }
              >
                <Download size={13} strokeWidth={1.5} />
                <span>Invitation PNG</span>
              </button>
              <Link
                to={`/c/${created.shareToken}`}
                className="btn-bone btn-sm"
                onClick={handleClose}
              >
                Open Invite →
              </Link>
            </div>
            <InviteQrCard
              invitationUrl={`${CANONICAL_URL}/c/${created.shareToken}`}
              recipientName={created.capsule.recipientName}
            />
          </article>

          <article className="archival-card archival-card--accent">
            <div className="credential-head">
              <span className="archival-kicker">PRIVATE OWNER RECOVERY KEY</span>
              <span className="badge-vermilion">SHOWN ONCE</span>
            </div>
            <p className="recovery-code-display">{created.ownerRecoveryCode}</p>
            <p className="stone-copy">
              Never shared inside invitation links. Save or download this card offline.
            </p>
            <div className="credential-actions">
              <button
                type="button"
                className="btn-hairline btn-sm"
                onClick={() => copyText(created.ownerRecoveryCode, "recovery")}
              >
                <Copy size={13} strokeWidth={1.5} />
                <span>{copiedKey === "recovery" ? "Copied" : "Copy Key"}</span>
              </button>
              <button
                type="button"
                className="btn-hairline btn-sm"
                onClick={() =>
                  downloadRecoveryCard({
                    capsuleId: created.capsule.id,
                    recipientName: created.capsule.recipientName,
                    recoveryCode: created.ownerRecoveryCode,
                    invitationUrl: `${CANONICAL_URL}/c/${created.shareToken}`,
                  })
                }
              >
                <Download size={13} strokeWidth={1.5} />
                <span>Recovery PNG</span>
              </button>
              <button
                type="button"
                className="btn-bone btn-sm"
                onClick={() => {
                  const code = created.ownerRecoveryCode;
                  handleClose();
                  onOpenOwnerConsole(code);
                }}
              >
                <KeyRound size={13} strokeWidth={1.5} />
                <span>Manage Capsule</span>
              </button>
            </div>
          </article>
        </div>
      ) : (
        <div className="archival-stack">
          <ol className="drawer-step-rail" aria-label="Creation steps">
            {STEPS.map((item, idx) => (
              <li key={item.code}>
                <button
                  type="button"
                  className={`drawer-step-btn ${idx === step ? "is-current" : ""} ${idx < step ? "is-done" : ""}`}
                  onClick={() => {
                    if (idx === 0 || validateStep0()) {
                      setError(null);
                      setStep(idx);
                    }
                  }}
                >
                  <span className="mono-num">{item.code}</span>
                  <span>{item.label}</span>
                </button>
              </li>
            ))}
          </ol>

          {step === 0 && (
            <div className="archival-stack">
              <div className="choice-grid-2">
                <button
                  type="button"
                  className={`choice-tile ${capsuleType === "gift" ? "is-selected" : ""}`}
                  onClick={() => setCapsuleType("gift")}
                >
                  <span className="archival-kicker">GIFT EDITION</span>
                  <strong>For Someone Else</strong>
                  <span>Invite friends to contribute secretly for Jan 1, 2027.</span>
                </button>
                <button
                  type="button"
                  className={`choice-tile ${capsuleType === "self" ? "is-selected" : ""}`}
                  onClick={() => setCapsuleType("self")}
                >
                  <span className="archival-kicker">PERSONAL EDITION</span>
                  <strong>For Myself</strong>
                  <span>Gather 2026 photographs, notes, and wishes to revisit.</span>
                </button>
              </div>

              <label className="archival-field">
                <span>Your Name</span>
                <input
                  type="text"
                  maxLength={LIMITS.MAX_NAME_CHARS}
                  value={creatorName}
                  onChange={(e) => setCreatorName(e.target.value)}
                  placeholder="Your display name"
                />
              </label>

              {capsuleType === "gift" && (
                <label className="archival-field">
                  <span>Recipient Name</span>
                  <input
                    type="text"
                    maxLength={LIMITS.MAX_NAME_CHARS}
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Who opens this capsule?"
                  />
                </label>
              )}

              <label className="archival-field">
                <div className="label-split">
                  <span>Opening Greeting</span>
                  <span className="mono-num">
                    {greetingMessage.length}/{LIMITS.MAX_GREETING_CHARS}
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={LIMITS.MAX_GREETING_CHARS}
                  value={greetingMessage}
                  onChange={(e) => setGreetingMessage(e.target.value)}
                />
              </label>

              <div className="archival-divider-row">
                <span className="archival-kicker">HARDWARE FINISH</span>
                <button
                  type="button"
                  className="hud-link"
                  onClick={() => setShowAdvancedFinish((v) => !v)}
                >
                  {showAdvancedFinish ? "Hide Finish Options" : "Customize Finish"}
                </button>
              </div>

              {showAdvancedFinish ? (
                <CapsuleCustomizer value={customization} onChange={setCustomization} />
              ) : (
                <div className="segmented-row">
                  {(
                    [
                      ["charcoal", "Graphite"],
                      ["silver", "Titanium"],
                      ["gold", "Brass"],
                      ["pine", "Deep Pine"],
                    ] as const
                  ).map(([mat, label]) => (
                    <button
                      key={mat}
                      type="button"
                      className={`segmented-btn ${customization.material === mat ? "is-selected" : ""}`}
                      onClick={() => setCustomization((prev) => ({ ...prev, material: mat }))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="archival-stack">
              <div className="chamber-step-head">
                <span className="archival-kicker">CHAMBER 01 · MEMORY SLIDE</span>
                <p className="stone-copy">
                  Upload 1–2 photographs from 2026 to mount them live inside the upper optical
                  chamber, or skip to let friends add photos later.
                </p>
              </div>

              {stagedPhotos.length < LIMITS.MAX_MEMORY_PHOTOS && (
                <div className="archival-dropzone">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      addPhotos(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <ImagePlus size={20} strokeWidth={1.5} />
                  <span className="stone-copy">
                    Select up to {LIMITS.MAX_MEMORY_PHOTOS - stagedPhotos.length} photo(s) · JPEG,
                    PNG, WebP
                  </span>
                  <button
                    type="button"
                    className="btn-hairline btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Mount 2026 Photos
                  </button>
                </div>
              )}

              {stagedPhotos.length > 0 && (
                <div className="staged-photos-grid">
                  {stagedPhotos.map((item, idx) => (
                    <div key={item.id} className="staged-photo-card">
                      <div className="staged-photo-frame">
                        <img src={item.previewUrl} alt={`Mounted print ${idx + 1}`} />
                        <button
                          type="button"
                          className="icon-pill-btn"
                          aria-label={`Remove photo ${idx + 1}`}
                          onClick={() => removePhoto(item.id)}
                        >
                          <Trash2 size={13} strokeWidth={1.5} />
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={LIMITS.MAX_CAPTION_CHARS}
                        value={item.caption}
                        onChange={(e) =>
                          setStagedPhotos((prev) =>
                            prev.map((p) =>
                              p.id === item.id ? { ...p, caption: e.target.value } : p,
                            ),
                          )
                        }
                        placeholder={`Caption for print 0${idx + 1}`}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="archival-stack">
              <div className="chamber-step-head">
                <span className="archival-kicker">CHAMBER 02 · SEALED NOTE</span>
                <p className="stone-copy">
                  Write a private note (emoji supported) to seal under the vermilion wax stamp in
                  Chamber 02, or skip for later.
                </p>
              </div>

              <div className="segmented-row">
                {(
                  [
                    ["obsidian-folio", "Obsidian"],
                    ["ivory-wax", "Bone Paper"],
                    ["gold-seal", "Brass Seal"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`segmented-btn ${envelopeStyle === key ? "is-selected" : ""}`}
                    onClick={() => setEnvelopeStyle(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="archival-field">
                <div className="label-split">
                  <span>Private Letter (Optional)</span>
                  <span className="mono-num">
                    {noteMessage.length}/{LIMITS.MAX_MYSTERY_CHARS}
                  </span>
                </div>
                <textarea
                  rows={5}
                  maxLength={LIMITS.MAX_MYSTERY_CHARS}
                  value={noteMessage}
                  onChange={(e) => setNoteMessage(e.target.value)}
                  placeholder="Write something honest to unseal at midnight..."
                />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="archival-stack">
              <div className="chamber-step-head">
                <span className="archival-kicker">CHAMBER 03 · WISH CORE</span>
                <p className="stone-copy">
                  Inscribe one wish for 2027 to illuminate the frosted quartz wish core, or skip to
                  let friends add theirs.
                </p>
              </div>

              <div className="segmented-row">
                {(
                  [
                    ["champagne-gold", "Amber Core"],
                    ["warm-ivory", "Bone Paper"],
                    ["pale-silver", "Titanium Mist"],
                  ] as const
                ).map(([tone, label]) => (
                  <button
                    key={tone}
                    type="button"
                    className={`segmented-btn ${starTone === tone ? "is-selected" : ""}`}
                    onClick={() => setStarTone(tone)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="archival-field">
                <div className="label-split">
                  <span>2027 Wish (Optional)</span>
                  <span className="mono-num">
                    {wishText.length}/{LIMITS.MAX_WISH_CHARS}
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={LIMITS.MAX_WISH_CHARS}
                  value={wishText}
                  onChange={(e) => setWishText(e.target.value)}
                  placeholder="One wish for the year ahead..."
                />
              </label>
            </div>
          )}

          {step === 4 && (
            <div className="archival-stack">
              <span className="archival-kicker">FINAL ARCHIVAL SPECIFICATION</span>
              <div className="review-summary-box">
                <div className="review-row">
                  <span>Recipient</span>
                  <strong>{effectiveRecipient}</strong>
                </div>
                <div className="review-row">
                  <span>Creator</span>
                  <strong>{creatorName.trim()}</strong>
                </div>
                <div className="review-row">
                  <span>Chamber 01 · Photos</span>
                  <strong className="mono-num">{stagedPhotos.length} staged</strong>
                </div>
                <div className="review-row">
                  <span>Chamber 02 · Note</span>
                  <strong className="mono-num">
                    {noteMessage.trim() ? "Wax-sealed" : "Open for friends"}
                  </strong>
                </div>
                <div className="review-row">
                  <span>Chamber 03 · Wish</span>
                  <strong className="mono-num">
                    {wishText.trim() ? "Inscribed" : "Open for friends"}
                  </strong>
                </div>
                <div className="review-row">
                  <span>Release Timestamp</span>
                  <strong className="mono-num">JAN 01 2027 · 00:00 IST</strong>
                </div>
              </div>

              {submitting && (
                <div className="loading-inline" role="status">
                  <Loader2 size={15} className="spin-icon" />
                  <span>Locking chambers and minting recovery key...</span>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          {step === 4 && (
            <GlassSurfaceProvider surface="hybrid">
              <div className="wizard-slide-wrap">
                <GlassSlideToConfirm
                  size="md"
                  pendingLabel="Sealing"
                  successLabel="Sealed"
                  errorLabel="Try again"
                  fillClassName="bg-[#D95D39] text-[#F1EFEA]"
                  onConfirm={handleSealCapsule}
                >
                  Slide to seal until 2027
                </GlassSlideToConfirm>
              </div>
            </GlassSurfaceProvider>
          )}

          <div className="wizard-nav">
            <button
              type="button"
              className="btn-hairline"
              disabled={step === 0 || submitting}
              onClick={() => {
                setError(null);
                setStep((s) => Math.max(0, s - 1));
              }}
            >
              ← Back
            </button>

            {step < STEPS.length - 1 && (
              <button type="button" className="btn-bone" onClick={handleNext}>
                {step >= 1 &&
                ((step === 1 && stagedPhotos.length === 0) ||
                  (step === 2 && !noteMessage.trim()) ||
                  (step === 3 && !wishText.trim()))
                  ? "Skip / Continue →"
                  : "Continue →"}
              </button>
            )}
          </div>
        </div>
      )}
    </StudioDrawer>
  );
}
