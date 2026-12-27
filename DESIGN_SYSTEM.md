# Design System — Wish You a Happy New Year 2027

> See [CLAUDE.md](./CLAUDE.md) for the complete Figma MCP integration guide and component rules.

## 1. Visual Identity & Aesthetic Principles

- **Concept:** A tactile horological 2027 Time Capsule preserving 2026 photographs, wax-sealed notes, and 2027 wishes until midnight IST.
- **Palette Philosophy:** Deep obsidian studio canvas (`#050609`), warm archival bone ink (`#f1efea`), muted stone metadata (`#9a9993`), vermilion horological accents (`#d95d39` / `#b84424`), and translucent smoked Liquid Glass surfaces.
- **Anti-Slop Exclusions:** No purple/blue gradients, no colored neon glows, no floating decorative blobs, no emojis replacing UI icons, no `transition: all`, no uppercase tracked micro-labels, and `tabular-nums` on all timers and counters.

## 2. Color Tokens (`src/client/styles/app.css`)

| Token | Value | Usage |
|---|---|---|
| `--bg-obsidian` | `#050609` | Primary nocturnal studio canvas and non-WebGL page backdrop |
| `--bg-studio-core` | `#0b0e14` | Cyclorama core |
| `--bg-raised` / `--bg-raised-strong` | `#12151c` / `#161922` | Raised panels, wish-folio cover leaf, static capsule caps |
| `--bg-sheet` / `--bg-sheet-solid` | `rgba(11, 13, 18, 0.78)` / `rgba(11, 13, 18, 0.9)` | Smoked glass drawers, modals, and cards; solid popovers and notices |
| `--bg-sheet-elevated` / `--bg-panel` | `rgba(255, 255, 255, 0.04)` / `rgba(255, 255, 255, 0.03)` | Recessed inputs and subtle surface steps |
| `--bg-scrim` | `rgba(5, 6, 9, 0.54)` | Modal backdrops |
| `--bg-danger-surface` | `#2a161a` | Destructive action pill surface |
| `--ink-bone` | `#f1efea` | Primary text and headings on dark obsidian |
| `--ink-stone` | `#9a9993` | Secondary metadata, descriptions, and labels (>= 6.3:1 on cards) |
| `--ink-placeholder` | `#8d8c86` | Input placeholder text (>= 5.3:1 on inputs) |
| `--ink-obsidian` | `#07080b` | High-contrast dark ink on light bone-paper sheets |
| `--paper-bone` / `--paper-ink` | `#efece4` / `#18191d` | Warm note-sheet paper and its ink |
| `--paper-ink-soft` / `--paper-ink-muted` / `--paper-line` / `--paper-line-soft` | `rgba(24, 25, 29, 0.78 / 0.72 / 0.14 / 0.1)` | Note-sheet secondary text, rules, and borders |
| `--hairline` / `--hairline-soft` / `--hairline-strong` / `--hairline-faint` | `rgba(241, 239, 234, 0.14)` / `rgba(255, 255, 255, 0.09 / 0.08)` / `rgba(241, 239, 234, 0.30)` | Glass borders, dividers, and emphasis strokes |
| `--focus-ring` | `rgba(217, 93, 57, 0.65)` | Input/select focus border and outline |
| `--accent-vermilion` / `--accent-vermilion-solid` / `--accent-vermilion-soft` | `#d95d39` / `#b84424` / `#f08f70` | Active chamber indicators, wax seal accents, filled CTAs (>= 4.7:1 AA on `#f1efea`), and soft accent text |
| `--accent-gold` / `--accent-gold-border` / `--accent-gold-faint` | `#f5d08a` / `rgba(245, 208, 138, 0.28 / 0.16)` | Wish-folio gold accents, borders, and hairline rules |
| `--status-unlocked` / `--status-unlocked-ink` | `#65a37e` / `#b7e2c8` | Unlocked archive indicator and success banner ink |
| `--status-warning` | `#c88d42` | Revoked invitation / stale sync notice |
| `--status-danger` / `--status-danger-ink` / `--status-danger-ink-hover` | `#c66868` / `#f2b8b5` / `#f8cdca` | Destructive action borders, form errors, and danger link/hover ink |
| `--shadow-sheet` / `--shadow-pop` / `--shadow-framed` | `0 20px 48px rgba(0,0,0,0.42)` / `0 8px 24px rgba(0,0,0,0.32)` / `0 18px 40px rgba(0,0,0,0.4)` | Sheet, popover, and framed photo elevation (no inset highlights, no colored glows) |

## 3. Liquid Glass Component Kit (`src/components/liquid-glass/`)

- **Immutable Kit Policy:** Components in `src/components/liquid-glass/` are never edited directly. Always import `GlassButton`, `GlassActionButton`, `GlassTabBar`, `GlassButtonGroup`, `GlassSlideToConfirm`, `GlassDialog`, `RangeSlider`, and `GlassSurfaceProvider` verbatim and size them strictly via their `size` prop (`"sm" | "md" | "lg" | "xl"`).
- **Surface Presets (`src/client/lib/glassProps.ts`):** `PRIMARY_VERMILION_GLASS`, `SECONDARY_SMOKED_GLASS`, `DANGER_SMOKED_GLASS`, and `ICON_CIRCLE_SMOKED_GLASS`.

## 4. Typography (`index.html` & `src/client/styles/app.css`)

- **Display Serif (`--font-display`):** `"Instrument Serif", "Newsreader", Georgia, serif` (`font-weight: 400`, `line-height: 1.1`–`1.15`).
- **UI Sans (`--font-sans`):** `"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` (weights `400`, `500`, `600` loaded cleanly; body `1rem`, inputs `16px` to prevent iOS Safari zoom).
- **Tabular Monospace (`--font-mono`):** `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace` (`font-variant-numeric: tabular-nums` for countdowns, recovery keys/codes, masked key hints, counters, and numeric table columns). UI labels, kickers, field labels, badges, telemetry captions, and table headers use `--font-sans`.
- **Sentence Case & Size Floor:** All UI labels, table headers, and kickers use sentence case at `>= 0.75rem` (`12px`) with `rem` scaling. Display headings use `text-wrap: balance`; paragraphs use `text-wrap: pretty` and cap at `60ch`–`75ch`.

## 5. Radii, Motion & Accessibility

- **Concentric Radii Scale:** `--radius-xs: 6px`, `--radius-sm: 8px`, `--radius-md: 12px`, `--radius-lg: 16px` (`--radius-card`), `--radius-xl: 20px`, `--radius-2xl: 24px`, `--radius-sheet: 28px`, `--radius-pill: 9999px`. Outer radius = inner radius + padding + border width (e.g. `.staged-photo-card` `16px` with `7px` padding + `1px` border → `.staged-photo-frame` `8px`).
- **Motion:** Transitions explicitly name changed properties (`opacity`, `transform`, `scale`, `background-color`, `border-color`) with `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`) and `--ease-drawer` (`cubic-bezier(0.32, 0.72, 0, 1)`). Short moves (stepper pills, photo paging) use `--ease-out` in `180ms`–`260ms`; exits run shorter (`150ms`–`180ms`) and smaller than enters (`260ms`–`350ms`). Press feedback scales to `0.96` (large tiles `0.985`).
- **Focus & Reduced Motion:** `AccessibleModal`, `StudioDrawer`, and `ChamberOverlays` trap `Tab`/`Shift+Tab`, close on `Escape`, and restore focus to the opener. Hover effects gate under `@media (hover: hover)`, and `@media (prefers-reduced-motion: reduce)` switches backdrops/sheets/popovers/overlays to `150ms` opacity fades, exits to `120ms` fades, disables the loading spinner rotation and press scaling, and hides the wish-folio cover leaf.
- **Mobile & RTL:** Custom pill buttons and text links enforce `44px` minimum targets at `<= 767px`; inputs stay `16px`; drawers become bottom sheets using `--radius-sheet`; below `420px` stepper dots and collection tab counts hide. Layout uses logical properties (`inset-inline-*`, `margin-inline-*`), `minmax(0, 1fr)` tracks, `min-width: 0`, `100dvh`, and safe-area `env()` offsets.
