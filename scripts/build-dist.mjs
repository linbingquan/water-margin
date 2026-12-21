/**
 * scripts/build-dist.mjs — single entry point for the Pages pipeline:
 * generate every derived asset, run the quality/budget gates, then assemble dist/.
 *
 * deploy.yml only runs `npm run build:dist`; every "what ships" decision lives
 * here, so adding a new asset never touches the workflow again.
 *
 * Usage:
 *   npm install                                    # once; sharp is pinned by package-lock.json
 *   npm run build:dist                             # full pipeline (what CI runs)
 *   node scripts/build-dist.mjs --assemble-only    # reuse existing outputs, just rebuild dist/
 *
 * Steps (order matters):
 *   1. compress-imgs --emit   JPEG → WebP behind the SSIM / colour-drift gate (all-or-nothing)
 *   2. compress-imgs --check  deployed dimension / count / size budget
 *   3. make-thumbs --force    list thumbnails (checkout mtimes are unreliable → always force)
 *   4. make-mascot --force    mascot.png → mascot-256.webp — only when the local-only
 *                             source PNG is present; CI ships the committed webp as-is
 *   5. assemble dist/         ship WebP only; card JPEGs and the mascot source stay out
 *
 * Generators stay standalone CLIs and run as child processes: they own their
 * gates, logs and exit codes (and call process.exit at top level, so importing
 * them would execute them on import). Any non-zero exit aborts the build.
 *
 * Requires Node >= 18.17 (same floor as the sharp-based generators).
 */

import { spawn } from 'node:child_process'
import { cp, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { CARD_LAYOUT } from '../index.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = path.join(root, 'dist')
const assembleOnly = process.argv.includes('--assemble-only')

/** Run a generator CLI with inherited stdio; reject on non-zero exit so CI fails loudly. */
function run(script, ...args) {
  console.log(`\n== ${script} ${args.join(' ')} ==`)
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'scripts', script), ...args], {
      cwd: root,
      stdio: 'inherit',
    })
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`${script} ${args.join(' ')} exited with ${code}`)),
    )
  })
}

async function dirSize(dir) {
  let total = 0
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name)
    total += ent.isDirectory() ? await dirSize(p) : (await stat(p)).size
  }
  return total
}

/** CSS must crop to the same face rect as the app (single source of truth). */
async function checkCssAspect() {
  const css = await readFile(path.join(root, 'style.css'), 'utf8')
  const m = css.match(/aspect-ratio:\s*(\d+)\s*\/\s*(\d+)/)
  const { w, h } = CARD_LAYOUT.front
  if (!m || Number(m[1]) !== w || Number(m[2]) !== h) {
    throw new Error(
      `style.css aspect-ratio ${m ? `${m[1]}/${m[2]}` : '(missing)'} ≠ CARD_LAYOUT.front ${w}/${h}`,
    )
  }
}

async function main() {
  // —— 1–4: generate + gate (--assemble-only skips these for quick local iteration) ——
  if (!assembleOnly) {
    await run('compress-imgs.mjs', '--emit')
    await run('compress-imgs.mjs', '--check')
    await run('make-thumbs.mjs', '--force')
    // mascot.png is a local-only source (gitignored, ~404 KB). When it's present,
    // regenerate the webp from it; when it's absent — i.e. on CI — the committed
    // mascot-256.webp ships as-is (sharp is lockfile-pinned, so it's reproducible).
    const hasMascotSource = await stat(path.join(root, 'assets', 'mascot', 'mascot.png')).then(
      () => true,
      () => false,
    )
    if (hasMascotSource) await run('make-mascot.mjs', '--force')
    else console.log('\n== make-mascot skipped (no local mascot.png; shipping committed mascot-256.webp) ==')
  }

  // —— 5: assemble dist/ ——
  await checkCssAspect()
  // This copy list is the single source of truth for what ships. To ship a new
  // asset, add it here (and only here). Sources never ship: imgs/*.jpg stays in
  // the repo, and assets/mascot/mascot.png is local-only (gitignored) — dist
  // ships the derived mascot-256.webp (~16 KB) that the runtime requests.
  await rm(dist, { recursive: true, force: true })
  await mkdir(path.join(dist, 'imgs'), { recursive: true })
  await mkdir(path.join(dist, 'assets', 'mascot'), { recursive: true })

  for (const file of ['index.html', 'index.js', 'style.css', 'screenshot.webp']) {
    await cp(path.join(root, file), path.join(dist, file))
  }
  for (const dir of ['thumbs', 'fonts']) {
    await cp(path.join(root, dir), path.join(dist, dir), { recursive: true })
  }
  await cp(
    path.join(root, 'assets', 'mascot', 'mascot-256.webp'),
    path.join(dist, 'assets', 'mascot', 'mascot-256.webp'),
  )

  // Same filter as compress-imgs --check: numbered WebP only
  // (legacy 109–114 are JPEG-only and unused at runtime).
  const webps = (await readdir(path.join(root, 'imgs'))).filter((f) => /^\d+\.webp$/.test(f))
  for (const f of webps) await cp(path.join(root, 'imgs', f), path.join(dist, 'imgs', f))

  const bytes = await dirSize(dist)
  console.log(
    `\ndist/ ready: ${webps.length} card WebPs + thumbs + fonts + mascot,` +
      ` ${(bytes / 1048576).toFixed(2)} MiB total`,
  )
}

main().catch((err) => {
  console.error(`\n✗ build-dist: ${err.message}`)
  process.exit(1)
})