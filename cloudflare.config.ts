import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
  worker: {
    name: "wishyouahappynewyear",
    entrypoint,
    compatibilityDate: "2026-12-23",
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*", "/c/*", "/meadmindheerajdc"],
    },
    observability: {
      enabled: true,
      logs: {
        enabled: true,
        headSamplingRate: 1,
        invocationLogs: true,
      },
      traces: {
        enabled: true,
        headSamplingRate: 0.1,
      },
    },
    env: {
      APP_ENV: bindings.text(mode === "development" ? "development" : "production"),
      CANONICAL_URL: bindings.text("https://wishyouahappynewyear.pages.dev"),
      DB: bindings.d1({ name: "wishyouahappynewyear-db" }),
      MEDIA_BUCKET: bindings.r2({ name: "wishyouahappynewyear-media" }),
      ASSETS: bindings.assets(),
      SUPABASE_URL: bindings.secret(),
      SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
      TOKEN_PEPPER: bindings.secret(),
      ADMIN_EMAIL: bindings.secret(),
      ADMIN_PASSCODE: bindings.secret(),
    },
  },
}));
