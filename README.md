# 水浒英雄传 - 小浣熊水浒卡 ( Water Margin Heroes · 3D Card Viewer )

Live demo: <https://linbingquan.github.io/water-margin/>

<img src="./screenshot.webp" alt="Water Margin Heroes 3D card viewer screenshot" />

All 108 "Little Raccoon" Water Margin trading cards rendered as rotatable 3D
cards with three.js — flip them to inspect the backs and take WYSIWYG screenshots.

## Quick start

No build step and no npm dependencies. ES modules can't be loaded over
`file://`, so serve the folder with any static server, e.g.:

```bash
python3 -m http.server 5173
```

Then open <http://localhost:5173>.

## Documentation

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for features and
implementation details.

## License

- **Code**: MIT — see [LICENSE](LICENSE)
- **Card artwork**: belongs to its original rights holders; used here for
  non-commercial technical showcase only. Please contact the repo owner if
  you are a rights holder and want anything removed.
- **Fonts**: LXGW WenKai TC, SIL Open Font License 1.1 (see `fonts/OFL.txt`)