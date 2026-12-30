import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ImageOff } from "lucide-react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { ICON_CIRCLE_SMOKED_GLASS, SECONDARY_SMOKED_GLASS } from "../lib/glassProps";
import {
  clampPhotoIndex,
  stepPhotoIndex,
  type ChamberPhotoItem,
} from "../lib/chamberContent";
import { formatNumber } from "../lib/format";
import { useThreeStage } from "../three/ThreeStageProvider";
import { useDialogFocusTrap } from "./MotionPrimitives";

function CloseIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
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
      strokeWidth="2"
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
      strokeWidth="2"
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

const MAX_VISIBLE_DOTS = 7;

function getWindowedPhotoIndices(
  total: number,
  current: number,
  maxVisible = MAX_VISIBLE_DOTS,
): number[] {
  if (total <= maxVisible) {
    return Array.from({ length: total }, (_, idx) => idx);
  }
  const half = Math.floor(maxVisible / 2);
  let start = current - half;
  if (start < 0) start = 0;
  if (start + maxVisible > total) {
    start = total - maxVisible;
  }
  return Array.from({ length: maxVisible }, (_, idx) => start + idx);
}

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
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [compactDots, setCompactDots] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 480px)").matches : false,
  );
  const [brokenImageKeys, setBrokenImageKeys] = useState<Record<string, boolean>>({});
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);

  const photos = stageContent.photos;
  const notes = stageContent.notes;
  const wishes = stageContent.wishes;

  const safePhotoIndex = clampPhotoIndex(activePhotoIndex, photos.length);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 480px)");
    const sync = () => setCompactDots(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setCaptionExpanded(false);
  }, [safePhotoIndex, activeChamber]);

  const [photoSlide, setPhotoSlide] = useState<PhotoSlideTransition | null>(null);
  const slideSeqRef = useRef(0);
  const clearPrevTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setBrokenImageKeys({});
  }, [stageContent]);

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
      if (photos.length <= 1) return;
      setActivePhotoIndex((prev) => stepPhotoIndex(prev, delta, photos.length));
    },
    [photos.length, setActivePhotoIndex],
  );

  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
  };

  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.pointerId !== e.pointerId || photos.length <= 1) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
    const isRtl = window.getComputedStyle(e.currentTarget).direction === "rtl";
    const advance = isRtl ? dx > 0 : dx < 0;
    stepPhoto(advance ? 1 : -1);
  };

  const handleStagePointerCancel = () => {
    swipeStartRef.current = null;
  };

  const isOverlayActive =
    !disabled && stage === "opened" && activeChamber !== null && !isTimeLocked && revealed;

  useDialogFocusTrap(dialogRef, isOverlayActive, closeOpenedOverlay);

  useEffect(() => {
    if (!isOverlayActive) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const isRtl = window.getComputedStyle(document.documentElement).direction === "rtl";
      const forward = isRtl ? e.key === "ArrowLeft" : e.key === "ArrowRight";
      if (activeChamber === 1) {
        e.preventDefault();
        stepPhoto(forward ? 1 : -1);
      } else if (activeChamber === 2 && notes.length > 1) {
        e.preventDefault();
        setNoteIndex((i) => (forward ? (i + 1) % notes.length : (i - 1 + notes.length) % notes.length));
      } else if (activeChamber === 3 && wishes.length > 1) {
        e.preventDefault();
        setWishIndex((i) => (forward ? (i + 1) % wishes.length : (i - 1 + wishes.length) % wishes.length));
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOverlayActive, activeChamber, notes.length, wishes.length, stepPhoto]);

  if (!isOverlayActive) {
    return null;
  }

  const markBroken = (item: ChamberPhotoItem) => {
    const key = `${item.id}:${item.url}`;
    setBrokenImageKeys((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  const renderPhotoSlide = (item: ChamberPhotoItem, fallbackLabel: string) => {
    const key = `${item.id}:${item.url}`;
    if (brokenImageKeys[key] || !item.url) {
      return (
        <div className="photo-broken-fallback" role="img" aria-label={item.caption || fallbackLabel}>
          <ImageOff size={24} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
          <strong>Photograph unavailable</strong>
          <span className="stone-copy">The stored image could not be loaded.</span>
        </div>
      );
    }
    return (
      <figure className="photo-print-paper">
        <img
          src={item.url}
          alt={item.caption || fallbackLabel}
          className="photo-viewer-img"
          draggable={false}
          onError={() => markBroken(item)}
        />
      </figure>
    );
  };

  const visibleDots = getWindowedPhotoIndices(
    photos.length,
    safePhotoIndex,
    compactDots ? 3 : MAX_VISIBLE_DOTS,
  );
  const currentPhoto = photos[safePhotoIndex];
  const photoCounter = `${formatNumber(safePhotoIndex + 1)} / ${formatNumber(photos.length)}`;
  const showPhotoViewerClose = activeChamber === 1 && photos.length > 0;
  const hasLongCaption = Boolean(currentPhoto?.caption && currentPhoto.caption.length > 84);

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`chamber-overlay-backdrop focus:outline-none ${showPhotoViewerClose ? "is-photo-lightbox" : ""}`}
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
        {!showPhotoViewerClose && (
          <div className="chamber-overlay-close-wrap">
            <GlassButton
              size="sm"
              {...ICON_CIRCLE_SMOKED_GLASS}
              aria-label="Back to chamber"
              onClick={closeOpenedOverlay}
            >
              <CloseIcon />
            </GlassButton>
          </div>
        )}

        {/* CHAMBER 01: Archival Print Lightbox */}
        {activeChamber === 1 && (
          <div
            className="photo-viewer-shell"
            role="group"
            aria-roledescription="carousel"
            aria-label="Chamber 01 photographs"
          >
            {photos.length === 0 ? (
              <div className="archival-empty-folio">
                <span className="archival-kicker">Chamber 01 · Memory slide</span>
                <p className="stone-copy">
                  {stageContent.emptyLabels?.photos ??
                    "No photos were sealed in Chamber 01 before midnight."}
                </p>
                <GlassButton
                  size="sm"
                  {...SECONDARY_SMOKED_GLASS}
                  onClick={closeOpenedOverlay}
                >
                  Return to chamber
                </GlassButton>
              </div>
            ) : (
              <>
                <header className="photo-viewer-head">
                  <span className="photo-viewer-title">Chamber 01 · Photographs</span>
                  <div className="photo-viewer-head-actions">
                    <bdi dir="ltr" className="mono-num photo-viewer-index" aria-live="polite">
                      {photoCounter}
                    </bdi>
                    <GlassButton
                      size="sm"
                      {...ICON_CIRCLE_SMOKED_GLASS}
                      aria-label="Back to chamber"
                      onClick={closeOpenedOverlay}
                    >
                      <CloseIcon />
                    </GlassButton>
                  </div>
                </header>

                <div
                  className={`photo-viewer-stage ${photos.length > 1 ? "is-swipeable" : ""}`}
                  onPointerDown={handleStagePointerDown}
                  onPointerUp={handleStagePointerUp}
                  onPointerCancel={handleStagePointerCancel}
                >
                  {photoSlide?.previous && (
                    <div
                      key={`prev-${photoSlide.key}`}
                      className={`photo-stage-layer ${
                        photoSlide.dir === 1 ? "is-exit-forward" : "is-exit-back"
                      }`}
                      aria-hidden="true"
                    >
                      {renderPhotoSlide(photoSlide.previous, "Previous capsule photo")}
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
                      {renderPhotoSlide(
                        photoSlide.current,
                        `Capsule print ${safePhotoIndex + 1}`,
                      )}
                    </div>
                  )}
                </div>

                <div className="photo-viewer-deck">
                  <div className="photo-viewer-caption" aria-live="polite">
                    <span className="mono-num photo-stamp-date" dir="auto">
                      {currentPhoto.dateLabel}
                    </span>
                    {currentPhoto.caption && (
                      <div className="photo-caption-wrap">
                        <p
                          className={`photo-stamp-caption ${captionExpanded ? "is-expanded glass-scroll" : ""}`}
                          dir="auto"
                          title={currentPhoto.caption}
                        >
                          {currentPhoto.caption}
                        </p>
                        {hasLongCaption && (
                          <button
                            type="button"
                            className="btn-link-subtle photo-caption-toggle"
                            aria-expanded={captionExpanded}
                            onClick={() => setCaptionExpanded((v) => !v)}
                          >
                            {captionExpanded ? "Show less" : "Read full caption"}
                          </button>
                        )}
                      </div>
                    )}
                    <span className="photo-stamp-author" dir="auto">
                      {currentPhoto.contributorName}
                    </span>
                  </div>

                  {photos.length > 1 && (
                    <div
                      className="photo-viewer-controls"
                      role="group"
                      aria-label="Photo navigation"
                    >
                      <button
                        type="button"
                        className="viewer-nav-btn"
                        aria-label="Previous photo"
                        onClick={() => stepPhoto(-1)}
                      >
                        <ChevronLeftIcon />
                      </button>

                      <div className="photo-dots-row" role="group" aria-label="Jump to photo">
                        {visibleDots.map((idx) => (
                          <button
                            key={photos[idx].id}
                            type="button"
                            aria-label={`Show photo ${formatNumber(idx + 1)} of ${formatNumber(photos.length)}`}
                            aria-current={idx === safePhotoIndex ? "true" : undefined}
                            className={`photo-dot-btn ${idx === safePhotoIndex ? "is-active" : ""}`}
                            onClick={() => setActivePhotoIndex(idx)}
                          />
                        ))}
                      </div>

                      <button
                        type="button"
                        className="viewer-nav-btn"
                        aria-label="Next photo"
                        onClick={() => stepPhoto(1)}
                      >
                        <ChevronRightIcon />
                      </button>
                    </div>
                  )}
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
                <span className="archival-kicker note-sheet-kicker">Chamber 02 · Sealed note</span>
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
                        <span className="note-crest-mark" aria-hidden="true">
                          <WaxCrestIcon />
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="note-sheet-kicker">Chamber 02 · Unsealed note</span>
                          <span className="mono-num note-sheet-date" dir="auto">
                            {current.dateLabel}
                          </span>
                        </div>
                      </div>
                    </header>

                    <div className="note-sheet-scroll">
                      <p className="note-sheet-body" dir="auto">
                        {current.message}
                      </p>
                      <footer className="note-sheet-signature" dir="auto">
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
                        <bdi dir="ltr" className="mono-num">
                          {formatNumber(safeIdx + 1)} / {formatNumber(notes.length)}
                        </bdi>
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
                  <span className="wish-folio-star-mark" aria-hidden="true">
                    <HorologicalStarIcon />
                  </span>
                  <span className="wish-folio-year">2027</span>
                </div>
                <span className="archival-kicker">Chamber 03 · Wish folio</span>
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
                        <blockquote className="wish-folio-quote" dir="auto">
                          &ldquo;{current.wishText}&rdquo;
                        </blockquote>
                        <div className="wish-folio-footer-meta">
                          <span className="wish-folio-author" dir="auto">
                            — {current.contributorName}
                          </span>
                          <span className="wish-folio-tone-badge">
                            {STAR_TONE_LABELS[current.starTone] ?? "Amber Core"}
                          </span>
                        </div>
                      </div>

                      {wishes.length > 1 && (
                        <div className="overlay-pager-bar">
                          <GlassButton
                            size="sm"
                            {...ICON_CIRCLE_SMOKED_GLASS}
                            aria-label="Previous wish"
                            onClick={() =>
                              setWishIndex((i) => (i - 1 + wishes.length) % wishes.length)
                            }
                          >
                            <ChevronLeftIcon />
                          </GlassButton>
                          <bdi dir="ltr" className="mono-num">
                            {formatNumber(safeIdx + 1)} / {formatNumber(wishes.length)}
                          </bdi>
                          <GlassButton
                            size="sm"
                            {...ICON_CIRCLE_SMOKED_GLASS}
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
