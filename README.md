# 水浒英雄传 - 小浣熊水浒卡 ( Water Margin Heroes · 3D Card Viewer )

Live demo: <https://linbingquan.github.io/water-margin/>

<img src="./screenshot.webp" alt="Water Margin Heroes 3D card viewer screenshot" />

All 108 "Little Raccoon" Water Margin trading cards rendered as rotatable 3D
cards with three.js — flip them to inspect the backs and take WYSIWYG screenshots.

## Features

- **3D cards** with clearcoat sheen, thickness and bevels; drag to rotate, scroll to zoom
- **Flip transitions** when switching cards
- **WYSIWYG screenshot**: one-click PNG of the live view at window size × devicePixelRatio (transparent background)
- **Zero build, zero dependencies**: plain ES modules, deploys to GitHub Pages as-is
- **Responsive & keyboard accessible**: list supports arrow keys / Home / End, toolbar is Tab-focusable

## Quick start

No build step and no npm dependencies. ES modules can't be loaded over
`file://`, so serve the folder with any static server, e.g.:

```bash
python3 -m http.server 5173
```

Then open <http://localhost:5173>.

## How it works

- **Normalized scans, shared geometry.** Each scan in `imgs/` pairs a card
  face and back on a fixed 950×705 canvas, so every card shares one set of
  geometry constants (`CARD_LAYOUT` in `src/config.js`). 3D textures and list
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

## License

Card artwork belongs to its original authors; this project is for showcase
purposes only.