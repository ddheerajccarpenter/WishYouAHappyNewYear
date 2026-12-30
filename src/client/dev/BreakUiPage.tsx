import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import {
  CUSTOMIZATION_LABELS,
  DEFAULT_CUSTOMIZATION,
  MEMORY_PRESENTATION_OPTIONS,
  type CapsuleCustomization,
} from "../../shared/customization";
import { CapsuleAccessDialog } from "../components/CapsuleAccessDialog";
import { CapsuleCustomizer } from "../components/CapsuleCustomizer";
import { ChamberOverlays } from "../components/ChamberOverlays";
import {
  MemoryContributionModal,
  MysteryBoxModal,
  UnlockedCollectionViewer,
  WishJarModal,
} from "../components/ContributionFlows";
import { CountdownDisplay } from "../components/CountdownDisplay";
import { CreateCapsuleDrawer } from "../components/CreateCapsuleDrawer";
import { InviteQrCard } from "../components/InviteQrCard";
import { ManageCapsuleDrawer } from "../components/ManageCapsuleDrawer";
import { StatusNotice } from "../components/MotionPrimitives";
import { ObservatoryHud } from "../components/ObservatoryHud";
import { AdminPage } from "../pages/AdminPage";
import { formatCount, formatNumber } from "../lib/format";
import { PRIMARY_VERMILION_GLASS, SECONDARY_SMOKED_GLASS } from "../lib/glassProps";
import { useThreeStage } from "../three/ThreeStageProvider";
import {
  BREAK_UI_MODES,
  getBreakUiDataset,
  parseBreakUiMode,
  type BreakUiDataset,
  type BreakUiDatasetMode,
} from "./breakUiFixtures";

type BreakUiView = "harness" | "hud" | "admin";

function parseView(raw: string | null): BreakUiView {
  if (raw === "hud" || raw === "admin") return raw;
  return "harness";
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function paginate<T>(items: T[], page: number, pageSize: number): { total: number; items: T[] } {
  const safePage = Math.max(1, page);
  const safeSize = Math.max(1, pageSize);
  const offset = (safePage - 1) * safeSize;
  return {
    total: items.length,
    items: items.slice(offset, offset + safeSize),
  };
}

export function BreakUiPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode = parseBreakUiMode(searchParams.get("data"));
  const view = parseView(searchParams.get("view"));
  const rtl = searchParams.get("rtl") === "1";
  const syncClock = searchParams.get("syncClock") === "1";

  const [openChamberOverlay, setOpenChamberOverlay] = useState<1 | 2 | 3 | null>(null);
  const sawOpenedStageRef = useRef(false);
  const [accessDialogOpen, setAccessDialogOpen] = useState(false);
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [manageDrawerOpen, setManageDrawerOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<"memory" | "mystery" | "wish" | null>(null);
  const [memoryPresentation, setMemoryPresentation] =
    useState<CapsuleCustomization["memoryPresentation"]>("editorial");
  const [customizerDraft, setCustomizerDraft] =
    useState<CapsuleCustomization>(DEFAULT_CUSTOMIZATION);
  const [hudStageDemo, setHudStageDemo] = useState<"overview" | "inside">("overview");
  const [adminReloadKey, setAdminReloadKey] = useState(0);

  const {
    stage,
    setCapsuleCustomization,
    setStageContent,
    enterChamber,
    openActiveChamber,
    exitToOverview,
  } = useThreeStage();

  const dataset = useMemo(() => getBreakUiDataset(mode), [mode]);
  const datasetRef = useRef<BreakUiDataset>(dataset);
  datasetRef.current = dataset;

  // Apply RTL on root documentElement so Portals (GlassDialog) & ChamberOverlays keyboard nav reflect RTL
  useEffect(() => {
    const prevDir = document.documentElement.dir;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
    return () => {
      document.documentElement.dir = prevDir || "ltr";
    };
  }, [rtl]);

  // Seed localStorage recent capsules for CapsuleAccessDialog without permanently overwriting user storage
  useEffect(() => {
    const storageKey = "ny27_recent_capsules";
    const previousRaw = window.localStorage.getItem(storageKey);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(dataset.recentCapsules));
    } catch {
      // Ignore private browsing errors
    }
    return () => {
      try {
        if (previousRaw === null) window.localStorage.removeItem(storageKey);
        else window.localStorage.setItem(storageKey, previousRaw);
      } catch {
        // Ignore
      }
    };
  }, [dataset.recentCapsules]);

  // Dev-only API stub so ManageCapsuleDrawer, CreateCapsuleDrawer, Contribution modals, and AdminPage run with active fixture
  useEffect(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const url = new URL(urlStr, window.location.origin);
      const path = url.pathname;
      const method = (init?.method || "GET").toUpperCase();
      const ds = datasetRef.current;

      if (path === "/api/owner/capsule" && method === "GET") {
        return jsonResponse(ds.ownerCapsule);
      }
      if (path === "/api/owner/recover" && method === "POST") {
        return jsonResponse(ds.ownerCapsule);
      }
      if (path === "/api/owner/capsule" && method === "PATCH") {
        return jsonResponse(ds.ownerCapsule);
      }
      if (path === "/api/owner/capsule/rotate-link" || path === "/api/owner/capsule/restore-link") {
        return jsonResponse({ shareToken: ds.ownerCapsule.shareToken, shareStatus: "active" });
      }
      if (path === "/api/owner/capsule/revoke-link") {
        return jsonResponse({ shareToken: ds.ownerCapsule.shareToken, shareStatus: "revoked" });
      }
      if (path === "/api/owner/logout") {
        return jsonResponse({ ok: true });
      }
      if (path.startsWith("/api/owner/mystery-boxes/") || path.startsWith("/api/owner/contributions/")) {
        return jsonResponse({ ok: true, openedAt: new Date().toISOString() });
      }
      if (path === "/api/capsules" && method === "POST") {
        return jsonResponse(
          {
            capsule: ds.ownerCapsule.capsule,
            shareToken: ds.ownerCapsule.shareToken,
            ownerRecoveryCode: "NY27-9F8E-7D6C-5B4A",
            ownerSecretHint: ds.ownerCapsule.ownerSecretHint,
          },
          201,
        );
      }
      if (path.startsWith("/api/invitations/") && method === "POST") {
        return jsonResponse({ id: "dev-created", counts: ds.ownerCapsule.capsule.counts }, 201);
      }

      if (path === "/api/admin/session") {
        return jsonResponse({ authenticated: true, activePages: 1, maxPages: 2 });
      }
      if (path === "/api/admin/heartbeat" || path === "/api/admin/tab-close" || path === "/api/admin/logout") {
        return jsonResponse({ ok: true, activePages: 1, maxPages: 2 });
      }
      if (path === "/api/admin/overview") {
        return jsonResponse(ds.admin.overview);
      }
      if (path === "/api/admin/health") {
        return jsonResponse({
          dbOk: ds.admin.overview.health.dbOk,
          dbLatencyMs: ds.admin.overview.health.dbLatencyMs,
          r2Ok: ds.admin.overview.health.r2Ok,
          appEnv: "break-ui-dev",
          releaseAt: ds.unlockAt,
          serverTimeMs: ds.admin.overview.health.serverTimeMs,
        });
      }
      if (path === "/api/admin/capsules") {
        const page = Number.parseInt(url.searchParams.get("page") || "1", 10);
        const pageSize = Number.parseInt(url.searchParams.get("pageSize") || "12", 10);
        const search = (url.searchParams.get("search") || "").toLowerCase();
        const status = url.searchParams.get("status") || "all";
        const lock = url.searchParams.get("lock") || "all";
        const filtered = ds.admin.capsules.filter((c) => {
          if (status === "active" && c.shareStatus !== "active") return false;
          if (status === "revoked" && c.shareStatus !== "revoked") return false;
          if (status === "hidden" && !c.isModeratedHidden) return false;
          if (lock === "locked" && c.isUnlocked) return false;
          if (lock === "unlocked" && !c.isUnlocked) return false;
          if (
            search &&
            !c.recipientName.toLowerCase().includes(search) &&
            !c.creatorName.toLowerCase().includes(search) &&
            !c.id.toLowerCase().includes(search)
          ) {
            return false;
          }
          return true;
        });
        const paged = paginate(filtered, page, pageSize);
        return jsonResponse({ page, pageSize, ...paged });
      }
      if (path.startsWith("/api/admin/capsules/") && method === "GET") {
        const id = decodeURIComponent(path.replace("/api/admin/capsules/", ""));
        const found = ds.admin.capsules.find((c) => c.id === id) || ds.admin.capsules[0];
        return jsonResponse(found);
      }
      if (path.startsWith("/api/admin/capsules/") && method === "PATCH") {
        return jsonResponse({ ok: true });
      }
      if (path === "/api/admin/contributors") {
        const page = Number.parseInt(url.searchParams.get("page") || "1", 10);
        const pageSize = Number.parseInt(url.searchParams.get("pageSize") || "15", 10);
        const search = (url.searchParams.get("search") || "").toLowerCase();
        const filtered = ds.admin.contributors.filter(
          (c) =>
            !search ||
            c.displayName.toLowerCase().includes(search) ||
            c.recipientName.toLowerCase().includes(search),
        );
        return jsonResponse({ page, pageSize, ...paginate(filtered, page, pageSize) });
      }
      if (path === "/api/admin/contributions") {
        const page = Number.parseInt(url.searchParams.get("page") || "1", 10);
        const pageSize = Number.parseInt(url.searchParams.get("pageSize") || "15", 10);
        const kind = url.searchParams.get("kind") || "all";
        const status = url.searchParams.get("status") || "all";
        const search = (url.searchParams.get("search") || "").toLowerCase();
        const filtered = ds.admin.contributions.filter((item) => {
          if (kind !== "all" && item.kind !== kind) return false;
          if (status !== "all" && item.status !== status) return false;
          if (
            search &&
            !item.preview.toLowerCase().includes(search) &&
            !item.display_name.toLowerCase().includes(search)
          ) {
            return false;
          }
          return true;
        });
        return jsonResponse({ page, pageSize, ...paginate(filtered, page, pageSize) });
      }
      if (path.startsWith("/api/admin/contributions/") && method === "PATCH") {
        return jsonResponse({ ok: true });
      }
      if (path === "/api/admin/security-logs") {
        const page = Number.parseInt(url.searchParams.get("page") || "1", 10);
        const pageSize = Number.parseInt(url.searchParams.get("pageSize") || "20", 10);
        const eventType = url.searchParams.get("eventType") || "all";
        const search = (url.searchParams.get("search") || "").toLowerCase();
        const filtered = ds.admin.securityLogs.filter((log) => {
          if (eventType !== "all" && eventType !== "" && log.event_type !== eventType) return false;
          if (
            search &&
            !log.event_type.toLowerCase().includes(search) &&
            !log.detail_json.toLowerCase().includes(search)
          ) {
            return false;
          }
          return true;
        });
        return jsonResponse({ page, pageSize, ...paginate(filtered, page, pageSize) });
      }

      return originalFetch(input, init);
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  useEffect(() => {
    setAdminReloadKey((k) => k + 1);
  }, [mode]);

  useEffect(() => {
    document.title = `Break UI (${mode}) · 2027 Capsule`;
    setCapsuleCustomization(
      {
        ...DEFAULT_CUSTOMIZATION,
        memoryPresentation,
      },
      true,
      false,
    );
    setStageContent(dataset.stageContent);
  }, [mode, dataset, memoryPresentation, setCapsuleCustomization, setStageContent]);

  useEffect(() => {
    if (view !== "harness") return;
    if (openChamberOverlay === null) {
      sawOpenedStageRef.current = false;
      exitToOverview();
      return;
    }
    sawOpenedStageRef.current = false;
    enterChamber(openChamberOverlay);
    const openTimer = window.setTimeout(() => openActiveChamber(), 40);
    return () => window.clearTimeout(openTimer);
  }, [view, openChamberOverlay, enterChamber, openActiveChamber, exitToOverview]);

  useEffect(() => {
    if (openChamberOverlay === null) return;
    if (stage === "opened") {
      sawOpenedStageRef.current = true;
    } else if (sawOpenedStageRef.current) {
      sawOpenedStageRef.current = false;
      setOpenChamberOverlay(null);
    }
  }, [stage, openChamberOverlay]);

  const setMode = (nextMode: BreakUiDatasetMode) => {
    const next = new URLSearchParams(searchParams);
    next.set("data", nextMode);
    setSearchParams(next, { replace: true });
  };

  const setView = (nextView: BreakUiView) => {
    const next = new URLSearchParams(searchParams);
    if (nextView === "harness") next.delete("view");
    else next.set("view", nextView);
    setSearchParams(next, { replace: true });
  };

  const toggleRtl = () => {
    const next = new URLSearchParams(searchParams);
    if (rtl) next.delete("rtl");
    else next.set("rtl", "1");
    setSearchParams(next, { replace: true });
  };

  const toggleBar = (
    <div
      role="region"
      aria-label="Demo data / Worst case toggle"
      style={{
        position: "fixed",
        bottom: "12px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 95,
        display: "inline-flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "4px",
        padding: "4px",
        borderRadius: "18px",
        background: "#e5e7eb",
        color: "#111827",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: "12px",
        fontWeight: 500,
        boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
        width: "fit-content",
        maxWidth: "calc(100vw - 16px)",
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
      <span
        aria-hidden="true"
        style={{ width: "1px", height: "16px", background: "rgba(17,24,39,0.15)", margin: "0 2px" }}
      />
      {(
        [
          { id: "harness", label: "Harness" },
          { id: "hud", label: "HUD" },
          { id: "admin", label: "Admin" },
        ] as const
      ).map((v) => {
        const active = view === v.id;
        return (
          <button
            key={v.id}
            type="button"
            aria-pressed={active}
            onClick={() => setView(v.id)}
            style={{
              border: 0,
              borderRadius: "9999px",
              padding: "6px 9px",
              background: active ? "#111827" : "transparent",
              color: active ? "#ffffff" : "#374151",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {v.label}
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
  );

  if (view === "hud") {
    return (
      <div className="observatory-page">
        <ObservatoryHud
          anchorText={`For ${dataset.recipientName}.`}
          unlockAt={dataset.unlockAt}
          serverTimeMs={syncClock ? dataset.collection.serverTimeMs : undefined}
          primaryLabel={mode === "worst" ? "Benachrichtigungseinstellungen" : "Seal"}
          onPrimaryAction={() => setCreateDrawerOpen(true)}
          onOpenAccess={() => setAccessDialogOpen(true)}
          onWordmarkClick={() => {
            exitToOverview();
            setHudStageDemo("overview");
          }}
        />
        <div
          style={{
            position: "fixed",
            top: "84px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 26,
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
            justifyContent: "center",
          }}
        >
          <GlassSurfaceProvider surface="hybrid">
            <GlassButton
              size="sm"
              {...SECONDARY_SMOKED_GLASS}
              onClick={() => {
                if (hudStageDemo === "overview") {
                  enterChamber(1);
                  setHudStageDemo("inside");
                } else {
                  exitToOverview();
                  setHudStageDemo("overview");
                }
              }}
            >
              {hudStageDemo === "overview" ? "Preview Inside Chamber 01" : "Return Overview"}
            </GlassButton>
          </GlassSurfaceProvider>
        </div>
        <ChamberOverlays disabled={createDrawerOpen || accessDialogOpen} />
        <CapsuleAccessDialog
          isOpen={accessDialogOpen}
          onOpenChange={setAccessDialogOpen}
          onOpenInvitation={() => {}}
          onOpenOwnerKey={() => setManageDrawerOpen(true)}
        />
        <CreateCapsuleDrawer
          isOpen={createDrawerOpen}
          onClose={() => setCreateDrawerOpen(false)}
          onOpenOwnerConsole={() => setManageDrawerOpen(true)}
        />
        <ManageCapsuleDrawer
          key={`hud-manage-${mode}`}
          isOpen={manageDrawerOpen}
          onClose={() => setManageDrawerOpen(false)}
        />
        {toggleBar}
      </div>
    );
  }

  if (view === "admin") {
    return (
      <div className="pb-24">
        <AdminPage key={`admin-${mode}-${adminReloadKey}`} />
        {toggleBar}
      </div>
    );
  }

  return (
    <GlassSurfaceProvider surface="hybrid">
      <div
        className="page-container narrow-container pb-28"
        style={{ background: "rgba(5, 6, 9, 0.94)" }}
      >
        <div className="archival-stack">
          <header className="archival-card glass-sheet">
            <div className="section-heading-row">
              <span className="archival-kicker">Dev-only · Break UI Stress Harness</span>
              <Link className="hud-link" to={`/?data=${mode}`}>
                Open 3D Landing ({mode})
              </Link>
            </div>
            <h1 className="editorial-headline" dir="auto">
              For {dataset.recipientName}.
            </h1>
            <p className="stone-copy" dir="auto">
              {dataset.greetingMessage}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <CountdownDisplay
                  unlockAt={dataset.unlockAt}
                  serverTimeMs={syncClock ? dataset.collection.serverTimeMs : undefined}
                  variant="compact"
                />
                <CountdownDisplay
                  unlockAt={dataset.unlockAt}
                  serverTimeMs={syncClock ? dataset.collection.serverTimeMs : undefined}
                  variant="horological"
                />
              </div>
              <span className="stone-copy">
                {formatCount(dataset.contributorCount, "contributor", "contributors")}
              </span>
            </div>
          </header>

          {/* Real Modals, Drawers & Overlays Launcher */}
          <section className="archival-card glass-sheet">
            <span className="archival-kicker">Real dialogs, drawers &amp; overlays</span>
            <div className="credential-actions">
              <GlassButton
                size="sm"
                {...PRIMARY_VERMILION_GLASS}
                onClick={() => setOpenChamberOverlay(1)}
              >
                Photo Viewer ({formatNumber(dataset.stageContent.photos.length)})
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setOpenChamberOverlay(2)}
              >
                Note Sheet ({formatNumber(dataset.stageContent.notes.length)})
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setOpenChamberOverlay(3)}
              >
                Wish Folio ({formatNumber(dataset.stageContent.wishes.length)})
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setAccessDialogOpen(true)}
              >
                Access Dialog ({formatNumber(dataset.recentCapsules.length)} recent)
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setCreateDrawerOpen(true)}
              >
                Create Drawer
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setManageDrawerOpen(true)}
              >
                Manage Drawer
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setActiveModal("memory")}
              >
                Add Photo Modal
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setActiveModal("mystery")}
              >
                Add Note Modal
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={() => setActiveModal("wish")}
              >
                Add Wish Modal
              </GlassButton>
            </div>
          </section>

          {/* Status Notices & Skeletons */}
          <section className="archival-card glass-sheet">
            <span className="archival-kicker">Error, warning &amp; loading states</span>
            <StatusNotice
              tone="error"
              title={dataset.errorTitle}
              message={dataset.errorMessage}
              onRetry={() => {}}
            />
            <StatusNotice
              tone="warning"
              title={mode === "empty" ? "Sync idle" : dataset.errorTitle}
              message={mode === "empty" ? "No live updates active." : dataset.errorMessage}
            />
            <div className="skeleton-card" aria-busy="true">
              <div className="skeleton-line short" />
              <div className="skeleton-line title" />
            </div>
          </section>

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

          {/* Telemetry Grid + Invite QR + Customizer */}
          <section className="archival-card glass-sheet">
            <span className="archival-kicker">Telemetry counters &amp; QR card</span>
            <div className="telemetry-grid">
              <div className="telemetry-cell">
                <span>01 · Photos</span>
                <strong className="mono-num">
                  {formatNumber(dataset.ownerCapsule.capsule.counts.photos)}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>02 · Notes</span>
                <strong className="mono-num">
                  {formatNumber(dataset.ownerCapsule.capsule.counts.mysteryBoxes)}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>03 · Wishes</span>
                <strong className="mono-num">
                  {formatNumber(dataset.ownerCapsule.capsule.counts.wishes)}
                </strong>
              </div>
              <div className="telemetry-cell">
                <span>Contributors</span>
                <strong className="mono-num">{formatNumber(dataset.contributorCount)}</strong>
              </div>
            </div>
            <InviteQrCard
              invitationUrl={`https://wishyouahappynewyear.pages.dev/c/${dataset.ownerCapsule.shareToken}`}
              recipientName={dataset.recipientName}
            />
            <CapsuleCustomizer value={customizerDraft} onChange={setCustomizerDraft} />
          </section>

          {/* Unlocked Collection Viewer across all memory presentation modes */}
          <section className="archival-card glass-sheet">
            <div className="section-heading-row">
              <span className="archival-kicker">Unlocked collection viewer</span>
              <div className="glass-pill-row" role="radiogroup" aria-label="Memory presentation">
                {MEMORY_PRESENTATION_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={memoryPresentation === opt}
                    className={`glass-finish-pill ${memoryPresentation === opt ? "is-selected" : ""}`}
                    onClick={() => setMemoryPresentation(opt)}
                  >
                    <span>{CUSTOMIZATION_LABELS.memoryPresentation[opt]}</span>
                  </button>
                ))}
              </div>
            </div>
            <UnlockedCollectionViewer
              key={mode}
              collection={dataset.collection}
              memoryPresentation={memoryPresentation}
              isOwner
              onDeleteContribution={() => {}}
            />
          </section>
        </div>

        <ChamberOverlays disabled={openChamberOverlay === null} />

        <CapsuleAccessDialog
          isOpen={accessDialogOpen}
          onOpenChange={setAccessDialogOpen}
          onOpenInvitation={() => {}}
          onOpenOwnerKey={() => setManageDrawerOpen(true)}
        />

        <CreateCapsuleDrawer
          isOpen={createDrawerOpen}
          onClose={() => setCreateDrawerOpen(false)}
          onOpenOwnerConsole={() => setManageDrawerOpen(true)}
        />

        <ManageCapsuleDrawer
          key={`manage-${mode}`}
          isOpen={manageDrawerOpen}
          onClose={() => setManageDrawerOpen(false)}
        />

        <MemoryContributionModal
          isOpen={activeModal === "memory"}
          onClose={() => setActiveModal(null)}
          shareToken={dataset.ownerCapsule.shareToken}
          recipientName={dataset.recipientName}
          onSubmitted={() => {}}
        />

        <MysteryBoxModal
          isOpen={activeModal === "mystery"}
          onClose={() => setActiveModal(null)}
          shareToken={dataset.ownerCapsule.shareToken}
          recipientName={dataset.recipientName}
          onSubmitted={() => {}}
        />

        <WishJarModal
          isOpen={activeModal === "wish"}
          onClose={() => setActiveModal(null)}
          shareToken={dataset.ownerCapsule.shareToken}
          recipientName={dataset.recipientName}
          onSubmitted={() => {}}
        />

        {toggleBar}
      </div>
    </GlassSurfaceProvider>
  );
}
