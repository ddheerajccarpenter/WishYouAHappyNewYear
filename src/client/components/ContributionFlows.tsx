import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  Lock,
  MailOpen,
  Replace,
  Trash2,
} from "lucide-react";
import { Checkbox } from "@/components/liquid-glass/controls/Checkbox";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { LIMITS } from "../../shared/constants";
import type {
  ContributionCounts,
  EnvelopeStyle,
  StarTone,
  UnlockedCollectionResponse,
  UnlockedMemoryEntry,
  UnlockedMysteryBox,
  UnlockedWishEntry,
} from "../../shared/contracts";
import type { CapsuleCustomization } from "../../shared/customization";
import {
  ApiError,
  markMysteryBoxOpened,
  submitMemoryEntry,
  submitMysteryBox,
  submitWish,
} from "../lib/api";
import { PRIMARY_VERMILION_GLASS, SECONDARY_SMOKED_GLASS } from "../lib/glassProps";
import { useThreeStage } from "../three/ThreeStageProvider";
import { AccessibleModal } from "./MotionPrimitives";

interface StagedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  caption: string;
}

const ENVELOPE_PILLS = [
  { key: "obsidian-folio", label: "Obsidian Folio", swatch: "#1A1D24" },
  { key: "ivory-wax", label: "Bone Paper", swatch: "#EAE6DC" },
  { key: "gold-seal", label: "Brass Seal", swatch: "#C6A46C" },
] as const;

const WISH_TONE_PILLS = [
  { key: "champagne-gold", label: "Amber Core", swatch: "#E5AF67" },
  { key: "warm-ivory", label: "Bone Paper", swatch: "#EAE6DC" },
  { key: "pale-silver", label: "Titanium Mist", swatch: "#C7C4BC" },
] as const;

export function MemoryContributionModal({
  isOpen,
  onClose,
  shareToken,
  recipientName,
  onSubmitted,
}: {
  isOpen: boolean;
  onClose: () => void;
  shareToken: string;
  recipientName: string;
  onSubmitted: (counts: ContributionCounts) => void;
}) {
  const { setActiveChamber, setLiveBindings } = useThreeStage();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetIdRef = useRef<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [memoryDate, setMemoryDate] = useState("");
  const [photos, setPhotos] = useState<StagedPhoto[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successCounts, setSuccessCounts] = useState<ContributionCounts | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveChamber(1);
    setLiveBindings({
      photoUrls: photos.map((p) => p.previewUrl),
      noteHasText: false,
      wishHasText: false,
    });
  }, [isOpen, photos, setActiveChamber, setLiveBindings]);

  useEffect(() => {
    return () => {
      for (const p of photos) {
        URL.revokeObjectURL(p.previewUrl);
      }
    };
  }, [photos]);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    setError(null);
    const next = [...photos];
    for (const file of Array.from(incoming)) {
      if (next.length >= LIMITS.MAX_MEMORY_PHOTOS) {
        setError(`Up to ${LIMITS.MAX_MEMORY_PHOTOS} photos can be mounted per submission.`);
        break;
      }
      if (!LIMITS.ALLOWED_IMAGE_MIME_TYPES.includes(file.type as "image/jpeg" | "image/png" | "image/webp")) {
        setError("Only JPEG, PNG, and WebP photographs are supported.");
        continue;
      }
      if (file.size > LIMITS.MAX_PHOTO_SIZE_BYTES) {
        setError("Each photograph must be 8 MB or smaller.");
        continue;
      }
      next.push({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        caption: "",
      });
    }
    setPhotos(next);
  };

  const replacePhoto = (id: string, file: File | undefined) => {
    if (!file) return;
    if (!LIMITS.ALLOWED_IMAGE_MIME_TYPES.includes(file.type as "image/jpeg" | "image/png" | "image/webp")) {
      setError("Only JPEG, PNG, and WebP photographs are supported.");
      return;
    }
    if (file.size > LIMITS.MAX_PHOTO_SIZE_BYTES) {
      setError("Each photograph must be 8 MB or smaller.");
      return;
    }
    setError(null);
    setPhotos((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        URL.revokeObjectURL(p.previewUrl);
        return { ...p, file, previewUrl: URL.createObjectURL(file) };
      }),
    );
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isAnonymous && !displayName.trim()) {
      setError("Please add your name or mark this memory as anonymous.");
      return;
    }
    if (photos.length === 0) {
      setError("Select 1 or 2 photographs from 2026.");
      return;
    }

    const formData = new FormData();
    formData.append("displayName", displayName.trim());
    formData.append("isAnonymous", String(isAnonymous));
    if (memoryDate) formData.append("memoryDate", memoryDate);
    for (const p of photos) {
      formData.append("photos", p.file);
      formData.append("captions", p.caption.trim());
    }

    try {
      setUploadProgress(0);
      const res = await submitMemoryEntry(shareToken, formData, (pct) => {
        setUploadProgress(pct);
      });
      setUploadProgress(null);
      setSuccessCounts(res.counts);
      onSubmitted(res.counts);
    } catch (err) {
      setUploadProgress(null);
      setError(err instanceof ApiError ? err.message : "Could not upload photographs.");
    }
  };

  const resetAndClose = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPhotos([]);
    setDisplayName("");
    setMemoryDate("");
    setError(null);
    setSuccessCounts(null);
    setUploadProgress(null);
    setLiveBindings({ photoUrls: [], noteHasText: false, wishHasText: false });
    onClose();
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      title={`01 · Memory Slide for ${recipientName}`}
      onClose={resetAndClose}
      maxWidth="620px"
    >
      <GlassSurfaceProvider surface="hybrid">
        {successCounts ? (
          <div className="confirmation-panel">
            <div className="confirmation-badge">
              <Check size={18} strokeWidth={1.6} />
            </div>
            <h3>Mounted inside Chamber 01</h3>
            <p className="stone-copy">
              Your 2026 photographs stay privately sealed until January 1, 2027, 00:00 IST.
            </p>
            <GlassButton size="md" {...PRIMARY_VERMILION_GLASS} onClick={resetAndClose}>
              Return to Capsule
            </GlassButton>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="archival-stack">
            <p className="stone-copy">
              Mount up to two 2026 photographs onto the upper slide. Images remain hidden until
              midnight IST.
            </p>

            <div className="field-row-2">
              <label className="archival-field">
                <span>Your Name</span>
                <input
                  type="text"
                  className="glass-input"
                  disabled={isAnonymous}
                  maxLength={LIMITS.MAX_NAME_CHARS}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={isAnonymous ? "A Friend" : "How they know you"}
                />
              </label>
              <label className="archival-field">
                <span>Date (Optional)</span>
                <input
                  type="date"
                  className="glass-input"
                  value={memoryDate}
                  onChange={(e) => setMemoryDate(e.target.value)}
                />
              </label>
            </div>

            <div className="py-0.5">
              <Checkbox
                size="sm"
                theme="dark"
                color="#D95D39"
                checked={isAnonymous}
                onChange={setIsAnonymous}
                label='Sign anonymously as "A Friend"'
              />
            </div>

            {photos.length < LIMITS.MAX_MEMORY_PHOTOS && (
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
                  addFiles(e.dataTransfer.files);
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <div className="dropzone-icon-ring">
                  <ImagePlus size={18} strokeWidth={1.5} />
                </div>
                <span className="stone-copy">
                  Drop up to {LIMITS.MAX_MEMORY_PHOTOS - photos.length} photograph(s) · JPEG, PNG,
                  WebP (max 8 MB)
                </span>
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Select Photographs
                </GlassButton>
              </div>
            )}

            <input
              ref={replaceInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const id = replaceTargetIdRef.current;
                if (id) replacePhoto(id, e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            {photos.length > 0 && (
              <div className="staged-photos-grid">
                {photos.map((item, idx) => (
                  <div key={item.id} className="staged-photo-card">
                    <div className="staged-photo-frame">
                      <img src={item.previewUrl} alt={`Selected memory ${idx + 1}`} />
                      <div className="staged-photo-actions">
                        <GlassButton
                          size="sm"
                          material="tinted"
                          className="aspect-square !px-0 border border-white/[0.18] bg-[#0B0D12]/82 text-[#F1EFEA]"
                          aria-label={`Replace photo ${idx + 1}`}
                          onClick={() => {
                            replaceTargetIdRef.current = item.id;
                            replaceInputRef.current?.click();
                          }}
                        >
                          <Replace size={13} strokeWidth={1.5} />
                        </GlassButton>
                        <GlassButton
                          size="sm"
                          material="tinted"
                          className="aspect-square !px-0 border border-white/[0.18] bg-[#0B0D12]/82 text-[#F1EFEA]"
                          aria-label={`Remove photo ${idx + 1}`}
                          onClick={() => removePhoto(item.id)}
                        >
                          <Trash2 size={13} strokeWidth={1.5} />
                        </GlassButton>
                      </div>
                    </div>
                    <input
                      type="text"
                      className="glass-input"
                      maxLength={LIMITS.MAX_CAPTION_CHARS}
                      value={item.caption}
                      onChange={(e) =>
                        setPhotos((prev) =>
                          prev.map((p) => (p.id === item.id ? { ...p, caption: e.target.value } : p)),
                        )
                      }
                      placeholder={`Caption for print 0${idx + 1}`}
                    />
                  </div>
                ))}
              </div>
            )}

            {uploadProgress !== null && (
              <div className="upload-progress" aria-live="polite">
                <div className="upload-progress-bar" style={{ width: `${uploadProgress}%` }} />
                <span>Uploading ({uploadProgress}%)</span>
              </div>
            )}

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="modal-actions">
              <GlassButton size="md" {...SECONDARY_SMOKED_GLASS} onClick={resetAndClose}>
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                size="md"
                {...PRIMARY_VERMILION_GLASS}
                disabled={uploadProgress !== null}
              >
                {uploadProgress !== null ? "Sealing..." : "Mount in Chamber 01 →"}
              </GlassButton>
            </div>
          </form>
        )}
      </GlassSurfaceProvider>
    </AccessibleModal>
  );
}

export function MysteryBoxModal({
  isOpen,
  onClose,
  shareToken,
  recipientName,
  onSubmitted,
}: {
  isOpen: boolean;
  onClose: () => void;
  shareToken: string;
  recipientName: string;
  onSubmitted: (counts: ContributionCounts) => void;
}) {
  const { setActiveChamber, setLiveBindings } = useThreeStage();
  const [displayName, setDisplayName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [envelopeStyle, setEnvelopeStyle] = useState<EnvelopeStyle>("obsidian-folio");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sealed, setSealed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveChamber(2);
    setLiveBindings({
      photoUrls: [],
      noteHasText: message.trim().length > 0,
      wishHasText: false,
    });
  }, [isOpen, message, setActiveChamber, setLiveBindings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isAnonymous && !displayName.trim()) {
      setError("Enter your name or select anonymous sealing.");
      return;
    }
    if (!message.trim()) {
      setError("Write a note to place inside Chamber 02.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitMysteryBox(shareToken, {
        displayName: displayName.trim(),
        isAnonymous,
        envelopeStyle,
        message: message.trim(),
      });
      setSealed(true);
      onSubmitted(res.counts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not seal your note.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setMessage("");
    setDisplayName("");
    setError(null);
    setSealed(false);
    setLiveBindings({ photoUrls: [], noteHasText: false, wishHasText: false });
    onClose();
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      title={`02 · Sealed Note for ${recipientName}`}
      onClose={resetAndClose}
    >
      <GlassSurfaceProvider surface="hybrid">
        {sealed ? (
          <div className="confirmation-panel">
            <div className="confirmation-badge is-vermilion">
              <Lock size={18} strokeWidth={1.6} />
            </div>
            <h3>Wax-Sealed in Chamber 02</h3>
            <p className="stone-copy">
              Your note stays private inside {recipientName}&apos;s capsule until midnight on Jan 1,
              2027.
            </p>
            <GlassButton size="md" {...PRIMARY_VERMILION_GLASS} onClick={resetAndClose}>
              Done
            </GlassButton>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="archival-stack">
            <div className={`mystery-envelope-preview style-${envelopeStyle}`}>
              <span className="badge-vermilion">WAX SEAL 2027</span>
              <span>Sealed folio · Unlocks at midnight IST</span>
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
              <span>Your Name</span>
              <input
                type="text"
                className="glass-input"
                disabled={isAnonymous}
                maxLength={LIMITS.MAX_NAME_CHARS}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isAnonymous ? "Anonymous" : "Signed by..."}
              />
            </label>

            <div className="py-0.5">
              <Checkbox
                size="sm"
                theme="dark"
                color="#D95D39"
                checked={isAnonymous}
                onChange={setIsAnonymous}
                label="Keep sender anonymous"
              />
            </div>

            <label className="archival-field">
              <div className="label-split">
                <span>Sealed Note (Emoji Supported)</span>
                <span className="mono-num">
                  {message.length}/{LIMITS.MAX_MYSTERY_CHARS}
                </span>
              </div>
              <textarea
                rows={5}
                className="glass-input"
                maxLength={LIMITS.MAX_MYSTERY_CHARS}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write something honest, unexpected, or memorable from 2026..."
              />
            </label>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="modal-actions">
              <GlassButton size="md" {...SECONDARY_SMOKED_GLASS} onClick={resetAndClose}>
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                size="md"
                {...PRIMARY_VERMILION_GLASS}
                disabled={submitting}
              >
                {submitting ? "Sealing..." : "Seal Chamber 02 →"}
              </GlassButton>
            </div>
          </form>
        )}
      </GlassSurfaceProvider>
    </AccessibleModal>
  );
}

export function WishJarModal({
  isOpen,
  onClose,
  shareToken,
  recipientName,
  onSubmitted,
}: {
  isOpen: boolean;
  onClose: () => void;
  shareToken: string;
  recipientName: string;
  customization?: CapsuleCustomization;
  onSubmitted: (counts: ContributionCounts) => void;
}) {
  const { setActiveChamber, setLiveBindings } = useThreeStage();
  const [displayName, setDisplayName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [starTone, setStarTone] = useState<StarTone>("champagne-gold");
  const [wishText, setWishText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveChamber(3);
    setLiveBindings({
      photoUrls: [],
      noteHasText: false,
      wishHasText: wishText.trim().length > 0,
    });
  }, [isOpen, wishText, setActiveChamber, setLiveBindings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isAnonymous && !displayName.trim()) {
      setError("Add your name or choose anonymous.");
      return;
    }
    if (!wishText.trim()) {
      setError("Write one 2027 wish for the wish core.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitWish(shareToken, {
        displayName: displayName.trim(),
        isAnonymous,
        starTone,
        wishText: wishText.trim(),
      });
      setPlaced(true);
      onSubmitted(res.counts);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not place your wish.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setWishText("");
    setDisplayName("");
    setError(null);
    setPlaced(false);
    setLiveBindings({ photoUrls: [], noteHasText: false, wishHasText: false });
    onClose();
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      title={`03 · Wish Core for ${recipientName}`}
      onClose={resetAndClose}
      maxWidth="520px"
    >
      <GlassSurfaceProvider surface="hybrid">
        {placed ? (
          <div className="confirmation-panel">
            <div className="confirmation-badge">
              <Check size={18} strokeWidth={1.6} />
            </div>
            <h3>Inscribed in Chamber 03</h3>
            <p className="stone-copy">
              Your 2027 wish rests inside the quartz core until midnight IST.
            </p>
            <GlassButton size="md" {...PRIMARY_VERMILION_GLASS} onClick={resetAndClose}>
              Return to Capsule
            </GlassButton>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="archival-stack">
            <p className="stone-copy">
              Write one wish for 2027. Typing illuminates the amber micro-filament inside Chamber 03.
            </p>

            <label className="archival-field">
              <span>Your Name</span>
              <input
                type="text"
                className="glass-input"
                disabled={isAnonymous}
                maxLength={LIMITS.MAX_NAME_CHARS}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isAnonymous ? "A Friend" : "Your name"}
              />
            </label>

            <div className="py-0.5">
              <Checkbox
                size="sm"
                theme="dark"
                color="#D95D39"
                checked={isAnonymous}
                onChange={setIsAnonymous}
                label="Leave wish anonymously"
              />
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
                <span>Wish for 2027</span>
                <span className="mono-num">
                  {wishText.length}/{LIMITS.MAX_WISH_CHARS}
                </span>
              </div>
              <textarea
                rows={4}
                className="glass-input"
                maxLength={LIMITS.MAX_WISH_CHARS}
                value={wishText}
                onChange={(e) => setWishText(e.target.value)}
                placeholder="One wish for the year ahead..."
              />
            </label>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="modal-actions">
              <GlassButton size="md" {...SECONDARY_SMOKED_GLASS} onClick={resetAndClose}>
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                size="md"
                {...PRIMARY_VERMILION_GLASS}
                disabled={submitting}
              >
                {submitting ? "Inscribing..." : "Inscribe Wish →"}
              </GlassButton>
            </div>
          </form>
        )}
      </GlassSurfaceProvider>
    </AccessibleModal>
  );
}

export function UnlockedCollectionViewer({
  collection,
  memoryPresentation,
  isOwner = false,
  onDeleteContribution,
}: {
  collection: UnlockedCollectionResponse;
  memoryPresentation: CapsuleCustomization["memoryPresentation"];
  isOwner?: boolean;
  onDeleteContribution?: (type: "memory" | "mystery" | "wish", id: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<"memories" | "mystery" | "wishes">("memories");
  const [openedBoxes, setOpenedBoxes] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const box of collection.mysteryBoxes) {
      map[box.id] = box.isOpened;
    }
    return map;
  });

  const handleUnsealBox = async (box: UnlockedMysteryBox) => {
    setOpenedBoxes((prev) => ({ ...prev, [box.id]: true }));
    if (isOwner && !box.isOpened) {
      try {
        await markMysteryBoxOpened(box.id);
      } catch {
        // Best effort
      }
    }
  };

  return (
    <div className="collection-viewer">
      <div className="mb-4">
        <GlassTabs
          aria-label="Unlocked chambers"
          value={activeTab}
          onValueChange={setActiveTab}
          size="md"
          surface="hybrid"
          className="w-full border border-white/[0.09] !bg-white/[0.04] [&>button]:flex-1"
          highlightClassName="border border-[#F1EFEA]/25 bg-white/[0.11] text-[#F1EFEA] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]"
          options={[
            {
              value: "memories",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {activeTab === "memories" && <span className="drawer-stepper-dot" aria-hidden="true" />}
                  <span>Photos ({collection.memories.length})</span>
                </span>
              ),
            },
            {
              value: "mystery",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {activeTab === "mystery" && <span className="drawer-stepper-dot" aria-hidden="true" />}
                  <span>Notes ({collection.mysteryBoxes.length})</span>
                </span>
              ),
            },
            {
              value: "wishes",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {activeTab === "wishes" && <span className="drawer-stepper-dot" aria-hidden="true" />}
                  <span>Wishes ({collection.wishes.length})</span>
                </span>
              ),
            },
          ]}
        />
      </div>

      {activeTab === "memories" && (
        <section className={`memory-gallery memory-gallery--${memoryPresentation}`}>
          {collection.memories.length === 0 ? (
            <p className="stone-copy">No photo slides were added before midnight.</p>
          ) : (
            collection.memories.map((entry: UnlockedMemoryEntry) => (
              <article key={entry.id} className="memory-entry-frame">
                <div className="memory-photos-pair">
                  {entry.photos.map((photo) => (
                    <figure key={photo.id} className="scrapbook-photo">
                      <img
                        src={photo.url}
                        alt={photo.caption || `Memory from ${entry.contributorName}`}
                        loading="lazy"
                      />
                      {photo.caption && <figcaption>{photo.caption}</figcaption>}
                    </figure>
                  ))}
                </div>
                <footer className="memory-entry-meta">
                  <div>
                    <strong>{entry.contributorName}</strong>
                    {entry.memoryDate && <span> · {entry.memoryDate}</span>}
                  </div>
                  {isOwner && onDeleteContribution && (
                    <button
                      type="button"
                      className="btn-link-danger"
                      onClick={() => onDeleteContribution("memory", entry.id)}
                    >
                      Remove
                    </button>
                  )}
                </footer>
              </article>
            ))
          )}
        </section>
      )}

      {activeTab === "mystery" && (
        <section className="mystery-grid">
          {collection.mysteryBoxes.length === 0 ? (
            <p className="stone-copy">No sealed notes were added inside Chamber 02.</p>
          ) : (
            collection.mysteryBoxes.map((box: UnlockedMysteryBox) => {
              const isOpen = Boolean(openedBoxes[box.id]);
              return (
                <article
                  key={box.id}
                  className={`mystery-card style-${box.envelopeStyle} ${isOpen ? "is-unsealed" : ""}`}
                >
                  {!isOpen ? (
                    <div className="mystery-sealed-cover">
                      <MailOpen size={18} strokeWidth={1.5} />
                      <strong>Sealed Note · {box.contributorName}</strong>
                      <GlassButton
                        size="sm"
                        {...PRIMARY_VERMILION_GLASS}
                        onClick={() => handleUnsealBox(box)}
                      >
                        Break Wax Seal
                      </GlassButton>
                    </div>
                  ) : (
                    <div className="mystery-opened-content">
                      <p className="mystery-message-text">{box.message}</p>
                      <footer className="memory-entry-meta">
                        <span>— {box.contributorName}</span>
                        {isOwner && onDeleteContribution && (
                          <button
                            type="button"
                            className="btn-link-danger"
                            onClick={() => onDeleteContribution("mystery", box.id)}
                          >
                            Remove
                          </button>
                        )}
                      </footer>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {activeTab === "wishes" && (
        <section className="wish-constellation-grid">
          {collection.wishes.length === 0 ? (
            <p className="stone-copy">No 2027 wishes were inscribed in Chamber 03.</p>
          ) : (
            collection.wishes.map((wish: UnlockedWishEntry) => (
              <article key={wish.id} className={`wish-star-card tone-${wish.starTone}`}>
                <p className="wish-quote">&ldquo;{wish.wishText}&rdquo;</p>
                <footer className="memory-entry-meta">
                  <span>{wish.contributorName}</span>
                  {isOwner && onDeleteContribution && (
                    <button
                      type="button"
                      className="btn-link-danger"
                      onClick={() => onDeleteContribution("wish", wish.id)}
                    >
                      Remove
                    </button>
                  )}
                </footer>
              </article>
            ))
          )}
        </section>
      )}
    </div>
  );
}
