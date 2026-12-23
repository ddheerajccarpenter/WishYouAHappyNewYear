import React, { Suspense, useEffect } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { ThreeStageProvider } from "./three/ThreeStageProvider";
import { AppShell } from "./components/AppShell";
import { TouchFeedbackLayer } from "./components/TouchFeedbackLayer";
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
      <div className="auth-vault-card">
        <p className="eyebrow-tag">404</p>
        <h1 className="section-title">Page Not Found</h1>
        <p className="muted-copy">
          The page you followed does not exist inside this 2027 archive.
        </p>
        <Link to="/" className="btn btn-primary">
          Return to Landing Stage
        </Link>
      </div>
    </section>
  );
}

export function App() {
  return (
    <ThreeStageProvider>
      <RoutePrivacySync />
      <TouchFeedbackLayer />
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
            <Route path="*" element={<NotFoundView />} />
          </Routes>
        </Suspense>
      </AppShell>
    </ThreeStageProvider>
  );
}
