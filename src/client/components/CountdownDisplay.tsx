import { useEffect, useState } from "react";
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
  const mode = compact ? "compact" : variant;

  if (snapshot.isReached) {
    return (
      <div className={mode === "horological" ? "horology-readout" : "countdown-compact-line"} aria-live="polite">
        <span className="horology-time">
          <span className="vermilion-dot is-static" aria-hidden="true" />
          <span>UNLOCKED · 00D : 00H : 00M : 00S</span>
        </span>
        {mode === "horological" && (
          <span className="horology-caption">RELEASED JAN 01 · 00:00 IST</span>
        )}
      </div>
    );
  }

  const line = `${pad(snapshot.days)}D : ${pad(snapshot.hours)}H : ${pad(snapshot.minutes)}M : ${pad(snapshot.seconds)}S`;

  if (mode === "compact") {
    return (
      <div className="countdown-compact-line" aria-live="polite">
        <span className="vermilion-dot" aria-hidden="true" />
        <span className="mono-num">{line}</span>
      </div>
    );
  }

  return (
    <div className="horology-readout" aria-live="polite">
      <div className="horology-time">
        <span className="vermilion-dot" aria-hidden="true" />
        <span className="mono-num">{line}</span>
      </div>
      <span className="horology-caption">UNLOCKS JAN 01 · 00:00 IST</span>
    </div>
  );
}
