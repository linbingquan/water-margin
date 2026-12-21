/**
 * test/index.test.mjs — Node-side contract tests for the single-file app.
 *
 * Importing index.js at the top is itself a guard: any top-level DOM access
 * (the exact bug this refactor removed) makes the whole suite fail to load.
 * Run with: npm test  (node --test)
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  CARD_LAYOUT,
  CARD_COUNT,
  TEXTURE,
  CardAssets,
  TextureStore,
  createCardGeometry,
  spinCard,
  ease,
} from '../index.js'

/** Stub front/back pair that records dispose() calls — no DOM, no three texture. */
const stubPair = () => {
  const calls = { front: 0, back: 0 }
  return {
    calls,
    front: { dispose() { calls.front++ } },
    back: { dispose() { calls.back++ } },
  }
}

const fillCache = (store, n, prefix = 'p') => {
  for (let i = 1; i <= n; i++) store.cache.set(`${prefix}${i}`, stubPair())
}

test('shared constants: layout and count are the single source of truth', () => {
  assert.deepEqual(CARD_LAYOUT.canvas, [950, 705])
  assert.deepEqual(CARD_LAYOUT.front, { x: 23, y: 19, w: 441, h: 667 })
  assert.deepEqual(CARD_LAYOUT.back, { x: 487, y: 19, w: 441, h: 667 })
  assert.equal(CARD_COUNT, 108)
})

// ---- TextureStore eviction invariants T1–T4 (from the evict() doc comment) ----

test('T1: plain eviction disposes the oldest unpinned pair, keeps the newest', () => {
  const store = new TextureStore(null)
  fillCache(store, TEXTURE.cacheLimit)
  const oldest = store.cache.entries().next().value[1]
  const incoming = stubPair()
  store.cache.set('incoming', incoming)

  store.evict()

  assert.equal(store.size, TEXTURE.cacheLimit)
  assert.equal(store.cache.has('p1'), false)
  assert.equal(oldest.calls.front, 1)
  assert.equal(oldest.calls.back, 1)
  assert.equal(store.cache.get('incoming'), incoming)
  assert.equal(incoming.calls.front, 0)
})

test('T2: safety valve — newest survives even when every older entry is pinned', () => {
  const store = new TextureStore(null)
  fillCache(store, TEXTURE.cacheLimit + 1)
  for (const pair of store.cache.values()) store.pin(pair)
  const newest = [...store.cache.values()].at(-1)

  store.evict()

  assert.equal(store.size, TEXTURE.cacheLimit + 1)
  assert.equal(newest.calls.front, 0)
  assert.equal(newest.calls.back, 0)
})

test('T3: bind() leaves exactly the bound pair pinned', () => {
  const store = new TextureStore(null)
  const a = stubPair(), b = stubPair(), c = stubPair()
  store.cache.set('a', a)
  store.cache.set('b', b)
  store.cache.set('c', c)
  store.pin(a)
  store.pin(b)

  store.bind(c)

  assert.deepEqual([...store.pinned], [c])
})

test('T4: dispose() clears the cache and pins, disposing every pair', () => {
  const store = new TextureStore(null)
  const a = stubPair(), b = stubPair()
  store.cache.set('a', a)
  store.cache.set('b', b)
  store.pin(a)

  store.dispose()

  assert.equal(store.size, 0)
  assert.equal(store.pinned.size, 0)
  assert.equal(a.calls.front, 1)
  assert.equal(b.calls.back, 1)
})

// ---- geometry ----

test('createCardGeometry: three face groups, normalized UVs', () => {
  const geometry = createCardGeometry({
    width: 1, height: 1.51, thickness: 0.012, bevel: 0.004, cornerRadius: 0.05442,
  })
  assert.equal(geometry.groups.length, 3)
  assert.deepEqual(geometry.groups.map((g) => g.materialIndex), [0, 1, 2])
  for (const g of geometry.groups) assert.ok(g.count > 0)

  const uv = geometry.getAttribute('uv')
  let min = Infinity, max = -Infinity
  for (let i = 0; i < uv.count; i++) {
    min = Math.min(min, uv.getX(i), uv.getY(i))
    max = Math.max(max, uv.getX(i), uv.getY(i))
  }
  assert.ok(min >= -1e-6, `uv min ${min}`)
  assert.ok(max <= 1 + 1e-6, `uv max ${max}`)
  geometry.dispose()
})

// ---- transition ----

test('ease: endpoints and midpoint', () => {
  assert.equal(ease(0), 0)
  assert.equal(ease(1), 1)
  assert.ok(Math.abs(ease(0.5) - 0.5) < 1e-9)
})

test('spinCard: stop() resolves and removes the frame callback', async () => {
  const callbacks = new Set()
  const loop = {
    addFrameCallback(fn) {
      callbacks.add(fn)
      return () => callbacks.delete(fn)
    },
  }
  const mesh = { rotation: { y: 0 } }
  const spin = spinCard({ mesh, loop, from: 0, to: Math.PI * 2, duration: 1000 })
  assert.equal(callbacks.size, 1)

  spin.stop()
  await spin.promise

  assert.equal(callbacks.size, 0)
  assert.equal(mesh.rotation.y, 0)
})

test('spinCard: onSwap fires exactly once at the edge-on angle', async () => {
  const callbacks = new Set()
  const loop = {
    addFrameCallback(fn) {
      callbacks.add(fn)
      return () => callbacks.delete(fn)
    },
  }
  const mesh = { rotation: { y: 0 } }
  let swaps = 0
  const spin = spinCard({
    mesh, loop, from: 0, to: Math.PI * 2,
    swapAt: Math.PI * 1.5, onSwap: () => swaps++, duration: 1000,
  })
  const tick = [...callbacks][0]
  tick(0)
  tick(1000)
  await spin.promise
  assert.equal(swaps, 1)
})

// ---- asset detection fallback ----

test('CardAssets.detect(): failed probes fall back to JPEG sources', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => { throw new Error('offline') }
  try {
    const assets = new CardAssets()
    assert.equal(await assets.detect(10), false)
    assert.equal(assets.thumbsAvailable, false)
    assert.equal(assets.sourceExt, 'jpg')
    assert.equal(assets.listImageUrl(7), './imgs/7.jpg')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('CardAssets.detect(): successful probes enable thumbs and WebP sources', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true })
  try {
    const assets = new CardAssets()
    assert.equal(await assets.detect(10), true)
    assert.equal(assets.thumbsAvailable, true)
    assert.equal(assets.sourceExt, 'webp')
    assert.equal(assets.listImageUrl(7), './thumbs/7.webp')
  } finally {
    globalThis.fetch = originalFetch
  }
})
