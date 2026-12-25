import React, { Suspense, useEffect } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { ThreeStageProvider } from "./three/ThreeStageProvider";
import { AppShell } from "./components/AppShell";
import { LandingPage } from "./pages/LandingPage";
import { CreateCapsulePage } from "./pages/CreateCapsulePage";
import { InvitationPage } from "./pages/InvitationPage";
import { ManageCapsulePage } from "./pages/ManageCapsulePage";

const HiddenAdminPage = React.lazy(() =>
  import("./pages/AdminPage").then((m) => ({ default: m.AdminPage })),
);

function RoutePrivacySync() {
  const location = useLocation();
  useEffect(() => {
    const isPrivate =
      location.pathname.startsWith("/c/") ||
      location.pathname.startsWith("/manage") ||
      location.pathname.startsWith("/meadmindheerajdc");

    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (robotsMeta) {
      robotsMeta.setAttribute("content", isPrivate ? "noindex, nofollow" : "index, follow");
    }
  }, [location.pathname]);
  return null;
}

function NotFoundView() {
  return (
    <section className="page-container narrow-container">
      <div className="archival-card archival-stack">
        <span className="archival-kicker">404 · ARCHIVE</span>
        <h1 className="editorial-headline">Page not found.</h1>
        <p className="stone-copy">
          The route you followed does not exist inside this 2027 archive.
        </p>
        <div>
          <Link to="/" className="btn-bone">
            Return to Observatory →
          </Link>
        </div>
      </div>
    </section>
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
              <div className="archival-card" aria-busy="true">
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
            <Route path="*" element={<NotFoundView />} />
          </Routes>
        </Suspense>
      </AppShell>
    </ThreeStageProvider>
  );
}
