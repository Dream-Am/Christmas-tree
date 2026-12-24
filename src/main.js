import {
  CustomBlending, OneFactor, OneMinusSrcColorFactor, Group, Mesh, PerspectiveCamera, PlaneGeometry,
  LinearSRGBColorSpace, LineSegments, Points, Scene, ShaderMaterial, Vector2, WebGLRenderer,
} from 'three'
import { makeFir, pointCloud, randomSource } from './fir.js'
import * as shader from './shaders.js'
import { trailVertex, trailFragment } from './flight.js'
import { createMagic } from './magic.js'
import { createGift } from './gift.js'
import { createWish } from './wish.js'
import { wishFocus } from './wishFocus.js'

const maxSnow = 1100
const duration = 8.65
const button = document.querySelector('button')
const hint = document.querySelector('#hint')
hint.addEventListener('animationend', () => hint.remove(), {once:true})
const canvas = document.querySelector('canvas')
const context = canvas.getContext('webgl2', { alpha: false, antialias: false })
if (!context) {
  button.remove()
  const message = document.createElement('p')
  message.textContent = '请启用浏览器的 WebGL 2 和硬件加速后重新打开。'
  canvas.replaceWith(message)
} else {
  start(new WebGLRenderer({ canvas, context }))
}

function makeSnow() {
  const rnd = randomSource(1225)
  const coords = [], specs = []
  for (let i = 0; i < maxSnow; i++) {
    const layer = rnd()
    const depth = layer < 0.49 ? 0.08 : layer < 0.91 ? 0.51 : 0.95
    coords.push(rnd(), rnd(), depth)
    specs.push((3.1 + 8 * depth)*(0.8+rnd()*0.4), 0.31 + rnd() * 0.4, rnd() * 6.283, 0.68 + rnd() * 0.54)
  }
  return pointCloud(coords, specs)
}

function start(renderer) {
  // Every shader writes display RGB directly. Match the offscreen pass so
  // opening the gift doesn't compile a second set of sky/tree/snow programs.
  renderer.outputColorSpace = LinearSRGBColorSpace
  const scene = new Scene()
  const camera = new PerspectiveCamera(30, 1, 0.1, 14)
  const ceremony = { value: -1 }
  const uniforms = {
    compact: { value: 0 },
    economy: { value: 0 },
    ceremony,
    frame: { value: new Vector2() },
    time: { value: 0 },
    scale: { value: 1 },
    offsetY: { value: 0 },
    pixelRatio: { value: 1 },
    distanceToTree: { value: 9 },
  }
  camera.position.z = uniforms.distanceToTree.value

  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms, vertexShader: shader.skyVertex, fragmentShader: shader.skyFragment,
    depthTest: false, depthWrite: false,
  }))
  sky.frustumCulled = false
  const sparkle = {
    uniforms, transparent: true, blending: CustomBlending, depthWrite: false,
    blendSrc: OneFactor, blendDst: OneMinusSrcColorFactor,
    vertexShader: shader.treeVertex, fragmentShader: shader.treeFragment,
  }
  const tree = new Group()
  const { fir, lights, trails } = makeFir()
  tree.add(new Points(fir, new ShaderMaterial(sparkle)))
  tree.add(new Points(lights, new ShaderMaterial({ ...sparkle, defines: { LAMP: 1 } })))
  const tails = new LineSegments(trails, new ShaderMaterial({
    ...sparkle, vertexShader: trailVertex, fragmentShader: trailFragment,
  }))
  tails.frustumCulled = false
  tree.add(tails)
  const snow = new Points(makeSnow(), new ShaderMaterial({
    ...sparkle, vertexShader: shader.snowVertex, fragmentShader: shader.snowFragment,
  }))
  snow.frustumCulled = false
  scene.add(sky, tree, snow)

  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const gift = createGift(sparkle)
  const wish = createWish(canvas,gift,reduced,uniforms.economy)
  const paint = wishFocus(renderer,scene,camera,gift.group)
  const magic = createMagic(canvas,scene,camera,tree,fir,sparkle,duration,reduced,gift.contains,wish)
  let dirty = true, slowTime = 0
  // Quality changes affect only the drawing buffer, not CSS coordinates or pointer capture.
  function setResolution(w,h) {
    const budget = uniforms.economy.value ? 2900000 : 4800000
    const ratio = Math.min(devicePixelRatio, 3, Math.sqrt(budget / (w*h)))
    renderer.setDrawingBufferSize(w, h, ratio)
    uniforms.pixelRatio.value = ratio
    uniforms.scale.value = h / uniforms.frame.value.y * ratio / 540
  }
  function resize() {
    dirty = true
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    magic.reset()
    // Match native phone pixels and avoid upscaling common 1440p displays.
    const safe = getComputedStyle(document.documentElement)
    const top = parseFloat(safe.getPropertyValue('--top')) || 0
    const bottom = parseFloat(safe.getPropertyValue('--bottom')) || 0
    const side = parseFloat(safe.getPropertyValue('--side')) || 0
    const avail = h-top-bottom
    const width = w-2*side
    const portrait = width < avail
    const compact = uniforms.compact.value = Math.max(0,Math.min(1,(850-Math.min(w,h))/420))
    const height = Math.min(avail * (portrait ? 0.63 : 0.655), width * 1.04)
    const frame = uniforms.frame.value.set(w / height, h / height)
    setResolution(w,h)
    camera.aspect = w / h
    camera.fov = 360 / Math.PI * Math.atan(frame.y / (2 * camera.position.z))
    const centre = top + avail/2 + height*Math.min(0.111, width/avail*0.12)
    const gapCentre = portrait ? (centre+.56*height+h-bottom)/2 : (top+centre-.56*height)/2
    hint.style.top = Math.max(top+16,Math.min(h-bottom-22,gapCentre))+'px'
    camera.position.y = uniforms.offsetY.value = (centre-h/2)/height
    camera.updateProjectionMatrix()
    gift.layout(w,width,height,centre,h-bottom)
    wish.layout(w,h,top,centre-height*.5)
    snow.geometry.setDrawRange(0, Math.min(maxSnow, Math.round(w*h/3050*(1+compact*0.47))))
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  // Start linking the hidden interaction and gift shaders before the first tap.
  renderer.compileAsync(scene,camera)
  renderer.compileAsync(gift.group,camera)

  const interval = 1000/60
  let last = 0, nextFrame = 0
  tree.rotation.y = magic.target
  const finalLabel = canvas.getAttribute('aria-label')
  canvas.setAttribute('aria-label', '午夜雪落，蓝白星光在地面轻轻浮动。')
  button.addEventListener('click', () => {
    button.disabled = true
    ceremony.value = 0
    dirty = true
    canvas.setAttribute('aria-label', '星光沿螺旋升起，逐层汇聚成圣诞树。')
  }, { once: true })
  reduced.addEventListener('change', () => {
    magic.reset()
    if (reduced.matches) magic.target = tree.rotation.y
    dirty = true
  })
  canvas.addEventListener('webglcontextrestored', () => { dirty = true })
  function draw(now) {
    if (reduced.matches && !dirty && !wish.settling && tree.rotation.y === magic.target) return
    // Carry fractional refresh intervals across frames (e.g. 90/144 Hz).
    // Don't try to catch up after a stall or a pause.
    if (now < nextFrame-.8) return
    nextFrame = Math.max(now-interval*.4,nextFrame) + interval
    const dt = Math.min(0.06, (now - last) / 1000)
    last = now
    if (!reduced.matches && !uniforms.economy.value) {
      slowTime = Math.max(0, slowTime + (dt>0.036 ? dt : -dt*0.5))
      if (slowTime>1.2) {
        uniforms.economy.value = 1
        if (tails.parent) trails.setDrawRange(0,Math.floor(trails.index.count/6)*2)
        setResolution(canvas.clientWidth,canvas.clientHeight)
      }
    }
    if (ceremony.value >= 0 && ceremony.value < duration) {
      ceremony.value = reduced.matches ? duration : Math.min(duration, ceremony.value + dt)
      if (ceremony.value >= 1.1 && button.isConnected) button.remove()
      if (ceremony.value === duration) {
        hint.hidden = false
        canvas.setAttribute('aria-label', finalLabel)
        tree.remove(tails)
        scene.add(gift.group)
        trails.dispose()
        tails.material.dispose()
      }
    }
    if (!reduced.matches) {
      uniforms.time.value += dt
      if (!magic.pressed && ceremony.value > 0) {
        magic.target += dt * (0.043 + 0.21 * Math.sin(Math.PI * ceremony.value / duration) ** 2)
      }
    }
    const target = magic.target
    const previousAngle = tree.rotation.y
    tree.rotation.y = reduced.matches
      ? target
      : target + (tree.rotation.y - target) * Math.exp(-dt * 10)
    if (wish.active) wish.update(dt)
    else if (ceremony.value === duration) magic.update(dt,(tree.rotation.y-previousAngle)/dt)
    dirty = false
    paint(wish.focus,now)
  }
  document.addEventListener('visibilitychange', () => {
    magic.reset()
    nextFrame = last = performance.now()
    renderer.setAnimationLoop(document.hidden ? null : draw)
  })
  renderer.setAnimationLoop(draw)
}
