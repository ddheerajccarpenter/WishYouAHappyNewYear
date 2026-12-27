import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { ChamberOverlays } from "../components/ChamberOverlays";
import { UnlockedCollectionViewer } from "../components/ContributionFlows";
import { CountdownDisplay } from "../components/CountdownDisplay";
import { formatCount, formatNumber } from "../lib/format";
import { SECONDARY_SMOKED_GLASS } from "../lib/glassProps";
import { useThreeStage } from "../three/ThreeStageProvider";
import {
  BREAK_UI_MODES,
  getBreakUiDataset,
  parseBreakUiMode,
  type BreakUiDatasetMode,
} from "./breakUiFixtures";

export function BreakUiPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode = parseBreakUiMode(searchParams.get("data"));
  const rtl = searchParams.get("rtl") === "1";
  const [openChamberOverlay, setOpenChamberOverlay] = useState<1 | 2 | 3 | null>(null);
  const {
    stage,
    setCapsuleCustomization,
    setStageContent,
    enterChamber,
    openActiveChamber,
    exitToOverview,
  } = useThreeStage();

  const dataset = useMemo(() => getBreakUiDataset(mode), [mode]);

  useEffect(() => {
    document.title = `Break UI (${mode}) · 2027 Capsule`;
    setCapsuleCustomization(
      {
        base: "time_capsule",
        material: "charcoal",
        lighting: "warm",
        decorations: [],
        posters: [],
        customPosterText: "",
        plaques: {
          showRecipientName: false,
          quote: "",
          personalMessage: "",
          yearInscription: "2026 -> 2027",
        },
        memoryPresentation: "editorial",
        environment: {
          backdrop: "midnight_observatory",
          lightIntensity: 1.0,
          platform: "obsidian_plinth",
          particleDensity: "off",
        },
        effects: {
          sparkles: false,
          confetti: false,
          celebrationLoop: true,
          subtleIllumination: true,
        },
      },
      true,
      false,
    );
    setStageContent(dataset.stageContent);
  }, [mode, dataset, setCapsuleCustomization, setStageContent]);

  useEffect(() => {
    if (openChamberOverlay === null) {
      exitToOverview();
    } else {
      enterChamber(openChamberOverlay);
      window.setTimeout(() => openActiveChamber(), 40);
    }
  }, [openChamberOverlay, enterChamber, openActiveChamber, exitToOverview]);

  useEffect(() => {
    if (stage !== "opened" && openChamberOverlay !== null) {
      const timer = window.setTimeout(() => {
        if (stage === "overview") setOpenChamberOverlay(null);
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [stage, openChamberOverlay]);

  const setMode = (nextMode: BreakUiDatasetMode) => {
    const next = new URLSearchParams(searchParams);
    next.set("data", nextMode);
    setSearchParams(next, { replace: true });
  };

  const toggleRtl = () => {
    const next = new URLSearchParams(searchParams);
    if (rtl) next.delete("rtl");
    else next.set("rtl", "1");
    setSearchParams(next, { replace: true });
  };

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div
        dir={rtl ? "rtl" : "ltr"}
        className="page-container narrow-container pb-28"
        style={{ background: "rgba(5, 6, 9, 0.94)" }}
      >
        <div className="archival-stack">
          <header className="archival-card glass-sheet">
            <span className="archival-kicker">Dev-only · Break UI Stress Harness</span>
            <h1 className="editorial-headline" dir="auto">
              For {dataset.recipientName}.
            </h1>
            <p className="stone-copy" dir="auto">
              {dataset.greetingMessage}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CountdownDisplay
                unlockAt={dataset.collection.unlockAt}
                serverTimeMs={dataset.collection.serverTimeMs}
                variant="compact"
              />
              <span className="stone-copy">
                {formatCount(dataset.contributorCount, "contributor", "contributors")}
              </span>
            </div>
          </header>

          {/* Simulated Recent Browser Capsules + Review Rows */}
          <section className="archival-card glass-sheet">
            <span className="archival-kicker">Review summary &amp; recent rows</span>
            <div className="review-summary-box">
              <div className="review-row">
                <span>Recipient</span>
                <strong dir="auto">{dataset.recipientName}</strong>
              </div>
              <div className="review-row">
                <span>Creator</span>
                <strong dir="auto">{dataset.creatorName}</strong>
              </div>
              <div className="review-row">
                <span>Photos</span>
                <strong className="mono-num">
                  {formatNumber(dataset.stageContent.photos.length)}
                </strong>
              </div>
            </div>

            {dataset.recentCapsules.length === 0 ? (
              <p className="stone-copy">No recent capsules stored in this browser.</p>
            ) : (
              <ul className="recent-capsules-list">
                {dataset.recentCapsules.map((item) => (
                  <li key={item.id} className="recent-capsule-row">
                    <div className="min-w-0 flex-1">
                      <strong dir="auto">{item.recipientName}</strong>
                      <bdi dir="ltr" className="recent-capsule-meta">
                        ••••-{item.ownerSecretHint}
                      </bdi>
                    </div>
                    <GlassButton size="sm" {...SECONDARY_SMOKED_GLASS} className="shrink-0">
                      Open
                    </GlassButton>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Telemetry Grid */}
          <section className="archival-card glass-sheet">
            <span className="archival-kicker">Telemetry counters</span>
            <div className="telemetry-grid">
              <div className="telemetry-cell">
                <span>01 · Photos</span>
                <strong className="mono-num">
                  {formatNumber(dataset.stageContent.photos.length)}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>02 · Notes</span>
                <strong className="mono-num">
                  {formatNumber(dataset.stageContent.notes.length)}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>03 · Wishes</span>
                <strong className="mono-num">
                  {formatNumber(dataset.stageContent.wishes.length)}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>Contributors</span>
                <strong className="mono-num">{formatNumber(dataset.contributorCount)}</strong>
              </div>
            </div>
          </section>

          {/* Chamber Overlay Launcher */}
          <section className="archival-card glass-sheet">
            <span className="archival-kicker">Chamber dive-in viewer</span>
            <div className="credential-actions">
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setOpenChamberOverlay(1)}
              >
                Open Photo Viewer ({formatNumber(dataset.stageContent.photos.length)})
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setOpenChamberOverlay(2)}
              >
                Open Note Sheet ({formatNumber(dataset.stageContent.notes.length)})
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setOpenChamberOverlay(3)}
              >
                Open Wish Folio ({formatNumber(dataset.stageContent.wishes.length)})
              </GlassButton>
            </div>
          </section>

          {/* Unlocked Collection Viewer */}
          <section className="archival-card glass-sheet">
            <span className="archival-kicker">Unlocked collection viewer</span>
            <UnlockedCollectionViewer
              key={mode}
              collection={dataset.collection}
              memoryPresentation="editorial"
              isOwner
              onDeleteContribution={() => {}}
            />
          </section>
        </div>

        <ChamberOverlays disabled={openChamberOverlay === null} />

        {/* Fixed bottom-center neutral dev-only toggle (Break UI Phase 3 spec) */}
        <div
          role="region"
          aria-label="Demo data / Worst case toggle"
          style={{
            position: "fixed",
            bottom: "16px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 95,
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "4px",
            borderRadius: "9999px",
            background: "#e5e7eb",
            color: "#111827",
            fontFamily: "system-ui, -apple-system, sans-serif",
            fontSize: "12px",
            fontWeight: 500,
            boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
            maxWidth: "calc(100vw - 16px)",
            overflowX: "auto",
          }}
        >
          {BREAK_UI_MODES.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(item.id)}
                style={{
                  border: 0,
                  borderRadius: "9999px",
                  padding: "6px 10px",
                  background: active ? "#ffffff" : "transparent",
                  color: "#111827",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.12)" : "none",
                }}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={rtl}
            onClick={toggleRtl}
            style={{
              border: 0,
              borderLeft: "1px solid rgba(17,24,39,0.15)",
              padding: "6px 10px",
              background: rtl ? "#111827" : "transparent",
              color: rtl ? "#ffffff" : "#374151",
              borderRadius: "9999px",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            RTL
          </button>
        </div>
      </div>
    </GlassSurfaceProvider>
  );
}
