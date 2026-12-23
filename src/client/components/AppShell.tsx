import React, { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  Clock,
  Compass,
  ExternalLink,
  Info,
  KeyRound,
  MousePointer,
  Sparkles,
} from "lucide-react";
import { CANONICAL_URL, SKETCHFAB_ASSETS } from "../../shared/constants";
import { useThreeStage } from "../three/ThreeStageProvider";
import { AccessibleModal } from "./MotionPrimitives";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [perfOpen, setPerfOpen] = useState(false);
  const {
    fireAsset,
    spearAsset,
    metrics,
    reducedMotion,
    isFinePointer,
    stageEnabled,
    setStageEnabled,
    customCursorEnabled,
    setCustomCursorEnabled,
  } = useThreeStage();

  const spearReady = spearAsset.status === "ready";
  const cursorLabel = !customCursorEnabled
    ? "Native Cursor"
    : spearReady
      ? "3D Cursor"
      : "Native Cursor";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="site-header">
        <div className="site-header-inner">
          <Link to="/" className="brand-mark">
            <span className="brand-emblem" aria-hidden="true">
              <Sparkles size={15} strokeWidth={1.75} />
            </span>
            <span className="brand-copy">
              <span className="brand-title">2027 Time Capsule</span>
              <span className="brand-sub">Midnight Archive</span>
            </span>
          </Link>

          <nav className="site-nav" aria-label="Primary">
            <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              <span>Overview</span>
            </NavLink>
            <NavLink to="/create" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              <span>Create Capsule</span>
            </NavLink>
            <NavLink to="/manage" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              <KeyRound size={14} strokeWidth={1.75} />
              <span>Owner Access</span>
            </NavLink>
          </nav>

          <div className="header-utilities">
            {isFinePointer && (
              <button
                type="button"
                className={`utility-btn ${customCursorEnabled && spearReady ? "is-active" : ""}`}
                onClick={() => setCustomCursorEnabled(!customCursorEnabled)}
                title={
                  spearReady
                    ? "Switch between 3D Chain Spear cursor and native browser pointer"
                    : "Cursor preference saved (Chain Spear GLB awaiting local placement)"
                }
                aria-pressed={customCursorEnabled}
              >
                <MousePointer size={14} strokeWidth={1.75} />
                <span className="hide-sm">{cursorLabel}</span>
              </button>
            )}
            <button
              type="button"
              className={`utility-btn ${stageEnabled && metrics.webglSupported ? "is-active" : ""}`}
              onClick={() => setStageEnabled(!stageEnabled)}
              disabled={!metrics.webglSupported}
              title={
                metrics.webglSupported
                  ? "Enable or pause 3D WebGL stage rendering"
                  : "WebGL unavailable — static fallback active"
              }
              aria-pressed={stageEnabled && metrics.webglSupported}
            >
              <Compass size={14} strokeWidth={1.75} />
              <span>{metrics.webglSupported ? (stageEnabled ? "3D Stage On" : "3D Stage Off") : "Static Mode"}</span>
            </button>
            <button
              type="button"
              className="utility-btn"
              onClick={() => setPerfOpen(true)}
              aria-label="Rendering metrics and 3D asset status"
              title="Inspect FPS, frame time, and 3D asset status"
            >
              <Info size={14} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="site-main">
        {children}
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <div className="footer-meta">
            <span>New Year 2027 Digital Time Capsule · No account. No sign-up. Just share.</span>
            <span className="footer-sep" aria-hidden="true">·</span>
            <span>Private capsules remain sealed and excluded from search indexing until release</span>
          </div>
          <div className="footer-links">
            <button type="button" className="footer-link-btn" onClick={() => setCreditsOpen(true)}>
              3D Credits &amp; Attribution
            </button>
            <Link to="/manage" className="footer-link">
              Recover Capsule
            </Link>
            <a href={CANONICAL_URL} className="footer-link" rel="canonical">
              Canonical
            </a>
          </div>
        </div>
      </footer>

      <AccessibleModal
        isOpen={creditsOpen}
        title="3D Asset Credits & Licensing"
        onClose={() => setCreditsOpen(false)}
      >
        <div className="credits-stack">
          <p className="muted-copy">
            Visitor contributions require no personal accounts and remain sealed until January 1,
            2027, 12:00 AM IST. Required 3D artist attributions:
          </p>

          <article className="credit-card">
            <div className="credit-head">
              <strong>{SKETCHFAB_ASSETS.fireInTheSky.title}</strong>
              <span className="badge-subtle">{fireAsset.status === "ready" ? "GLB Active" : fireAsset.status}</span>
            </div>
            <p>
              Author:{" "}
              <a href={SKETCHFAB_ASSETS.fireInTheSky.authorUrl} target="_blank" rel="noreferrer">
                {SKETCHFAB_ASSETS.fireInTheSky.authorName} ({SKETCHFAB_ASSETS.fireInTheSky.authorHandle})
                <ExternalLink size={12} />
              </a>
            </p>
            <p>
              License:{" "}
              <a href={SKETCHFAB_ASSETS.fireInTheSky.licenseUrl} target="_blank" rel="noreferrer">
                {SKETCHFAB_ASSETS.fireInTheSky.licenseLabel}
              </a>
              {" · "}
              <a href={SKETCHFAB_ASSETS.fireInTheSky.sketchfabUrl} target="_blank" rel="noreferrer">
                Original Sketchfab Source
              </a>
            </p>
          </article>

          <article className="credit-card">
            <div className="credit-head">
              <strong>{SKETCHFAB_ASSETS.chainSpear.title}</strong>
              <span className="badge-subtle">{spearAsset.status === "ready" ? "GLB Active" : spearAsset.status}</span>
            </div>
            <p>
              Uploader:{" "}
              <a href={SKETCHFAB_ASSETS.chainSpear.authorUrl} target="_blank" rel="noreferrer">
                {SKETCHFAB_ASSETS.chainSpear.authorName} ({SKETCHFAB_ASSETS.chainSpear.authorHandle})
                <ExternalLink size={12} />
              </a>
            </p>
            <p>
              License:{" "}
              <a href={SKETCHFAB_ASSETS.chainSpear.licenseUrl} target="_blank" rel="noreferrer">
                {SKETCHFAB_ASSETS.chainSpear.licenseLabel}
              </a>
              {" · "}
              <a href={SKETCHFAB_ASSETS.chainSpear.sketchfabUrl} target="_blank" rel="noreferrer">
                Original Sketchfab Source
              </a>
            </p>
          </article>
        </div>
      </AccessibleModal>

      <AccessibleModal
        isOpen={perfOpen}
        title="Rendering & Accessibility Controls"
        onClose={() => setPerfOpen(false)}
      >
        <div className="credits-stack">
          <div className="telemetry-grid">
            <div className="telemetry-cell">
              <span>Frame Rate</span>
              <strong className="mono-num">
                {metrics.webglSupported && stageEnabled ? `${metrics.fps} FPS` : "Static"}
              </strong>
            </div>
            <div className="telemetry-cell">
              <span>Frame Time</span>
              <strong className="mono-num">{metrics.avgFrameMs} ms</strong>
            </div>
            <div className="telemetry-cell">
              <span>Dropped Frames</span>
              <strong className="mono-num">{metrics.droppedFrames}</strong>
            </div>
            <div className="telemetry-cell">
              <span>Quality Tier</span>
              <strong>{stageEnabled ? metrics.qualityTier : "paused"}</strong>
            </div>
            <div className="telemetry-cell">
              <span>Reduced Motion</span>
              <strong>{reducedMotion ? "Active" : "Standard"}</strong>
            </div>
          </div>

          <div className="credits-stack">
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={stageEnabled}
                onChange={(e) => setStageEnabled(e.target.checked)}
              />
              <span>Enable 3D WebGL stage and Time Capsule rendering</span>
            </label>
            {isFinePointer && (
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={customCursorEnabled}
                  onChange={(e) => setCustomCursorEnabled(e.target.checked)}
                />
                <span>Use 3D Chain Spear desktop cursor when available (native pointer on text inputs)</span>
              </label>
            )}
          </div>

          <div className="asset-status-list">
            <div className="asset-row">
              <Clock size={14} />
              <span>
                Fire in the Sky GLB: <strong>{fireAsset.status}</strong>
                {fireAsset.status === "ready" && ` (${fireAsset.triangleCount.toLocaleString()} tris)`}
              </span>
            </div>
            <div className="asset-row">
              <MousePointer size={14} />
              <span>
                Chain Spear GLB: <strong>{spearAsset.status}</strong>
                {spearAsset.status === "ready" && ` (${spearAsset.triangleCount.toLocaleString()} tris)`}
              </span>
            </div>
          </div>
        </div>
      </AccessibleModal>
    </div>
  );
}
