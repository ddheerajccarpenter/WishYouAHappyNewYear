import React, { useEffect } from "react";
import { GlassActionButton } from "@/components/liquid-glass/glass-action-button";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
} from "@/components/liquid-glass/glass-button-group";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { GlassTabBar, GlassTabBarPanel } from "@/components/liquid-glass/glass-tab-bar";
import { RangeSlider } from "@/components/liquid-glass/controls/RangeSlider";
import { RELEASE_AT_ISO } from "../../shared/constants";
import { triggerMicroHaptic } from "../lib/deviceProfile";
import { PRIMARY_VERMILION_GLASS, SECONDARY_SMOKED_GLASS } from "../lib/glassProps";
import type { ChamberIndex } from "../three/capsuleScene";
import { useThreeStage } from "../three/ThreeStageProvider";
import { CountdownDisplay } from "./CountdownDisplay";

type DockTabValue = "all" | "photos" | "note" | "wish";

const TAB_TO_CHAMBER: Record<DockTabValue, ChamberIndex | null> = {
  all: null,
  photos: 1,
  note: 2,
  wish: 3,
};

function chamberToTab(ch: ChamberIndex | null): DockTabValue {
  if (ch === 1) return "photos";
  if (ch === 2) return "note";
  if (ch === 3) return "wish";
  return "all";
}

function AllIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="7" y="3.5" width="10" height="4.5" rx="1.5" />
      <rect x="7" y="9.75" width="10" height="4.5" rx="1" />
      <rect x="7" y="16" width="10" height="4.5" rx="1.5" />
    </svg>
  );
}

function PhotosIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4.5" y="4.5" width="15" height="15" rx="2" />
      <path d="m7.5 15.5 3.5-3.5 3 2.5 2.5-2 2 3" />
      <circle cx="9" cy="9.2" r="1.1" />
    </svg>
  );
}

function NoteIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="6" width="16" height="12" rx="2" />
      <path d="m4.5 7 7.5 5 7.5-5" />
      <circle cx="12" cy="12.5" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

function WishIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5v17" />
      <path d="M8.5 7c2 1.8 5 1.8 7 0" />
      <path d="M8.5 12c2 1.8 5 1.8 7 0" />
      <path d="M8.5 17c2 1.8 5 1.8 7 0" />
    </svg>
  );
}

function ArrowLeftIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="rtl:-scale-x-100"
      aria-hidden="true"
    >
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );
}

function OpenPhotosPillIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4.5" y="4.5" width="15" height="15" rx="2" />
      <path d="m7.5 15.5 3.5-3.5 3 2.5 2.5-2 2 3" />
      <circle cx="9" cy="9.2" r="1.1" />
    </svg>
  );
}

function OpenNotePillIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="6" width="16" height="12" rx="2" />
      <path d="m4.5 7 7.5 5 7.5-5" />
    </svg>
  );
}

function OpenWishPillIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m12 3 2.1 6.9 6.9 2.1-6.9 2.1-2.1 6.9-2.1-6.9-6.9-2.1 6.9-2.1Z" />
    </svg>
  );
}

function LockNoticeIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function ExplodeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v4M9.5 5.5 12 3l2.5 2.5" />
      <path d="M6 10h12M6 14h12" />
      <path d="M12 21v-4M9.5 18.5 12 21l2.5-2.5" />
    </svg>
  );
}

function CollapseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 9V4M9.5 6.5 12 9l2.5-2.5" />
      <path d="M6 12h12" />
      <path d="M12 15v5M9.5 17.5 12 15l2.5 2.5" />
    </svg>
  );
}

function LightingRigIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function OrbitResetIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 4v4h-4" />
    </svg>
  );
}

function KeyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="8" cy="14" r="4" />
      <path d="M11.2 11.2 19.5 4.5M17.5 6.5l2 2" />
    </svg>
  );
}

function ClosedGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="8" y="4" width="8" height="16" rx="3" />
      <line x1="8" y1="9.5" x2="16" y2="9.5" />
      <line x1="8" y1="14.5" x2="16" y2="14.5" />
    </svg>
  );
}

function OpenGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="8" y="2.5" width="8" height="4" rx="1.5" />
      <rect x="8" y="10" width="8" height="4" rx="1" />
      <rect x="8" y="17.5" width="8" height="4" rx="1.5" />
    </svg>
  );
}

interface ObservatoryHudProps {
  anchorText?: string;
  unlockAt?: string;
  serverTimeMs?: number;
  onCountdownReached?: () => void;
  onWordmarkClick?: () => void;
  onPrimaryAction?: () => void;
  onOpenAccess?: () => void;
  primaryLabel?: string;
  sealResetKey?: number;
  customActionSlot?: React.ReactNode;
  hideControls?: boolean;
  dimmed?: boolean;
}

export function ObservatoryHud({
  anchorText = "Some moments stay.",
  unlockAt = RELEASE_AT_ISO,
  serverTimeMs,
  onCountdownReached,
  onWordmarkClick,
  onPrimaryAction,
  onOpenAccess,
  primaryLabel = "Seal",
  sealResetKey = 0,
  customActionSlot,
  hideControls = false,
  dimmed = false,
}: ObservatoryHudProps) {
  const {
    metrics,
    explodeProgress,
    setExplodeProgress,
    exploded,
    setExploded,
    stage,
    activeChamber,
    enterChamber,
    openActiveChamber,
    exitToOverview,
    lockNotice,
    isTimeLocked,
    lightingRig,
    cycleLightingRig,
    autoOrbit,
    setAutoOrbit,
    resetView,
  } = useThreeStage();

  const tabValue = chamberToTab(activeChamber);

  useEffect(() => {
    if (hideControls || stage !== "inside") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      exitToOverview();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hideControls, stage, exitToOverview]);

  const handleTabChange = (next: DockTabValue) => {
    triggerMicroHaptic(8);
    const ch = TAB_TO_CHAMBER[next];
    if (ch === null) {
      exitToOverview();
    } else {
      enterChamber(ch);
    }
  };

  const tabItems = [
    { value: "all" as const, label: "All", icon: <AllIcon /> },
    { value: "photos" as const, label: "Photos", icon: <PhotosIcon /> },
    { value: "note" as const, label: "Note", icon: <NoteIcon /> },
    { value: "wish" as const, label: "Wish", icon: <WishIcon /> },
  ];

  const dimClass = dimmed ? "hud-is-dimmed" : "";
  const chromeDimClass = dimmed || stage === "opened" ? "hud-is-dimmed" : "";

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div className="observatory-hud">
        {/* 1. Top Bar: Left minimal "2027" + dot | Optional centered Exit | Right countdown + GlassButtonGroup */}
        <header className={`hud-top-row ${chromeDimClass}`}>
          <button
            type="button"
            className="archival-mark-btn"
            onClick={onWordmarkClick}
            aria-label="2027 Capsule home"
          >
            <span className="archival-wordmark">2027</span>
            <span className="vermilion-dot is-static" aria-hidden="true" />
          </button>

          {!hideControls && stage === "inside" && (
            <div className={`hud-exit-center ${dimClass}`}>
              <GlassButton
                size="md"
                {...SECONDARY_SMOKED_GLASS}
                icon={<ArrowLeftIcon />}
                iconPosition="start"
                aria-label="Exit chamber view"
                onClick={exitToOverview}
              >
                Exit
              </GlassButton>
            </div>
          )}

          {!hideControls && (
            <div className="hud-top-right">
              <CountdownDisplay
                unlockAt={unlockAt}
                serverTimeMs={serverTimeMs}
                variant="horological"
                onReached={onCountdownReached}
              />

              <GlassButtonGroup
                size="md"
                material="tinted"
                className="hud-stage-controls"
                aria-label="Stage controls"
              >
                <GlassButtonGroupItem
                  aria-label={exploded ? "Collapse capsule" : "Explode capsule"}
                  aria-pressed={exploded}
                  disabled={!metrics.webglSupported || stage !== "overview"}
                  onClick={() => setExploded(!exploded)}
                  title={exploded ? "Collapse capsule" : "Explode capsule"}
                >
                  {exploded ? <CollapseIcon /> : <ExplodeIcon />}
                </GlassButtonGroupItem>

                <GlassButtonGroupItem
                  aria-label={`Cycle lighting rig (current: ${lightingRig})`}
                  disabled={!metrics.webglSupported}
                  onClick={cycleLightingRig}
                  title={`Lighting: ${lightingRig}`}
                >
                  <LightingRigIcon />
                </GlassButtonGroupItem>

                <GlassButtonGroupItem
                  aria-label={
                    autoOrbit ? "Pause orbit and reset camera" : "Resume orbit and reset camera"
                  }
                  aria-pressed={autoOrbit}
                  disabled={!metrics.webglSupported}
                  onClick={() => {
                    const next = !autoOrbit;
                    setAutoOrbit(next);
                    if (next) resetView();
                  }}
                  title={autoOrbit ? "Auto-orbit on (click to pause)" : "Reset view & resume orbit"}
                >
                  <OrbitResetIcon />
                </GlassButtonGroupItem>
              </GlassButtonGroup>
            </div>
          )}
        </header>

        {/* Non-WebGL Static Fallback */}
        {!hideControls && !metrics.webglSupported && (
          <div className="hud-static-fallback" role="region" aria-label="Capsule silhouette">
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

        {/* 2. Bottom-Left Minimal Editorial Anchor (Desktop only, overview only) */}
        {!hideControls && stage === "overview" && (
          <div className={`hud-bottom-anchor ${dimClass}`} aria-hidden="false">
            <h1
              className={`editorial-headline${
                anchorText.length > 84 ? " is-xlong" : anchorText.length > 34 ? " is-long" : ""
              }`}
              dir="auto"
            >
              {anchorText}
            </h1>
          </div>
        )}

        {/* 3. Bottom-Center Floating Tactile Liquid Glass Dock */}
        {!hideControls && (
          <div className={`hud-bottom-dock ${chromeDimClass}`}>
            {lockNotice && (
              <div
                key={lockNotice.tick}
                className="hud-timelock-notice"
                role="status"
                aria-live="polite"
              >
                <LockNoticeIcon />
                <span>{lockNotice.message}</span>
              </div>
            )}

            {stage === "inside" && activeChamber !== null && (
              <div className="hud-contextual-pill">
                <GlassButton
                  size="md"
                  material="tinted"
                  surface="hybrid"
                  icon={
                    isTimeLocked ? (
                      <LockNoticeIcon />
                    ) : activeChamber === 1 ? (
                      <OpenPhotosPillIcon />
                    ) : activeChamber === 2 ? (
                      <OpenNotePillIcon />
                    ) : (
                      <OpenWishPillIcon />
                    )
                  }
                  iconPosition="start"
                  className="hud-contextual-glass"
                  onClick={() => openActiveChamber()}
                >
                  {isTimeLocked
                    ? "Opens Jan 1 · 00:00 IST"
                    : activeChamber === 1
                      ? "Open Photo"
                      : activeChamber === 2
                        ? "Open Note"
                        : "Open Wish"}
                </GlassButton>
              </div>
            )}

            {stage === "overview" && (
              <div
                className="dock-scrubber-row"
                role="group"
                aria-label="Continuous explode control"
              >
                <span className="dock-scrubber-glyph">
                  <ClosedGlyph />
                </span>
                <div className="dock-scrubber-slider">
                  <RangeSlider
                    size="sm"
                    min={0}
                    max={100}
                    step={1}
                    label=""
                    showValue={false}
                    restFrost={0}
                    theme="dark"
                    color="#D95D39"
                    value={Math.round(explodeProgress * 100)}
                    onChange={(val) => setExplodeProgress(val / 100)}
                  />
                </div>
                <span className="dock-scrubber-glyph">
                  <OpenGlyph />
                </span>
              </div>
            )}

            <div className="dock-primary-row">
              <div className="dock-tabbar-slot">
                <GlassTabBar
                  items={tabItems}
                  value={tabValue}
                  onValueChange={handleTabChange}
                  aria-label="Capsule chambers"
                  surface="hybrid"
                  tint={0.42}
                  live
                  style={{
                    width: "min(336px, calc(100vw - 24px))",
                    ["--tab-bar-accent" as string]: "#D95D39",
                  }}
                >
                  {tabItems.map((item) => (
                    <GlassTabBarPanel key={item.value} value={item.value} className="sr-only">
                      {item.label}
                    </GlassTabBarPanel>
                  ))}
                </GlassTabBar>
              </div>

              {customActionSlot ? (
                <div className="dock-actions-pair">{customActionSlot}</div>
              ) : (
                <div className="dock-actions-pair">
                  <GlassActionButton
                    resetKey={sealResetKey}
                    size="lg"
                    {...PRIMARY_VERMILION_GLASS}
                    className="hud-primary-cta"
                    title={primaryLabel}
                    pendingLabel="Opening"
                    successLabel="Ready"
                    onAction={() =>
                      new Promise<void>((resolve) => {
                        onPrimaryAction?.();
                        window.setTimeout(resolve, 260);
                      })
                    }
                  >
                    {primaryLabel}
                  </GlassActionButton>

                  <GlassButton
                    size="lg"
                    {...SECONDARY_SMOKED_GLASS}
                    aria-label="Open or recover capsule"
                    title="Open or recover capsule"
                    onClick={onOpenAccess}
                  >
                    <KeyIcon />
                  </GlassButton>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </GlassSurfaceProvider>
  );
}
