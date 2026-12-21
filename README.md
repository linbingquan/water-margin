# 水浒英雄传 - 小浣熊水浒卡 ( Water Margin Heroes · 3D Card Viewer )

Live demo: <https://linbingquan.github.io/water-margin/>

<img src="./screenshot.webp" alt="Water Margin Heroes 3D card viewer screenshot" />

All 108 "Little Raccoon" Water Margin trading cards rendered as rotatable 3D
cards with three.js — flip them to inspect the backs and take WYSIWYG screenshots.

## Quick start

No build step and no runtime dependencies — the app is plain ES modules and
loads three.js from a CDN via an import map. Because ES modules can't be loaded
over `file://`, serve the folder over HTTP. The repo includes a zero-dependency
dev server, so no `npm install` is needed:

```bash
npm run serve              # → http://localhost:8080   (npm run serve -- 3000 for another port)
```

Any static server works too, but prefer this one: it sends `charset=utf-8`, so
opening a source file like `/index.js` directly in a browser won't garble the
Chinese comments.

## Development

Optional — the app runs without any of this. These scripts need dev-only
dependencies (`sharp`, `three`) and are for maintaining/building the project:

```bash
npm install                # once
npm test                   # Node contract tests (node --test)
npm run thumbs             # regenerate list thumbnails from imgs/
npm run check:pins         # import-map three pin == devDependency
npm run build:dist         # assemble the deployable dist/
```

## Documentation

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for features and
implementation details.

## License

- **Code**: MIT — see [LICENSE](LICENSE)
- **Card artwork**: belongs to its original rights holders; used here for
  non-commercial technical showcase only. Please contact the repo owner if
  you are a rights holder and want anything removed.
- **Fonts**: LXGW WenKai TC, SIL Open Font License 1.1 (see `fonts/OFL.txt`)