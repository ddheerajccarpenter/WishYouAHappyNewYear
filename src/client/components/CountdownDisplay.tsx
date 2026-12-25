import { useEffect, useRef, useState } from "react";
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
  const clockOffset = serverTimeMs ? serverTimeMs - Date.now() : 0;
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>(() =>
    computeCountdown(unlockAt, clockOffset),
  );
  const [popoverOpen, setPopoverOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const update = () => {
      const next = computeCountdown(unlockAt, clockOffset);
      setSnapshot(next);
      if (next.isReached) {
        onReached?.();
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [unlockAt, clockOffset, onReached]);

  useEffect(() => {
    if (!popoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [popoverOpen]);

  const pad = (n: number) => String(n).padStart(2, "0");
  const mode = compact ? "compact" : variant;
  const line = snapshot.isReached
    ? "00d 00h 00m 00s"
    : `${pad(snapshot.days)}d ${pad(snapshot.hours)}h ${pad(snapshot.minutes)}m ${pad(snapshot.seconds)}s`;

  if (mode === "compact") {
    return (
      <div className="countdown-compact-line" aria-live="polite">
        <span className="vermilion-dot" aria-hidden="true" />
        <span className="mono-num">{line}</span>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="horology-readout-wrap">
      <button
        type="button"
        className="horology-trigger"
        onClick={() => setPopoverOpen((v) => !v)}
        aria-expanded={popoverOpen}
        aria-label={`Time until unlock: ${line}. Toggle unlock date details.`}
      >
        <span
          className={`vermilion-dot ${snapshot.isReached ? "is-static" : ""}`}
          aria-hidden="true"
        />
        <span className="mono-num">{line}</span>
      </button>

      {popoverOpen && (
        <div className="horology-popover" role="status">
          Jan 1, 2027 · 00:00 IST
        </div>
      )}
    </div>
  );
}
