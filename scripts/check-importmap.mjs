/**
 * scripts/check-importmap.mjs — CI gate: the three version pinned in index.html's
 * importmap must equal the devDependency used by Node for tests/build scripts.
 * Drift here means tests validate a different three than the browser actually runs.
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const html = await readFile(path.join(root, 'index.html'), 'utf8')
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))

const pins = [
  ...html.matchAll(/"three(?:\/[^"]*)?"\s*:\s*"[^"]*three@(\d+\.\d+\.\d+)[^"]*"/g),
].map((m) => m[1])
const unique = [...new Set(pins)]
const dep = pkg.devDependencies?.three

if (unique.length !== 1 || unique[0] !== dep) {
  console.error(
    `three pin mismatch: importmap=${unique.join(',') || '(none)'} devDependencies=${dep ?? '(none)'}`,
  )
  process.exit(1)
}
console.log(`three pin OK: ${dep} (${pins.length} importmap entries)`)
