# Performance Engineering & Verification Report

## 1. 60 FPS Optimizations Implemented

- **Single Shared WebGL Context (`src/client/three/ThreeStageProvider.tsx`):** One `THREE.WebGLRenderer` drives the background horizon shader, `CapsuleViewport` scissored sub-viewports, and optional cursor overlay.
- **Single-Pass Physical Glass (`src/client/three/materials.ts`):** Removed expensive `transmission: 0.72` double scene-render passes in favor of single-pass `MeshPhysicalMaterial` with `clearcoat: 1.0` and `opacity: 0.36`.
- **Single-Quad Background Shader:** Replaced heavy particle overdraw with one fragment-shader champagne midnight horizon quad plus 56 additive spark particles using `createSoftSparkTexture()`.
- **Adaptive Device Pixel Ratio & Quality Scaling:** Caps DPR at `1.5` (desktop fine pointer), `1.25` (mobile touch), and `1.0` on detected software rasterizers (`SwiftShader` / `llvmpipe`). Steps down `qualityScale` (`high` -> `balanced` -> `low`) and DPR automatically if frame time exceeds budget.
- **Power & Idle Saving:** Pauses rendering when `document.hidden` is true or `3D Off` is active, reduces ambient-only renders when idle with no mounted viewport, and respects `prefers-reduced-motion`.

## 2. Live Production Benchmark (`https://wishyouahappynewyear.pages.dev`)

Measured via `verify-app.mjs` against the deployed Cloudflare Pages app in headless Chrome (`ANGLE Metal Renderer: Apple M1 Pro`) at `dpr: 2`:

| Viewport / Mode | Samples | Avg Frame Time | Max Frame Time | Estimated FPS | Frames > 20 ms | Frames > 33 ms |
|---|---:|---:|---:|---:|---:|---:|
| Desktop `1440×900` (`dpr: 2`) | 88 | 16.66 ms | 16.8 ms | 60 | 0 | 0 |
| Mobile `390×844` (`dpr: 2`) | 63 | 16.67 ms | 16.8 ms | 60 | 0 | 0 |

- **Console / Runtime Errors:** `0` across all desktop, mobile, creation, invitation, owner recovery, and admin concurrency checks.
- **Horizontal Overflow:** `false` (`offenders: []`) across all `9` tested route/viewport combinations (`1440×900`, `1024×768`, `768×1024`, `390×844`).
