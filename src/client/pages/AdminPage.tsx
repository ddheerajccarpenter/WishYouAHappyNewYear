import React, { useCallback, useEffect, useState } from "react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import {
  Activity,
  Box,
  Camera,
  Eye,
  Flag,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Users,
} from "lucide-react";
import type { AdminOverviewResponse } from "../../shared/contracts";
import {
  ApiError,
  adminHeartbeat,
  adminLogin,
  adminLogout,
  adminReleaseSessions,
  fetchAdminCapsuleDetail,
  fetchAdminCapsules,
  fetchAdminContributions,
  fetchAdminContributors,
  fetchAdminHealth,
  fetchAdminOverview,
  fetchAdminSecurityLogs,
  fetchAdminSession,
  getAdminTabId,
  patchAdminCapsule,
  patchAdminModeration,
} from "../lib/api";
import { formatNumber, formatTimestamp } from "../lib/format";
import {
  DANGER_SMOKED_GLASS,
  PRIMARY_VERMILION_GLASS,
  SECONDARY_SMOKED_GLASS,
} from "../lib/glassProps";
import { useThreeStage } from "../three/ThreeStageProvider";
import { AccessibleModal, StatusNotice } from "../components/MotionPrimitives";

type AdminSection =
  | "overview"
  | "capsules"
  | "contributors"
  | "contributions"
  | "memories"
  | "mystery"
  | "wishes"
  | "moderation"
  | "security"
  | "health";

const NAV_ITEMS: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "capsules", label: "Capsules", icon: Box },
  { id: "contributors", label: "Contributors", icon: Users },
  { id: "contributions", label: "Contributions", icon: Layers },
  { id: "memories", label: "Memory uploads", icon: Camera },
  { id: "mystery", label: "Mystery messages", icon: Mail },
  { id: "wishes", label: "Wish entries", icon: Star },
  { id: "moderation", label: "Moderation", icon: Flag },
  { id: "security", label: "Security logs", icon: ShieldAlert },
  { id: "health", label: "System health", icon: Activity },
];

function formatAuditDetail(rawJson: string): { summary: string; full: string } {
  if (!rawJson) return { summary: "—", full: "—" };
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed as Record<string, unknown>);
      if (entries.length === 0) return { summary: "No metadata", full: rawJson };
      const summary = entries
        .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
        .join(" · ");
      return { summary, full: JSON.stringify(parsed, null, 2) };
    }
  } catch {
    // Non-JSON payload; show cleanly as raw string
  }
  return { summary: rawJson, full: rawJson };
}

export function AdminPage() {
  const { metrics } = useThreeStage();

  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [tabLimitBlocked, setTabLimitBlocked] = useState<string | null>(null);
  const [activePages, setActivePages] = useState<number>(1);
  const [email, setEmail] = useState("");
  const [passcode, setPasscode] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [section, setSection] = useState<AdminSection>("overview");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [lockFilter, setLockFilter] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");

  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [capsulesData, setCapsulesData] = useState<Awaited<ReturnType<typeof fetchAdminCapsules>> | null>(null);
  const [contributorsData, setContributorsData] = useState<Awaited<ReturnType<typeof fetchAdminContributors>> | null>(null);
  const [contributionsData, setContributionsData] = useState<Awaited<ReturnType<typeof fetchAdminContributions>> | null>(null);
  const [securityData, setSecurityData] = useState<Awaited<ReturnType<typeof fetchAdminSecurityLogs>> | null>(null);
  const [healthData, setHealthData] = useState<Awaited<ReturnType<typeof fetchAdminHealth>> | null>(null);

  const [selectedCapsule, setSelectedCapsule] = useState<Awaited<
    ReturnType<typeof fetchAdminCapsuleDetail>
  > | null>(null);
  const [expandedPreviewIds, setExpandedPreviewIds] = useState<Record<string, boolean>>({});
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>({});

  const checkSession = useCallback(async () => {
    setChecking(true);
    setTabLimitBlocked(null);
    try {
      const res = await fetchAdminSession();
      setAuthenticated(res.authenticated);
      if (typeof res.activePages === "number") setActivePages(res.activePages);
    } catch (err) {
      setAuthenticated(false);
      if (err instanceof ApiError && err.code === "ADMIN_PAGE_LIMIT") {
        setTabLimitBlocked(err.message);
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Operations Console · New Year 2027";
    checkSession();
  }, [checkSession]);

  // Keep server-side concurrent tab slot alive (max 2 open pages) and release cleanly on close
  useEffect(() => {
    if (!authenticated) return;

    const tabId = getAdminTabId();
    const timer = window.setInterval(() => {
      adminHeartbeat()
        .then((res) => setActivePages(res.activePages))
        .catch((err) => {
          if (err instanceof ApiError && err.code === "ADMIN_PAGE_LIMIT") {
            setAuthenticated(false);
            setTabLimitBlocked(err.message);
          } else if (err instanceof ApiError && err.status === 401) {
            setAuthenticated(false);
          }
        });
    }, 15_000);

    const onPageHide = () => {
      if (navigator.sendBeacon) {
        const blob = new Blob([JSON.stringify({ tabId })], { type: "application/json" });
        navigator.sendBeacon("/api/admin/tab-close", blob);
      }
    };
    window.addEventListener("pagehide", onPageHide);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("ny27_admin_tabs");
      const openTabs = new Set<string>([tabId]);
      channel.postMessage({ type: "ping", tabId });
      channel.onmessage = (ev) => {
        const msg = ev.data as { type?: string; tabId?: string };
        if (msg?.type === "ping" && msg.tabId && msg.tabId !== tabId) {
          openTabs.add(msg.tabId);
          channel?.postMessage({ type: "pong", tabId });
        } else if (msg?.type === "pong" && msg.tabId) {
          openTabs.add(msg.tabId);
        } else if (msg?.type === "close" && msg.tabId) {
          openTabs.delete(msg.tabId);
        }
      };
    }

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onPageHide);
      if (channel) {
        channel.postMessage({ type: "close", tabId });
        channel.close();
      }
    };
  }, [authenticated]);

  const loadSectionData = useCallback(async () => {
    if (!authenticated) return;
    setLoadingData(true);
    setError(null);
    try {
      if (section === "overview") {
        setOverview(await fetchAdminOverview());
      } else if (section === "capsules") {
        setCapsulesData(
          await fetchAdminCapsules({
            page,
            pageSize: 12,
            search,
            status: statusFilter,
            lock: lockFilter,
          }),
        );
      } else if (section === "contributors") {
        setContributorsData(await fetchAdminContributors({ page, pageSize: 15, search }));
      } else if (
        section === "contributions" ||
        section === "memories" ||
        section === "mystery" ||
        section === "wishes" ||
        section === "moderation"
      ) {
        const kind =
          section === "memories"
            ? "memory"
            : section === "mystery"
              ? "mystery"
              : section === "wishes"
                ? "wish"
                : "all";
        setContributionsData(
          await fetchAdminContributions({
            page,
            pageSize: 15,
            search,
            kind,
            status: statusFilter,
          }),
        );
      } else if (section === "security") {
        setSecurityData(
          await fetchAdminSecurityLogs({
            page,
            pageSize: 20,
            search,
            eventType: eventFilter,
          }),
        );
      } else if (section === "health") {
        setHealthData(await fetchAdminHealth());
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "ADMIN_PAGE_LIMIT") {
        setAuthenticated(false);
        setTabLimitBlocked(err.message);
      } else {
        setError(err instanceof Error ? err.message : "Failed to load admin records.");
      }
    } finally {
      setLoadingData(false);
    }
  }, [authenticated, section, page, search, statusFilter, lockFilter, eventFilter]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setTabLimitBlocked(null);
    setLoggingIn(true);
    try {
      const res = await adminLogin(email.trim(), passcode);
      setActivePages(res.activePages);
      setAuthenticated(true);
      setPasscode("");
    } catch (err) {
      if (err instanceof ApiError && err.code === "ADMIN_PAGE_LIMIT") {
        setTabLimitBlocked(err.message);
      } else {
        setLoginError(err instanceof Error ? err.message : "Invalid admin credentials.");
      }
    } finally {
      setLoggingIn(false);
    }
  };

  const handleReleaseOtherSessions = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await adminReleaseSessions(email.trim(), passcode);
      setActivePages(res.activePages);
      setTabLimitBlocked(null);
      setAuthenticated(true);
      setPasscode("");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Could not verify credentials.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleInspectCapsule = async (id: string) => {
    try {
      setSelectedCapsule(await fetchAdminCapsuleDetail(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load capsule details.");
    }
  };

  const handleModerate = async (
    type: "memory" | "mystery" | "wish",
    id: string,
    nextStatus: "visible" | "flagged" | "removed",
  ) => {
    await patchAdminModeration(type, id, nextStatus);
    loadSectionData();
  };

  if (checking) {
    return (
      <section className="page-container narrow-container">
        <div className="skeleton-card" aria-busy="true">
          <div className="skeleton-line short" />
          <div className="skeleton-line title" />
        </div>
      </section>
    );
  }

  if (tabLimitBlocked && !authenticated) {
    return (
      <GlassSurfaceProvider surface="hybrid">
        <section className="page-container narrow-container">
          <div className="auth-vault-card glass-sheet">
            <StatusNotice
              tone="warning"
              title="Maximum Concurrent Admin Pages Reached (2 / 2)"
              message={tabLimitBlocked}
              onRetry={checkSession}
            />
            <p className="muted-copy">
              Close one of the two active admin tabs, or re-enter your admin ID and password below to
              release stale slots and claim this page.
            </p>
            <form onSubmit={handleReleaseOtherSessions} className="field-stack">
              <label className="field-label">
                <span>Admin ID (Email)</span>
                <input
                  type="email"
                  className="glass-input"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Admin email"
                  autoComplete="username"
                  required
                />
              </label>
              <label className="field-label">
                <span>Admin Password</span>
                <input
                  type="password"
                  className="glass-input"
                  maxLength={128}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  required
                />
              </label>
              {loginError && <p className="form-error" role="alert">{loginError}</p>}
              <GlassButton
                type="submit"
                size="md"
                {...PRIMARY_VERMILION_GLASS}
                disabled={loggingIn}
                icon={<Lock size={15} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                iconPosition="start"
              >
                {loggingIn ? "Releasing…" : "Release tabs & sign in"}
              </GlassButton>
            </form>
          </div>
        </section>
      </GlassSurfaceProvider>
    );
  }

  if (!authenticated) {
    return (
      <GlassSurfaceProvider surface="hybrid">
        <section className="page-container narrow-container">
          <div className="auth-vault-card glass-sheet">
            <div className="experience-icon" aria-hidden="true">
              <ShieldCheck size={20} strokeWidth={1.5} absoluteStrokeWidth />
            </div>
            <p className="eyebrow-tag">Operations console</p>
            <h1 className="section-title">Admin Authentication</h1>
            <p className="muted-copy">
              Sign in with your administrator ID and password. Maximum 2 concurrent admin pages can be
              open simultaneously.
            </p>
            <form onSubmit={handleLogin} className="field-stack">
              <label className="field-label">
                <span>Admin ID (Email)</span>
                <input
                  type="email"
                  className="glass-input"
                  maxLength={254}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="admin@domain"
                  autoComplete="username"
                  required
                />
              </label>
              <label className="field-label">
                <span>Admin password</span>
                <input
                  type="password"
                  className="glass-input"
                  maxLength={128}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="Enter admin password"
                  autoComplete="current-password"
                  required
                />
              </label>
              {loginError && <p className="form-error" role="alert">{loginError}</p>}
              <GlassButton
                type="submit"
                size="md"
                {...PRIMARY_VERMILION_GLASS}
                disabled={loggingIn}
                icon={<Lock size={15} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                iconPosition="start"
              >
                {loggingIn ? "Verifying…" : "Enter admin dashboard"}
              </GlassButton>
            </form>
          </div>
        </section>
      </GlassSurfaceProvider>
    );
  }

  const totalItems =
    section === "capsules"
      ? capsulesData?.total ?? 0
      : section === "contributors"
        ? contributorsData?.total ?? 0
        : section === "security"
          ? securityData?.total ?? 0
          : contributionsData?.total ?? 0;
  const pageSize = section === "capsules" ? 12 : section === "security" ? 20 : 15;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  return (
    <GlassSurfaceProvider surface="hybrid">
      <section className="page-container admin-layout">
        <aside className="admin-sidebar" aria-label="Admin sections">
          <div className="admin-sidebar-head">
            <span className="eyebrow-tag">
              Admin · <bdi dir="ltr" className="mono-num">{activePages}/2</bdi> pages
            </span>
            <GlassButton
              size="sm"
              {...SECONDARY_SMOKED_GLASS}
              icon={<LogOut size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
              iconPosition="start"
              onClick={async () => {
                await adminLogout();
                setAuthenticated(false);
              }}
            >
              Sign out
            </GlassButton>
          </div>
        <nav className="admin-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`admin-nav-item ${section === item.id ? "is-active" : ""}`}
                onClick={() => {
                  setSection(item.id);
                  setPage(1);
                  setStatusFilter(item.id === "moderation" ? "flagged" : "all");
                }}
              >
                <Icon size={15} strokeWidth={1.75} absoluteStrokeWidth aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="admin-main min-w-0">
        <div className="admin-toolbar">
          <h1 className="section-title">
            {NAV_ITEMS.find((i) => i.id === section)?.label ?? "Admin"}
          </h1>
          <div className="admin-toolbar-controls">
            {section !== "overview" && section !== "health" && (
              <label className="search-input-wrap">
                <Search size={14} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search records"
                  maxLength={120}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search ID, name, note…"
                />
              </label>
            )}
            <GlassButton
              size="sm"
              {...SECONDARY_SMOKED_GLASS}
              icon={<RefreshCw size={14} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
              iconPosition="start"
              onClick={loadSectionData}
            >
              Refresh
            </GlassButton>
          </div>
        </div>

        {error && <StatusNotice tone="error" title="Query Failed" message={error} onRetry={loadSectionData} />}

        {section === "overview" && overview && (
          <div className="admin-overview-grid">
            <div className="telemetry-grid">
              <div className="telemetry-cell">
                <span>Capsules created</span>
                <strong className="mono-num">{formatNumber(overview.totals.capsules)}</strong>
              </div>
              <div className="telemetry-cell">
                <span>Unlocked capsules</span>
                <strong className="mono-num">{formatNumber(overview.totals.unlockedCapsules)}</strong>
              </div>
              <div className="telemetry-cell">
                <span>Contributors</span>
                <strong className="mono-num">{formatNumber(overview.totals.contributors)}</strong>
              </div>
              <div className="telemetry-cell">
                <span>Memory photos (R2)</span>
                <strong className="mono-num">{formatNumber(overview.totals.memoryPhotos)}</strong>
              </div>
              <div className="telemetry-cell">
                <span>Mystery boxes</span>
                <strong className="mono-num">{formatNumber(overview.totals.mysteryBoxes)}</strong>
              </div>
              <div className="telemetry-cell">
                <span>Wish jar entries</span>
                <strong className="mono-num">{formatNumber(overview.totals.wishes)}</strong>
              </div>
              <div className="telemetry-cell">
                <span>Revoked invites</span>
                <strong className="mono-num">{formatNumber(overview.totals.revokedInvitations)}</strong>
              </div>
              <div className="telemetry-cell">
                <span>Security events (24h)</span>
                <strong className="mono-num">{formatNumber(overview.totals.securityEvents24h)}</strong>
              </div>
            </div>
          </div>
        )}

        {section === "capsules" && (
          <div className="field-stack">
            <div className="filter-bar">
              <select
                aria-label="Filter by share status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All statuses</option>
                <option value="active">Active invite</option>
                <option value="revoked">Revoked invite</option>
                <option value="hidden">Moderated hidden</option>
              </select>
              <select
                aria-label="Filter by lock state"
                value={lockFilter}
                onChange={(e) => {
                  setLockFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All lock states</option>
                <option value="locked">Sealed (Locked)</option>
                <option value="unlocked">Unlocked</option>
              </select>
            </div>

            <div className="table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Recipient</th>
                    <th>Creator</th>
                    <th>Status</th>
                    <th>Contributions</th>
                    <th>Release</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {capsulesData?.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="table-empty">
                        No capsules found.
                      </td>
                    </tr>
                  )}
                  {capsulesData?.items.map((cap) => (
                    <tr key={cap.id}>
                      <td>
                        <strong dir="auto">{cap.recipientName}</strong>
                        <div className="table-sub mono-num">{cap.id.slice(0, 8)}</div>
                      </td>
                      <td dir="auto">{cap.creatorName}</td>
                      <td className="admin-cell-nowrap">
                        <span className="badge-subtle">
                          {cap.shareStatus}
                          {cap.isModeratedHidden ? " · hidden" : ""}
                        </span>
                      </td>
                      <td className="mono-num admin-cell-nowrap">
                        {formatNumber(cap.counts.memories)}M / {formatNumber(cap.counts.mysteryBoxes)}B /{" "}
                        {formatNumber(cap.counts.wishes)}W
                      </td>
                      <td className="admin-cell-nowrap">
                        {cap.isUnlocked ? "Unlocked" : "Sealed"}
                      </td>
                      <td className="admin-cell-nowrap">
                        <GlassButton
                          size="sm"
                          {...SECONDARY_SMOKED_GLASS}
                          icon={<Eye size={13} strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />}
                          iconPosition="start"
                          onClick={() => handleInspectCapsule(cap.id)}
                        >
                          Inspect
                        </GlassButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === "contributors" && (
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Contributor</th>
                  <th>Capsule Recipient</th>
                  <th>Anonymous</th>
                  <th>IP Hash</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {contributorsData?.items.length === 0 && (
                  <tr>
                    <td colSpan={5} className="table-empty">No contributors recorded yet.</td>
                  </tr>
                )}
                {contributorsData?.items.map((c) => (
                  <tr key={c.id}>
                    <td dir="auto">{c.displayName}</td>
                    <td dir="auto">{c.recipientName}</td>
                    <td className="admin-cell-nowrap">{c.isAnonymous ? "Yes" : "No"}</td>
                    <td className="mono-num admin-cell-nowrap">{c.ipHash ?? "—"}</td>
                    <td className="mono-num admin-cell-nowrap">{formatTimestamp(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(section === "contributions" ||
          section === "memories" ||
          section === "mystery" ||
          section === "wishes" ||
          section === "moderation") && (
          <div className="field-stack">
            <div className="filter-bar">
              <select
                aria-label="Filter moderation status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All statuses</option>
                <option value="visible">Visible</option>
                <option value="flagged">Flagged</option>
                <option value="removed">Removed</option>
              </select>
            </div>

            <div className="table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Type / ID</th>
                    <th>Capsule</th>
                    <th>Preview / Author</th>
                    <th>Status</th>
                    <th>Moderation</th>
                  </tr>
                </thead>
                <tbody>
                  {contributionsData?.items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="table-empty">No matching entries found.</td>
                    </tr>
                  )}
                  {contributionsData?.items.map((item) => {
                    const id = String(item.id);
                    const kind =
                      (item.kind as "memory" | "mystery" | "wish" | undefined) ??
                      (section === "memories"
                        ? "memory"
                        : section === "mystery"
                          ? "mystery"
                          : "wish");
                    const status = String(item.status ?? "visible");
                    const previewText = String(
                      item.preview ?? item.message ?? item.wish_text ?? item.display_name ?? "Entry",
                    );

                    const previewKey = `${kind}-${id}`;
                    const isPreviewExpanded = Boolean(expandedPreviewIds[previewKey]);
                    const isLongPreview = previewText.length > 90;

                    return (
                      <tr key={previewKey}>
                        <td className="admin-cell-nowrap">
                          <strong>{kind}</strong>
                          <div className="table-sub mono-num">{id.slice(0, 8)}</div>
                        </td>
                        <td className="mono-num admin-cell-nowrap">
                          {String(item.capsule_id ?? "").slice(0, 8)}
                        </td>
                        <td>
                          <span dir="auto" title={isLongPreview ? previewText : undefined}>
                            {isLongPreview && !isPreviewExpanded
                              ? `${previewText.slice(0, 90)}…`
                              : previewText}
                          </span>
                          {isLongPreview && (
                            <div>
                              <button
                                type="button"
                                className="btn-link-subtle"
                                aria-expanded={isPreviewExpanded}
                                onClick={() =>
                                  setExpandedPreviewIds((prev) => ({
                                    ...prev,
                                    [previewKey]: !prev[previewKey],
                                  }))
                                }
                              >
                                {isPreviewExpanded ? "Show less" : "Show full"}
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="admin-cell-nowrap">
                          <span className="badge-subtle">{status}</span>
                        </td>
                        <td className="admin-cell-nowrap">
                          <div className="credential-actions">
                            <GlassButton
                              size="sm"
                              {...SECONDARY_SMOKED_GLASS}
                              onClick={() => handleModerate(kind, id, "visible")}
                            >
                              Visible
                            </GlassButton>
                            <GlassButton
                              size="sm"
                              {...SECONDARY_SMOKED_GLASS}
                              onClick={() => handleModerate(kind, id, "flagged")}
                            >
                              Flag
                            </GlassButton>
                            <GlassButton
                              size="sm"
                              {...DANGER_SMOKED_GLASS}
                              onClick={() => handleModerate(kind, id, "removed")}
                            >
                              Remove
                            </GlassButton>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === "security" && (
          <div className="field-stack">
            <div className="filter-bar">
              <select
                aria-label="Filter security event type"
                value={eventFilter}
                onChange={(e) => {
                  setEventFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All events</option>
                <option value="capsule.created">capsule.created</option>
                <option value="owner.auth_success">owner.auth_success</option>
                <option value="owner.auth_failed">owner.auth_failed</option>
                <option value="share.rotated">share.rotated</option>
                <option value="share.revoked">share.revoked</option>
                <option value="upload.rejected">upload.rejected</option>
                <option value="admin.login_success">admin.login_success</option>
                <option value="admin.login_failed">admin.login_failed</option>
                <option value="admin.session_limit_reached">admin.session_limit_reached</option>
                <option value="moderation.updated">moderation.updated</option>
              </select>
            </div>

            <div className="table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Actor</th>
                    <th>Capsule</th>
                    <th>IP Hash</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {securityData?.items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="table-empty">No security log entries yet.</td>
                    </tr>
                  )}
                  {securityData?.items.map((log) => {
                    const formatted = formatAuditDetail(log.detail_json);
                    const isExpanded = Boolean(expandedLogIds[log.id]);
                    const isLongDetail = formatted.summary.length > 84;
                    return (
                      <tr key={log.id}>
                        <td>
                          <strong>{log.event_type}</strong>
                          <div
                            className="table-sub mono-num"
                            title={isLongDetail ? formatted.summary : undefined}
                          >
                            {isExpanded
                              ? formatted.full
                              : isLongDetail
                                ? `${formatted.summary.slice(0, 84)}…`
                                : formatted.summary}
                          </div>
                          {formatted.summary !== "—" && (isLongDetail || formatted.full !== formatted.summary) && (
                            <button
                              type="button"
                              className="btn-link-subtle"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedLogIds((prev) => ({
                                  ...prev,
                                  [log.id]: !prev[log.id],
                                }))
                              }
                            >
                              {isExpanded ? "Hide JSON" : "Inspect JSON"}
                            </button>
                          )}
                        </td>
                        <td className="admin-cell-nowrap">{log.actor_type}</td>
                        <td className="mono-num admin-cell-nowrap">
                          {log.capsule_id ? log.capsule_id.slice(0, 8) : "—"}
                        </td>
                        <td className="mono-num admin-cell-nowrap">{log.ip_hash ?? "—"}</td>
                        <td className="mono-num admin-cell-nowrap">
                          {formatTimestamp(log.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === "health" && healthData && (
          <div className="telemetry-grid">
            <div className="telemetry-cell">
              <span>D1 SQLite</span>
              <strong>
                {healthData.dbOk ? `Healthy (${formatNumber(healthData.dbLatencyMs)} ms)` : "Unreachable"}
              </strong>
            </div>
            <div className="telemetry-cell">
              <span>R2 Media Bucket</span>
              <strong>{healthData.r2Ok ? "Connected" : "Unreachable"}</strong>
            </div>
            <div className="telemetry-cell">
              <span>3D Studio Renderer</span>
              <strong className="mono-num">
                {metrics.webglSupported
                  ? `${formatNumber(metrics.fps)} FPS (${metrics.avgFrameMs} ms)`
                  : "Static Fallback"}
              </strong>
            </div>
            <div className="telemetry-cell">
              <span>Quality Tier</span>
              <strong>{metrics.qualityTier}</strong>
            </div>
          </div>
        )}

        {section !== "overview" && section !== "health" && totalPages > 1 && (
          <div className="pagination-bar">
            <GlassButton
              size="sm"
              {...SECONDARY_SMOKED_GLASS}
              disabled={page <= 1 || loadingData}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </GlassButton>
            <bdi dir="ltr" className="mono-num">
              Page {formatNumber(page)} of {formatNumber(totalPages)}
            </bdi>
            <GlassButton
              size="sm"
              {...SECONDARY_SMOKED_GLASS}
              disabled={page >= totalPages || loadingData}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </GlassButton>
          </div>
        )}
      </div>

      <AccessibleModal
        isOpen={Boolean(selectedCapsule)}
        title="Capsule Record Details"
        onClose={() => setSelectedCapsule(null)}
      >
        {selectedCapsule && (
          <div className="field-stack">
            <div className="review-summary-box">
              <div className="review-row">
                <span>UUID</span>
                <strong className="mono-num">{selectedCapsule.id}</strong>
              </div>
              <div className="review-row">
                <span>Recipient</span>
                <strong dir="auto">{selectedCapsule.recipientName}</strong>
              </div>
              <div className="review-row">
                <span>Creator</span>
                <strong dir="auto">{selectedCapsule.creatorName}</strong>
              </div>
              <div className="review-row">
                <span>Share status</span>
                <strong>{selectedCapsule.shareStatus}</strong>
              </div>
              <div className="review-row">
                <span>Unlock time</span>
                <strong className="mono-num">{selectedCapsule.unlockAt}</strong>
              </div>
            </div>
            <div className="credential-actions">
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={async () => {
                  await patchAdminCapsule(selectedCapsule.id, {
                    shareStatus: selectedCapsule.shareStatus === "active" ? "revoked" : "active",
                  });
                  await handleInspectCapsule(selectedCapsule.id);
                  loadSectionData();
                }}
              >
                {selectedCapsule.shareStatus === "active" ? "Revoke Invite" : "Activate Invite"}
              </GlassButton>
              <GlassButton
                size="sm"
                {...SECONDARY_SMOKED_GLASS}
                onClick={async () => {
                  await patchAdminCapsule(selectedCapsule.id, {
                    isModeratedHidden: !selectedCapsule.isModeratedHidden,
                  });
                  await handleInspectCapsule(selectedCapsule.id);
                  loadSectionData();
                }}
              >
                {selectedCapsule.isModeratedHidden ? "Unhide Capsule" : "Hide Capsule"}
              </GlassButton>
            </div>
          </div>
        )}
      </AccessibleModal>
      </section>
    </GlassSurfaceProvider>
  );
}
