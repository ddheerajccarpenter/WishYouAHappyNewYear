import React, { Suspense, useEffect } from "react";
import { ArrowRight } from "lucide-react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { PRIMARY_VERMILION_GLASS } from "./lib/glassProps";
import { ThreeStageProvider } from "./three/ThreeStageProvider";
import { AppShell } from "./components/AppShell";
import { LandingPage } from "./pages/LandingPage";
import { CreateCapsulePage } from "./pages/CreateCapsulePage";
import { InvitationPage } from "./pages/InvitationPage";
import { ManageCapsulePage } from "./pages/ManageCapsulePage";

const HiddenAdminPage = React.lazy(() =>
  import("./pages/AdminPage").then((m) => ({ default: m.AdminPage })),
);

const DevBreakUiPage = import.meta.env.DEV
  ? React.lazy(() => import("./dev/BreakUiPage").then((m) => ({ default: m.BreakUiPage })))
  : null;

function RoutePrivacySync() {
  const location = useLocation();
  useEffect(() => {
    const isPrivate =
      location.pathname.startsWith("/c/") ||
      location.pathname.startsWith("/manage") ||
      location.pathname.startsWith("/meadmindheerajdc") ||
      location.pathname.startsWith("/__break-ui");

    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (robotsMeta) {
      robotsMeta.setAttribute("content", isPrivate ? "noindex, nofollow" : "index, follow");
    }
  }, [location.pathname]);
  return null;
}

function NotFoundView() {
  return (
    <GlassSurfaceProvider surface="hybrid">
      <section className="page-container narrow-container">
        <div className="archival-card glass-sheet archival-stack p-6">
          <span className="archival-kicker">404 · Archive</span>
          <h1 className="editorial-headline">Page not found</h1>
          <p className="stone-copy">
            The route you followed does not exist inside this 2027 archive.
          </p>
          <div>
            <GlassButton
              asChild
              size="md"
              {...PRIMARY_VERMILION_GLASS}
              icon={
                <ArrowRight
                  size={15}
                  strokeWidth={2}
                  absoluteStrokeWidth
                  className="rtl:-scale-x-100"
                  aria-hidden="true"
                />
              }
              iconPosition="end"
            >
              <Link to="/">Return to Observatory</Link>
            </GlassButton>
          </div>
        </div>
      </section>
    </GlassSurfaceProvider>
  );
}

export function App() {
  return (
    <ThreeStageProvider>
      <RoutePrivacySync />
      <AppShell>
        <Suspense
          fallback={
            <section className="page-container narrow-container">
              <div className="skeleton-card" aria-busy="true">
                <div className="skeleton-line short" />
                <div className="skeleton-line title" />
              </div>
            </section>
          }
        >
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/create" element={<CreateCapsulePage />} />
            <Route path="/c/:shareToken" element={<InvitationPage />} />
            <Route path="/manage" element={<ManageCapsulePage />} />
            <Route path="/meadmindheerajdc" element={<HiddenAdminPage />} />
            {DevBreakUiPage && <Route path="/__break-ui" element={<DevBreakUiPage />} />}
            <Route path="*" element={<NotFoundView />} />
          </Routes>
        </Suspense>
      </AppShell>
    </ThreeStageProvider>
  );
}
