import React from "react";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <main id="main-content" className="site-main">
        {children}
      </main>
    </div>
  );
}
