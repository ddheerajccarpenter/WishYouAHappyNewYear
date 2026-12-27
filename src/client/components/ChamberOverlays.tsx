import { useCallback, useEffect, useRef, useState } from "react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import {
  clampPhotoIndex,
  stepPhotoIndex,
  type ChamberPhotoItem,
} from "../lib/chamberContent";
import { useThreeStage } from "../three/ThreeStageProvider";

function CloseIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="rtl:-scale-x-100"
      aria-hidden="true"
    >
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="rtl:-scale-x-100"
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function WaxCrestIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="5" />
      <path d="M12 7v1.5M12 15.5V17M7 12h1.5M15.5 12H17" />
    </svg>
  );
}

function HorologicalStarIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m12 2.5 2.1 7.4 7.4 2.1-7.4 2.1-2.1 7.4-2.1-7.4-7.4-2.1 7.4-2.1Z" />
      <circle cx="12" cy="12" r="1.4" />
    </svg>
  );
}

const STAR_TONE_LABELS: Record<string, string> = {
  "champagne-gold": "Amber Core",
  "warm-ivory": "Bone Paper",
  "pale-silver": "Titanium Mist",
};

interface PhotoSlideTransition {
  key: number;
  current: ChamberPhotoItem;
  previous: ChamberPhotoItem | null;
  dir: 1 | -1;
}

export function ChamberOverlays({ disabled = false }: { disabled?: boolean }) {
  const {
    stage,
    activeChamber,
    activePhotoIndex,
    setActivePhotoIndex,
    closeOpenedOverlay,
    isTimeLocked,
    stageContent,
    reducedMotion,
  } = useThreeStage();

  const [revealed, setRevealed] = useState(false);
  const [noteIndex, setNoteIndex] = useState(0);
  const [wishIndex, setWishIndex] = useState(0);

  const photos = stageContent.photos;
  const notes = stageContent.notes;
  const wishes = stageContent.wishes;

  const safePhotoIndex = clampPhotoIndex(activePhotoIndex, photos.length);

  const [photoSlide, setPhotoSlide] = useState<PhotoSlideTransition | null>(null);
  const slideSeqRef = useRef(0);
  const clearPrevTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (stage !== "opened" || activeChamber !== 1 || photos.length === 0) {
      setPhotoSlide(null);
      return;
    }
    const target = photos[safePhotoIndex];
    setPhotoSlide((prev) => {
      if (!prev) {
        slideSeqRef.current += 1;
        return { key: slideSeqRef.current, current: target, previous: null, dir: 1 };
      }
      if (prev.current.id === target.id && prev.current.url === target.url) {
        return prev;
      }
      slideSeqRef.current += 1;
      const prevIdx = photos.findIndex((p) => p.id === prev.current.id);
      const isWrapForward = prevIdx === photos.length - 1 && safePhotoIndex === 0;
      const isWrapBack = prevIdx === 0 && safePhotoIndex === photos.length - 1;
      const dir: 1 | -1 = isWrapForward
        ? 1
        : isWrapBack
          ? -1
          : safePhotoIndex >= prevIdx
            ? 1
            : -1;
      return {
        key: slideSeqRef.current,
        current: target,
        previous: prev.current,
        dir,
      };
    });
  }, [stage, activeChamber, photos, safePhotoIndex]);

  useEffect(() => {
    if (!photoSlide?.previous) return;
    if (clearPrevTimerRef.current !== null) {
      window.clearTimeout(clearPrevTimerRef.current);
    }
    clearPrevTimerRef.current = window.setTimeout(() => {
      setPhotoSlide((prev) => (prev ? { ...prev, previous: null } : null));
      clearPrevTimerRef.current = null;
    }, reducedMotion ? 190 : 360);
    return () => {
      if (clearPrevTimerRef.current !== null) {
        window.clearTimeout(clearPrevTimerRef.current);
        clearPrevTimerRef.current = null;
      }
    };
  }, [photoSlide?.key, photoSlide?.previous, reducedMotion]);

  useEffect(() => {
    if (disabled || stage !== "opened" || activeChamber === null || isTimeLocked) {
      setRevealed(false);
      return;
    }

    setNoteIndex(0);
    setWishIndex(0);

    const delayMs = reducedMotion
      ? 0
      : activeChamber === 1
        ? 250
        : activeChamber === 2
          ? 560
          : 540;

    if (delayMs === 0) {
      setRevealed(true);
      return;
    }

    const timer = window.setTimeout(() => {
      setRevealed(true);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [disabled, stage, activeChamber, isTimeLocked, reducedMotion]);

  const stepPhoto = useCallback(
    (delta: 1 | -1) => {
      if (photos.length <= 1) {
        closeOpenedOverlay();
        return;
      }
      setActivePhotoIndex((prev) => stepPhotoIndex(prev, delta, photos.length));
    },
    [photos.length, setActivePhotoIndex, closeOpenedOverlay],
  );

  useEffect(() => {
    if (disabled || stage !== "opened" || activeChamber === null || isTimeLocked) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeOpenedOverlay();
        return;
      }
      if (activeChamber === 1 && revealed) {
        if (e.key === "ArrowRight" || e.key === " ") {
          e.preventDefault();
          stepPhoto(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          stepPhoto(-1);
        }
      } else if (activeChamber === 2 && revealed && notes.length > 1) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setNoteIndex((i) => (i + 1) % notes.length);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          setNoteIndex((i) => (i - 1 + notes.length) % notes.length);
        }
      } else if (activeChamber === 3 && revealed && wishes.length > 1) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setWishIndex((i) => (i + 1) % wishes.length);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          setWishIndex((i) => (i - 1 + wishes.length) % wishes.length);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    disabled,
    stage,
    activeChamber,
    isTimeLocked,
    revealed,
    notes.length,
    wishes.length,
    closeOpenedOverlay,
    stepPhoto,
  ]);

  if (disabled || stage !== "opened" || activeChamber === null || isTimeLocked || !revealed) {
    return null;
  }

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div
        className="chamber-overlay-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label={
          activeChamber === 1
            ? "Chamber 01 Photo Viewer"
            : activeChamber === 2
              ? "Chamber 02 Sealed Note"
              : "Chamber 03 2027 Wish Folio"
        }
        onClick={(e) => {
          if (e.target === e.currentTarget) closeOpenedOverlay();
        }}
      >
        <div className="chamber-overlay-close-wrap">
          <GlassButton
            size="sm"
            material="tinted"
            className="aspect-square !px-0 border border-white/[0.16] bg-[#161922]/86 text-[#F1EFEA]"
            aria-label="Back to chamber"
            onClick={closeOpenedOverlay}
          >
            <CloseIcon />
          </GlassButton>
        </div>

        {/* CHAMBER 01: Continuous "Step Into Photo" Viewer */}
        {activeChamber === 1 && (
          <div className="photo-viewer-shell">
            {photos.length === 0 ? (
              <div className="archival-empty-folio">
                <span className="archival-kicker">CHAMBER 01 · MEMORY SLIDE</span>
                <p className="stone-copy">
                  {stageContent.emptyLabels?.photos ??
                    "No photos were sealed in Chamber 01 before midnight."}
                </p>
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                  onClick={closeOpenedOverlay}
                >
                  Return to Chamber
                </GlassButton>
              </div>
            ) : (
              <>
                <div
                  className="photo-viewer-stage"
                  onClick={() => stepPhoto(1)}
                  role="button"
                  tabIndex={0}
                  aria-label={
                    photos.length > 1
                      ? `Photo ${safePhotoIndex + 1} of ${photos.length}. Click or press Space for next photo.`
                      : `Photo 1 of 1. Click to close.`
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      stepPhoto(1);
                    }
                  }}
                >
                  {photoSlide?.previous && (
                    <div
                      key={`prev-${photoSlide.key}`}
                      className={`photo-stage-layer ${
                        photoSlide.dir === 1 ? "is-exit-forward" : "is-exit-back"
                      }`}
                    >
                      <img
                        src={photoSlide.previous.url}
                        alt={photoSlide.previous.caption || "Previous capsule photo"}
                        className="photo-viewer-img"
                      />
                    </div>
                  )}

                  {photoSlide?.current && (
                    <div
                      key={`curr-${photoSlide.key}`}
                      className={`photo-stage-layer ${
                        photoSlide.previous
                          ? photoSlide.dir === 1
                            ? "is-enter-forward"
                            : "is-enter-back"
                          : "is-enter-initial"
                      }`}
                    >
                      <img
                        src={photoSlide.current.url}
                        alt={
                          photoSlide.current.caption ||
                          `Capsule print ${safePhotoIndex + 1}`
                        }
                        className="photo-viewer-img"
                      />
                    </div>
                  )}
                </div>

                <div className="photo-viewer-meta">
                  <div className="photo-viewer-stamp">
                    <span className="mono-num photo-stamp-date">
                      {photos[safePhotoIndex].dateLabel}
                    </span>
                    {photos[safePhotoIndex].caption && (
                      <p className="photo-stamp-caption">{photos[safePhotoIndex].caption}</p>
                    )}
                    <span className="photo-stamp-author">
                      {photos[safePhotoIndex].contributorName}
                    </span>
                  </div>

                  <div className="photo-viewer-controls">
                    {photos.length > 1 && (
                      <GlassButton
                        size="sm"
                        material="tinted"
                        className="aspect-square !px-0 border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                        aria-label="Previous photo"
                        onClick={() => stepPhoto(-1)}
                      >
                        <ChevronLeftIcon />
                      </GlassButton>
                    )}

                    <div className="photo-dots-row" role="tablist" aria-label="Select photo">
                      {photos.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={idx === safePhotoIndex}
                          aria-label={`Photo ${idx + 1} of ${photos.length}`}
                          className={`photo-dot-btn ${idx === safePhotoIndex ? "is-active" : ""}`}
                          onClick={() => setActivePhotoIndex(idx)}
                        />
                      ))}
                    </div>

                    <span className="mono-num photo-count-label">
                      {safePhotoIndex + 1} / {photos.length}
                    </span>

                    {photos.length > 1 && (
                      <GlassButton
                        size="sm"
                        material="tinted"
                        className="aspect-square !px-0 border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                        aria-label="Next photo"
                        onClick={() => stepPhoto(1)}
                      >
                        <ChevronRightIcon />
                      </GlassButton>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* CHAMBER 02: Warm Bone-Paper Letter Sheet */}
        {activeChamber === 2 && (
          <article className="note-sheet-card">
            {notes.length === 0 ? (
              <div className="note-sheet-empty">
                <span className="archival-kicker">CHAMBER 02 · SEALED NOTE</span>
                <p className="note-empty-copy">
                  {stageContent.emptyLabels?.notes ??
                    "No notes were sealed in Chamber 02 before midnight."}
                </p>
              </div>
            ) : (
              (() => {
                const safeIdx = noteIndex % notes.length;
                const current = notes[safeIdx];
                return (
                  <>
                    <header className="note-sheet-header">
                      <div className="note-sheet-crest">
                        <span className="note-crest-mark">
                          <WaxCrestIcon />
                        </span>
                        <div>
                          <span className="note-sheet-kicker">CHAMBER 02 · UNSEALED NOTE</span>
                          <span className="mono-num note-sheet-date">{current.dateLabel}</span>
                        </div>
                      </div>
                    </header>

                    <div className="note-sheet-scroll">
                      <p className="note-sheet-body">{current.message}</p>
                      <footer className="note-sheet-signature">
                        <span>— {current.contributorName}</span>
                      </footer>
                    </div>

                    {notes.length > 1 && (
                      <div className="overlay-pager-bar">
                        <button
                          type="button"
                          className="viewer-nav-btn viewer-nav-btn--light"
                          aria-label="Previous note"
                          onClick={() =>
                            setNoteIndex((i) => (i - 1 + notes.length) % notes.length)
                          }
                        >
                          <ChevronLeftIcon />
                        </button>
                        <span className="mono-num">
                          {safeIdx + 1} / {notes.length}
                        </span>
                        <button
                          type="button"
                          className="viewer-nav-btn viewer-nav-btn--light"
                          aria-label="Next note"
                          onClick={() => setNoteIndex((i) => (i + 1) % notes.length)}
                        >
                          <ChevronRightIcon />
                        </button>
                      </div>
                    )}
                  </>
                );
              })()
            )}
          </article>
        )}

        {/* CHAMBER 03: Archival 2027 Wish Folder / Folio Reveal */}
        {activeChamber === 3 && (
          <div className="wish-folio-perspective">
            <article className="wish-folio-card glass-sheet">
              <div className="wish-folio-cover-leaf" aria-hidden="true" />
              <header className="wish-folio-header">
                <div className="wish-folio-emblem-row">
                  <span className="wish-folio-star-mark">
                    <HorologicalStarIcon />
                  </span>
                  <span className="wish-folio-year">2027</span>
                </div>
                <span className="archival-kicker">CHAMBER 03 · WISH FOLIO</span>
              </header>

              {wishes.length === 0 ? (
                <div className="wish-folio-empty">
                  <p className="stone-copy">
                    {stageContent.emptyLabels?.wishes ??
                      "No wishes were inscribed in Chamber 03 before midnight."}
                  </p>
                </div>
              ) : (
                (() => {
                  const safeIdx = wishIndex % wishes.length;
                  const current = wishes[safeIdx];
                  return (
                    <>
                      <div className="wish-folio-scroll">
                        <blockquote className="wish-folio-quote">
                          &ldquo;{current.wishText}&rdquo;
                        </blockquote>
                        <div className="wish-folio-footer-meta">
                          <span className="wish-folio-author">— {current.contributorName}</span>
                          <span className="wish-folio-tone-badge">
                            {STAR_TONE_LABELS[current.starTone] ?? "Amber Core"}
                          </span>
                        </div>
                      </div>

                      {wishes.length > 1 && (
                        <div className="overlay-pager-bar">
                          <GlassButton
                            size="sm"
                            material="tinted"
                            className="aspect-square !px-0 border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                            aria-label="Previous wish"
                            onClick={() =>
                              setWishIndex((i) => (i - 1 + wishes.length) % wishes.length)
                            }
                          >
                            <ChevronLeftIcon />
                          </GlassButton>
                          <span className="mono-num">
                            {safeIdx + 1} / {wishes.length}
                          </span>
                          <GlassButton
                            size="sm"
                            material="tinted"
                            className="aspect-square !px-0 border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]"
                            aria-label="Next wish"
                            onClick={() => setWishIndex((i) => (i + 1) % wishes.length)}
                          >
                            <ChevronRightIcon />
                          </GlassButton>
                        </div>
                      )}
                    </>
                  );
                })()
              )}
            </article>
          </div>
        )}
      </div>
    </GlassSurfaceProvider>
  );
}
