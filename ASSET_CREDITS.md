# Asset Credits & Licensing — Wish You a Happy New Year 2027

## 1. Typography

- **Dafora Display Font** (`public/fonts/Dafora.otf`)
  - Creator: Slide Shoot Type (`https://slideshootype.com/dafora-sans-serif-font/`)
  - License note from `Dafora.txt`: Free demo font for **personal use only**; a full/commercial or corporate license from Slide Shoot Type is required prior to commercial distribution.
- **Plus Jakarta Sans** & **JetBrains Mono** & **Cormorant Garamond**
  - Loaded via Google Fonts stylesheet fallback in `index.html` under their respective open font licenses.

## 2. 3D Models (Sketchfab Integration)

Loaders, attributions, and optimization pipelines (`DRACOLoader` + `MeshoptDecoder`) are configured in `src/client/three/assets.ts` and `src/shared/constants.ts`:

1. **`...Fire in the sky`** (`public/models/fire-in-the-sky.glb` — not bundled locally)
   - Creator: WON (`won1`) — `https://sketchfab.com/won1`
   - Source: `https://sketchfab.com/3d-models/fire-in-the-sky-06d903f5dc5245699adf38192f77fbb6`
   - License: Creative Commons Attribution 4.0 (`https://creativecommons.org/licenses/by/4.0/`)
   - Status: Sketchfab's authenticated download API returned `HTTP 401` without login, so no local `.glb` is committed. The procedural champagne midnight horizon shader + starlight field renders cleanly as the active backdrop until a permitted `.glb` export is placed in `public/models/`.

2. **`Chain Spear`** (`public/models/chain-spear.glb` — not bundled locally)
   - Uploader / Port: photon (`Professor_E12`) — `https://sketchfab.com/Professor_E12` (SFM port from *Doom: The Dark Ages*)
   - Source: `https://sketchfab.com/3d-models/chain-spear-529b62e289264c44840072248281334a`
   - License: Creative Commons Attribution 4.0 (`https://creativecommons.org/licenses/by/4.0/`)
   - Status: `HTTP 401` on unauthenticated Sketchfab download; cursor rendering cleanly preserves native OS pointer behavior and interactive hover/touch feedback until an authorized `.glb` is supplied.
