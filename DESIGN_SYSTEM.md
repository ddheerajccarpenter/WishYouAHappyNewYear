# Design System — Wish You a Happy New Year 2027

## 1. Visual Identity & Aesthetic Principles

- **Concept:** A digital New Year 2027 Time Capsule celebrating memories from 2026, friendship, personal messages, and anticipation.
- **Palette Philosophy:** Warm ivory archival paper, midnight charcoal obsidian, champagne metallic gold, and restrained brushed silver.
- **Explicit Exclusions:** No purple/blue gradients, no neon accents, no floating decorative blobs, no excessive glassmorphism cards, no overly rounded pills/corners everywhere, no emojis as interface icons (SVG icons via `lucide-react` only).

## 2. Color Tokens

| Token | Hex / Value | Usage |
|---|---|---|
| `--bg-obsidian` | `#0B0C10` | Primary deep nocturnal stage canvas |
| `--bg-charcoal` | `#12141A` | Elevated surface panels and drawers |
| `--bg-charcoal-soft` | `#181B22` | Interactive hover rows and secondary cards |
| `--bg-ivory` | `#F4EFE6` | Archival editorial surfaces, invitations, recovery & photo frames |
| `--bg-ivory-warm` | `#EAE1D3` | Subtle paper borders and inset editorial panels |
| `--ink-ivory` | `#F5F0E7` | Primary text on midnight charcoal |
| `--ink-muted` | `#A2A6B1` | Secondary metadata and timestamps on dark surfaces |
| `--ink-charcoal` | `#15171D` | Primary text on warm ivory editorial paper |
| `--ink-slate` | `#595D68` | Muted copy on ivory surfaces |
| `--gold-champagne` | `#C8A25A` | Primary metallic accent, active indicators, capsule trims |
| `--gold-bright` | `#E0C284` | Highlighted metallic bevels, focus states, primary hover sheen |
| `--gold-deep` | `#8F6D2E` | Pressed accents, engraved borders |
| `--silver-restrained` | `#B8BDC7` | Secondary metallic trim, tabular countdown labels |
| `--silver-muted` | `#7A808E` | Subtle hairline borders and secondary controls |
| `--status-unlocked` | `#5F9E78` | Unlocked capsule / healthy check status |
| `--status-warning` | `#C98C42` | Flagged moderation / pending warning |
| `--status-danger` | `#B85858` | Revoked invitation / destructive action |

## 3. Typography

- **Display Serif:** `'Cormorant Garamond', 'Instrument Serif', Georgia, serif`
  - Used for editorial headings, recipient names, New Year greetings, and engraved plaques.
  - Restrained scale: Hero `h1` is `clamp(2.15rem, 3.8vw, 3.6rem)` (`line-height: 1.06`, `letter-spacing: -0.02em`), never consuming the entire viewport.
- **UI Sans:** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
  - Body text (`1rem` / `16px`, minimum `16px` on form inputs to prevent mobile browser zoom), navigation, labels, forms.
- **Tabular Monospace:** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace`
  - Countdown digits (`font-variant-numeric: tabular-nums`), recovery codes, UUIDs, frame-rate telemetry, and admin audit logs.

## 4. Spacing, Borders & Shadows

- **Spacing Scale:** `4px` base grid (`0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`, `3rem`, `4rem`).
- **Border Radius:** Architectural and restrained (`2px` sharp plaques, `4px` inputs/buttons, `8px` primary containers, `9999px` strictly reserved for circular status indicators/close icon buttons).
- **Border Treatment:** Crisp `1px solid` hairlines (`rgba(200, 162, 90, 0.22)` on dark, `rgba(21, 23, 29, 0.14)` on ivory).
- **Shadow Treatment:** Minimal, physical elevation (`0 18px 42px -18px rgba(0, 0, 0, 0.55)`); never layered neon glows.

## 5. Motion Timing & Reduced Motion

- **Tokens:**
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (entrances, overlays, press releases)
  - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` (on-screen layout/view transitions)
  - `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` (sheets and modals)
  - Button press: `120ms` `var(--ease-out)` (`scale(0.985)`)
  - Popovers/menus: `180ms` `var(--ease-out)`
  - Modals/capsule transitions: `260ms–420ms` `var(--ease-drawer)`
- **Hardware Acceleration:** Animates `transform` and `opacity` only; never `transition: all` and never `scale(0)`.
- **Reduced Motion (`prefers-reduced-motion: reduce`):** Replaces translational/3D camera sweeps with gentle opacity crossfades, disables continuous decorative loops, and slows/pauses environmental motion.
- **Pointer Gating:** Hover states gated with `@media (hover: hover) and (pointer: fine)`; mobile/touch uses immediate `:active` feedback and passive golden ripple feedback without a 3D mouse cursor.

## 6. Button & Modal Styles

- **Primary Button:** Metallic champagne gold fill (`#C8A25A`), midnight charcoal ink (`#0B0C10`), subtle top edge highlight, `1px` gold border, `4px` radius.
- **Secondary Button:** Charcoal or translucent architectural frame (`#14171E`), `1px solid rgba(200, 162, 90, 0.32)`, ivory ink (`#F5F0E7`).
- **Ghost / Quiet Link Button:** Hairline underline or muted ivory/silver ink with hover sheen gated to fine pointers.
- **Modals / Drawers:** Native `<dialog>` or ARIA-compliant focus-managed surfaces (`role="dialog"`, `aria-modal="true"`, Escape close, backdrop click close, focus restoration).

## 7. 3D Materials & Lighting

- **Gold:** `MeshPhysicalMaterial` (`#D2AA5E`, `metalness: 0.92`, `roughness: 0.22`, `clearcoat: 0.35`, `clearcoatRoughness: 0.18`).
- **Silver:** `MeshPhysicalMaterial` (`#C6CBD4`, `metalness: 0.9`, `roughness: 0.24`, `clearcoat: 0.25`).
- **Charcoal:** `MeshStandardMaterial` (`#1D2028`, `metalness: 0.45`, `roughness: 0.55`).
- **Glass:** `MeshPhysicalMaterial` (`#EDE7DB`, `metalness: 0.05`, `roughness: 0.08`, `transmission: 0.72`, `ior: 1.48`, `thickness: 0.6`).
- **Ceramic:** `MeshPhysicalMaterial` (`#EFE9DD`, `metalness: 0.04`, `roughness: 0.34`, `clearcoat: 0.45`).

## 8. Responsive Breakpoints

- Mobile: `< 640px` (`100svh` hero, `16px` input font size, safe-area padding, touch ripple feedback, adaptive lower DPR).
- Tablet: `640px – 1023px` (stacked or compact dual-column workspace).
- Desktop / Laptop: `1024px – 1439px` (full split compositions, Chain Spear 3D cursor on fine pointers).
- Large Monitor: `>= 1440px` (framed `max-width: 1360px` container, generous nocturnal depth).
