# Architecture

Implementation details for the Water Margin 3D card viewer.

## Features

- **3D cards** with clearcoat sheen, thickness and bevels; drag to rotate, scroll to zoom
- **Flip transitions** when switching cards
- **WYSIWYG screenshot**: one-click PNG of the live view at window size × devicePixelRatio (transparent background)
- **Zero build, zero runtime dependencies**: plain ES modules, deploys to GitHub Pages as-is (devDependencies are build/test-only)
- **Responsive & keyboard accessible**: list supports arrow keys / Home / End, toolbar is Tab-focusable
- **Single-file by design**: one `index.js`, no build step; a `typeof document` entry
  guard and lazy browser-only calls keep it importable by Node for scripts and tests

## How it works

- **Single source of truth.** `CARD_LAYOUT` / `CARD_COUNT` live in `index.js` and
  are imported by the crop scripts; `npm test` imports that same file under Node,
  so a reintroduced top-level DOM side effect breaks CI. `scripts/check-importmap.mjs`
  keeps the importmap's three pin equal to the devDependency used by tests.

- **Normalized scans, shared geometry.** Each scan in `imgs/` pairs a card
  face and back on a fixed 950×705 canvas, so every card shares one set of
  geometry constants (`CARD_LAYOUT` in `index.js`). 3D textures and list
  thumbnails are both cropped from the source at runtime — no magic
  repeat/offset/center numbers. Scans are committed as JPEG — the single
  source of truth; the Pages build emits WebP next to them behind a per-face
  SSIM / colour-drift quality gate (`scripts/compress-imgs.mjs --emit`, with
  `--check` guarding the deployed size), and the site ships WebP only.
  Fresh clones fall back to the JPEG sources automatically (runtime HEAD
  probe, same as for `thumbs/`). `imgs/109–114.jpg` are legacy 573×420
  scans, unused at runtime, kept as-is.
- **Geometry grouped by face normals.** The card is built with
  `ExtrudeGeometry`, then regrouped by triangle normal (front / back / edges)
  with UVs normalized to `[0,1]`, so changing bevels or corner segments never
  misaligns the textures.
- **Bounded texture memory.** Old textures are released on card switch; an LRU
  cache keeps at most 8 cards, avoiding hundreds of MB of VRAM after
  browsing all 108.
- **Lighting calibrated to "diffuse ≈ 1".** Card-face means stay within 5% of
  the printed scans. Deliberately **no environment map**: `RoomEnvironment`
  adds a uniform white specular sheen on the clearcoat that lifts G/B by 50%+
  and washes the image out.
- **WebGPU with WebGL2 fallback** (`WebGPURenderer`); verified in Chromium.