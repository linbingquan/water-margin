/**
 * scripts/compress-imgs.mjs — build-time generator: emits imgs/*.webp from the
 * committed JPEG sources behind a quality gate. Sources are never removed.
 *
 * Usage:
 *   npm install                               # once; sharp is pinned by package-lock.json
 *   node scripts/compress-imgs.mjs           # dry run: encode + verify + report; imgs/ untouched
 *   node scripts/compress-imgs.mjs --emit    # write {id}.webp next to the {id}.jpg sources (kept)
 *   node scripts/compress-imgs.mjs --check   # CI guard: dimensions / count / size budget
 *
 * Invariants — CARD_LAYOUT / CARD_COUNT are imported from index.js, so there is a
 *   single source of truth; no duplicated crop/count constants to keep in sync.
 *   No resize/crop/rotate. Gate per face vs the committed JPEG: SSIM >= 0.98 and
 *   |Δ channel mean| <= 2/255. Nothing is written unless EVERY file passes — no
 *   half-emitted states. Requires Node >= 18.17.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { CARD_LAYOUT, CARD_COUNT } from '../index.js'

let sharp
try {
  sharp = (await import('sharp')).default
} catch {
  console.error('Missing sharp. Run first: npm install')
  process.exit(1)
}

const CANVAS = CARD_LAYOUT.canvas
const FACES = { front: CARD_LAYOUT.front, back: CARD_LAYOUT.back }
const QUALITIES = [85, 90, 95]
const SSIM_MIN = 0.98, DRIFT_MAX = 2
// imgs/109–114.jpg are legacy 573×420 scans, unused at runtime and outside the
// CARD_LAYOUT invariant — deliberately left as JPEG, not migrated.
const EXPECTED_COUNT = CARD_COUNT
const BUDGET_TOTAL = 15 * 1048576, BUDGET_FILE = 300 * 1024
const CONCURRENCY = 4

const root = fileURLToPath(new URL('..', import.meta.url))
const imgsDir = path.join(root, 'imgs')
const emit = process.argv.includes('--emit')
const check = process.argv.includes('--check')

const faceRaw = (input, r) =>
  sharp(input)
    .extract({ left: r.x, top: r.y, width: r.w, height: r.h })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

const luma = (d) => {
  const y = new Float64Array(d.length / 3)
  for (let i = 0, j = 0; i < y.length; i++, j += 3)
    y[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2]
  return y
}
const means = (d) => {
  const s = [0, 0, 0]
  for (let j = 0; j < d.length; j += 3) {
    s[0] += d[j]
    s[1] += d[j + 1]
    s[2] += d[j + 2]
  }
  return s.map((v) => v / (d.length / 3))
}

/** Mean SSIM, 8×8 windows stride 4 (Wang et al.), on BT.601 luma. */
function ssim(a, b, w, h) {
  const C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2
  let total = 0, n = 0
  for (let y0 = 0; y0 + 8 <= h; y0 += 4)
    for (let x0 = 0; x0 + 8 <= w; x0 += 4) {
      let ma = 0, mb = 0
      for (let dy = 0; dy < 8; dy++) {
        const r = (y0 + dy) * w + x0
        for (let dx = 0; dx < 8; dx++) {
          ma += a[r + dx]
          mb += b[r + dx]
        }
      }
      ma /= 64
      mb /= 64
      let va = 0, vb = 0, cov = 0
      for (let dy = 0; dy < 8; dy++) {
        const r = (y0 + dy) * w + x0
        for (let dx = 0; dx < 8; dx++) {
          const da = a[r + dx] - ma, db = b[r + dx] - mb
          va += da * da
          vb += db * db
          cov += da * db
        }
      }
      va /= 63
      vb /= 63
      cov /= 63
      total += ((2 * ma * mb + C1) * (2 * cov + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2))
      n++
    }
  return total / n
}

async function encodeOne(file) {
  const id = path.basename(file, '.jpg')
  const jpg = await readFile(path.join(imgsDir, file))
  const meta = await sharp(jpg).metadata()
  if (meta.width !== CANVAS[0] || meta.height !== CANVAS[1])
    throw new Error(`${file}: ${meta.width}×${meta.height} ≠ 950×705`)
  const base = {}
  for (const [k, r] of Object.entries(FACES)) base[k] = await faceRaw(jpg, r)

  for (const q of QUALITIES) {
    let pipe = sharp(jpg)
    if (meta.icc) pipe = pipe.withMetadata() // never silently drop a source ICC profile
    const out = await pipe.webp({ quality: q, effort: 6, smartSubsample: true }).toBuffer()
    if (out.length >= jpg.length) continue // per-file "never larger" guard
    let minS = 1, maxD = 0
    for (const [k, r] of Object.entries(FACES)) {
      const { data, info } = await faceRaw(out, r)
      minS = Math.min(minS, ssim(luma(base[k].data), luma(data), info.width, info.height))
      const m0 = means(base[k].data), m1 = means(data)
      maxD = Math.max(maxD, ...m0.map((v, i) => Math.abs(v - m1[i])))
    }
    if (minS >= SSIM_MIN && maxD <= DRIFT_MAX)
      return { id, before: jpg.length, after: out.length, q, minS, maxD, buf: out }
  }
  throw new Error(`${file}: no quality in [${QUALITIES}] passed the gate — manual review`)
}

async function pool(items, limit, worker) {
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) await worker(items[i++])
    }),
  )
}

if (check) {
  const files = (await readdir(imgsDir)).filter((f) => /^\d+\.webp$/.test(f))
  let total = 0
  const bad = []
  if (files.length !== EXPECTED_COUNT) bad.push(`count ${files.length} ≠ ${EXPECTED_COUNT}`)
  for (const f of files) {
    const buf = await readFile(path.join(imgsDir, f))
    total += buf.length
    const m = await sharp(buf).metadata()
    if (m.width !== CANVAS[0] || m.height !== CANVAS[1]) bad.push(`${f}: wrong dimensions`)
    if (buf.length > BUDGET_FILE) bad.push(`${f}: ${Math.round(buf.length / 1024)} KB > budget`)
  }
  if (total > BUDGET_TOTAL) bad.push(`total ${(total / 1048576).toFixed(1)} MiB > budget`)
  console.log(bad.length ? bad.join('\n') : `imgs OK: ${files.length} files, ${(total / 1048576).toFixed(2)} MiB`)
  process.exit(bad.length ? 1 : 0)
}

const files = (await readdir(imgsDir))
  .filter((f) => /^\d+\.jpg$/.test(f))
  .sort((a, b) => parseInt(a) - parseInt(b))
if (!files.length) {
  console.log('No .jpg sources found — already migrated?')
  process.exit(0)
}

const results = [], failures = [], skipped = []
await pool(files, CONCURRENCY, async (f) => {
  try {
    const meta = await sharp(await readFile(path.join(imgsDir, f))).metadata()
    if (meta.width !== CANVAS[0] || meta.height !== CANVAS[1]) {
      skipped.push(`${f} (${meta.width}×${meta.height})`)
      return
    }
    results.push(await encodeOne(f))
  } catch (e) {
    failures.push(e.message)
  }
})
results.sort((a, b) => a.id - b.id)
for (const r of results)
  console.log(
    `${r.id.padStart(3)}  ${(r.before / 1024).toFixed(0)}→${(r.after / 1024).toFixed(0)} KB` +
      `  (-${(100 - (r.after / r.before) * 100).toFixed(0)}%)  q${r.q}  ssim≥${r.minS.toFixed(4)}  Δmean≤${r.maxD.toFixed(2)}`,
  )
if (skipped.length)
  console.log(`Skipped (non-standard geometry, unused at runtime): ${skipped.join(', ')}`)
const before = results.reduce((s, r) => s + r.before, 0), after = results.reduce((s, r) => s + r.after, 0)
console.log(
  `\n${results.length}/${files.length - skipped.length} passed: ${(before / 1048576).toFixed(2)} → ${(after / 1048576).toFixed(2)} MiB (-${(100 - (after / before) * 100).toFixed(1)}%)`,
)
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

if (emit) {
  for (const r of results) await writeFile(path.join(imgsDir, `${r.id}.webp`), r.buf)
  console.log('Emitted WebP alongside JPEG sources (sources kept).')
} else console.log('Dry run only — re-run with --emit to write.')
