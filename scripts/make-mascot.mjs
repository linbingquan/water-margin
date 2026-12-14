/**
 * scripts/make-mascot.mjs — build the committed mascot asset from the
 * transparent-background source PNG:
 *   source:  assets/mascot/mascot.png      (~768px, ~404 KB, LOCAL ONLY — gitignored)
 *   derived: assets/mascot/mascot-256.webp (~16 KB, committed; the runtime asset)
 *
 * Keep a backup of the source PNG (e.g. attach it to a GitHub release): the
 * repo only carries the 16 KB webp, so the source is unrecoverable if lost.
 * build-dist.mjs skips this step when the source is absent (CI ships the
 * committed webp); running this script manually without it exits with an error.
 *
 * Why 256: the largest mascot surface is the 128 CSS px loading overlay
 * (@2x = 256 device px); tile stamp / plate icon are 34 CSS px (@2x = 68).
 * One 256px WebP covers every surface at ~1/4 the bytes of a 256px PNG
 * (15.6 vs 64 KB) — and the mascot is preloaded with fetchpriority=high,
 * so those bytes sit on the critical path.
 *
 * The derived WebP is committed (not gitignored) so local zero-build preview
 * works without running any generator; CI regenerates it via build-dist.mjs
 * anyway, so a stale copy can never ship.
 *
 * Usage:
 *   npm install                              # once; sharp is pinned by package-lock.json
 *   node scripts/make-mascot.mjs             # regenerate only when mascot.png is newer
 *   node scripts/make-mascot.mjs --force     # always regenerate (what CI runs)
 *
 * Background removal for a new mascot, e.g.:
 *   pip install rembg && rembg i mascot-raw.png assets/mascot/mascot.png
 *
 * Requires Node >= 18.17 (sharp minimum).
 */

import { mkdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

let sharp
try {
  sharp = (await import('sharp')).default
} catch {
  console.error('Missing sharp. Run first: npm install')
  process.exit(1)
}

const SIZE = 256
const QUALITY = 85
const root = fileURLToPath(new URL('..', import.meta.url))
const src = path.join(root, 'assets', 'mascot', 'mascot.png')
const out = path.join(root, 'assets', 'mascot', `mascot-${SIZE}.webp`)
const force = process.argv.includes('--force')

await mkdir(path.dirname(out), { recursive: true })

const srcStat = await stat(src).catch(() => null)
if (!srcStat) {
  console.error(
    'mascot.png not found — it is a local-only source (gitignored).\n' +
      'Restore it from your backup, or just rely on the committed mascot-256.webp.',
  )
  process.exit(1)
}
const outStat = await stat(out).catch(() => null)
if (!force && outStat && outStat.mtimeMs >= srcStat.mtimeMs) {
  console.log(`skip: ${path.relative(root, out)} up to date (${(outStat.size / 1024).toFixed(1)} KB)`)
  process.exit(0)
}

const meta = await sharp(src).metadata()
if (!meta.hasAlpha) {
  console.error('mascot.png has no alpha channel — remove the flat background first (rembg / floodfill).')
  process.exit(1)
}

const info = await sharp(src)
  .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .webp({ quality: QUALITY, effort: 6, alphaQuality: 92 })
  .toFile(out)

console.log(`${path.relative(root, out)}  ${(info.size / 1024).toFixed(1)} KB  (${SIZE}x${SIZE} webp q${QUALITY})`)
console.log('Commit the regenerated webp alongside mascot.png.')