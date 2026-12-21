/**
 * scripts/serve.mjs — zero-dependency static dev server.
 *
 * Why this exists: simple-http-server (and Python's http.server) serve .js as
 * `text/javascript` with no charset, so opening index.js directly in a browser
 * shows garbled Chinese — the browser guesses a non-UTF-8 encoding. This server
 * declares `; charset=utf-8` on every text type, matching what GitHub Pages sends
 * (`application/javascript; charset=utf-8`). The app itself is unaffected either
 * way (module scripts are UTF-8 by spec); this only fixes viewing source in a tab.
 *
 * Usage:
 *   node scripts/serve.mjs            # http://localhost:8080
 *   node scripts/serve.mjs 3000       # custom port (positional)
 *   PORT=3000 node scripts/serve.mjs  # custom port (env)
 *
 * Stop any other server on the port first (e.g. simple-http-server on 8080).
 */

import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const port = Number(process.argv[2] || process.env.PORT || 8080)

// Text types carry an explicit charset so the browser never has to guess.
// Binary types get no charset (there is no text to decode).
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.wasm': 'application/wasm',
}

const contentType = (file) => MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'

const server = createServer(async (req, res) => {
  // Dev server: never cache, so edits show up on reload.
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed')
    return
  }

  let urlPath
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  } catch {
    res.writeHead(400).end('Bad request')
    return
  }

  // Resolve inside the root only; block ../ traversal.
  const filePath = path.normalize(path.join(root, urlPath))
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    res.writeHead(403).end('Forbidden')
    return
  }

  try {
    let st = await stat(filePath)
    if (st.isDirectory()) {
      const indexPath = path.join(filePath, 'index.html')
      st = await stat(indexPath)
      return send(res, req, indexPath, st)
    }
    if (!st.isFile()) {
      res.writeHead(404).end('Not found')
      return
    }
    send(res, req, filePath, st)
  } catch (err) {
    const code = err.code === 'ENOENT' || err.code === 'ENOTDIR' ? 404 : 500
    res.writeHead(code).end(code === 404 ? 'Not found' : 'Server error')
  }
})

function send(res, req, filePath, st) {
  res.writeHead(200, {
    'Content-Type': contentType(filePath),
    'Content-Length': st.size,
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  createReadStream(filePath).pipe(res)
}

server.listen(port, () => {
  console.log(`Serving ${root}`)
  console.log(`  → http://localhost:${port}/`)
})