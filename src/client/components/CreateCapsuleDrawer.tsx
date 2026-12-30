import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  ImagePlus,
  KeyRound,
  Loader2,
  Trash2,
} from "lucide-react";
import { GlassActionButton } from "@/components/liquid-glass/glass-action-button";
import { GlassButton } from "@/components/liquid-glass/glass-button";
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
import { getPreviewChamberContent } from "../lib/chamberContent";
import { triggerMicroHaptic } from "../lib/deviceProfile";
import { formatCount, formatNumber } from "../lib/format";
import { PRIMARY_VERMILION_GLASS, SECONDARY_SMOKED_GLASS, ICON_CIRCLE_SMOKED_GLASS } from "../lib/glassProps";
import { rememberCreatedCapsule } from "../lib/recentCapsules";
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
  { code: "00", label: "Setup" },
  { code: "01", label: "Photos" },
  { code: "02", label: "Note" },
  { code: "03", label: "Wish" },
  { code: "04", label: "Seal" },
] as const;

const FINISH_PILLS = [
  { key: "charcoal", label: "Graphite", swatch: "#1F2229" },
  { key: "silver", label: "Titanium", swatch: "#C7C4BC" },
  { key: "gold", label: "Brass", swatch: "#C6A46C" },
  { key: "pine", label: "Deep Pine", swatch: "#2B463C" },
] as const;

const ENVELOPE_PILLS = [
  { key: "obsidian-folio", label: "Obsidian", swatch: "#1A1D24" },
  { key: "ivory-wax", label: "Bone Paper", swatch: "#EAE6DC" },
  { key: "gold-seal", label: "Brass Seal", swatch: "#C6A46C" },
] as const;

const WISH_TONE_PILLS = [
  { key: "champagne-gold", label: "Amber Core", swatch: "#E5AF67" },
  { key: "warm-ivory", label: "Bone Paper", swatch: "#EAE6DC" },
  { key: "pale-silver", label: "Titanium Mist", swatch: "#C7C4BC" },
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
  const errorRef = useRef<HTMLParagraphElement | null>(null);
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

  const [stagedPhotos, setStagedPhotos] = useState<StagedCreatePhoto[]>([]);
  const [isDragging, setIsDragging] = useState(false);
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

  useEffect(() => {
    if (error) {
      errorRef.current?.focus();
    }
  }, [error]);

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
              dateLabel: "Dec 2026",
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
        setError(`Maximum ${formatCount(LIMITS.MAX_MEMORY_PHOTOS, "photo", "photos")} in Chamber 01.`);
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
      setError("Enter the recipient’s display name.");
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
    if (step === 0 && !validateStep0()) {
      return Promise.reject(new Error("Missing creator or recipient details."));
    }
    triggerMicroHaptic(6);
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
    return Promise.resolve();
  };

  const handleSealCapsule = async () => {
    setError(null);
    if (!validateStep0()) {
      setStep(0);
      throw new Error("Missing creator or recipient details.");
    }

    setSubmitting(true);
    triggerMicroHaptic(12);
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

  const isSkippingStep =
    step >= 1 &&
    ((step === 1 && stagedPhotos.length === 0) ||
      (step === 2 && !noteMessage.trim()) ||
      (step === 3 && !wishText.trim()));

  const remainingPhotos = LIMITS.MAX_MEMORY_PHOTOS - stagedPhotos.length;

  return (
    <StudioDrawer
      isOpen={isOpen}
      title={
        created ? (
          <>
            <bdi dir="auto">{created.capsule.recipientName}</bdi>{" "}
            <span className="opacity-65 font-sans text-[0.7em] align-middle">
              · Capsule Sealed
            </span>
          </>
        ) : (
          "Seal a 2027 Capsule"
        )
      }
      accessibleTitle={
        created ? `${created.capsule.recipientName} — Capsule Sealed` : "Seal a 2027 Capsule"
      }
      subtitle={
        created
          ? `Unlocks ${RELEASE_DISPLAY_LABEL}`
          : "Add opening keepsakes or seal an empty capsule for friends to fill."
      }
      onClose={handleClose}
    >
      {created ? (
        <GlassSurfaceProvider surface="hybrid">
          <div className="archival-stack">
            <div className="archival-banner-ok">
              <Check size={16} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
              <span>Capsule locked until midnight IST on January 1, 2027.</span>
            </div>

            <article className="archival-card">
              <div className="credential-head">
                <span className="archival-kicker">Public invitation link</span>
                <span className="badge-archival">Account-free</span>
              </div>
              <p className="credential-value" dir="ltr">
                {`${window.location.origin}/c/${created.shareToken}`}
              </p>
              <div className="credential-actions">
                <GlassButton
                  size="sm"
                  {...SECONDARY_SMOKED_GLASS}
                  icon={<Copy size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={() =>
                    copyText(`${window.location.origin}/c/${created.shareToken}`, "invite")
                  }
                >
                  {copiedKey === "invite" ? "Copied" : "Copy link"}
                </GlassButton>
                <GlassButton
                  size="sm"
                  {...SECONDARY_SMOKED_GLASS}
                  icon={<Download size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={() =>
                    downloadInvitationCard({
                      recipientName: created.capsule.recipientName,
                      creatorName: created.capsule.creatorName,
                      greetingMessage: created.capsule.greetingMessage,
                      invitationUrl: `${CANONICAL_URL}/c/${created.shareToken}`,
                    })
                  }
                >
                  Invitation PNG
                </GlassButton>
                <GlassButton
                  asChild
                  size="sm"
                  {...PRIMARY_VERMILION_GLASS}
                  icon={
                    <ArrowRight
                      size={13}
                      strokeWidth={2}
                      absoluteStrokeWidth
                      className="rtl:-scale-x-100"
                      aria-hidden="true"
                    />
                  }
                  iconPosition="end"
                >
                  <Link to={`/c/${created.shareToken}`} onClick={handleClose}>
                    Open invite
                  </Link>
                </GlassButton>
              </div>
              <InviteQrCard
                invitationUrl={`${CANONICAL_URL}/c/${created.shareToken}`}
                recipientName={created.capsule.recipientName}
              />
            </article>

            <article className="archival-card archival-card--accent">
              <div className="credential-head">
                <span className="archival-kicker">Private owner recovery key</span>
                <span className="badge-vermilion">Shown once</span>
              </div>
              <p className="recovery-code-display" dir="ltr">
                {created.ownerRecoveryCode}
              </p>
              <p className="stone-copy">
                Never shared inside invitation links. Save or download this card offline.
              </p>
              <div className="credential-actions">
                <GlassButton
                  size="sm"
                  {...SECONDARY_SMOKED_GLASS}
                  icon={<Copy size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={() => copyText(created.ownerRecoveryCode, "recovery")}
                >
                  {copiedKey === "recovery" ? "Copied" : "Copy key"}
                </GlassButton>
                <GlassButton
                  size="sm"
                  {...SECONDARY_SMOKED_GLASS}
                  icon={<Download size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={() =>
                    downloadRecoveryCard({
                      capsuleId: created.capsule.id,
                      recipientName: created.capsule.recipientName,
                      recoveryCode: created.ownerRecoveryCode,
                      invitationUrl: `${CANONICAL_URL}/c/${created.shareToken}`,
                    })
                  }
                >
                  Recovery PNG
                </GlassButton>
                <GlassButton
                  size="sm"
                  {...PRIMARY_VERMILION_GLASS}
                  icon={<KeyRound size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                  iconPosition="start"
                  onClick={() => {
                    const code = created.ownerRecoveryCode;
                    handleClose();
                    onOpenOwnerConsole(code);
                  }}
                >
                  Manage capsule
                </GlassButton>
              </div>
            </article>
          </div>
        </GlassSurfaceProvider>
      ) : (
        <GlassSurfaceProvider surface="hybrid">
          <div className="archival-stack">
            <nav
              className="drawer-stepper"
              aria-label="Creation steps"
              style={{ ["--active-step" as string]: step }}
            >
              <span className="drawer-stepper-pill" aria-hidden="true" />
              {STEPS.map((item, idx) => {
                const isCurrent = idx === step;
                const isDone = idx < step;
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-current={isCurrent ? "step" : undefined}
                    className={`drawer-stepper-item ${isCurrent ? "is-current" : ""} ${isDone ? "is-done" : ""}`}
                    onClick={() => {
                      if (idx === 0 || validateStep0()) {
                        setError(null);
                        triggerMicroHaptic(6);
                        setStep(idx);
                      }
                    }}
                  >
                    {isCurrent && <span className="drawer-stepper-dot" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {step === 0 && (
              <div className="archival-stack">
                <div className="choice-grid-2">
                  <button
                    type="button"
                    className={`choice-tile ${capsuleType === "gift" ? "is-selected" : ""}`}
                    onClick={() => {
                      setCapsuleType("gift");
                      if (error) setError(null);
                    }}
                  >
                    <span className="active-card-dot" aria-hidden="true" />
                    <span className="archival-kicker">Gift edition</span>
                    <strong>For Someone Else</strong>
                    <span>Invite friends to contribute secretly for Jan 1, 2027.</span>
                  </button>
                  <button
                    type="button"
                    className={`choice-tile ${capsuleType === "self" ? "is-selected" : ""}`}
                    onClick={() => {
                      setCapsuleType("self");
                      if (error) setError(null);
                    }}
                  >
                    <span className="active-card-dot" aria-hidden="true" />
                    <span className="archival-kicker">Personal edition</span>
                    <strong>For Myself</strong>
                    <span>Gather 2026 photographs, notes, and wishes to revisit.</span>
                  </button>
                </div>

                <label className="archival-field">
                  <span>Your name</span>
                  <input
                    type="text"
                    className="glass-input"
                    maxLength={LIMITS.MAX_NAME_CHARS}
                    value={creatorName}
                    onChange={(e) => {
                      setCreatorName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Your display name"
                  />
                </label>

                {capsuleType === "gift" && (
                  <label className="archival-field">
                    <span>Recipient name</span>
                    <input
                      type="text"
                      className="glass-input"
                      maxLength={LIMITS.MAX_NAME_CHARS}
                      value={recipientName}
                      onChange={(e) => {
                        setRecipientName(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Who opens this capsule?"
                    />
                  </label>
                )}

                <label className="archival-field">
                  <div className="label-split">
                    <span>Opening greeting</span>
                    <bdi dir="ltr" className="mono-num">
                      {formatNumber(greetingMessage.length)}/{formatNumber(LIMITS.MAX_GREETING_CHARS)}
                    </bdi>
                  </div>
                  <textarea
                    rows={3}
                    className="glass-input"
                    maxLength={LIMITS.MAX_GREETING_CHARS}
                    value={greetingMessage}
                    onChange={(e) => {
                      setGreetingMessage(e.target.value);
                      if (error) setError(null);
                    }}
                  />
                </label>

                <div className="archival-divider-row">
                  <span className="archival-kicker">Hardware finish</span>
                  <button
                    type="button"
                    className="hud-link"
                    onClick={() => setShowAdvancedFinish((v) => !v)}
                  >
                    {showAdvancedFinish ? "Hide finish options" : "Customize finish"}
                  </button>
                </div>

                {showAdvancedFinish ? (
                  <CapsuleCustomizer value={customization} onChange={setCustomization} />
                ) : (
                  <div className="glass-pill-row" role="radiogroup" aria-label="Hardware finish">
                    {FINISH_PILLS.map((item) => {
                      const active = customization.material === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`glass-finish-pill ${active ? "is-selected" : ""}`}
                          onClick={() =>
                            setCustomization((prev) => ({ ...prev, material: item.key }))
                          }
                        >
                          <span
                            className="glass-swatch-dot"
                            style={{ backgroundColor: item.swatch }}
                            aria-hidden="true"
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {step === 1 && (
              <div className="archival-stack">
                <div className="chamber-step-head">
                  <span className="archival-kicker">Chamber 01 · Memory slide</span>
                  <p className="stone-copy">
                    Upload 1–2 photographs from 2026 to mount them inside the upper optical chamber,
                    or skip to let friends add photos later.
                  </p>
                </div>

                {stagedPhotos.length < LIMITS.MAX_MEMORY_PHOTOS && (
                  <div
                    className={`archival-dropzone ${isDragging ? "is-dragging" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      addPhotos(e.dataTransfer.files);
                    }}
                  >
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
                    <div className="dropzone-icon-ring" aria-hidden="true">
                      <ImagePlus size={18} strokeWidth={1.5} absoluteStrokeWidth />
                    </div>
                    <span className="stone-copy">
                      Select up to {formatCount(remainingPhotos, "photo", "photos")} · JPEG, PNG,
                      WebP
                    </span>
                    <GlassButton
                      size="sm"
                      {...SECONDARY_SMOKED_GLASS}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Mount 2026 photos
                    </GlassButton>
                  </div>
                )}

                {stagedPhotos.length > 0 && (
                  <div className="staged-photos-grid">
                    {stagedPhotos.map((item, idx) => (
                      <div key={item.id} className="staged-photo-card">
                        <div className="staged-photo-frame">
                          <img src={item.previewUrl} alt={`Mounted print ${idx + 1}`} />
                          <div className="staged-photo-actions">
                            <GlassButton
                              size="sm"
                              {...ICON_CIRCLE_SMOKED_GLASS}
                              aria-label={`Remove photo ${idx + 1}`}
                              onClick={() => removePhoto(item.id)}
                            >
                              <Trash2 size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                            </GlassButton>
                          </div>
                        </div>
                        <input
                          type="text"
                          className="glass-input"
                          maxLength={LIMITS.MAX_CAPTION_CHARS}
                          value={item.caption}
                          onChange={(e) =>
                            setStagedPhotos((prev) =>
                              prev.map((p) =>
                                p.id === item.id ? { ...p, caption: e.target.value } : p,
                              ),
                            )
                          }
                          placeholder={`Print 0${idx + 1} caption`}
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
                  <span className="archival-kicker">Chamber 02 · Sealed note</span>
                  <p className="stone-copy">
                    Write a private note to seal under the vermilion wax stamp in Chamber 02, or
                    skip for later.
                  </p>
                </div>

                <div className="glass-pill-row" role="radiogroup" aria-label="Envelope style">
                  {ENVELOPE_PILLS.map((item) => {
                    const active = envelopeStyle === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`glass-finish-pill ${active ? "is-selected" : ""}`}
                        onClick={() => setEnvelopeStyle(item.key)}
                      >
                        <span
                          className="glass-swatch-dot"
                          style={{ backgroundColor: item.swatch }}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <label className="archival-field">
                  <div className="label-split">
                    <span>Private letter (optional)</span>
                    <bdi dir="ltr" className="mono-num">
                      {formatNumber(noteMessage.length)}/{formatNumber(LIMITS.MAX_MYSTERY_CHARS)}
                    </bdi>
                  </div>
                  <textarea
                    rows={5}
                    className="glass-input"
                    maxLength={LIMITS.MAX_MYSTERY_CHARS}
                    value={noteMessage}
                    onChange={(e) => setNoteMessage(e.target.value)}
                    placeholder="Write something honest to unseal at midnight…"
                  />
                </label>
              </div>
            )}

            {step === 3 && (
              <div className="archival-stack">
                <div className="chamber-step-head">
                  <span className="archival-kicker">Chamber 03 · Wish core</span>
                  <p className="stone-copy">
                    Inscribe one wish for 2027 to illuminate the frosted quartz wish core, or skip to
                    let friends add theirs.
                  </p>
                </div>

                <div className="glass-pill-row" role="radiogroup" aria-label="Wish core tone">
                  {WISH_TONE_PILLS.map((item) => {
                    const active = starTone === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`glass-finish-pill ${active ? "is-selected" : ""}`}
                        onClick={() => setStarTone(item.key)}
                      >
                        <span
                          className="glass-swatch-dot"
                          style={{ backgroundColor: item.swatch }}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <label className="archival-field">
                  <div className="label-split">
                    <span>2027 wish (optional)</span>
                    <bdi dir="ltr" className="mono-num">
                      {formatNumber(wishText.length)}/{formatNumber(LIMITS.MAX_WISH_CHARS)}
                    </bdi>
                  </div>
                  <textarea
                    rows={4}
                    className="glass-input"
                    maxLength={LIMITS.MAX_WISH_CHARS}
                    value={wishText}
                    onChange={(e) => setWishText(e.target.value)}
                    placeholder="One wish for the year ahead…"
                  />
                </label>
              </div>
            )}

            {step === 4 && (
              <div className="archival-stack">
                <span className="archival-kicker">Final specification</span>
                <div className="review-summary-box">
                  <div className="review-row">
                    <span>Recipient</span>
                    <strong dir="auto">{effectiveRecipient}</strong>
                  </div>
                  <div className="review-row">
                    <span>Creator</span>
                    <strong dir="auto">{creatorName.trim()}</strong>
                  </div>
                  <div className="review-row">
                    <span>Chamber 01 · Photos</span>
                    <strong className="mono-num">{formatNumber(stagedPhotos.length)} staged</strong>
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
                    <span>Release time</span>
                    <strong className="mono-num">Jan 1, 2027 · 00:00 IST</strong>
                  </div>
                </div>

                {submitting && (
                  <div className="loading-inline" role="status">
                    <Loader2 size={15} strokeWidth={1.5} absoluteStrokeWidth className="spin-icon" aria-hidden="true" />
                    <span>Locking chambers and minting recovery key…</span>
                  </div>
                )}
              </div>
            )}

            {error && (
              <p ref={errorRef} tabIndex={-1} className="form-error focus:outline-none" role="alert">
                {error}
              </p>
            )}

            {step === 4 && (
              <div className="wizard-slide-wrap">
                <GlassSlideToConfirm
                  size="md"
                  pendingLabel="Sealing"
                  successLabel="Sealed"
                  errorLabel="Try again"
                  fillClassName="bg-[#B84424] text-[#F1EFEA]"
                  onConfirm={handleSealCapsule}
                >
                  Slide to seal until 2027
                </GlassSlideToConfirm>
              </div>
            )}

            <div className="wizard-nav">
              <GlassButton
                size="md"
                {...SECONDARY_SMOKED_GLASS}
                disabled={step === 0 || submitting}
                icon={
                  <ArrowLeft
                    size={15}
                    strokeWidth={2}
                    absoluteStrokeWidth
                    className="rtl:-scale-x-100"
                    aria-hidden="true"
                  />
                }
                iconPosition="start"
                onClick={() => {
                  setError(null);
                  triggerMicroHaptic(6);
                  setStep((s) => Math.max(0, s - 1));
                }}
              >
                Back
              </GlassButton>

              {step < STEPS.length - 1 &&
                (isSkippingStep ? (
                  <GlassButton
                    size="md"
                    {...SECONDARY_SMOKED_GLASS}
                    icon={
                      <ArrowRight
                        size={15}
                        strokeWidth={2}
                        absoluteStrokeWidth
                        className="rtl:-scale-x-100"
                        aria-hidden="true"
                      />
                    }
                    iconPosition="end"
                    onClick={() => {
                      void handleNext().catch(() => {});
                    }}
                  >
                    Skip
                  </GlassButton>
                ) : (
                  <GlassActionButton
                    size="md"
                    resetKey={step}
                    {...PRIMARY_VERMILION_GLASS}
                    pendingLabel="Advancing"
                    successLabel="Ready"
                    onAction={handleNext}
                  >
                    Continue
                  </GlassActionButton>
                ))}
            </div>
          </div>
        </GlassSurfaceProvider>
      )}
    </StudioDrawer>
  );
}
