import React, { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Compass, ExternalLink, MousePointer } from "lucide-react";
import { SKETCHFAB_ASSETS } from "../../shared/constants";
import { useThreeStage } from "../three/ThreeStageProvider";
import { AccessibleModal } from "./MotionPrimitives";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [creditsOpen, setCreditsOpen] = useState(false);
  const {
    fireAsset,
    spearAsset,
    metrics,
    isFinePointer,
    stageEnabled,
    setStageEnabled,
    customCursorEnabled,
    setCustomCursorEnabled,
  } = useThreeStage();

  const spearReady = spearAsset.status === "ready";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="site-header lg-header">
        <div className="site-header-inner">
          <Link to="/" className="brand-mark">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="brand-glyph"
            >
              <rect x="7.5" y="3" width="9" height="18" rx="4.5" stroke="currentColor" strokeWidth="1.5" />
              <line x1="6.5" y1="12" x2="17.5" y2="12" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="12" cy="8.2" r="1.2" fill="currentColor" />
            </svg>
            <span className="brand-title">2027 Capsule</span>
          </Link>

          <nav className="site-nav" aria-label="Primary">
            <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              <span>Overview</span>
            </NavLink>
            <NavLink to="/create" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              <span>Create</span>
            </NavLink>
            <NavLink to="/manage" className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}>
              <span>Recover</span>
            </NavLink>
          </nav>

          <div className="header-utilities">
            {isFinePointer && spearReady && (
              <button
                type="button"
                className={`utility-btn lg-pill ${customCursorEnabled ? "is-active" : ""}`}
                onClick={() => setCustomCursorEnabled(!customCursorEnabled)}
                aria-pressed={customCursorEnabled}
              >
                <MousePointer size={14} strokeWidth={1.6} />
                <span className="hide-sm">{customCursorEnabled ? "3D Cursor" : "Native Cursor"}</span>
              </button>
            )}
            <button
              type="button"
              className={`utility-btn lg-pill ${stageEnabled && metrics.webglSupported ? "is-active" : ""}`}
              onClick={() => setStageEnabled(!stageEnabled)}
              disabled={!metrics.webglSupported}
              aria-pressed={stageEnabled && metrics.webglSupported}
            >
              <Compass size={14} strokeWidth={1.6} />
              <span>{metrics.webglSupported ? (stageEnabled ? "3D On" : "3D Off") : "Static"}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="site-main">
        {children}
      </main>

      <footer className="site-footer">
        <div className="site-footer-inner">
          <span>2027 Time Capsule · No account needed</span>
          <div className="footer-links">
            <button type="button" className="footer-link-btn" onClick={() => setCreditsOpen(true)}>
              Credits
            </button>
            <Link to="/manage" className="footer-link">
              Open Key
            </Link>
          </div>
        </div>
      </footer>

      <AccessibleModal
        isOpen={creditsOpen}
        title="Asset Credits & Licensing"
        onClose={() => setCreditsOpen(false)}
      >
        <div className="credits-stack">
          <article className="credit-card lg-surface">
            <div className="credit-head">
              <strong>{SKETCHFAB_ASSETS.fireInTheSky.title}</strong>
              <span className="badge-subtle">{fireAsset.status === "ready" ? "Loaded" : "Linked"}</span>
            </div>
            <p>
              <a href={SKETCHFAB_ASSETS.fireInTheSky.authorUrl} target="_blank" rel="noreferrer">
                {SKETCHFAB_ASSETS.fireInTheSky.authorName}
              </a>
              {" · "}
              <a href={SKETCHFAB_ASSETS.fireInTheSky.licenseUrl} target="_blank" rel="noreferrer">
                {SKETCHFAB_ASSETS.fireInTheSky.licenseLabel}
              </a>
              {" · "}
              <a href={SKETCHFAB_ASSETS.fireInTheSky.sketchfabUrl} target="_blank" rel="noreferrer">
                Sketchfab <ExternalLink size={12} />
              </a>
            </p>
          </article>

          <article className="credit-card lg-surface">
            <div className="credit-head">
              <strong>{SKETCHFAB_ASSETS.chainSpear.title}</strong>
              <span className="badge-subtle">{spearAsset.status === "ready" ? "Loaded" : "Linked"}</span>
            </div>
            <p>
              <a href={SKETCHFAB_ASSETS.chainSpear.authorUrl} target="_blank" rel="noreferrer">
                {SKETCHFAB_ASSETS.chainSpear.authorName}
              </a>
              {" · "}
              <a href={SKETCHFAB_ASSETS.chainSpear.sketchfabUrl} target="_blank" rel="noreferrer">
                Sketchfab <ExternalLink size={12} />
              </a>
            </p>
          </article>

          <article className="credit-card lg-surface">
            <div className="credit-head">
              <strong>Dafora Display Font</strong>
              <span className="badge-subtle">Personal Use</span>
            </div>
            <p>
              Slide Shoot Type ·{" "}
              <a href="https://www.dafont.com/dafora.font" target="_blank" rel="noreferrer">
                DaFont <ExternalLink size={12} />
              </a>
            </p>
          </article>
        </div>
      </AccessibleModal>
    </div>
  );
}
