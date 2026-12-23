import { useEffect, useState } from "react";
import { Lock, Sparkles } from "lucide-react";
import { RELEASE_DISPLAY_LABEL } from "../../shared/constants";
import { computeCountdown, type CountdownSnapshot } from "../lib/countdown";

export function CountdownDisplay({
  unlockAt,
  serverTimeMs,
  compact = false,
  onReached,
}: {
  unlockAt: string;
  serverTimeMs?: number;
  compact?: boolean;
  onReached?: () => void;
}) {
  const clockOffset = serverTimeMs ? serverTimeMs - Date.now() : 0;
  const [snapshot, setSnapshot] = useState<CountdownSnapshot>(() =>
    computeCountdown(unlockAt, clockOffset),
  );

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

  const pad = (n: number) => String(n).padStart(2, "0");

  if (snapshot.isReached) {
    return (
      <div className={`countdown-unlocked ${compact ? "countdown-unlocked--compact" : ""}`}>
        <Sparkles size={16} strokeWidth={1.75} />
        <span>2027 Release Window Open · {RELEASE_DISPLAY_LABEL}</span>
      </div>
    );
  }

  return (
    <div className={`countdown-block ${compact ? "countdown-block--compact" : ""}`}>
      <div className="countdown-eyebrow">
        <Lock size={13} strokeWidth={1.75} />
        <span>Unlocks {RELEASE_DISPLAY_LABEL}</span>
      </div>
      <div className="countdown-grid" aria-live="polite">
        <div className="countdown-unit">
          <span className="countdown-digit">{pad(snapshot.days)}</span>
          <span className="countdown-label">Days</span>
        </div>
        <span className="countdown-sep" aria-hidden="true">:</span>
        <div className="countdown-unit">
          <span className="countdown-digit">{pad(snapshot.hours)}</span>
          <span className="countdown-label">Hours</span>
        </div>
        <span className="countdown-sep" aria-hidden="true">:</span>
        <div className="countdown-unit">
          <span className="countdown-digit">{pad(snapshot.minutes)}</span>
          <span className="countdown-label">Mins</span>
        </div>
        <span className="countdown-sep" aria-hidden="true">:</span>
        <div className="countdown-unit">
          <span className="countdown-digit">{pad(snapshot.seconds)}</span>
          <span className="countdown-label">Secs</span>
        </div>
      </div>
    </div>
  );
}
