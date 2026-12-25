import React from "react";
import { RELEASE_AT_ISO } from "../../shared/constants";
import type { ChamberIndex } from "../three/capsuleScene";
import { useThreeStage } from "../three/ThreeStageProvider";
import { CountdownDisplay } from "./CountdownDisplay";

const CHAMBERS: Array<{
  id: ChamberIndex;
  code: string;
  label: string;
  caption: string;
}> = [
  {
    id: 1,
    code: "01",
    label: "Memory Slide",
    caption: "Two matte 2026 photographic prints clipped to the brushed spine.",
  },
  {
    id: 2,
    code: "02",
    label: "Sealed Note",
    caption: "Folded bone-paper letter sealed with vermilion wax.",
  },
  {
    id: 3,
    code: "03",
    label: "Wish Core",
    caption: "Rolled paper wish scroll glowing softly inside frosted quartz.",
  },
];

interface ObservatoryHudProps {
  headline?: string;
  supportingLine?: string;
  editionStamp?: string;
  unlockAt?: string;
  serverTimeMs?: number;
  onCountdownReached?: () => void;
  onWordmarkClick?: () => void;
  onPrimaryAction?: () => void;
  primaryLabel?: string;
  onOpenWithCode?: () => void;
  onRecoverCode?: () => void;
  onChamberAction?: (chamberId: ChamberIndex) => void;
  customActionSlot?: React.ReactNode;
  hideBottomZones?: boolean;
}

export function ObservatoryHud({
  headline = "Some moments deserve to stay.",
  supportingLine = "Seal two 2026 photos, a private note, and one wish until midnight.",
  editionStamp = "EDITION 26→27 · NO ACCOUNT",
  unlockAt = RELEASE_AT_ISO,
  serverTimeMs,
  onCountdownReached,
  onWordmarkClick,
  onPrimaryAction,
  primaryLabel = "Seal a Capsule →",
  onOpenWithCode,
  onRecoverCode,
  onChamberAction,
  customActionSlot,
  hideBottomZones = false,
}: ObservatoryHudProps) {
  const {
    metrics,
    reducedMotion,
    motionEnabled,
    setMotionEnabled,
    exploded,
    setExploded,
    activeChamber,
    setActiveChamber,
  } = useThreeStage();

  const motionActive = motionEnabled && !reducedMotion;
  const activeChamberMeta = CHAMBERS.find((c) => c.id === activeChamber) ?? null;

  const inspectChamber = (id: ChamberIndex) => {
    if (activeChamber === id && exploded) {
      onChamberAction?.(id);
    } else {
      setActiveChamber(id);
    }
  };

  return (
    <div className="observatory-hud">
      {/* Top Bar: Top-Left Archival Mark + Top-Right Horological Countdown & Toggles */}
      <div className="hud-top-row">
        <div className="hud-top-left">
          <button
            type="button"
            className="archival-mark-btn"
            onClick={onWordmarkClick}
            aria-label="2027 Capsule home"
          >
            <span className="archival-wordmark">2027 CAPSULE</span>
            <span className="archival-edition">{editionStamp}</span>
          </button>
        </div>

        <div className="hud-top-right">
          <CountdownDisplay
            unlockAt={unlockAt}
            serverTimeMs={serverTimeMs}
            variant="horological"
            onReached={onCountdownReached}
          />
          <div className="hud-utility-pair" role="group" aria-label="Stage controls">
            <button
              type="button"
              className={`hud-utility-btn ${motionActive ? "is-active" : ""}`}
              onClick={() => setMotionEnabled(!motionEnabled)}
              disabled={reducedMotion || !metrics.webglSupported}
              aria-pressed={motionActive}
              aria-label={motionActive ? "Pause 3D motion" : "Resume 3D motion"}
            >
              3D
            </button>
            <button
              type="button"
              className={`hud-utility-btn ${exploded ? "is-active" : ""}`}
              onClick={() => setExploded(!exploded)}
              disabled={!metrics.webglSupported}
              aria-pressed={exploded}
              aria-label={exploded ? "Seal exploded capsule view" : "Explode capsule chambers"}
            >
              Explode
            </button>
          </div>
        </div>
      </div>

      {/* Static Non-WebGL Fallback */}
      {!hideBottomZones && !metrics.webglSupported && (
        <div className="hud-static-fallback" role="region" aria-label="Capsule overview">
          <div className="static-chronometer">
            <div className="static-cap" />
            <div className="static-band">01</div>
            <div className="static-band">
              <span className="vermilion-dot is-static" />
              02
            </div>
            <div className="static-band">03</div>
            <div className="static-cap" />
          </div>
        </div>
      )}

      {/* Bottom Row: Bottom-Left Editorial Anchor & Chamber Index + Bottom-Right Action Stack */}
      {!hideBottomZones && (
        <div className="hud-bottom-row">
          <div className="hud-bottom-left">
            <h1 className="editorial-headline">{headline}</h1>
            <p className="editorial-subline">{supportingLine}</p>

            <nav className="chamber-index" aria-label="Capsule chambers">
              {CHAMBERS.map((ch) => {
                const isActive = activeChamber === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={`chamber-index-item ${isActive ? "is-active" : ""}`}
                    onMouseEnter={() => setActiveChamber(ch.id)}
                    onClick={() => inspectChamber(ch.id)}
                    aria-pressed={isActive}
                  >
                    <span className="chamber-num">{ch.code}</span>
                    <span className="chamber-name">{ch.label}</span>
                  </button>
                );
              })}
            </nav>

            <p className="chamber-caption" aria-live="polite">
              {activeChamberMeta
                ? activeChamberMeta.caption
                : "Click a chamber or Explode to inspect inside."}
            </p>
          </div>

          <div className="hud-bottom-right">
            {customActionSlot ? (
              customActionSlot
            ) : (
              <>
                <button type="button" className="btn-bone" onClick={onPrimaryAction}>
                  {primaryLabel}
                </button>
                <div className="hud-secondary-links">
                  <button type="button" className="hud-link" onClick={onOpenWithCode}>
                    Open with Code
                  </button>
                  <span className="hud-dot-sep" aria-hidden="true">
                    ·
                  </span>
                  <button type="button" className="hud-link" onClick={onRecoverCode}>
                    Recover
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
