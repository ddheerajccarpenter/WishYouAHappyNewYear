# Architecture & Integration Plan — Wish You a Happy New Year 2027

## 1. Platform & Deployment Topology

- **Target Host:** `https://wishyouahappynewyear.pages.dev/`
- **Runtime:** Cloudflare Workers with Workers Static Assets and `@cloudflare/vite-plugin`, configured via typed `cloudflare.config.ts` and managed with the `cf` CLI (`cf dev`, `cf deploy`, `cf d1`, `cf r2`).
- **Frontend:** React 19 + TypeScript + Vite + React Router + Three.js + Lucide Icons.
- **Backend:** Hono TypeScript API inside the Cloudflare Worker (`src/worker/index.ts`), backed by:
  - **Cloudflare D1 (`DB`)**: Relational metadata, capsules, contributors, memories, mystery boxes, wishes, revoked invitation tokens, and security audit logs (`migrations/0001_initial.sql`).
  - **Cloudflare R2 (`MEDIA_BUCKET`)**: Binary memory photograph storage (`capsules/{capsuleId}/memories/{photoId}.{ext}`) served only through release-authorized `/api/media/:photoId`.

## 2. Authoritative Release & Access Model

- **Release Timestamp:** `2027-01-01T00:00:00+05:30` (`2026-12-31T18:30:00.000Z` UTC).
- **Server-Side Gate:** The Worker evaluates `isUnlocked = Date.now() >= Date.parse(capsule.unlock_at)`. Animation state never grants access. Before unlock, public invitation endpoints return metadata and contribution counts only — photographs, mystery messages, and wishes are withheld and `/api/media/:photoId` returns `403 CAPSULE_LOCKED`.
- **Account-Free Visitors:** Ordinary visitors create capsules and contribute memories, mystery boxes, and wishes without creating accounts.
- **Owner Recovery & Session:** Creating a capsule issues a one-time recovery credential (`NY27-XXXX-XXXX-XXXX`) stored only as a SHA-256 hash (`owner_secret_hash`) and verified with `crypto.subtle.timingSafeEqual`. Owners authenticate into an `HttpOnly`, HMAC-SHA256-signed session cookie (`ny27_owner`). Recovery credentials are never placed in URLs.
- **Link Revocation & Rotation:** Revoking or rotating `share_token` writes the retired token to `revoked_tokens`, enabling distinct `410 INVITATION_REVOKED` vs `404 INVITATION_INVALID` responses.
- **Admin Dashboard (`/admin`):** Protected by a separate server-side admin passcode (`ADMIN_PASSCODE` secret) with constant-time hash comparison, `HttpOnly` signed cookie (`ny27_admin`), and immutable logging in `security_logs`.

## 3. Shared WebGL Architecture & Sketchfab Asset Integration

- **Single Shared WebGL Context:** `ThreeStageProvider` mounts one fixed full-viewport `<canvas>` (`pointer-events: none`) using one `THREE.WebGLRenderer` and one centralized `requestAnimationFrame` loop.
- **Viewport Scissoring:** Using `setScissorTest(true)`, the single renderer draws:
  1. The atmospheric background (`Fire in the Sky` GLB when available, or nocturnal atmospheric studio lighting / official Sketchfab embed mode).
  2. Interactive DOM-anchored 3D viewports (landing hero Time Capsule, `/create` live customizer, `/c/:shareToken` capsule / reveal / Wish Jar).
  3. Top HUD pass for the **Chain Spear** 3D cursor on `(hover: hover) and (pointer: fine)` devices (`clearDepth()`, orthographic/perspective HUD projection, tip aligned to pointer hotspot).
- **Asset Licensing & Paths:**
  - `public/models/fire-in-the-sky.glb` — *...Fire in the sky* by WON (`won1`), CC Attribution 4.0 (`https://sketchfab.com/3d-models/fire-in-the-sky-06d903f5dc5245699adf38192f77fbb6`).
  - `public/models/chain-spear.glb` — *Chain Spear* by photon (`Professor_E12`), CC Attribution 4.0 on Sketchfab (SFM port from Doom: The Dark Ages, `https://sketchfab.com/3d-models/chain-spear-529b62e289264c44840072248281334a`).
  - Progressive loading via `GLTFLoader` + `DRACOLoader` + `MeshoptDecoder`, automatic quality scaling against a 16.67 ms (60 FPS) frame budget, idle pause, `visibilitychange` pause, and full WebGL-free static fallback.
