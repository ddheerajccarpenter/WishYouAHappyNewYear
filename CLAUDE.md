# CLAUDE.md — Design System & Figma MCP Integration Rules

> Authoritative design-system, architecture, and Figma-to-code integration guide for **Wish You a Happy New Year 2027** (`2027 Capsule`).

---

## Standing Engineering & Design Constraints

1. **Immutable Liquid Glass Kit (`src/components/liquid-glass/`):**
   - **NEVER edit, rewrite, or restyle files inside `src/components/liquid-glass/`.**
   - Always import `GlassButton`, `GlassActionButton`, `GlassTabBar`, `GlassButtonGroup`, `GlassSlideToConfirm`, `GlassDialog`, `RangeSlider`, `Checkbox`, `Switch`, and `GlassSurfaceProvider` verbatim from `@/components/liquid-glass/...`.
   - Size Liquid Glass components **strictly via their `size` prop** (`"sm" | "md" | "lg" | "xl"`), never via overriding height/padding utility classes.
2. **Preserved Flows & Spatial Architecture:**
   - Keep the floating Liquid Glass bottom dock, top horological HUD bar, 3-rig studio atmosphere (`obsidian`, `titanium`, `tungsten`), Three.js 3D capsule stage, Chamber Dive-In overlays, IST countdown to `Jan 1, 2027 · 00:00 IST` (`2026-12-31T18:30:00.000Z`), Create/Open/Recover/Invitation flows, and hidden Admin Console (`/meadmindheerajdc`) intact.
3. **Anti-Slop & Craft Standards:**
   - No emoji as UI icons (`lucide-react` or bespoke `currentColor` SVGs only), no purple/blue gradients, no colored glows, no infinite `animate-pulse` dots, no `transition: all`, no uppercase tracked micro-labels, and `font-variant-numeric: tabular-nums` on all counters, timers, and numeric columns.

---

## 1. Token Definitions

### Where Tokens Live

| Layer | File Path | Format |
| --- | --- | --- |
| Global CSS Custom Properties | `src/client/styles/app.css` (`:root`) | CSS Variables (`--bg-*`, `--ink-*`, `--hairline*`, `--accent-*`, `--status-*`, `--font-*`, `--ease-*`, `--radius-*`) |
| Liquid Glass Variant Presets | `src/client/lib/glassProps.ts` | TypeScript `const` prop objects passed to `GlassButton` / `GlassActionButton` |
| 3D Capsule Customization Schema & Defaults | `src/shared/customization.ts` | Zod schemas (`CustomizationSchema`), typed option tuples, `DEFAULT_CUSTOMIZATION`, and `CUSTOMIZATION_LABELS` |
| 3D PBR Material Tokens | `src/client/three/materials.ts` | Three.js `MeshPhysicalMaterial` / `MeshStandardMaterial` palette (`charcoal`, `silver`, `gold`, `pine`, `ceramic`, `glass`) |
| 3D Studio Lighting Rigs | `src/client/three/studioEnvironment.ts` | `STUDIO_RIG_PRESETS` (`obsidian`, `titanium`, `tungsten`) |
| Shared Limits & Release Constants | `src/shared/constants.ts` | `RELEASE_AT_ISO`, `RELEASE_DISPLAY_LABEL`, `LIMITS`, `SKETCHFAB_ASSETS` |

### Core Token Values (`src/client/styles/app.css`)

```css
:root {
  /* Surfaces */
  --bg-obsidian: #050609;
  --bg-studio-core: #0b0e14;
  --bg-raised: #12151c;
  --bg-raised-strong: #161922;
  --bg-sheet: rgba(11, 13, 18, 0.78);
  --bg-sheet-solid: rgba(11, 13, 18, 0.9);
  --bg-sheet-elevated: rgba(255, 255, 255, 0.04);
  --bg-panel: rgba(255, 255, 255, 0.03);
  --bg-scrim: rgba(5, 6, 9, 0.54);
  --bg-danger-surface: #2a161a;

  /* Ink & Contrast-Verified Text Roles (>= 4.5:1 AA on dark sheets) */
  --ink-bone: #f1efea;
  --ink-stone: #9a9993;
  --ink-placeholder: #8d8c86;
  --ink-obsidian: #07080b;
  --paper-bone: #efece4;
  --paper-ink: #18191d;
  --paper-ink-soft: rgba(24, 25, 29, 0.78);
  --paper-ink-muted: rgba(24, 25, 29, 0.72);
  --paper-line: rgba(24, 25, 29, 0.14);
  --paper-line-soft: rgba(24, 25, 29, 0.1);

  /* Borders & Accents */
  --hairline: rgba(241, 239, 234, 0.14);
  --hairline-soft: rgba(255, 255, 255, 0.09);
  --hairline-strong: rgba(241, 239, 234, 0.30);
  --hairline-faint: rgba(255, 255, 255, 0.08);
  --focus-ring: rgba(217, 93, 57, 0.65);
  --accent-vermilion: #d95d39;
  --accent-vermilion-solid: #b84424;
  --accent-vermilion-soft: #f08f70;
  --accent-gold: #f5d08a;
  --accent-gold-border: rgba(245, 208, 138, 0.28);
  --accent-gold-faint: rgba(245, 208, 138, 0.16);

  /* Semantic Status */
  --status-unlocked: #65a37e;
  --status-unlocked-ink: #b7e2c8;
  --status-warning: #c88d42;
  --status-danger: #c66868;
  --status-danger-ink: #f2b8b5;
  --status-danger-ink-hover: #f8cdca;

  /* Typography */
  --font-display: "Instrument Serif", "Newsreader", Georgia, serif;
  --font-sans: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;

  /* Motion */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);

  /* Elevation */
  --shadow-sheet: 0 20px 48px rgba(0, 0, 0, 0.42);
  --shadow-pop: 0 8px 24px rgba(0, 0, 0, 0.32);
  --shadow-framed: 0 18px 40px rgba(0, 0, 0, 0.4);

  /* Radii */
  --radius-xs: 6px;
  --radius-sm: 8px;
  --radius-md: 12px;
  --radius-lg: 16px;
  --radius-xl: 20px;
  --radius-2xl: 24px;
  --radius-card: 16px;
  --radius-sheet: 28px;
  --radius-pill: 9999px;
}
```

### Tailwind v4 Theme Bridge (`@theme inline`)

`@theme inline` maps a small set of semantic tokens (`--color-obsidian`, `--color-studio-core`, `--color-raised`, `--color-raised-strong`, `--color-sheet`, `--color-bone`, `--color-stone`, `--color-hairline`, `--color-hairline-soft`, `--color-vermilion`, `--color-vermilion-solid`, `--color-danger`, `--color-danger-surface`, `--color-danger-ink`, `--color-gold`) to Tailwind v4 color utilities. Shared CSS classes (`.glass-tabs-surface`, `.glass-tabs-highlight`, `.access-dialog-surface`, `.access-dialog-description`, `.hud-stage-controls`, `.hud-contextual-glass`, `.skeleton-card--dialog`) replace ad-hoc arbitrary Tailwind values in TSX.

### Typography, Surface & Motion Rules

- **Mono Restriction:** `--font-mono` is reserved for countdown timers, recovery keys/codes, masked key hints, and tabular numbers. Kickers, field labels, table headers, badges, telemetry labels, and UI copy use `--font-sans`.
- **Elevation:** Sheets, popovers, and overlays use `--shadow-sheet`, `--shadow-pop`, or `--shadow-framed` with hairline borders — no inset white highlights, no top-light bevels, and no colored glows.
- **Radii Scale:** All component radii come from `--radius-xs` through `--radius-2xl` / `--radius-card` / `--radius-sheet` / `--radius-pill`. Nested frames follow `outer = inner + padding + border` (e.g. `.staged-photo-card` `16px` with `7px` padding + `1px` border → `.staged-photo-frame` `8px`).
- **Motion:** Enters use `--ease-out` (`180ms`–`320ms`); drawers use `--ease-drawer`; exits are shorter (`150ms`–`180ms`) and smaller; interactive toggles never use keyframes; stepper pills snap in `200ms` with `--ease-out`; press feedback scales to `0.96` (large tiles `0.985`). `@media (prefers-reduced-motion: reduce)` fades backdrops/sheets/popovers in `150ms`, shortens exits to `120ms`, disables spinner rotation, hides the wish-folio cover leaf, and disables press scaling.
- **Layout & RTL:** Use logical properties (`inset-inline-*`, `margin-inline-*`, `text-align: start/end`), `minmax(0, 1fr)` grid tracks, `min-width: 0` on flex/grid children, `100dvh`, safe-area `env()` offsets, and `[dir="rtl"]` overrides only for directional transforms/animations (stepper pills, drawer slides, wish-folio cover origin). Mobile (`<= 767px`) pill/button targets are `>= 44px`; below `420px` drawer stepper dots and collection tab counts hide to keep 320px layouts overflow-free.
- **Editorial Anchor:** The bottom-left headline is desktop-only (`<= 1023px` hidden) and scales down via `.is-long` / `.is-xlong` for long recipient names instead of truncating with line-clamp.

### Liquid Glass Prop Presets (`src/client/lib/glassProps.ts`)

```ts
export const PRIMARY_VERMILION_GLASS = {
  material: "clear" as const,
  surface: "liquid" as const,
  tint: 0.44,
  className:
    "[--glass-tint:#B84424] no-underline border border-[#D95D39]/55 bg-[#B84424]/72 text-[#F1EFEA]",
};

export const SECONDARY_SMOKED_GLASS = {
  material: "tinted" as const,
  surface: "hybrid" as const,
  className:
    "no-underline border border-white/[0.14] bg-[#161922]/85 text-[#F1EFEA]",
};

export const DANGER_SMOKED_GLASS = {
  material: "tinted" as const,
  surface: "hybrid" as const,
  className:
    "no-underline border border-[#C66868]/45 bg-[#2A161A]/85 text-[#F2B8B5]",
};
```

### Token Transformation Systems

- No external token compiler (e.g., Style Dictionary) is installed.
- `components.json` configures shadcn/Tailwind v4 with `"css": "src/client/styles/app.css"`, `"baseColor": "neutral"`, and `"cssVariables": true`.
- `@tailwindcss/vite` compiles Tailwind v4 utilities alongside `:root` CSS custom properties in `src/client/styles/app.css`.
- Figma variable exports mapped via MCP should bind directly to the `--bg-*`, `--ink-*`, `--accent-*`, `--font-*`, and `--radius-*` variables above rather than introducing duplicate hex literals.

---

## 2. Component Library

### Architecture Split

1. **Vendored Liquid Glass Kit (`src/components/liquid-glass/` — Read-Only):**
   - Built atop `@ui-sdk/react` and `@ui-sdk/core` plus custom WebGL2/SVG optical refraction layers (`engine.ts`, `glass-layer.tsx`, `glass-wave-renderer.ts`).
   - Core exported primitives (`src/components/liquid-glass/index.ts`):
     - `GlassSurfaceProvider` (`surface="liquid" | "frosted" | "hybrid"`)
     - `GlassButton` (`size="sm" | "md" | "lg" | "xl"`, `icon`, `iconPosition="start" | "end"`, `asChild`)
     - `GlassActionButton` (async pending/success/error state machine with `onAction`)
     - `GlassTabBar` & `GlassTabBarPanel` (travelling optical lens dock navigation)
     - `GlassButtonGroup` & `GlassButtonGroupItem`
     - `GlassDialog`, `GlassDialogContent`, `GlassDialogTitle`, `GlassDialogDescription`, `GlassDialogFooter`
     - `GlassTabs`
     - `GlassSlideToConfirm` (`size="sm" | "md" | "lg"`, `onConfirm`)
     - `controls/RangeSlider`, `controls/Checkbox`, `controls/Switch`
2. **Application Feature & Motion Primitives (`src/client/components/`):**
   - `AppShell.tsx` — Root skip-link & `<main id="main-content">` landmark.
   - `ObservatoryHud.tsx` — 3-zone spatial HUD (top bar with wordmark, countdown, lighting/orbit/explode `GlassButtonGroup`; desktop bottom-left editorial headline; bottom-center Liquid Glass dock).
   - `StudioAtmosphere.tsx` — Fixed `z-0` SVG horological datum rings + radial studio lighting backdrop feeding refraction into the WebGL stage and Liquid Glass controls.
   - `ChamberOverlays.tsx` — Chamber Dive-In modal viewer (Chamber 01 continuous photo viewer, Chamber 02 warm bone-paper letter sheet, Chamber 03 2027 wish folio) with focus trapping, windowed pagination dots, and broken-image fallback.
   - `MotionPrimitives.tsx` — `useDialogFocusTrap`, `AccessibleModal`, `StudioDrawer` (right slide-over on desktop, bottom sheet on mobile, interruptible enter/exit lifecycle), and `StatusNotice`.
   - `CountdownDisplay.tsx` — Authoritative server-offset IST countdown (`tabular-nums`, `<bdi dir="ltr">`, click-to-toggle unlock timestamp popover).
   - `CapsuleAccessDialog.tsx` — Open Code / Recover key dialog wrapping `GlassDialog` and `GlassTabs`.
   - `CreateCapsuleDrawer.tsx` — 5-step creation wizard (`Setup · Photos · Note · Wish · Seal`) with live 3D capsule stage bindings and `GlassSlideToConfirm`.
   - `ManageCapsuleDrawer.tsx` — Owner recovery console, unsaved-change indicator, two-step link revocation, QR/PNG export, and unlocked archive moderation.
   - `ContributionFlows.tsx` — `MemoryContributionModal`, `MysteryBoxModal`, `WishJarModal`, and paginated `UnlockedCollectionViewer`.
   - `CapsuleCustomizer.tsx` — Hardware alloy, lighting rig, exposure slider, and print presentation selector.
   - `InviteQrCard.tsx` — Declarative JSX SVG QR code renderer via `uqr` `encode()` + 512px PNG download.

### Standard Composition Pattern

```tsx
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSurfaceProvider } from "@/components/liquid-glass/glass-surface";
import { PRIMARY_VERMILION_GLASS, SECONDARY_SMOKED_GLASS } from "../lib/glassProps";

export function ExampleActionRow({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return (
    <GlassSurfaceProvider surface="hybrid">
      <div className="modal-actions">
        <GlassButton size="md" {...SECONDARY_SMOKED_GLASS} onClick={onCancel}>
          Cancel
        </GlassButton>
        <GlassButton size="md" {...PRIMARY_VERMILION_GLASS} onClick={onConfirm}>
          Confirm
        </GlassButton>
      </div>
    </GlassSurfaceProvider>
  );
}
```

### Documentation / Storybook

- There is **no Storybook** configured.
- Component & design documentation lives in `CLAUDE.md` and `DESIGN_SYSTEM.md`.
- In `import.meta.env.DEV` only, `/__break-ui` (`src/client/dev/BreakUiPage.tsx`) serves as a live interactive stress-test showcase with a `?data=demo|worst|empty|one|huge` & `RTL` toggle (completely excluded from production builds).

---

## 3. Frameworks & Libraries

| Area | Stack | Version / Notes |
| --- | --- | --- |
| UI Framework | React + ReactDOM | `^19.3.1` (`StrictMode`, `React.lazy`, `Suspense`) |
| Language | TypeScript | `^7.1.2` (`strict: true`, `noUnusedLocals`, `noUnusedParameters`, `@/*` -> `./src/*`) |
| Routing | `react-router-dom` | `^7.18.8` (`/`, `/create`, `/c/:shareToken`, `/manage`, `/meadmindheerajdc`) |
| Styling | Tailwind CSS v4 + `@tailwindcss/vite` + Semantic CSS | `^4.3.5`, `clsx`, `tailwind-merge` |
| Liquid Glass UI | `@ui-sdk/core` + `@ui-sdk/react` | `^0.1.0-beta.13` backing `src/components/liquid-glass/` |
| 3D Graphics | `three` + `@types/three` | `^0.188.0` (single shared `WebGLRenderer`, ACES Filmic, procedural PMREM) |
| Icons | `lucide-react` + bespoke SVG components | `^1.96.0` |
| Validation | `zod` | `^4.6.7` (shared client/worker request & customization schemas) |
| QR Encoding | `uqr` | `^0.1.3` |
| Edge API & Worker | `hono` on Cloudflare Pages/Workers | `^5.0.5`, `@cloudflare/vite-plugin` `^2.2.3` |
| Build & Bundler | Vite (`vite.config.ts`) + `scripts/prepare-pages-dist.mjs` | `^8.4.5`; splits `three-core` and `react-vendor` manual chunks |
| Testing | Vitest + `@cloudflare/vitest-plugin` | `^5.1.2` (`tests/shared.test.ts`, `tests/worker.test.ts`) |

---

## 4. Asset Management

### Static Public Assets (`public/`)

- `public/favicon.svg` — Vector capsule glyph (`#0A0B0E` field, `#F1EFEA` frame, `#D95D39` core dot).
- `public/draco/` — `draco_decoder.js`, `draco_decoder.wasm`, `draco_wasm_wrapper.js` for compressed `.glb` decoding.
- `public/models/` — Asset slot documentation (`README.md`) and `scripts/optimize-models.mjs` (`meshoptimizer`) for optional Sketchfab `.glb` pipelines.
- `public/fonts/Dafora.otf` — Legacy display asset kept on disk; active typography loads `Instrument Serif`, `Plus Jakarta Sans` (`400;500;600`), and `JetBrains Mono` (`400;500`) via Google Fonts `<link>` + `preconnect` in `index.html`.
- `public/_headers` and `public/robots.txt` — Edge headers & crawler rules.

### Procedural & Dynamic Media

- **Procedural 3D PBR Textures (`src/client/three/textures.ts`):** Generates deterministic canvas bump, roughness, and albedo textures (`512px` or `1024px` based on `detectDeviceProfile()` in `src/client/lib/deviceProfile.ts`).
- **Procedural Archival Preview Prints (`src/client/lib/chamberContent.ts`):** Renders 3 cached `720×900` JPEG data-URL prints for landing previews so zero external raster assets block first paint.
- **Generated PNG Cards & QR Codes:** `src/client/lib/cards.ts` and `InviteQrCard.tsx` synthesize downloadable `1200×760` invitation/recovery cards and `512×512` QR PNGs client-side via `<canvas>`.
- **User Uploaded Photographs:** Stored in Cloudflare R2 or Supabase Storage (`capsules/{capsuleId}/memories/{photoId}.{ext}`) and streamed only after server release-gate verification via `GET /api/media/:photoId` with `Cache-Control: private, max-age=3600` and `X-Content-Type-Options: nosniff`.
- **CDN & Pages Routing:** `scripts/prepare-pages-dist.mjs` emits `dist/_routes.json`, excluding `/assets/*`, `/draco/*`, `/fonts/*`, `/models/*`, `/favicon.svg`, and `/robots.txt` from `_worker.js` invocation so Cloudflare CDN serves static assets directly.

---

## 5. Icon System

### Conventions & Usage

1. **Primary UI Icons (`lucide-react`):**
   - Used across modals, drawers, status notices, QR cards, and the Admin Console.
   - **Stroke Weight Pairing Rule:** Match rendered stroke width to adjacent text weight and pass `absoluteStrokeWidth`:
     - Next to regular (`400`) copy or standalone notices: `strokeWidth={1.5} absoluteStrokeWidth`
     - Inside medium/semibold (`500`–`600`) buttons (`GlassButton`): `strokeWidth={2} absoluteStrokeWidth`
     - Nav list items (`AdminPage`): `strokeWidth={1.75} absoluteStrokeWidth`
   - **Accessibility Rule:** Decorative icons beside text labels MUST set `aria-hidden="true"`. Icon-only buttons MUST set an explicit `aria-label` on the parent `<button>` / `<GlassButton>`.
2. **Bespoke Horological & Chamber SVGs (`ObservatoryHud.tsx`, `ChamberOverlays.tsx`):**
   - Hand-authored `24×24` `viewBox` line icons using `stroke="currentColor"`, `fill="none"`, `strokeLinecap="round"`, `strokeLinejoin="round"`, and `aria-hidden="true"`.
   - Directional arrows and chevrons MUST include `className="rtl:-scale-x-100"` so they mirror under `dir="rtl"`; physical objects (clocks, locks, keys, stars, wax seals) never mirror.
3. **Strict Proscription:** Never use Unicode emoji (`✨`, `🚀`, `🔒`, etc.) as structural UI icons or badges.

```tsx
import { ArrowRight } from "lucide-react";

<GlassButton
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
  Continue
</GlassButton>
```

---

## 6. Styling Approach

### Methodology

- **Hybrid Tailwind CSS v4 + Semantic CSS Architecture:**
  - `src/client/styles/app.css` imports `@import "tailwindcss";` and defines `@custom-variant dark (&:where(.dark, .dark *));`.
  - Base resets live inside `@layer base` so Tailwind utilities always retain cascade priority when composing inside `src/components/liquid-glass/` components.
  - Component classes (`.glass-sheet`, `.archival-card`, `.hud-*`, `.chamber-overlay-*`, `.note-sheet-*`, `.wish-folio-*`, `.admin-*`) provide cohesive layouts, frosted glass borders, and keyframe animations.
  - Use `border` + `box-shadow` together where elevation is needed; content images apply `outline: 1px solid oklch(1 0 0 / 0.1); outline-offset: -1px;`.
  - Concentric border radii follow `outerRadius = innerRadius + padding + borderWidth` (e.g., `.staged-photo-card` `18px` outer with `8px` padding + `1px` border -> `9px` inner frame).
  - Text wrapping uses `overflow-wrap: anywhere` + `min-width: 0` inside flex/grid items and `dir="auto"` on user-generated strings.

### Responsive, Pointer, Motion, & RTL Rules

- **Breakpoints (`src/client/styles/app.css`):**
  - `<= 1023px`: Bottom-left editorial anchor hides to keep the 3D viewport clear; Admin Console sidebar converts to a horizontally scrollable snap nav strip.
  - `<= 767px`: Right-aligned `.archival-drawer` converts into a bottom-anchored rising sheet (`max-height: min(88dvh, 100dvh - 16px)`), 2-column choice/photo grids stack to 1 column, and interactive controls enforce `44px` minimum touch target heights.
  - `<= 420px`: Top HUD row wraps safely and shrinks the wordmark so `320px` viewports never overflow horizontally.
- **Safe Areas:** `index.html` sets `viewport-fit=cover`; fixed HUD bars and mobile bottom sheets offset via `env(safe-area-inset-top/right/bottom/left, 0px)`.
- **Pointer Gating:** Hover highlights live inside `@media (hover: hover)` to prevent sticky `:hover` states on touch devices.
- **Reduced Motion:** `@media (prefers-reduced-motion: reduce)` collapses all translate/scale/3D reveal animations to `120ms–150ms` opacity fades, zeroes stepper pill sliding transitions, and disables active press scaling.
- **RTL Support:** Layout margins, alignment, and drawer placement use logical CSS properties (`text-align: start`, `inset-inline-start`, `inset-inline-end`, `margin-inline-start`) paired with `[dir="rtl"]` animation/transform overrides.

---

## 7. Project Structure

```text
.
├── index.html                        # Root HTML, viewport-fit=cover, Google Fonts, SEO meta
├── CLAUDE.md                         # Authoritative design system & Figma MCP rules
├── DESIGN_SYSTEM.md                  # Visual identity & token summary
├── ARCHITECTURE.md                   # Platform, Worker API, Supabase/D1 & WebGL architecture
├── PERFORMANCE.md                    # Frame budget & device profiling benchmarks
├── components.json                   # Tailwind / UI alias configuration
├── vite.config.ts                    # Vite + React + Tailwind v4 + Cloudflare plugin + manualChunks
├── vitest.config.ts                  # Cloudflare Vitest pool configuration
├── public/                           # Static CDN assets (favicon.svg, draco/, fonts/, models/, _headers)
├── scripts/                          # dev-bootstrap.mjs, prepare-pages-dist.mjs, optimize-models.mjs
├── migrations/                       # D1 SQLite migrations
├── tests/                            # shared.test.ts & worker.test.ts
└── src/
    ├── shared/                       # Shared client+worker contracts, constants, Zod customization schema
    ├── components/
    │   └── liquid-glass/             # READ-ONLY vendored Liquid Glass UI kit (do not edit)
    ├── client/
    │   ├── App.tsx                   # Router, privacy meta sync, Suspense, dev-only /__break-ui gate
    │   ├── main.tsx                  # React 19 hydration entrypoint
    │   ├── styles/app.css            # Design tokens, base layer, HUD, modals/drawers, overlays, admin CSS
    │   ├── components/               # Reusable domain UI (HUD, overlays, drawers, modals, customizer, QR)
    │   ├── pages/                    # Route views (Landing, Create, Invitation, Manage, Admin)
    │   ├── lib/                      # API client, countdown, formatters, glassProps, cards, realtime, deviceProfile
    │   ├── three/                    # ThreeStageProvider, capsuleScene rig, materials, studioEnvironment, textures
    │   └── dev/                      # DEV-ONLY Break UI fixtures & showcase page (excluded from prod build)
    └── worker/
        ├── index.ts                  # Hono worker router, /c/:shareToken OG injection, SPA fallback
        ├── routes/                   # public.ts, owner.ts, admin.ts
        └── lib/                      # auth.ts, backend.ts, d1Backend.ts, supabaseBackend.ts, crypto.ts, db.ts
```

### Feature Organization Guidelines for Figma Integration

- **New Routes:** Register in `src/client/App.tsx`, update `RoutePrivacySync` if private (`noindex, nofollow`), and place page views in `src/client/pages/`.
- **New Modals / Drawers:** Wrap with `AccessibleModal` or `StudioDrawer` from `src/client/components/MotionPrimitives.tsx` so focus trapping, Escape handling, opener focus restoration, and exit transitions apply automatically.
- **New Controls:** Import Liquid Glass primitives from `@/components/liquid-glass/*` and pair with presets from `src/client/lib/glassProps.ts`. Never introduce raw hex values inside TSX when a CSS variable or preset exists.
