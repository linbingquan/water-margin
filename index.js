import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { AmbientLight, Box3, ExtrudeGeometry, Mesh, MeshStandardNodeMaterial, PerspectiveCamera, Scene, Shape, SRGBColorSpace, TextureLoader, Vector3, WebGPURenderer } from "three/webgpu"

const reg = /Android|webOS|iPhone|iPod|BlackBerry/i
const isMobile = reg.test(navigator.userAgent)

const app = document.querySelector(".app")
app.classList.add(isMobile ? "mobile" : "pc")
const container = document.querySelector(".container")

const { innerWidth, innerHeight } = window
const WIDTH = isMobile ? innerWidth : innerWidth / 2
const HEIGHT = isMobile ? innerHeight / 2 : innerHeight

const textureLoader = new TextureLoader()

const renderer = new WebGPURenderer({ antialias: true, alpha: true})
renderer.setPixelRatio(window.devicePixelRatio)
renderer.setSize(WIDTH, HEIGHT)
await renderer.init()
container.appendChild(renderer.domElement)

const aspect = WIDTH / HEIGHT
const camera = new PerspectiveCamera(50, aspect)
camera.position.set(0, 0, 3)
camera.lookAt(0, 0, 0)

const scene = new Scene()
scene.add(new AmbientLight(0xffffff, 3.14))

function animate() {
    const success = controls.update()
    renderer.render(scene, camera)
    if (success === false) {
        renderer.setAnimationLoop(null)
        isAnimating = false
    }
}

let isAnimating = false
function render() {
    if (isAnimating === true) return
    isAnimating = true
    renderer.setAnimationLoop(animate)
}

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.addEventListener("change", render)

function createRoundedRectShape(width = 1, height = 1, radius = 0.1) {
    const shape = new Shape()
    const x = 0, y = 0

    shape.moveTo(x + radius, y)
    shape.lineTo(x + width - radius, y)
    shape.absarc(x + width - radius, y + radius, radius, -Math.PI / 2, 0, false)
    shape.lineTo(x + width, y + height - radius)
    shape.absarc(x + width - radius, y + height - radius, radius, 0, Math.PI / 2, false)
    shape.lineTo(x + radius, y + height)
    shape.absarc(x + radius, y + height - radius, radius, Math.PI / 2, Math.PI, false)
    shape.lineTo(x, y + radius)
    shape.absarc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5, false)

    return shape
}

const shape = createRoundedRectShape(1, 1.5, 0.053)
const geometry = new ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: false })
geometry.clearGroups()
geometry.addGroup(0, 294, 0)
geometry.addGroup(294, 294, 1)
geometry.addGroup(588, 600, 2)

const defaultMaterial = new MeshStandardNodeMaterial()

const url = `./imgs/1.jpg`
const texture = await textureLoader.loadAsync(url, () => render())
texture.colorSpace = SRGBColorSpace
const topTexture = texture.clone()

const bottom = new MeshStandardNodeMaterial({ map: texture })
// bottom.map.wrapS = bottom.map.wrapT = RepeatWrapping
bottom.map.repeat.set(- 0.461, 0.627)
bottom.map.offset.set(0.515, -0.187)
bottom.map.center.set(0.315, 0.579)

const top = new MeshStandardNodeMaterial({ map: topTexture })
top.map.repeat.set(0.460, 0.628)
top.map.offset.set(0.026, 0.029)

const materials = [
    bottom,
    top,
    defaultMaterial,
]

const mesh = new Mesh(geometry, materials)
mesh.name = "model"
const box = new Box3().setFromObject(mesh)
const center = box.getCenter(new Vector3())
mesh.position.set(-center.x, -center.y, 0)
scene.add(mesh)
render()

window.addEventListener("resize", resize)

function resize() {
    const { innerWidth, innerHeight } = window
    const WIDTH = isMobile ? innerWidth : innerWidth / 2
    const HEIGHT = isMobile ? innerHeight / 2 : innerHeight
    renderBySize({ width: WIDTH, height: HEIGHT })
}

function renderBySize(options = {}) {
    const { width = window.innerWidth, height = window.innerHeight } = options
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setSize(width, height)
    render()
}

let selectId = 1
const fragment = document.createDocumentFragment()
for (let index = 1; index <= 108; index++) {
    const img = document.createElement("img")
    img.src = `./imgs/${index}.jpg`
    img.setAttribute("loading", "lazy")
    img.addEventListener("click", async () => {
        selectId = index
        const url = `./imgs/${selectId}.jpg`
        const texture = await textureLoader.loadAsync(url, () => render())
        texture.colorSpace = SRGBColorSpace
        const topTexture = texture.clone()
        const mesh = scene.getObjectByName("model")
        const material = mesh.material
        if (Array.isArray(material)) {
            const [bottom, top] = material
            bottom.map = texture
            bottom.map.repeat.set(0.461, 0.627)
            bottom.map.offset.set(0.515, 0.029)
            bottom.map.flipY = false
            bottom.map.center.set(0.315, 0.579)
            bottom.map.rotation = Math.PI

            top.map = topTexture
            top.map.repeat.set(0.460, 0.628)
            top.map.offset.set(0.026, 0.029)
        } else {
            texture.flipY = false
            material.map = texture
        }
        render()
    })
    fragment.appendChild(img)
}
document.querySelector(".imgs").appendChild(fragment)

document.querySelector(".button.preview").addEventListener("click", () => {
    container.classList.toggle("hidden")
})

function screenshot(renderer, scene, camera, download = 'screenshot.png', type = 'image/png') {
    renderer.render(scene, camera)
    const canvas = renderer.domElement
    const link = document.createElement('a')
    link.href = canvas.toDataURL(type)
    link.download = download
    link.click()
}

document.querySelector(".button.download").addEventListener("click", () => {
    renderBySize()
    screenshot(renderer, scene, camera, `水浒英雄传 ${selectId}.png`)
    resize()
})
