# Architecture & Integration Plan — Wish You a Happy New Year 2027

## 1. Platform & Deployment Topology

- **Production Target:** `https://wishyouahappynewyear.pages.dev/` (Cloudflare Pages project `wishyouahappynewyear` using Advanced Mode `_worker.js` and `_routes.json`).
- **Build & Deploy Pipeline:**
  - Local dev server: `npm run dev` (syncs secrets via `scripts/dev-bootstrap.mjs` and runs `cf dev`).
  - Pages build: `npm run build:pages` (`vite build` + `scripts/prepare-pages-dist.mjs`, copying static assets, `_worker.js`, and `_routes.json` into `dist/`).
  - Deploy: `npm run deploy` (`npx --yes wrangler pages deploy dist --project-name=wishyouahappynewyear --branch=main --commit-dirty=true`, used because `cf` CLI `v1.4.0` does not yet support legacy Pages direct upload).
- **Frontend:** React 19 + TypeScript + Vite + React Router + Three.js + Lucide Icons + `uqr`.
- **Backend (`src/worker/index.ts`):** Hono API backed by a unified `BackendStore` abstraction (`src/worker/lib/backend.ts`):
  - **Primary (Supabase Postgres + Storage):** `src/worker/lib/supabaseBackend.ts` uses `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` server-side for the 9 relational tables (`capsules`, `contributors`, `memory_entries`, `memory_photos`, `mystery_boxes`, `wishes`, `revoked_tokens`, `security_logs`, `admin_sessions`) and the private `capsule-media` Storage bucket (`capsules/{capsuleId}/memories/{photoId}.{ext}`).
  - **Realtime Count Sync (`src/client/lib/supabaseRealtime.ts`):** Uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` over Supabase Realtime WebSocket Broadcast (`realtime:capsule-${shareToken}`) for live contribution count updates without reading private tables on the client.
  - **Local Test Fallback:** `src/worker/lib/d1Backend.ts` automatically activates Miniflare Cloudflare D1 + R2 when `DISABLE_SUPABASE="true"` (used by `vitest`).
  - **Gitignore Security:** `.env`, `.dev.vars`, `*.sql`, `migrations/`, `dist/`, and `.cloudflare/` remain ignored from Git tracking.

## 2. Authoritative Release & Access Model

- **Release Timestamp:** `2027-01-01T00:00:00+05:30` (`2026-12-31T18:30:00.000Z` UTC).
- **Server-Side Gate:** The Worker evaluates `isUnlocked` against database release timestamps and `Date.now()`. Client countdown clocks are informational only; before release, private photos, mystery messages, and wishes are withheld and `/api/media/:photoId` returns `403 CAPSULE_LOCKED`.
- **Account-Free Visitors:** Ordinary visitors create capsules (`/create`) and contribute memories, mystery notes, and wishes (`/c/:shareToken`) with zero signup, login, email, or OTP.
- **Owner Recovery & Session:** Creating a capsule issues a one-time recovery credential (`NY27-XXXX-XXXX-XXXX`), stored as a SHA-256 hash (`owner_secret_hash`) verified with `crypto.subtle.timingSafeEqual`. Owners recover into an `HttpOnly`, HMAC-SHA256-signed cookie (`ny27_owner`).
- **Link Revocation & Rotation:** Revoking or rotating `share_token` logs the retired token in `revoked_tokens`, separating `410 INVITATION_REVOKED` from `404 INVITATION_INVALID`.
- **Hidden Admin Route (`/meadmindheerajdc`):** Standard `/admin` returns 404 Page Not Found. `/meadmindheerajdc` requires server-verified `ADMIN_EMAIL` and `ADMIN_PASSCODE`, uses `HttpOnly` HMAC-signed session cookies (`ny27_admin`), audits activity in `security_logs`, and enforces at most **2 concurrent open admin pages** via `admin_sessions`, periodic heartbeats, and `navigator.sendBeacon("/api/admin/tab-close")`.

## 3. Shared WebGL Architecture & Asset Integration

- **Single Shared WebGL Context:** `src/client/three/ThreeStageProvider.tsx` renders one fixed full-viewport `<canvas>` (`pointer-events: none`) with one `THREE.WebGLRenderer` and one centralized `requestAnimationFrame` loop.
- **Viewport Scissoring & Adaptive Framing:** `setScissorTest(true)` renders the champagne midnight horizon GLSL shader, DOM-anchored 3D Time Capsule viewports (`CapsuleViewport`), and the optional **Chain Spear** HUD cursor pass (`(hover: hover) and (pointer: fine)`). Narrow viewports (`aspect < 1.18`) pull the camera distance back proportionally so mobile framing preserves the pedestal and rings cleanly.
- **Idle & Power Budgeting:** Pauses on hidden tabs (`document.hidden`), throttles ambient background draws when no viewport is mounted and user input is idle, supports `prefers-reduced-motion`, adapts DPR for mobile/software WebGL rasterizers, and preserves full non-WebGL static fallbacks (`3D Off` toggle or unsupported GPU).
- **Modal Wish Jar (`ContributionFlows.tsx`):** Uses a responsive, tone-reactive vector Crystal Wish Jar (`WishJarArtwork`) inside `WishJarModal` so modal backdrops do not obscure the background WebGL layer.
- **Sketchfab Model Paths (`public/models/`):** Loaders (`GLTFLoader`, `DRACOLoader`, `MeshoptDecoder`) and Credits links are configured for `fire-in-the-sky.glb` and `chain-spear.glb`; local `.glb` files are absent because direct Sketchfab downloads require an authenticated session (`HTTP 401`).
