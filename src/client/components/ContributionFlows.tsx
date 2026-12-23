import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ImagePlus,
  Lock,
  MailOpen,
  Replace,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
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
import { AccessibleModal } from "./MotionPrimitives";
import { CapsuleViewport } from "./CapsuleViewport";

interface StagedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  caption: string;
}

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
        setError(`Up to ${LIMITS.MAX_MEMORY_PHOTOS} photos can be included per memory submission.`);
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
      setError("Please select 1 or 2 photographs from 2026.");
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
    onClose();
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      title={`Memory Page · For ${recipientName}`}
      onClose={resetAndClose}
      maxWidth="700px"
    >
      {successCounts ? (
        <div className="confirmation-panel">
          <div className="confirmation-badge">
            <Check size={22} strokeWidth={2} />
          </div>
          <h3>Memory Sealed for 2027</h3>
          <p>
            Your 2026 photographs and captions are archived safely inside {recipientName}&apos;s Time
            Capsule until January 1, 2027, 12:00 AM IST.
          </p>
          <button type="button" className="btn btn-primary" onClick={resetAndClose}>
            Return to Invitation
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="field-stack">
          <p className="muted-copy">
            Choose up to two photographs from 2026. Images stay sealed and invisible until the New
            Year reveal.
          </p>

          <div className="field-row-2">
            <label className="field-label">
              <span>Your Name</span>
              <input
                type="text"
                disabled={isAnonymous}
                maxLength={LIMITS.MAX_NAME_CHARS}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isAnonymous ? "Hidden as A Friend" : "How they know you"}
              />
            </label>
            <label className="field-label">
              <span>Memory Date (Optional)</span>
              <input
                type="date"
                value={memoryDate}
                onChange={(e) => setMemoryDate(e.target.value)}
              />
            </label>
          </div>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
            />
            <span>Share anonymously as &ldquo;A Friend&rdquo;</span>
          </label>

          {photos.length < LIMITS.MAX_MEMORY_PHOTOS && (
            <div
              className={`dropzone ${isDragging ? "is-dragging" : ""}`}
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
              <UploadCloud size={26} strokeWidth={1.6} />
              <div>
                <strong>Drop up to {LIMITS.MAX_MEMORY_PHOTOS - photos.length} photograph(s) here</strong>
                <span>JPEG, PNG, or WebP · max 8 MB each</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={15} />
                <span>Select Photographs</span>
              </button>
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
                      <button
                        type="button"
                        className="icon-pill-btn"
                        aria-label={`Replace photo ${idx + 1}`}
                        onClick={() => {
                          replaceTargetIdRef.current = item.id;
                          replaceInputRef.current?.click();
                        }}
                      >
                        <Replace size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-pill-btn"
                        aria-label={`Remove photo ${idx + 1}`}
                        onClick={() => removePhoto(item.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <label className="field-label">
                    <span>Caption #{idx + 1}</span>
                    <input
                      type="text"
                      maxLength={LIMITS.MAX_CAPTION_CHARS}
                      value={item.caption}
                      onChange={(e) =>
                        setPhotos((prev) =>
                          prev.map((p) => (p.id === item.id ? { ...p, caption: e.target.value } : p)),
                        )
                      }
                      placeholder="Where was this taken?"
                    />
                  </label>
                </div>
              ))}
            </div>
          )}

          {uploadProgress !== null && (
            <div className="upload-progress" aria-live="polite">
              <div className="upload-progress-bar" style={{ width: `${uploadProgress}%` }} />
              <span>Uploading photographs ({uploadProgress}%)</span>
            </div>
          )}

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={resetAndClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={uploadProgress !== null}>
              <Camera size={16} />
              <span>{uploadProgress !== null ? "Sealing..." : "Seal Memory Page"}</span>
            </button>
          </div>
        </form>
      )}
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
  const [displayName, setDisplayName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [envelopeStyle, setEnvelopeStyle] = useState<EnvelopeStyle>("gold-seal");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sealed, setSealed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isAnonymous && !displayName.trim()) {
      setError("Please enter your name or toggle anonymous sealing.");
      return;
    }
    if (!message.trim()) {
      setError("Write a note to place inside the mystery seal.");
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
      setError(err instanceof ApiError ? err.message : "Could not seal your mystery note.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setMessage("");
    setDisplayName("");
    setError(null);
    setSealed(false);
    onClose();
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      title={`Mystery Box · For ${recipientName}`}
      onClose={resetAndClose}
    >
      {sealed ? (
        <div className="confirmation-panel">
          <div className="mystery-seal-crest is-sealed">
            <Lock size={22} strokeWidth={1.75} />
          </div>
          <h3>Envelope Wax-Sealed</h3>
          <p>
            Your note stays hidden inside {recipientName}&apos;s Time Capsule until midnight on
            January 1, 2027.
          </p>
          <button type="button" className="btn btn-primary" onClick={resetAndClose}>
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="field-stack">
          <div className={`mystery-envelope-preview style-${envelopeStyle}`}>
            <span className="envelope-wax-badge">2027 SEAL</span>
            <span>Sealed keepsake folio · Opens after release</span>
          </div>

          <div className="segmented-row">
            {(
              [
                ["gold-seal", "Gold Seal"],
                ["ivory-wax", "Ivory Folio"],
                ["obsidian-folio", "Midnight Obsidian"],
              ] as const
            ).map(([styleKey, label]) => (
              <button
                key={styleKey}
                type="button"
                className={`segmented-btn ${envelopeStyle === styleKey ? "is-selected" : ""}`}
                onClick={() => setEnvelopeStyle(styleKey)}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="field-label">
            <span>Your Name</span>
            <input
              type="text"
              disabled={isAnonymous}
              maxLength={LIMITS.MAX_NAME_CHARS}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={isAnonymous ? "Hidden as Anonymous" : "Signed by..."}
            />
          </label>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
            />
            <span>Keep sender anonymous</span>
          </label>

          <label className="field-label">
            <div className="label-split">
              <span>Mystery Message (emoji supported)</span>
              <span className="mono-num">
                {message.length}/{LIMITS.MAX_MYSTERY_CHARS}
              </span>
            </div>
            <textarea
              rows={5}
              maxLength={LIMITS.MAX_MYSTERY_CHARS}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write something honest, unexpected, or memorable from 2026..."
            />
          </label>

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={resetAndClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Send size={15} />
              <span>{submitting ? "Sealing..." : "Seal Mystery Box"}</span>
            </button>
          </div>
        </form>
      )}
    </AccessibleModal>
  );
}

export function WishJarModal({
  isOpen,
  onClose,
  shareToken,
  recipientName,
  customization,
  onSubmitted,
}: {
  isOpen: boolean;
  onClose: () => void;
  shareToken: string;
  recipientName: string;
  customization: CapsuleCustomization;
  onSubmitted: (counts: ContributionCounts) => void;
}) {
  const [displayName, setDisplayName] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [starTone, setStarTone] = useState<StarTone>("champagne-gold");
  const [wishText, setWishText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isAnonymous && !displayName.trim()) {
      setError("Please add your name or mark anonymous.");
      return;
    }
    if (!wishText.trim()) {
      setError("Write one wish for 2027 to drop into the jar.");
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
    onClose();
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      title={`Wish Jar 2027 · For ${recipientName}`}
      onClose={resetAndClose}
      maxWidth="760px"
    >
      {placed ? (
        <div className="confirmation-panel">
          <div className="confirmation-badge">
            <Sparkles size={22} />
          </div>
          <h3>Star Placed in the 2027 Jar</h3>
          <p>Your New Year wish will rise with the jar when the capsule opens at midnight IST.</p>
          <button type="button" className="btn btn-primary" onClick={resetAndClose}>
            Return to Invitation
          </button>
        </div>
      ) : (
        <div className="wish-jar-split">
          <div className="wish-jar-stage">
            <CapsuleViewport
              mode="wish_jar"
              customization={customization}
              recipientName={recipientName}
              className="wish-jar-viewport"
              ariaLabel="Interactive 3D Wish Jar 2027"
            />
            <span className="wish-jar-caption">One star wish per contributor</span>
          </div>

          <form onSubmit={handleSubmit} className="field-stack">
            <label className="field-label">
              <span>Your Name</span>
              <input
                type="text"
                disabled={isAnonymous}
                maxLength={LIMITS.MAX_NAME_CHARS}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isAnonymous ? "Hidden as A Friend" : "Your name"}
              />
            </label>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
              />
              <span>Leave wish anonymously</span>
            </label>

            <div className="segmented-row">
              {(
                [
                  ["champagne-gold", "Champagne Gold"],
                  ["warm-ivory", "Warm Ivory"],
                  ["pale-silver", "Brushed Silver"],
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

            <label className="field-label">
              <div className="label-split">
                <span>Your Wish for 2027</span>
                <span className="mono-num">
                  {wishText.length}/{LIMITS.MAX_WISH_CHARS}
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={LIMITS.MAX_WISH_CHARS}
                value={wishText}
                onChange={(e) => setWishText(e.target.value)}
                placeholder="One wish you hope comes true in 2027..."
              />
            </label>

            {error && <p className="form-error" role="alert">{error}</p>}

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={resetAndClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Sparkles size={15} />
                <span>{submitting ? "Placing Star..." : "Place Wish in Jar"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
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
        // Best-effort opened persistence
      }
    }
  };

  return (
    <div className="collection-viewer">
      <div className="collection-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "memories"}
          className={`collection-tab ${activeTab === "memories" ? "is-active" : ""}`}
          onClick={() => setActiveTab("memories")}
        >
          Memories ({collection.memories.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "mystery"}
          className={`collection-tab ${activeTab === "mystery" ? "is-active" : ""}`}
          onClick={() => setActiveTab("mystery")}
        >
          Mystery Boxes ({collection.mysteryBoxes.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "wishes"}
          className={`collection-tab ${activeTab === "wishes" ? "is-active" : ""}`}
          onClick={() => setActiveTab("wishes")}
        >
          Wish Jar ({collection.wishes.length})
        </button>
      </div>

      {activeTab === "memories" && (
        <section className={`memory-gallery memory-gallery--${memoryPresentation}`}>
          {collection.memories.length === 0 ? (
            <p className="empty-collection-note">No photo memories were added before release.</p>
          ) : (
            collection.memories.map((entry: UnlockedMemoryEntry) => (
              <article key={entry.id} className="memory-entry-frame">
                <div className="memory-photos-pair">
                  {entry.photos.map((photo) => (
                    <figure key={photo.id} className="scrapbook-photo">
                      <img src={photo.url} alt={photo.caption || `Memory from ${entry.contributorName}`} loading="lazy" />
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
            <p className="empty-collection-note">No mystery notes were placed inside this capsule.</p>
          ) : (
            collection.mysteryBoxes.map((box: UnlockedMysteryBox) => {
              const isOpen = Boolean(openedBoxes[box.id]);
              return (
                <article key={box.id} className={`mystery-card style-${box.envelopeStyle} ${isOpen ? "is-unsealed" : ""}`}>
                  {!isOpen ? (
                    <div className="mystery-sealed-cover">
                      <MailOpen size={20} strokeWidth={1.6} />
                      <strong>Sealed Mystery Note</strong>
                      <span>From {box.contributorName}</span>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleUnsealBox(box)}
                      >
                        Unseal Message
                      </button>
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
            <p className="empty-collection-note">No 2027 wishes have been placed yet.</p>
          ) : (
            collection.wishes.map((wish: UnlockedWishEntry) => (
              <article key={wish.id} className={`wish-star-card tone-${wish.starTone}`}>
                <Sparkles size={15} className="wish-star-icon" />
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
