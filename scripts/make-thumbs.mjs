/**
 * scripts/make-thumbs.mjs — generate list thumbnails (run before local preview & at CI
 * deploy time; outputs are not committed)
 *
 * Usage:
 *   npm install                    # once; sharp is pinned by package-lock.json
 *   node scripts/make-thumbs.mjs   # add --force after changing width/quality params
 *
 * Input: imgs/1.jpg … 108.jpg (normalized scans, 950×705, front/back same size)
 * Output: thumbs/{id}.webp — cropped to the card face first, then scaled; list tiles fill directly
 * Idempotent: skips outputs that exist and are not older than the source by default;
 * --force regenerates everything.
 *
 * Requires Node ≥ 18.17 (sharp 0.33 minimum).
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

// —— Crop constants: keep in sync with CARD_LAYOUT / CARD_COUNT in index.js ——
// (index.js imports three at the top; a Node script can't import it directly, so this is duplicated)
const CARD_COUNT = 108
const CANVAS = [950, 705]
const FRONT = { x: 23, y: 19, w: 441, h: 667 }

const THUMB_WIDTH = 360 // plenty for ~180px columns on retina; drop to 300 to save more
const QUALITY = 75
const CONCURRENCY = 6

const root = fileURLToPath(new URL('..', import.meta.url))
const imgsDir = path.join(root, 'imgs')
const outDir = path.join(root, 'thumbs')
const force = process.argv.includes('--force')

const tally = { made: 0, skipped: 0, failed: 0, bytes: 0 }

async function makeOne(id) {
  const src = path.join(imgsDir, `${id}.jpg`)
  const out = path.join(outDir, `${id}.webp`)
  try {
    const srcStat = await stat(src)
    if (!force) {
      const outStat = await stat(out).catch(() => null)
      if (outStat && outStat.mtimeMs >= srcStat.mtimeMs) {
        tally.skipped++
        tally.bytes += outStat.size
        return
      }
    }

    const img = sharp(src)
    const meta = await img.metadata()
    if (meta.width !== CANVAS[0] || meta.height !== CANVAS[1]) {
      throw new Error(`Scan is ${meta.width}×${meta.height} ≠ ${CANVAS.join('×')}; crop constants do not apply`)
    }

    await img
      .extract({ left: FRONT.x, top: FRONT.y, width: FRONT.w, height: FRONT.h })
      .resize({ width: THUMB_WIDTH })
      .webp({ quality: QUALITY, effort: 6 })
      .toFile(out)

    const { size } = await stat(out)
    tally.made++
    tally.bytes += size
    console.log(`  ${String(id).padStart(3, '0')}  ${(size / 1024).toFixed(1)} KB`)
  } catch (err) {
    tally.failed++
    console.error(`✗ ${id}.jpg → ${err.message}`)
  }
}

async function pool(items, limit, worker) {
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) await worker(items[cursor++])
  })
  await Promise.all(runners)
}

await mkdir(outDir, { recursive: true })
console.log(`Generating thumbnails: ${THUMB_WIDTH}px WebP q${QUALITY}${force ? ' (--force)' : ''}`)
const t0 = Date.now()
await pool(Array.from({ length: CARD_COUNT }, (_, i) => i + 1), CONCURRENCY, makeOne)

console.log(`\nDone: generated ${tally.made}, skipped ${tally.skipped}, failed ${tally.failed}`)
console.log(
  `thumbs/: ${CARD_COUNT - tally.failed} images, ${(tally.bytes / 1048576).toFixed(2)} MB total,` +
    ` took ${((Date.now() - t0) / 1000).toFixed(1)}s`,
)
console.log('thumbs/ is generated output and is not committed; run this script before local preview — CI generates it at deploy time.')
if (tally.failed) process.exit(1)
