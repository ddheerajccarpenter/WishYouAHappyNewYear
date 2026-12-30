import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { computeCountdown, type CountdownSnapshot } from "../lib/countdown";

export function CountdownDisplay({
  unlockAt,
  serverTimeMs,
  variant = "horological",
  compact = false,
  onReached,
}: {
  unlockAt: string;
  serverTimeMs?: number;
  variant?: "horological" | "compact";
  compact?: boolean;
  onReached?: () => void;
}) {
  // Compute clock offset only when serverTimeMs updates so Date.now() cannot retrigger effects on render.
  const clockOffset = useMemo(
    () => (typeof serverTimeMs === "number" ? serverTimeMs - Date.now() : 0),
    [serverTimeMs],
  );
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>(() =>
    computeCountdown(unlockAt, clockOffset),
  );
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const onReachedRef = useRef(onReached);
  onReachedRef.current = onReached;

  useEffect(() => {
    let notified = false;
    const update = () => {
      const next = computeCountdown(unlockAt, clockOffset);
      setSnapshot(next);
      if (next.isReached && !notified) {
        notified = true;
        onReachedRef.current?.();
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [unlockAt, clockOffset]);

  const syncPopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const popWidth = popoverRef.current?.offsetWidth ?? 168;
    const popHeight = popoverRef.current?.offsetHeight ?? 32;
    const gutter = 12;
    const isRtl = window.getComputedStyle(document.documentElement).direction === "rtl";
    const idealLeft = isRtl ? rect.left : rect.right - popWidth;
    const left = Math.max(gutter, Math.min(idealLeft, window.innerWidth - popWidth - gutter));
    const fitsBelow = rect.bottom + 8 + popHeight <= window.innerHeight - gutter;
    const top = fitsBelow ? rect.bottom + 8 : Math.max(gutter, rect.top - 8 - popHeight);
    setPopoverCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!popoverOpen) return;
    syncPopoverPosition();
  }, [popoverOpen, syncPopoverPosition]);

  useEffect(() => {
    if (!popoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setPopoverOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", syncPopoverPosition);
    window.addEventListener("scroll", syncPopoverPosition, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", syncPopoverPosition);
      window.removeEventListener("scroll", syncPopoverPosition, true);
    };
  }, [popoverOpen, syncPopoverPosition]);

  const pad = (n: number) => String(n).padStart(2, "0");
  const mode = compact ? "compact" : variant;
  const line = snapshot.isReached
    ? "00d 00h 00m 00s"
    : `${pad(snapshot.days)}d ${pad(snapshot.hours)}h ${pad(snapshot.minutes)}m ${pad(snapshot.seconds)}s`;

  if (mode === "compact") {
    return (
      <div className="countdown-compact-line" aria-live="polite">
        <span className="vermilion-dot" aria-hidden="true" />
        <bdi dir="ltr" className="mono-num">
          {line}
        </bdi>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="horology-readout-wrap">
      <button
        ref={triggerRef}
        type="button"
        className="horology-trigger"
        onClick={() => setPopoverOpen((v) => !v)}
        aria-expanded={popoverOpen}
        aria-label={`Time until unlock: ${line}. Toggle unlock date details.`}
      >
        <bdi dir="ltr" className="mono-num">
          {line}
        </bdi>
      </button>

      {popoverOpen &&
        createPortal(
          <div
            ref={popoverRef}
            className="horology-popover horology-popover--portal"
            role="status"
            style={
              popoverCoords
                ? { top: `${popoverCoords.top}px`, left: `${popoverCoords.left}px` }
                : { visibility: "hidden" }
            }
          >
            Jan 1, 2027 · 00:00 IST
          </div>,
          document.body,
        )}
    </div>
  );
}
