/**
 * Water Margin Heroes · Xiao Huan Xiong trading cards — index.js
 *
 * Single-file contract — deliberate, not a stopgap: the app ships as one readable
 * module with no build step. Three rules keep it that way:
 *   1. No top-level DOM access. Browser-only calls are lazy or runtime-only, so
 *      Node can import this file for build scripts and tests; the import itself
 *      is a CI guard against someone reintroducing a top-level DOM side effect.
 *   2. The entry point is guarded by `typeof document !== 'undefined'` so the
 *      browser self-starts exactly as before while Node imports stay inert.
 *   3. Pure data and classes are exported for scripts/tests; exporting has no
 *      side effect under <script type="module">, so browser behavior is unchanged.
 *
 * Dependencies: three only (importmap points at a CDN, see index.html); images load from ./imgs/ or ./thumbs/ when present.
 */

import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Shape,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu'

/* ==========================================================================
   config — all tunable parameters live here; no scattered magic numbers
   ========================================================================== */

/** Card geometry (world units). Width fixed at 1; height follows the card aspect. */
const CARD = {
  width: 1,
  /** Real cards are thin; slightly thickened so the 3D depth reads */
  thickness: 0.012,
  bevel: 0.004,
  /** Corner radius as a fraction of card width (fitted to the scans) */
  cornerRadiusRatio: 0.05442,
}

/** Shared geometry for the normalized scans: canvas size and front/back face rects */
export const CARD_LAYOUT = {
  canvas: [950, 705],
  front: { x: 23, y: 19, w: 441, h: 667 },
  back: { x: 487, y: 19, w: 441, h: 667 },
}

const CAMERA = { fov: 42, distance: 2.7, near: 0.1, far: 50 }

const RENDERER = {
  /** Pixel-ratio cap so 3x screens don't double the render load */
  maxPixelRatio: 2,
  antialias: true,
}

/**
 * Lights are calibrated so total diffuse ≈ 1 (card-face mean within 5% of the printed scans).
 * Deliberately no environment map: RoomEnvironment adds a uniform white highlight over the
 * clearcoat layer, lifting G/B by 50%+ and washing the image out (measured saturation 104 with
 * env light vs 109/115 without). Highlights come from directional lights instead. This
 * conclusion comes from measurements — don't change it lightly.
 */
const LIGHTS = {
  ambient: 1.4,
  key: { color: 0xfff4e6, intensity: 2.2, position: [2.6, 3.0, 4.0] },
  rim: { color: 0x9fc0ff, intensity: 0.6, position: [-3.2, -1.0, -2.2] },
}

const MATERIAL = {
  clearcoat: 0.35,
  clearcoatRoughness: 0.25,
  roughness: 0.7,
  metalness: 0,
  edgeColor: 0xefe7d6,
}

/** Resting pose: slight rotation so thickness and highlights are visible */
const POSE = { rotateY: -0.42, rotateX: 0.06 }

/** Pointer parallax: amplitude (radians) and spring time constant (ms) */
const PARALLAX = { rotateX: 0.05, rotateY: 0.1, smoothMs: 90 }

export const TEXTURE = { width: 900, cacheLimit: 8, maxAnisotropy: 16 }

/** Full-turn duration of the flip animation (ms); half turns scale proportionally */
const TRANSITION = { duration: 620 }

const SCREENSHOT = { namePrefix: '水浒英雄传' }

const TAU = Math.PI * 2

/* ==========================================================================
   data/heroes — the 108 heroes in novel ranking (id 1 = Song Jiang … id 108 = Duan Jingzhu)
   ========================================================================== */

const HEROES = [
  // ---------- 36 Heavenly Spirits (Tiangang) ----------
  { star: '天魁星', nickname: '呼保义', name: '宋江' },
  { star: '天罡星', nickname: '玉麒麟', name: '卢俊义' },
  { star: '天机星', nickname: '智多星', name: '吴用' },
  { star: '天闲星', nickname: '入云龙', name: '公孙胜' },
  { star: '天勇星', nickname: '大刀', name: '关胜' },
  { star: '天雄星', nickname: '豹子头', name: '林冲' },
  { star: '天猛星', nickname: '霹雳火', name: '秦明' },
  { star: '天威星', nickname: '双鞭', name: '呼延灼' },
  { star: '天英星', nickname: '小李广', name: '花荣' },
  { star: '天贵星', nickname: '小旋风', name: '柴进' },
  { star: '天富星', nickname: '扑天雕', name: '李应' },
  { star: '天满星', nickname: '美髯公', name: '朱仝' },
  { star: '天孤星', nickname: '花和尚', name: '鲁智深' },
  { star: '天伤星', nickname: '行者', name: '武松' },
  { star: '天立星', nickname: '双枪将', name: '董平' },
  { star: '天捷星', nickname: '没羽箭', name: '张清' },
  { star: '天暗星', nickname: '青面兽', name: '杨志' },
  { star: '天佑星', nickname: '金枪手', name: '徐宁' },
  { star: '天空星', nickname: '急先锋', name: '索超' },
  { star: '天速星', nickname: '神行太保', name: '戴宗' },
  { star: '天异星', nickname: '赤发鬼', name: '刘唐' },
  { star: '天杀星', nickname: '黑旋风', name: '李逵' },
  { star: '天微星', nickname: '九纹龙', name: '史进' },
  { star: '天究星', nickname: '没遮拦', name: '穆弘' },
  { star: '天退星', nickname: '插翅虎', name: '雷横' },
  { star: '天寿星', nickname: '混江龙', name: '李俊' },
  { star: '天剑星', nickname: '立地太岁', name: '阮小二' },
  { star: '天竟星', nickname: '船火儿', name: '张横' },
  { star: '天罪星', nickname: '短命二郎', name: '阮小五' },
  { star: '天损星', nickname: '浪里白条', name: '张顺' },
  { star: '天败星', nickname: '活阎罗', name: '阮小七' },
  { star: '天牢星', nickname: '病关索', name: '杨雄' },
  { star: '天慧星', nickname: '拼命三郎', name: '石秀' },
  { star: '天暴星', nickname: '两头蛇', name: '解珍' },
  { star: '天哭星', nickname: '双尾蝎', name: '解宝' },
  { star: '天巧星', nickname: '浪子', name: '燕青' },
  // ---------- 72 Earthly Fiends (Disha) ----------
  { star: '地魁星', nickname: '神机军师', name: '朱武' },
  { star: '地煞星', nickname: '镇三山', name: '黄信' },
  { star: '地勇星', nickname: '病尉迟', name: '孙立' },
  { star: '地杰星', nickname: '丑郡马', name: '宣赞' },
  { star: '地雄星', nickname: '井木犴', name: '郝思文' },
  { star: '地威星', nickname: '百胜将', name: '韩滔' },
  { star: '地英星', nickname: '天目将', name: '彭玘' },
  { star: '地奇星', nickname: '圣水将', name: '单廷珪' },
  { star: '地猛星', nickname: '神火将', name: '魏定国' },
  { star: '地文星', nickname: '圣手书生', name: '萧让' },
  { star: '地正星', nickname: '铁面孔目', name: '裴宣' },
  { star: '地阔星', nickname: '摩云金翅', name: '欧鹏' },
  { star: '地阖星', nickname: '火眼狻猊', name: '邓飞' },
  { star: '地强星', nickname: '锦毛虎', name: '燕顺' },
  { star: '地暗星', nickname: '锦豹子', name: '杨林' },
  { star: '地轴星', nickname: '轰天雷', name: '凌振' },
  { star: '地会星', nickname: '神算子', name: '蒋敬' },
  { star: '地佐星', nickname: '小温侯', name: '吕方' },
  { star: '地佑星', nickname: '赛仁贵', name: '郭盛' },
  { star: '地灵星', nickname: '神医', name: '安道全' },
  { star: '地兽星', nickname: '紫髯伯', name: '皇甫端' },
  { star: '地微星', nickname: '矮脚虎', name: '王英' },
  { star: '地慧星', nickname: '一丈青', name: '扈三娘' },
  { star: '地暴星', nickname: '丧门神', name: '鲍旭' },
  { star: '地然星', nickname: '混世魔王', name: '樊瑞' },
  { star: '地猖星', nickname: '毛头星', name: '孔明' },
  { star: '地狂星', nickname: '独火星', name: '孔亮' },
  { star: '地飞星', nickname: '八臂哪吒', name: '项充' },
  { star: '地走星', nickname: '飞天大圣', name: '李衮' },
  { star: '地巧星', nickname: '玉臂匠', name: '金大坚' },
  { star: '地明星', nickname: '铁笛仙', name: '马麟' },
  { star: '地进星', nickname: '出洞蛟', name: '童威' },
  { star: '地退星', nickname: '翻江蜃', name: '童猛' },
  { star: '地满星', nickname: '玉幡竿', name: '孟康' },
  { star: '地遂星', nickname: '通臂猿', name: '侯健' },
  { star: '地周星', nickname: '跳涧虎', name: '陈达' },
  { star: '地隐星', nickname: '白花蛇', name: '杨春' },
  { star: '地异星', nickname: '白面郎君', name: '郑天寿' },
  { star: '地理星', nickname: '九尾龟', name: '陶宗旺' },
  { star: '地俊星', nickname: '铁扇子', name: '宋清' },
  { star: '地乐星', nickname: '铁叫子', name: '乐和' },
  { star: '地捷星', nickname: '花项虎', name: '龚旺' },
  { star: '地速星', nickname: '中箭虎', name: '丁得孙' },
  { star: '地镇星', nickname: '小遮拦', name: '穆春' },
  { star: '地稽星', nickname: '操刀鬼', name: '曹正' },
  { star: '地魔星', nickname: '云里金刚', name: '宋万' },
  { star: '地妖星', nickname: '摸着天', name: '杜迁' },
  { star: '地幽星', nickname: '病大虫', name: '薛永' },
  { star: '地伏星', nickname: '金眼彪', name: '施恩' },
  { star: '地空星', nickname: '小霸王', name: '周通' },
  { star: '地僻星', nickname: '打虎将', name: '李忠' },
  { star: '地全星', nickname: '鬼脸儿', name: '杜兴' },
  { star: '地孤星', nickname: '金钱豹子', name: '汤隆' },
  { star: '地角星', nickname: '独角龙', name: '邹润' },
  { star: '地短星', nickname: '出林龙', name: '邹渊' },
  { star: '地藏星', nickname: '笑面虎', name: '朱富' },
  { star: '地囚星', nickname: '旱地忽律', name: '朱贵' },
  { star: '地平星', nickname: '铁臂膊', name: '蔡福' },
  { star: '地损星', nickname: '一枝花', name: '蔡庆' },
  { star: '地奴星', nickname: '催命判官', name: '李立' },
  { star: '地察星', nickname: '青眼虎', name: '李云' },
  { star: '地恶星', nickname: '没面目', name: '焦挺' },
  { star: '地丑星', nickname: '石将军', name: '石勇' },
  { star: '地数星', nickname: '小尉迟', name: '孙新' },
  { star: '地阴星', nickname: '母大虫', name: '顾大嫂' },
  { star: '地刑星', nickname: '菜园子', name: '张青' },
  { star: '地壮星', nickname: '母夜叉', name: '孙二娘' },
  { star: '地劣星', nickname: '活闪婆', name: '王定六' },
  { star: '地健星', nickname: '险道神', name: '郁保四' },
  { star: '地耗星', nickname: '白日鼠', name: '白胜' },
  { star: '地贼星', nickname: '鼓上蚤', name: '时迁' },
  { star: '地狗星', nickname: '金毛犬', name: '段景住' },
]

/** Derived from the hero list — no independent magic number to keep in sync. */
export const CARD_COUNT = HEROES.length

/* ==========================================================================
   utils
   ========================================================================== */

const $ = (selector) => document.querySelector(selector)
const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

// Lazy: matchMedia is browser-only. Keeping the call at runtime (all six callers
// are inside event handlers/animations) makes this module importable by Node.
let motionQuery = null
const reducedMotion = () =>
  (motionQuery ??= matchMedia('(prefers-reduced-motion: reduce)')).matches

function loadImage(url, priority = 'auto') {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.fetchPriority = priority // ignored by browsers that don't support it
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`图片加载失败：${url}`))
    img.src = url
  })
}

/** Rounded-rect path (falls back to arcTo when roundRect is unavailable, for old Safari) */
function roundedRectPath(ctx, x, y, w, h, r) {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    return
  }
  r = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/* ==========================================================================
   core/assets — card asset URLs and shared geometry constants
   ========================================================================== */

export class CardAssets {
  constructor() {
    // decided by detect() before the gallery renders
    this.thumbsAvailable = false
    this.sourceExt = 'jpg' // fresh clones ship JPEG sources; deploy builds probe to WebP
  }

  sourceUrl(id) {
    return `./imgs/${id}.${this.sourceExt}`
  }

  thumbUrl(id) {
    return `./thumbs/${id}.webp`
  }

  /**
   * One-shot probe before the gallery renders (both HEADs in parallel):
   *  - deployed builds ship thumbs/ + imgs/*.webp → pre-cropped thumbs, WebP sources;
   *  - fresh local clones (JPEG sources, no thumbs/) → fall back: list uses the
   *    JPEG originals (Gallery CSS-crops them), "open original" links stay .jpg.
   * One probe decides all cards — no per-image 404s, never keeps the gallery waiting long.
   */
  async detect(timeoutMs = 2500) {
    const probe = async (url) => {
      try {
        const ctrl = new AbortController()
        const timer = setTimeout(() => ctrl.abort(), timeoutMs)
        const res = await fetch(url, { method: 'HEAD', signal: ctrl.signal })
        clearTimeout(timer)
        return res.ok
      } catch {
        return false
      }
    }
    const [thumbs, webp] = await Promise.all([probe(this.thumbUrl(1)), probe('./imgs/1.webp')])
    this.thumbsAvailable = thumbs
    this.sourceExt = webp ? 'webp' : 'jpg'
    return this.thumbsAvailable
  }

  listImageUrl(id) {
    return this.thumbsAvailable ? this.thumbUrl(id) : this.sourceUrl(id)
  }

  get listNeedsCrop() {
    return !this.thumbsAvailable
  }

  get aspect() {
    return CARD_LAYOUT.front.w / CARD_LAYOUT.front.h
  }

  get cornerRadiusRatio() {
    return CARD.cornerRadiusRatio
  }

  entry(id) {
    return {
      id,
      source: this.sourceUrl(id),
      sourceSize: CARD_LAYOUT.canvas,
      aspect: this.aspect,
      front: CARD_LAYOUT.front,
      back: CARD_LAYOUT.back,
    }
  }
}

/* ==========================================================================
   core/stage — renderer / scene / camera / lights
   WebGPU first with automatic WebGL2 fallback; sizing is fully container-driven (ResizeObserver).
   ========================================================================== */

class Stage {
  constructor(container, onResize) {
    this.container = container
    this.onResize = onResize
  }

  async init() {
    const renderer = new WebGPURenderer({
      antialias: RENDERER.antialias,
      alpha: true,
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, RENDERER.maxPixelRatio))
    renderer.outputColorSpace = SRGBColorSpace
    // No tone mapping: lights are calibrated for diffuse ≈ 1; tone mapping would crush contrast and wash out the image.
    renderer.toneMapping = NoToneMapping
    renderer.setClearColor(0x000000, 0)

    await renderer.init()

    this.renderer = renderer
    this.container.appendChild(renderer.domElement)

    const scene = new Scene()
    this.scene = scene

    // Deliberately no environment map (see the LIGHTS comment for the measured rationale)
    scene.add(new AmbientLight(0xffffff, LIGHTS.ambient))

    const key = new DirectionalLight(LIGHTS.key.color, LIGHTS.key.intensity)
    key.position.set(...LIGHTS.key.position)
    scene.add(key)

    const rim = new DirectionalLight(LIGHTS.rim.color, LIGHTS.rim.intensity)
    rim.position.set(...LIGHTS.rim.position)
    scene.add(rim)

    const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)
    camera.position.set(0, 0, CAMERA.distance)
    camera.lookAt(0, 0, 0)
    this.camera = camera

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(this.container)
    this.resize()

    return this
  }

  get canvas() {
    return this.renderer.domElement
  }

  resize() {
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.onResize?.({ width, height })
  }

  /**
   * Temporarily switch to the given size, run one operation, then restore. Used for screenshots.
   * The renderer is init'ed at creation (Stage.init awaits renderer.init()), so render()
   * submits the frame immediately; fn(canvas) runs synchronously right after rendering
   * (toBlob reads pixels at call time), and the encoding promise resolves after the size is
   * restored, so it never blocks the restore.
   */
  async withSize(width, height, fn) {
    const prev = this.renderer.getSize(new Vector2())
    const prevRatio = this.renderer.getPixelRatio()
    // (2) setSize multiplies by pixelRatio; at DPR=2 the export would become 2880×4356.
    //     Temporarily drop it to 1 so canvas physical pixels == requested size.
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    try {
      this.renderer.render(this.scene, this.camera)
      return await fn(this.renderer.domElement)
    } finally {
      // Restore size first, then pixelRatio: the reverse order allocates a double-size intermediate buffer (export size × original DPR)
      this.renderer.setSize(prev.x, prev.y, false)
      this.renderer.setPixelRatio(prevRatio)
      this.camera.aspect = prev.x / prev.y
      this.camera.updateProjectionMatrix()
    }
  }

  dispose() {
    this.resizeObserver?.disconnect()
    this.renderer?.dispose()
  }
}

/* ==========================================================================
   core/loop — on-demand render scheduling
   Anything that needs a repaint (controls change, texture ready, resize, animation frame)
   calls invalidate(); the next frame renders everything in one pass. Idle means no rendering.
   ========================================================================== */

class RenderLoop {
  constructor(stage, controls) {
    this.stage = stage
    this.controls = controls
    this.rafId = null
    this.dirty = false
    this.suspended = false
    this.frameCallbacks = new Set()
    controls?.addEventListener('change', () => this.invalidate())
  }

  invalidate() {
    if (this.suspended || this.dirty) return
    this.dirty = true
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this.tick)
    }
  }

  /**
   * Register a per-frame callback (for animations). Returning true means the animation
   * continues and another frame is needed.
   * @returns {() => void} cancel function
   */
  addFrameCallback(fn) {
    this.frameCallbacks.add(fn)
    this.invalidate()
    return () => this.frameCallbacks.delete(fn)
  }

  /** Suspend (freeze damping and animations during screenshots so they don't pollute the export) */
  suspend() {
    this.suspended = true
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    this.dirty = false
  }

  resume() {
    this.suspended = false
    this.invalidate()
  }

  tick = (now) => {
    this.rafId = null
    this.dirty = false
    if (this.suspended) return

    // OrbitControls damping only converges with continuous update() calls
    const controlsChanged = this.controls ? this.controls.update() : false

    let keepGoing = controlsChanged === true
    for (const fn of this.frameCallbacks) {
      if (fn(now) === true) keepGoing = true
    }

    this.stage.renderer.render(this.stage.scene, this.stage.camera)

    if (keepGoing) this.invalidate()
  }

  dispose() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
    this.rafId = null
    this.frameCallbacks.clear()
  }
}

/* ==========================================================================
   card/geometry — card geometry
   1. Groups rebuilt by triangle face normals, independent of ExtrudeGeometry vertex order;
   2. UVs normalized to [0,1], no more repeat/offset magic numbers;
   3. Back-face UVs mirrored horizontally so text reads correctly from the back.
   ========================================================================== */

function createRoundedRectShape(width, height, radius) {
  const shape = new Shape()
  const x = -width / 2
  const y = -height / 2
  const r = Math.min(radius, width / 2, height / 2)

  shape.moveTo(x + r, y)
  shape.lineTo(x + width - r, y)
  shape.absarc(x + width - r, y + r, r, -Math.PI / 2, 0, false)
  shape.lineTo(x + width, y + height - r)
  shape.absarc(x + width - r, y + height - r, r, 0, Math.PI / 2, false)
  shape.lineTo(x + r, y + height)
  shape.absarc(x + r, y + height - r, r, Math.PI / 2, Math.PI, false)
  shape.lineTo(x, y + r)
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)

  return shape
}

/**
 * @returns {BufferGeometry} non-indexed geometry with three groups: 0=front 1=back 2=edges+bevel
 */
export function createCardGeometry({ width, height, thickness, bevel = 0, cornerRadius }) {
  const b = Math.max(0, Math.min(bevel, thickness / 2))
  // ExtrudeGeometry expands outward by bevelSize; inset the outline first so the final size is exact
  const shape = createRoundedRectShape(
    width - 2 * b,
    height - 2 * b,
    Math.max(1e-4, cornerRadius - b),
  )

  const source = new ExtrudeGeometry(shape, {
    depth: Math.max(1e-4, thickness - 2 * b),
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: 0,
    bevelSegments: 3,
    curveSegments: 16,
  })

  const srcPos = source.getAttribute('position')
  const srcNor = source.getAttribute('normal')
  const triCount = srcPos.count / 3

  const buckets = [[], [], []]
  const a = new Vector3()
  const bb = new Vector3()
  const c = new Vector3()
  const ab = new Vector3()
  const ac = new Vector3()

  for (let t = 0; t < triCount; t++) {
    const i = t * 3
    a.fromBufferAttribute(srcPos, i)
    bb.fromBufferAttribute(srcPos, i + 1)
    c.fromBufferAttribute(srcPos, i + 2)
    ab.subVectors(bb, a)
    ac.subVectors(c, a)
    ab.cross(ac).normalize()

    if (ab.z > 0.95) buckets[0].push(t)
    else if (ab.z < -0.95) buckets[1].push(t)
    else buckets[2].push(t)
  }

  const total = triCount * 3
  const position = new Float32Array(total * 3)
  const normal = new Float32Array(total * 3)
  const uv = new Float32Array(total * 2)

  let cursor = 0
  const groups = []

  for (let groupIndex = 0; groupIndex < buckets.length; groupIndex++) {
    const start = cursor
    for (const t of buckets[groupIndex]) {
      for (let k = 0; k < 3; k++) {
        const src = t * 3 + k
        const x = srcPos.getX(src)
        const y = srcPos.getY(src)
        const z = srcPos.getZ(src)

        position[cursor * 3] = x
        position[cursor * 3 + 1] = y
        position[cursor * 3 + 2] = z

        normal[cursor * 3] = srcNor.getX(src)
        normal[cursor * 3 + 1] = srcNor.getY(src)
        normal[cursor * 3 + 2] = srcNor.getZ(src)

        const u = (x + width / 2) / width
        const v = (y + height / 2) / height
        uv[cursor * 2] = groupIndex === 1 ? 1 - u : u
        uv[cursor * 2 + 1] = v

        cursor++
      }
    }
    groups.push({ start, count: cursor - start, materialIndex: groupIndex })
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  for (const g of groups) geometry.addGroup(g.start, g.count, g.materialIndex)

  geometry.computeBoundingBox()
  const zCenter = (geometry.boundingBox.min.z + geometry.boundingBox.max.z) / 2
  geometry.translate(0, 0, -zCenter)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  source.dispose()

  return geometry
}

/* ==========================================================================
   card/textures — texture loading and lifecycle
   LRU cache (old textures disposed, browsing 108 cards doesn't pile up VRAM); concurrent-request
   dedup; failures throw catchable errors; cropped on demand from the original scans.
   ========================================================================== */

function cropToCanvas(img, rect, outWidth, outHeight) {
  const canvas = document.createElement('canvas')
  canvas.width = outWidth
  canvas.height = outHeight
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, outWidth, outHeight)
  return canvas
}

function configureTexture(texture, maxAnisotropy) {
  texture.colorSpace = SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.anisotropy = Math.min(TEXTURE.maxAnisotropy, maxAnisotropy || 1)
  texture.needsUpdate = true
  return texture
}

export class TextureStore {
  constructor(assets, maxAnisotropy = 1) {
    this.assets = assets
    this.maxAnisotropy = maxAnisotropy
    this.cache = new Map()
    this.pending = new Map()
    // Pairs protected from eviction: the bound pair plus any pair acquired for an
    // in-flight transition (see pin()/bind()). Disposing a texture the renderer is
    // still drawing invalidates it on WebGPU (GPUValidationError "[Invalid Texture]
    // ... CreateView"), so eviction must skip these.
    this.pinned = new Set()
  }

  /** Front/back texture pair; refreshes LRU order on hit */
  async acquire(id, { priority = 'high' } = {}) {
    const cached = this.cache.get(id)
    if (cached) {
      this.cache.delete(id)
      this.cache.set(id, cached)
      return cached
    }

    // Concurrent requests for the same card share one promise
    const inflight = this.pending.get(id)
    if (inflight) return inflight

    const task = this.load(id, priority)
      .then((pair) => {
        this.pending.delete(id)
        this.cache.set(id, pair)
        this.evict()
        return pair
      })
      .catch((err) => {
        this.pending.delete(id)
        throw err
      })

    this.pending.set(id, task)
    return task
  }

  async load(id, priority) {
    const entry = this.assets.entry(id)
    const img = await loadImage(this.assets.sourceUrl(id), priority)
    const outWidth = TEXTURE.width
    const outHeight = Math.round(outWidth / entry.aspect)

    const front = new CanvasTexture(cropToCanvas(img, entry.front, outWidth, outHeight))
    const back = new CanvasTexture(cropToCanvas(img, entry.back, outWidth, outHeight))
    return {
      front: configureTexture(front, this.maxAnisotropy),
      back: configureTexture(back, this.maxAnisotropy),
    }
  }

  /** Protects a pair from eviction (e.g. one acquired for an in-flight transition). */
  pin(pair) {
    this.pinned.add(pair)
  }

  /**
   * Marks `pair` as bound to the card material — call immediately AFTER
   * card.apply(id, pair) in applyNow(). Contract: at call time the material is
   * bound to exactly `pair`, so clear() only releases stale pins (abandoned
   * selects, mid-animation interrupts) and is safe. Do not reorder these lines.
   */
  bind(pair) {
    this.pinned.clear()
    this.pinned.add(pair)
  }

  /* Invariants guarded by evict() — regression guard for the WebGPU
   * GPUValidationError "[Invalid Texture] ... CreateView" cascade:
   *
   *   T1. Plain eviction: fill cache to TEXTURE.cacheLimit, acquire one more
   *       id → the oldest unpinned entry is disposed, the incoming (newest)
   *       entry survives.
   *   T2. Safety valve: cache over limit with every older entry pinned →
   *       cache.size may temporarily exceed the limit, but the newest entry
   *       is still NOT disposed (iteration excludes the last entry).
   *   T3. bind(): after bind(p), pinned === {p}; all stale in-flight pins
   *       (abandoned selects) are released.
   *   T4. dispose(): pinned is cleared together with the cache.
   *
   * This repo has no test framework yet (single-file app, no build step, and
   * TextureStore touches DOM + the CDN-imported three). When a framework
   * lands, T1–T4 map 1:1 onto tests using stub pairs
   * { front: { dispose() {} }, back: { dispose() {} } } that record call
   * counts. Do NOT "simplify" evict() back to while + keys().next(): that
   * loses both the pinned skip and the newest-entry safety valve.
   */
  evict() {
    if (this.cache.size <= TEXTURE.cacheLimit) return
    // Oldest-first (Map preserves insertion order); pinned pairs are skipped.
    // Safety valve: never evict the newest entry. If a burst of pins ever left
    // every older entry protected, the incoming pair (always last) must survive
    // too — disposing it would bind a dead GPUTexture, the very bug this guards.
    const entries = [...this.cache]
    entries.length-- // truncate the local iteration copy only; this.cache untouched
    for (const [key, pair] of entries) {
      if (this.cache.size <= TEXTURE.cacheLimit) break
      if (this.pinned.has(pair)) continue
      this.cache.delete(key)
      pair.front.dispose()
      pair.back.dispose()
    }
  }

  /** Prefetch (non-blocking, low priority, failures silent) */
  prefetch(ids) {
    for (const id of ids) {
      if (this.cache.has(id) || this.pending.has(id)) continue
      this.acquire(id, { priority: 'low' }).catch(() => {})
    }
  }

  dispose() {
    for (const pair of this.cache.values()) {
      pair.front.dispose()
      pair.back.dispose()
    }
    this.cache.clear()
    this.pinned.clear()
  }

  get size() {
    return this.cache.size
  }
}

/* ==========================================================================
   card/card — geometry + materials + texture swap + soft shadow
   Clearcoat simulates the laminate sheen; the resting micro-rotation makes thickness visible;
   a canvas-generated soft-shadow quad rotates with the group, avoiding real-time shadow maps.
   ========================================================================== */

/** Soft-edged rounded shadow texture: draw a sharp rect, then downscale+upscale — bilinear
    filtering approximates a Gaussian soft edge. No ctx.filter dependency (Safari-safe), and
    smoother than stacking multiple rects (no banding). */
function createShadowTexture(aspect) {
  const w = 256
  const h = Math.round(w / aspect)

  const sharp = document.createElement('canvas')
  sharp.width = w
  sharp.height = h
  const sctx = sharp.getContext('2d')
  const inset = 30
  sctx.fillStyle = '#000'
  roundedRectPath(sctx, inset, inset, w - inset * 2, h - inset * 2, (w - inset * 2) * 0.09)
  sctx.fill()

  const tiny = document.createElement('canvas')
  tiny.width = 40
  tiny.height = Math.max(8, Math.round(40 / aspect))
  const tctx = tiny.getContext('2d')
  tctx.imageSmoothingEnabled = true
  tctx.imageSmoothingQuality = 'high'
  tctx.drawImage(sharp, 0, 0, tiny.width, tiny.height)

  const soft = document.createElement('canvas')
  soft.width = w
  soft.height = h
  const octx = soft.getContext('2d')
  octx.imageSmoothingEnabled = true
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(tiny, 0, 0, w, h)

  const texture = new CanvasTexture(soft)
  texture.needsUpdate = true
  return texture
}

class Card {
  currentId = null

  constructor({ aspect, cornerRadiusRatio }) {
    const width = CARD.width
    const height = CARD.width / aspect

    const geometry = createCardGeometry({
      width,
      height,
      thickness: CARD.thickness,
      bevel: CARD.bevel,
      cornerRadius: cornerRadiusRatio * width,
    })

    this.frontMaterial = new MeshPhysicalNodeMaterial({
      roughness: MATERIAL.roughness,
      metalness: MATERIAL.metalness,
      clearcoat: MATERIAL.clearcoat,
      clearcoatRoughness: MATERIAL.clearcoatRoughness,
    })
    this.backMaterial = new MeshPhysicalNodeMaterial({
      roughness: MATERIAL.roughness,
      metalness: MATERIAL.metalness,
      clearcoat: MATERIAL.clearcoat,
      clearcoatRoughness: MATERIAL.clearcoatRoughness,
    })
    this.edgeMaterial = new MeshStandardNodeMaterial({
      color: new Color(MATERIAL.edgeColor),
      roughness: 0.85,
      metalness: 0,
    })

    this.mesh = new Mesh(geometry, [this.frontMaterial, this.backMaterial, this.edgeMaterial])
    this.mesh.name = 'card'

    this.shadowMaterial = new MeshBasicNodeMaterial({
      map: createShadowTexture(aspect),
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
    const shadow = new Mesh(new PlaneGeometry(width * 1.28, height * 1.2), this.shadowMaterial)
    shadow.position.set(0, -0.05, -0.09)
    shadow.name = 'shadow'
    this.shadow = shadow

    this.object = new Group()
    this.object.add(shadow, this.mesh)
    this.object.rotation.set(POSE.rotateX, POSE.rotateY, 0)
  }

  get id() {
    return this.currentId
  }

  get size() {
    const box = this.mesh.geometry.boundingBox
    return {
      width: box.max.x - box.min.x,
      height: box.max.y - box.min.y,
      thickness: box.max.z - box.min.z,
    }
  }

  apply(id, pair) {
    this.frontMaterial.map = pair.front
    this.frontMaterial.needsUpdate = true
    this.backMaterial.map = pair.back
    this.backMaterial.needsUpdate = true
    this.currentId = id
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.frontMaterial.dispose()
    this.backMaterial.dispose()
    this.edgeMaterial.dispose()
    this.shadowMaterial.map?.dispose()
    this.shadowMaterial.dispose()
  }
}

/* ==========================================================================
   card/transition — spin animation (interruptible)
   Card switch: full turn (or half turn from the back), swapping the texture at the 3π/2
   edge-on moment (previously swapped at π — face-on to the back, a visible glitch — fixed here);
   flip: half turn. stop() ends immediately and resolves; interrupted promises never hang.
   ========================================================================== */

export function ease(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

/**
 * @param {object} options
 * @param {Mesh} options.mesh
 * @param {RenderLoop} options.loop
 * @param {number} options.from starting rotation.y
 * @param {number} options.to ending rotation.y (normalized to [0, 2π) at the end)
 * @param {number|null} [options.swapAt] angle at which onSwap fires (edge-on texture swap)
 * @param {(() => void)|null} [options.onSwap]
 * @param {number} [options.duration]
 * @returns {{promise: Promise<void>, stop: () => void}}
 */
export function spinCard({ mesh, loop, from, to, swapAt = null, onSwap = null, duration }) {
  const dur = duration ?? TRANSITION.duration * ((to - from) / TAU)
  let start = null
  let swapped = swapAt === null
  let finished = false
  let removeCallback = () => {}
  let resolveDone = () => {}

  const promise = new Promise((resolve) => {
    resolveDone = resolve
  })

  const finish = () => {
    if (finished) return
    finished = true
    removeCallback()
    mesh.rotation.y = ((to % TAU) + TAU) % TAU
    resolveDone()
  }

  removeCallback = loop.addFrameCallback((now) => {
    if (finished) return false
    if (start === null) start = now
    const t = Math.min(1, (now - start) / dur)
    const rotation = from + (to - from) * ease(t)
    mesh.rotation.y = rotation

    if (!swapped && rotation >= swapAt) {
      swapped = true
      onSwap?.()
    }

    if (t >= 1) {
      finish()
      return false
    }
    return true
  })

  return { promise, stop: finish }
}

/* ==========================================================================
   ui/toast
   ========================================================================== */

class Toast {
  constructor(el) {
    this.el = el
    this.timer = null
    this.hideTimer = null
  }

  show(message, { tone = 'info', duration = 2600 } = {}) {
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.hideTimer !== null) {
      clearTimeout(this.hideTimer)
      this.hideTimer = null
    }
    this.el.textContent = message
    this.el.dataset.tone = tone
    this.el.hidden = false
    requestAnimationFrame(() => this.el.classList.add('is-visible'))
    if (duration > 0) {
      this.timer = setTimeout(() => this.hide(), duration)
    }
  }

  hide() {
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.el.classList.remove('is-visible')
    // Reclaim hidden after the transition so stale content doesn't linger in the a11y tree
    this.hideTimer = setTimeout(() => {
      this.el.hidden = true
      this.hideTimer = null
    }, 260)
  }
}

/* ==========================================================================
   ui/gallery — thumbnail grid
   Real <button>s; roving tabindex (a single Tab stop for the whole list) + arrow/Home/End
   navigation. Faces are pre-cropped webp, or CSS-cropped originals as a fallback.
   ========================================================================== */

class Gallery {
  constructor({ root, assets, onSelect, onPrefetch }) {
    this.root = root
    this.assets = assets
    this.onSelect = onSelect
    this.onPrefetch = onPrefetch
    this.buttons = new Map()
    this.activeId = null
    this.tabStopId = 1
    this.hoverTimer = null
  }

  render() {
    const fragment = document.createDocumentFragment()
    for (let id = 1; id <= CARD_COUNT; id++) {
      fragment.appendChild(this.createItem(id))
    }
    this.root.replaceChildren(fragment)
    this.root.addEventListener('keydown', this.onKeyDown)
  }

  createItem(id) {
    const hero = HEROES[id - 1]

    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'card-item'
    button.dataset.id = String(id)
    button.tabIndex = id === this.tabStopId ? 0 : -1
    button.style.setProperty('--i', String(Math.min(id - 1, 40)))
    button.setAttribute(
      'aria-label',
      hero ? `第 ${id} 张卡片，${hero.star}，${hero.nickname} ${hero.name}` : `第 ${id} 张卡片`,
    )

    const thumb = document.createElement('span')
    thumb.className = 'card-thumb'

    // With thumbs: pre-cropped faces fill the tile; without (fresh clone): originals + CSS-crop fallback.
    const img = document.createElement('img')
    img.alt = ''
    img.loading = 'lazy'
    img.decoding = 'async'
    const markLoaded = () => button.classList.add('is-loaded')
    img.addEventListener('load', markLoaded, { once: true })
    img.addEventListener('error', markLoaded, { once: true })
    img.src = this.assets.listImageUrl(id)
    if (this.assets.listNeedsCrop) {
      const { sourceSize, front } = this.assets.entry(id)
      img.classList.add('card-thumb-crop')
      img.style.width = `${(sourceSize[0] / front.w) * 100}%`
      img.style.left = `${(-front.x / front.w) * 100}%`
      img.style.top = `${(-front.y / front.h) * 100}%`
    }
    if (img.complete && img.naturalWidth > 0) markLoaded()
    thumb.appendChild(img)

    const label = document.createElement('span')
    label.className = 'card-label'
    if (hero) {
      const star = document.createElement('span')
      star.className = 'card-label-star'
      star.textContent = `${String(id).padStart(3, '0')} · ${hero.star}`
      const name = document.createElement('span')
      name.className = 'card-label-name'
      name.textContent = `${hero.nickname} · ${hero.name}`
      label.append(star, name)
    } else {
      label.textContent = String(id)
    }

    button.append(thumb, label)
    button.addEventListener('click', () => this.onSelect(id))
    button.addEventListener('focus', () => {
      this.setTabStop(id)
      this.onPrefetch?.(id)
    })
    // Prefetch the texture 140ms after hover so clicks open instantly
    button.addEventListener('pointerenter', () => {
      clearTimeout(this.hoverTimer)
      this.hoverTimer = setTimeout(() => this.onPrefetch?.(id), 140)
    })
    button.addEventListener('pointerleave', () => clearTimeout(this.hoverTimer))

    this.buttons.set(id, button)
    return button
  }

  setTabStop(id) {
    const prev = this.buttons.get(this.tabStopId)
    if (prev) prev.tabIndex = -1
    const next = this.buttons.get(id)
    if (next) {
      next.tabIndex = 0
      this.tabStopId = id
    }
  }

  setActive(id) {
    if (this.activeId !== null) {
      const prev = this.buttons.get(this.activeId)
      prev?.classList.remove('is-active')
      prev?.removeAttribute('aria-current')
    }
    const next = this.buttons.get(id)
    if (next) {
      next.classList.add('is-active')
      next.setAttribute('aria-current', 'true')
    }
    this.activeId = id
    this.setTabStop(id)
  }

  scrollIntoView(id) {
    this.buttons.get(id)?.scrollIntoView({
      block: 'nearest',
      behavior: reducedMotion() ? 'auto' : 'smooth',
    })
  }

  // Keyboard model (intentional — do not "simplify"): inside the list, arrows only move
  // focus (roving tabindex); activation stays on Enter/Space/click. Card switching while
  // focus is in the list is deliberately NOT wired here — a previous attempt (calling
  // select per keypress) went blank under key repeat: the texture-upload storm overwhelms
  // the WebGPU render path. Rapid flipping is covered by the global shortcuts below
  // (active when focus is outside #gallery, e.g. after clicking the 3D stage).
  onKeyDown = (event) => {
    const current = document.activeElement
    if (!(current instanceof HTMLElement) || !current.classList.contains('card-item')) return
    const id = Number(current.dataset.id)
    if (!Number.isFinite(id)) return

    const columns = this.columnCount()
    let target = null
    switch (event.key) {
      case 'ArrowRight': target = id + 1; break
      case 'ArrowLeft': target = id - 1; break
      case 'ArrowDown': target = id + columns; break
      case 'ArrowUp': target = id - columns; break
      case 'Home': target = 1; break
      case 'End': target = CARD_COUNT; break
      default: return
    }

    event.preventDefault()
    this.buttons.get(clamp(target, 1, CARD_COUNT))?.focus()
  }

  /** Actual rendered column count: reads the parsed computed style, O(1), no per-item layout measurement */
  columnCount() {
    const value = getComputedStyle(this.root).gridTemplateColumns
    const n = value ? value.split(' ').length : 1
    return n > 0 ? n : 1
  }

}

/* ==========================================================================
   ui/screenshot — WYSIWYG export
   Captures the live view exactly as seen: orbit/zoom, resting pose, parallax,
   flip face and shadow are all kept — no squaring up, no camera move, no
   front-face reset. Output = window size × devicePixelRatio. The render loop
   is suspended and the canvas hidden during capture (WebGPU commits async —
   avoids flashing a stretched frame); toBlob encodes without blocking the
   main thread.
   ========================================================================== */

async function captureLiveView({ stage, controls, loop }) {
  const dpr = window.devicePixelRatio || 1
  const width = Math.floor(window.innerWidth * dpr)
  const height = Math.floor(window.innerHeight * dpr)

  const controlsEnabled = controls?.enabled ?? true

  loop.suspend()
  stage.container.classList.add('is-capturing')

  try {
    if (controls) controls.enabled = false

    // withSize drops pixelRatio to 1, so pass physical pixels: canvas = window × DPR.
    // Camera aspect matches the window's, so the capture mirrors the live framing.
    // Pose/textures stay untouched.
    const blob = await stage.withSize(width, height, (canvas) =>
      new Promise((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result)
          else reject(new Error('截图编码失败'))
        }, 'image/png')
      }),
    )

    return { blob, width, height }
  } finally {
    if (controls) controls.enabled = controlsEnabled
    // Within one task: redraw a normal frame at the restored size → then show the canvas, no flicker
    stage.renderer.render(stage.scene, stage.camera)
    stage.container.classList.remove('is-capturing')
    loop.resume()
  }
}

function downloadCard(blob, id) {
  const hero = HEROES[id - 1]
  const parts = [SCREENSHOT.namePrefix, String(id).padStart(3, '0')]
  if (hero) parts.push(hero.star, `${hero.nickname}-${hero.name}`)
  const name = `${parts.join('-')}.png`

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  requestAnimationFrame(() => URL.revokeObjectURL(url))
  return name
}

/* ==========================================================================
   ui/hero-plate — hero nameplate at the stage's bottom-left
   ========================================================================== */

class HeroPlate {
  constructor(root) {
    this.root = root
    this.star = $('#hero-star')
    this.nickname = $('#hero-nickname')
    this.name = $('#hero-name')
  }

  show(id) {
    const hero = HEROES[id - 1]
    if (!hero) return
    this.star.textContent = `${hero.star} · 第 ${id} 位`
    this.nickname.textContent = hero.nickname
    this.name.textContent = hero.name
    this.root.hidden = false
    if (!reducedMotion()) {
      this.root.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
    }
  }
}

/* ==========================================================================
   fx/parallax — pointer-parallax micro-tilt
   Spring easing approaches the target pose and stops frames on convergence, preserving
   "no render when idle". Disabled during drag / touch / reduced motion.
   ========================================================================== */

class PointerTilt {
  constructor({ stage, card, loop, controls }) {
    this.stage = stage
    this.card = card
    this.loop = loop
    this.target = { x: POSE.rotateX, y: POSE.rotateY }
    this.dragging = false
    this.last = null

    controls.addEventListener('start', () => {
      this.dragging = true
      this.reset()
    })
    controls.addEventListener('end', () => {
      this.dragging = false
    })
    stage.canvas.addEventListener('pointermove', (e) => this.onMove(e))
    stage.canvas.addEventListener('pointerleave', () => this.reset())
    loop.addFrameCallback((now) => this.tick(now))
  }

  onMove(e) {
    if (reducedMotion() || this.dragging || e.pointerType === 'touch') return
    const rect = this.stage.container.getBoundingClientRect()
    if (rect.width < 2 || rect.height < 2) return
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
    this.target.y = POSE.rotateY + nx * PARALLAX.rotateY
    this.target.x = POSE.rotateX + ny * PARALLAX.rotateX
    this.loop.invalidate()
  }

  reset() {
    this.target.x = POSE.rotateX
    this.target.y = POSE.rotateY
    this.loop.invalidate()
  }

  tick(now) {
    if (reducedMotion()) {
      this.last = null
      return false
    }
    const o = this.card.object.rotation
    const dt = this.last === null ? 16 : Math.min(64, now - this.last)
    this.last = now
    const k = 1 - Math.exp(-dt / PARALLAX.smoothMs)
    o.x += (this.target.x - o.x) * k
    o.y += (this.target.y - o.y) * k
    if (Math.abs(this.target.x - o.x) < 1e-4 && Math.abs(this.target.y - o.y) < 1e-4) {
      o.x = this.target.x
      o.y = this.target.y
      this.last = null
      return false
    }
    return true
  }
}

/* ==========================================================================
   main — assembly
   ========================================================================== */

async function main() {
  const app = $('#app')
  const container = $('#stage')
  const toast = new Toast($('#toast'))
  const plate = new HeroPlate($('#hero-plate'))

  // 1. Assets + Stage: the HEAD probe and renderer init are independent, so start
  //    both now. The gallery renders as soon as detect() resolves (before the
  //    renderer is ready), preserving the "list stays usable on 3D failure" behavior.
  const assets = new CardAssets()
  const detectPromise = assets.detect()
  let loopRef = null
  const stage = new Stage(container, () => loopRef?.invalidate())
  let stageInitError = null
  const stagePromise = stage.init().catch((err) => {
    stageInitError = err
  })

  // 2. Render the gallery first: the list stays usable even if 3D init fails.
  //    Clicks before ready only record pendingId and highlight; on failure, degrade to
  //    opening the original in a new tab.
  let stageReady = false
  let stageFailed = false
  let pendingId = null

  const gallery = new Gallery({
    root: $('#gallery'),
    assets,
    onSelect: (id) => {
      if (stageFailed) {
        window.open(assets.sourceUrl(id), '_blank', 'noopener')
        return
      }
      if (!stageReady) {
        pendingId = id
        gallery.setActive(id)
        return
      }
      select(id)
    },
    onPrefetch: (id) => {
      if (stageReady) store.prefetch([id])
    },
  })
  await detectPromise
  gallery.render()

  // 3. Stage result (init may have failed while the gallery was rendering).
  //    The loop is created after init; the resize callback may arrive first, so
  //    loopRef is just a placeholder until then.
  await stagePromise
  if (stageInitError) {
    console.error(stageInitError)
    stageFailed = true
    app.dataset.state = 'error'
    container.classList.add('is-hidden') // CSS :has already lets the list fill the space
    for (const sel of ['#btn-preview', '#btn-flip', '#btn-random', '#btn-download']) {
      $(sel).disabled = true
    }
    toast.show('3D 渲染初始化失败，仍可浏览列表，点击卡片查看原图', {
      tone: 'error',
      duration: 6000,
    })
    return
  }

  const controls = new OrbitControls(stage.camera, stage.canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false
  controls.minDistance = 1.6
  controls.maxDistance = 6

  const loop = new RenderLoop(stage, controls)
  loopRef = loop

  // 4. Card and textures
  const card = new Card({
    aspect: assets.aspect,
    cornerRadiusRatio: assets.cornerRadiusRatio,
  })
  stage.scene.add(card.object)

  const store = new TextureStore(assets, stage.renderer.getMaxAnisotropy?.() ?? 1)
  const tilt = new PointerTilt({ stage, card, loop, controls })

  // Switch requests carry a sequence number (latest wins); animation handles are matched by
  // instance identity, fixing the race where a stale continuation cleared the new handle.
  let requestSeq = 0
  let activeSpin = null
  let switching = false
  let facingBack = false
  // Navigation baseline: the id of the last "request" (card.id updates only at the swap point, so it lags)
  let selectedId = null
  // Timestamp of the last navigation, used to detect rapid repeated presses
  let lastNavAt = 0

  const flipButton = $('#btn-flip')

  function stopSpin() {
    activeSpin?.stop()
    activeSpin = null
    switching = false
  }

  function updateFlipButton() {
    flipButton.setAttribute('aria-pressed', String(facingBack))
    flipButton.title = facingBack ? '翻回卡面' : '翻到卡背'
  }

  // Mascot stamp lifecycle: bob on the tile while its texture is in flight,
  // settle (pop) once applied. Single owner so an interrupted select never
  // leaves a stale .is-fetching behind (the next select clears the previous).
  let fetchingEl = null
  function setFetching(el) {
    fetchingEl?.classList.remove('is-fetching')
    fetchingEl = el
    el?.classList.add('is-fetching')
  }

  async function select(id, { animate = true } = {}) {
    if (id < 1 || id > CARD_COUNT) return
    const seq = ++requestSeq
    const rapid = switching || performance.now() - lastNavAt < TRANSITION.duration
    lastNavAt = performance.now()
    selectedId = id

    gallery.setActive(id)
    gallery.scrollIntoView(id)
    setFetching(store.cache.has(id) ? null : gallery.buttons.get(id))

    try {
      const pair = await store.acquire(id)
      if (seq !== requestSeq) return
      // Protect the incoming pair across the flip transition; the outgoing (still
      // bound) pair stays pinned until bind() below supersedes it. If this select
      // is interrupted (stopSpin before swapAt, or superseded by a newer select),
      // its pin simply lingers until the next successful bind() clears it —
      // bounded by concurrent selects; do not unpin manually here.
      store.pin(pair)

      stopSpin()

      const applyNow = () => {
        if (seq !== requestSeq) return
        card.apply(id, pair)
        store.bind(pair)
        facingBack = false
        updateFlipButton()
        plate.show(id)
        setFetching(null)
        loop.invalidate()
      }

      if (!animate || card.id === null || reducedMotion() || rapid) {
        applyNow()
        // (1) The non-animated path must explicitly return to the front. Can't go inside applyNow — the animated path also calls it at the edge-on swap
        card.mesh.rotation.y = 0
      } else {
        // (3) The swap point is computed as world angle 3π/2, minus the group's resting/
        //     parallax yaw, otherwise the face is still skewed ~24° at the swap and the pop shows.
        const from = facingBack ? Math.PI : 0
        const to = from + (facingBack ? Math.PI : TAU)
        const spin = spinCard({
          mesh: card.mesh,
          loop,
          from,
          to,
          swapAt: Math.PI * 1.5 - card.object.rotation.y,
          onSwap: applyNow,
        })
        activeSpin = { kind: 'switch', ...spin }
        switching = true
        await spin.promise
        if (activeSpin?.promise === spin.promise) {
          activeSpin = null
          switching = false
        }
      }

      if (seq !== requestSeq) return

      store.prefetch([id + 1, id - 1].filter((v) => v >= 1 && v <= CARD_COUNT))
      app.dataset.state = 'ready'
    } catch (err) {
      if (seq !== requestSeq) return
      switching = false
      setFetching(null)
      console.error(err)
      toast.show(`第 ${id} 张卡片加载失败`, { tone: 'error' })
      app.dataset.state = card.id === null ? 'error' : 'ready'
    }
  }

  function flipFace() {
    if (card.id === null || switching) return
    stopSpin()
    facingBack = !facingBack
    updateFlipButton()
    if (reducedMotion()) {
      card.mesh.rotation.y = facingBack ? Math.PI : 0
      loop.invalidate()
      return
    }
    const from = facingBack ? 0 : Math.PI
    const spin = spinCard({ mesh: card.mesh, loop, from, to: from + Math.PI })
    activeSpin = { kind: 'face', ...spin }
    spin.promise.then(() => {
      if (activeSpin?.promise === spin.promise) activeSpin = null
    })
  }

  function randomCard() {
    if (selectedId === null) return
    let id = selectedId
    while (id === selectedId) id = 1 + Math.floor(Math.random() * CARD_COUNT)
    select(id)
  }

  // Toolbar: preview toggle
  const previewButton = $('#btn-preview')
  previewButton.addEventListener('click', () => {
    const hidden = container.classList.toggle('is-hidden')
    // aria-pressed tracks the feature state (preview visible), not the hidden state:
    // highlighted while the 3D preview is on (the default).
    previewButton.setAttribute('aria-pressed', String(!hidden))
    previewButton.title = hidden ? '显示 3D 预览' : '隐藏 3D 预览'
    if (!hidden) {
      stage.resize()
      loop.invalidate()
    }
  })

  // Toolbar: flip / random
  flipButton.addEventListener('click', flipFace)
  $('#btn-random').addEventListener('click', randomCard)

  // Toolbar: export — WYSIWYG (live view, window × DPR)
  const downloadButton = $('#btn-download')
  downloadButton.addEventListener('click', async () => {
    if (card.id === null) return
    if (switching) {
      toast.show('卡片切换中，请稍候再导出')
      return
    }
    downloadButton.disabled = true
    try {
      const { blob, width, height } = await captureLiveView({ stage, controls, loop })
      const name = downloadCard(blob, card.id)
      toast.show(`已导出 ${name}（${width}×${height}）`)
    } catch (err) {
      console.error(err)
      toast.show('截图失败', { tone: 'error' })
    } finally {
      downloadButton.disabled = false
      loop.invalidate()
    }
  })

  // Global shortcuts (arrow keys flip from the selected baseline, F flip, R random) apply only
  // when focus is OUTSIDE #gallery. The guard keeps the two keyboard systems from
  // fighting: this handler is selectedId-relative, the list's onKeyDown is
  // focus-relative — letting both act on one keypress would desync highlight from 3D.
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (event.target instanceof HTMLElement && event.target.closest('#gallery')) return
    if (selectedId === null) return
    let handled = true
    if (event.key === 'ArrowRight') select(Math.min(CARD_COUNT, selectedId + 1))
    else if (event.key === 'ArrowLeft') select(Math.max(1, selectedId - 1))
    else if (event.key === 'f' || event.key === 'F') flipFace()
    else if (event.key === 'r' || event.key === 'R') randomCard()
    else handled = false
    // Arrow keys would otherwise scroll the page; only swallow keys this handler used.
    if (handled) event.preventDefault()
  })

  stageReady = true
  app.dataset.state = 'loading'
  await select(pendingId ?? 1, { animate: false })

  if (new URLSearchParams(location.search).has('debug')) {
    window.__app = { stage, card, store, controls, loop, assets, gallery, plate, tilt }
  }
}

// Browser self-start only. Node imports (scripts/tests) stop here so importing
// the module has zero DOM side effects — see the single-file contract at the top.
if (typeof document !== 'undefined') {
  main().catch((err) => {
    console.error(err)
    const app = document.querySelector('#app')
    if (app) app.dataset.state = 'error'
  })
}
