# Design System — Wish You a Happy New Year 2027

## 1. Visual Identity & Aesthetic Principles

- **Concept:** A digital New Year 2027 Time Capsule preserving 2026 memories, friendship, personal messages, and wishes.
- **Palette Philosophy:** Warm archival ivory, midnight obsidian charcoal, champagne metallic gold, restrained brushed silver, and translucent Liquid Glass surfaces floating over the warm horizon backdrop.
- **Anti-Slop Exclusions:** No purple/blue gradients, no neon accents, no floating decorative blobs, no emojis replacing UI icons (Lucide SVG icons only), no dead controls, and no admin/internal telemetry exposed on the public landing screen.

## 2. Color Tokens

| Token | Hex / Value | Usage |
|---|---|---|
| `--bg-obsidian` | `#090a0e` | Primary nocturnal canvas |
| `--bg-charcoal` | `#12141a` | Elevated surface panels and drawers |
| `--bg-charcoal-soft` | `#181b22` | Interactive hover rows and secondary cards |
| `--bg-ivory` | `#f4efe6` | Archival editorial surfaces and ivory wax previews |
| `--bg-ivory-warm` | `#eae1d3` | Subtle paper accents |
| `--ink-ivory` | `#f5f0e7` | Primary text on midnight charcoal |
| `--ink-muted` | `#b6bac6` | Secondary metadata and subtitles |
| `--ink-charcoal` | `#15171d` | Ink on gold CTAs and ivory cards |
| `--gold-champagne` | `#d4ae61` | Primary metallic accent, active indicators, capsule trims |
| `--gold-bright` | `#ebd096` | Specular metallic highlights and focus rings |
| `--gold-deep` | `#8f6d2e` | Engraved gold borders |
| `--silver-restrained` | `#c2c7d1` | Secondary metallic text and controls |
| `--status-unlocked` | `#5f9e78` | Unlocked capsule / healthy check status |
| `--status-warning` | `#c98c42` | Moderation warnings |
| `--status-danger` | `#c66868` | Revoked invitation / destructive action |

## 3. Liquid Glass Surface System

- **Frosted Cards & Modals (`.lg-surface`, `.lg-header`, `.lg-pill`, `.btn-glass`, `.modal-surface`):**
  - Translucent directional fill (`--glass-bg`) with specular rim shadows (`--glass-specular`) and edge refraction (`1px solid var(--glass-edge)`).
  - Vendor-prefixed `-webkit-backdrop-filter` placed **before** standard `backdrop-filter: blur(22px) saturate(190%) contrast(1.06)` so production CSS minification preserves standard `backdrop-filter` across browsers.
- **3D Showcase Frame (`.lg-showcase`):**
  - Wraps `<CapsuleViewport>` containers with crisp specular rim highlights **without** `backdrop-filter`, ensuring the underlying WebGL `<canvas>` stays unblurred.

## 4. Typography

- **Display Serif (`--font-display`):** `"Dafora", "Cormorant Garamond", Georgia, serif`
  - Loaded via `@font-face` (`public/fonts/Dafora.otf`, preloaded in `index.html`).
  - Hero `h1`: `clamp(2.25rem, 3.85vw, 3.55rem)` (`line-height: 1.04`, `font-weight: 400`).
- **UI Sans (`--font-sans`):** `"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
  - Body text (`1rem`), navigation, buttons, and `16px` form inputs on mobile to avoid viewport zoom.
- **Tabular Monospace (`--font-mono`):** `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`
  - Countdown digits (`font-variant-numeric: tabular-nums`), `NY27-*` recovery keys, and table IDs.

## 5. Radii, Spacing & Motion

- **Radii:** `--radius-xs: 4px`, `--radius-sm: 10px`, `--radius-md: 18px`, `--radius-lg: 24px`.
- **Easing:** `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`.
- **Hardware-Accelerated Motion:** Animates `transform` and `opacity` only; avoids `transition: all`.
- **Reduced Motion & Pointer Gating:** `@media (prefers-reduced-motion: reduce)` switches entrances/modals to `fadeOnly`, stops continuous star float, and disables touch ripples; hover transforms gate behind `@media (hover: hover) and (pointer: fine)`.

## 6. 3D Materials (`src/client/three/materials.ts`)

- **Gold:** `MeshPhysicalMaterial` (`#D4AE61`, `metalness: 0.92`, `roughness: 0.22`, `clearcoat: 0.35`, `clearcoatRoughness: 0.18`).
- **Silver:** `MeshPhysicalMaterial` (`#C7CCD6`, `metalness: 0.9`, `roughness: 0.24`, `clearcoat: 0.28`, `clearcoatRoughness: 0.2`).
- **Charcoal:** `MeshPhysicalMaterial` (`#1E222B`, `metalness: 0.45`, `roughness: 0.48`, `clearcoat: 0.15`).
- **Glass (Single-Pass Optimized):** `MeshPhysicalMaterial` (`#F4EFE3`, `metalness: 0.08`, `roughness: 0.07`, `transparent: true`, `opacity: 0.36`, `clearcoat: 1.0`, `clearcoatRoughness: 0.06`, `envMapIntensity: 1.85`, `depthWrite: false`).
- **Ceramic:** `MeshPhysicalMaterial` (`#EFE8DA`, `metalness: 0.04`, `roughness: 0.32`, `clearcoat: 0.48`, `clearcoatRoughness: 0.2`).
