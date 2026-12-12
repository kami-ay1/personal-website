import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import './style.css'
import { things, type Reaction, type Thing } from './content'
import { InkPipeline } from './scene/ink'
import { looks, MAX_SWATCHES, moods, type Mood, type MoodName, type PaletteName, type StyleName } from './scene/palette'
import { HOVER_LAYER, PixelPipeline, clusterColors } from './scene/pixel'
import { PICK_LAYER, STAGE, buildRoom, type Grid, type Interactive, type RoomBuild, type Snapped } from './scene/room'

function el<T extends HTMLElement>(selector: string) {
  return document.querySelector<T>(selector)!
}

const canvasHost = el('#app')
const heading = el('h1')
const tooltip = el('#tooltip')
const hint = el('.hint')
const dialog = el('#dialog')
const dialogName = el('#dialog .name')
const dialogText = el('#dialog .text')
const panel = el('#panel')
const panelTitle = el('#panel-title')
const panelBody = el('#panel-body')
const panelClose = el<HTMLButtonElement>('#panel-close')
const panelOpen = el<HTMLButtonElement>('#panel-open')
const palettes = el('#palettes')
const styleButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-style]'))
const paletteButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-palette]'))
const thingById = new Map(things.map((thing) => [thing.id, thing]))
/** 对应网站板块的物件，导览面板里按这个顺序列出来 */
const sections = things.filter((thing) => thing.section !== undefined)
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 导览面板的宽度，与 style.css 里 #panel 的宽度一致 */
const PANEL_WIDTH = 320
/** 窄屏断点，与 style.css 的 media query 一致 */
const NARROW = 720
/** 镜头：像一支长焦，视角很窄，所以墙是平的、近处的东西不会大出一截；只往下俯一点点 */
const LENS = { fov: 8, tilt: 6 }
/**
 * 默认一屏能看到多大（米）：宽屏时高度不变、两边多露出墙；窄屏时保住宽度。
 * 最多拉到 1.35 倍高，面板开着的时候整间房（连右边的搁板）也收得进留白的那一段
 */
const FRAME = { height: 2.7, minWidth: 4.8 }
/** 不是像素风时，贴图按每米多少格来画 */
const FLAT_GRID = 110

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
canvasHost.appendChild(renderer.domElement)

const scene = new THREE.Scene()

const camera = new THREE.PerspectiveCamera(LENS.fov, 1, 0.3, 80)
/** 取色和量像素疏密用的相机：永远架在默认机位上，不跟着用户拖动 */
const probe = new THREE.PerspectiveCamera(LENS.fov, 1, 0.3, 80)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.rotateSpeed = 0.35
controls.zoomSpeed = 0.7
controls.panSpeed = 0.8
// 鼠标右键平移；触屏上单指平移、双指缩放，因为竖着的屏幕一次看不全房间
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
if (window.matchMedia('(pointer: coarse)').matches) controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }

// ---------- 相机取景 ----------

interface Pose {
  pos: THREE.Vector3
  target: THREE.Vector3
  distance: number
}

/** 画面里没被导览面板挡住的那一段有多宽（CSS 像素） */
function freeWidth() {
  const width = canvasHost.clientWidth
  return panel.hidden || width <= NARROW ? width : width - PANEL_WIDTH - 34
}

/**
 * 默认一屏能看到多大（米）。
 * 面板展开时画面变窄，就把镜头拉远一点，房间主体才不会被面板挡住。
 */
function frameSize() {
  const width = canvasHost.clientWidth
  const height = canvasHost.clientHeight
  const free = freeWidth()
  const frameHeight = THREE.MathUtils.clamp((FRAME.minWidth * height) / free, FRAME.height, FRAME.height * 1.35)
  return { height: frameHeight, width: (frameHeight * width) / height, freeWidth: (frameHeight * free) / height }
}

/** 全景机位：正对着墙往下俯一点，画面上沿正好是墙顶，房间主体落在留白区域正中 */
function overviewPose(): Pose {
  const theta = THREE.MathUtils.degToRad(LENS.tilt)
  const half = THREE.MathUtils.degToRad(LENS.fov) / 2
  const frame = frameSize()
  const distance = frame.height / (2 * Math.tan(half))
  // 画面中心比留白区域的中心偏右，所以注视点往左挪；挪的时候以房间主体的中点为准
  const target = new THREE.Vector3((STAGE.x0 + STAGE.x1) / 2 - (frame.width - frame.freeWidth) / 2, 0, 0)
  target.y = STAGE.top + distance * Math.cos(theta) * Math.tan(theta - half) - distance * Math.sin(theta)
  const pos = target.clone().add(new THREE.Vector3(0, Math.sin(theta), Math.cos(theta)).multiplyScalar(distance))
  return { pos, target, distance }
}

/** 这台相机取景时，房间主体要放在离画面左边多远（CSS 像素） */
function freeCenter() {
  return freeWidth() / 2
}

/** 特写机位：保持现在的观察方向，镜头推近到某件东西，并把它放在留白区域中央 */
function focusPose(entry: Interactive): Pose {
  room.group.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(entry.object)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  // 墙和地板大得没有边，就取房间中间那一段
  if (size.x > 20) {
    center.set(0, 1.15, 0.5)
    size.set(4.8, 2.3, 1.1)
  }
  const width = canvasHost.clientWidth
  const height = canvasHost.clientHeight
  const half = THREE.MathUtils.degToRad(LENS.fov) / 2
  const tanV = Math.tan(half)
  const tanH = tanV * (width / height)
  const fill = 0.6
  const fit = Math.max(size.y / (2 * tanV * fill), (size.x * width) / (2 * tanH * fill * freeWidth()))
  // 最近只推到 1.3 米；最远不超过全景机位的八成，墙和地板这两样“没有边”的东西才看得全
  const distance = THREE.MathUtils.clamp(Math.max(fit, center.z + 1.1), 1.3, overviewPose().distance * 0.8)
  const dir = camera.position.clone().sub(controls.target).normalize()
  const forward = dir.clone().negate()
  const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize()
  // 注视点所在深度上，一个像素对应的世界长度
  const unit = (2 * tanH * distance) / width
  const target = center.clone()
  target.y = Math.max(center.y, 0.55)
  // 画面中心在留白区域中心的右边，所以往右挪
  target.addScaledVector(right, (width / 2 - freeCenter()) * unit)
  return { pos: target.clone().addScaledVector(dir, distance), target, distance }
}

/** 镜头能活动的范围：全景时只许小幅转动（看看侧面），特写时放宽一些 */
function applyLimits(distance: number) {
  const theta = Math.PI / 2 - THREE.MathUtils.degToRad(LENS.tilt)
  controls.minDistance = distance * 0.4
  controls.maxDistance = distance * 1.3
  controls.minPolarAngle = theta - 0.12
  controls.maxPolarAngle = theta + 0.07
  controls.minAzimuthAngle = focused ? -0.5 : -0.17
  controls.maxAzimuthAngle = focused ? 0.5 : 0.17
}

interface CameraTween {
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  fromTarget: THREE.Vector3
  toTarget: THREE.Vector3
  start: number
  duration: number
}
let tween: CameraTween | null = null

/** 把镜头挪到某个机位。duration 为 0（或系统要求减少动效）时直接切过去 */
function goTo(pose: Pose, duration: number) {
  applyLimits(pose.distance)
  if (duration <= 0 || reduceMotion) {
    tween = null
    camera.position.copy(pose.pos)
    controls.target.copy(pose.target)
    return
  }
  tween = {
    fromPos: camera.position.clone(),
    toPos: pose.pos,
    fromTarget: controls.target.clone(),
    toTarget: pose.target,
    start: performance.now(),
    duration,
  }
}

let focused = false
let focusEntry: Interactive | null = null
/** 进板块之前导览面板是不是开着的，回去时恢复成那样 */
let panelWasOpen = false

const HINT = '拖动左右看 · 滚轮缩放 · 房间里的东西都能点'
const HINT_FOCUS = '拖动看看四周 · 滚轮缩放 · 按 Esc 或点“返回全景”回去'

function backToOverview() {
  focused = false
  focusEntry = null
  hint.textContent = HINT
  setHovered(null)
  document.body.classList.remove('is-focused')
  showOverview()
  // 面板原本是收着的，说明是直接点了房间里的东西进来的，回去时也收起来
  showPanel(panelWasOpen)
  goTo(overviewPose(), 900)
}

// ---------- 像素疏密 ----------

/**
 * 默认视角下，画面上每米有多少个像素。贴图照着它来画，墙上的东西就刚好一格对一个画面像素。
 * 面板开合会让镜头推近拉远，所以永远按“面板收起”时的机位来量，贴图不用跟着重画。
 */
function gridPose(): Pose {
  const theta = THREE.MathUtils.degToRad(LENS.tilt)
  const half = THREE.MathUtils.degToRad(LENS.fov) / 2
  const width = canvasHost.clientWidth
  const height = canvasHost.clientHeight
  const frameHeight = Math.max(FRAME.height, (FRAME.minWidth * height) / width)
  const distance = frameHeight / (2 * Math.tan(half))
  const target = new THREE.Vector3((STAGE.x0 + STAGE.x1) / 2, 0, 0)
  target.y = STAGE.top + distance * Math.cos(theta) * Math.tan(theta - half) - distance * Math.sin(theta)
  const pos = target.clone().add(new THREE.Vector3(0, Math.sin(theta), Math.cos(theta)).multiplyScalar(distance))
  return { pos, target, distance }
}

function flatGrid(): Grid {
  return {
    wall: FLAT_GRID,
    wallY: FLAT_GRID,
    floor: FLAT_GRID / 2,
    at: () => FLAT_GRID,
    snapRect: (x0, y0, x1, y1) => ({
      x: x0,
      y: y0,
      w: x1 - x0,
      h: y1 - y0,
      pw: Math.max(1, Math.round((x1 - x0) * FLAT_GRID)),
      ph: Math.max(1, Math.round((y1 - y0) * FLAT_GRID)),
    }),
  }
}

function measureGrid(): Grid {
  if (mood.style !== 'pixel' || !pixels) return flatGrid()
  const { w, h } = pixels.size
  const origin = pixels.origin
  const home = gridPose()
  probe.aspect = canvasHost.clientWidth / canvasHost.clientHeight
  probe.updateProjectionMatrix()
  probe.position.copy(home.pos)
  probe.lookAt(home.target)
  probe.updateMatrixWorld()

  const v = new THREE.Vector3()
  const project = (x: number, y: number, z: number) => {
    v.set(x, y, z).project(probe)
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h }
  }
  const perMetre = (a: number[], b: number[]) => {
    const p = project(a[0], a[1], a[2])
    const q = project(b[0], b[1], b[2])
    return Math.hypot(q.x - p.x, q.y - p.y)
  }
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  /** 画面上的一个像素格点，落在离墙 depth 米的那一层上的哪一点 */
  const back = (x: number, y: number, depth: number) => {
    ndc.set((x / w) * 2 - 1, 1 - (y / h) * 2)
    ray.setFromCamera(ndc, probe)
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -depth)
    return ray.ray.intersectPlane(plane, new THREE.Vector3()) ?? new THREE.Vector3()
  }
  return {
    wall: perMetre([0, 1.2, 0], [1, 1.2, 0]),
    wallY: perMetre([0, 0.6, 0], [0, 1.8, 0]) / 1.2,
    floor: perMetre([0, 0, 0.35], [0, 0, 1.35]),
    at: (z: number) => perMetre([0, 0.8, z], [1, 0.8, z]),
    snapRect: (x0, y0, x1, y1, depth = 0): Snapped => {
      const a = project(x0, y1, depth)
      const b = project(x1, y0, depth)
      const ax = Math.round(a.x - origin.x) + origin.x
      const ay = Math.round(a.y - origin.y) + origin.y
      const bx = Math.round(b.x - origin.x) + origin.x
      const by = Math.round(b.y - origin.y) + origin.y
      const topLeft = back(ax, ay, depth)
      const bottomRight = back(bx, by, depth)
      return {
        x: topLeft.x,
        y: bottomRight.y,
        w: bottomRight.x - topLeft.x,
        h: topLeft.y - bottomRight.y,
        pw: Math.max(1, Math.round(bx - ax)),
        ph: Math.max(1, Math.round(by - ay)),
      }
    },
  }
}

// ---------- 场景 ----------

let room!: RoomBuild
let roomGrid: Grid = flatGrid()
let mood: Mood = moods.pixelDusk
let moodName: MoodName = 'pixelDusk'
let style: StyleName = 'pixel'
// 默认进像素风的黄昏：屋里有灯、窗外有城市
let palette: PaletteName = 'dusk'

// 悬停时给物件套一个线框（像素风不用它，像素风在后期里沿轮廓描边）。
// 它单独放在一个场景里，最后叠画到画面上：不会被家具挡住，也不会被当成房间的一部分
const overlay = new THREE.Scene()
const outline = new THREE.BoxHelper(new THREE.Object3D(), '#ffffff')
outline.material.depthTest = false
outline.material.transparent = true
outline.material.opacity = 0.9
outline.visible = false
overlay.add(outline)

/** 两套后期管线，第一次切到对应风格时才创建 */
let ink: InkPipeline | null = null
let pixels: PixelPipeline | null = null

function fitPost() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2())
  ink?.setSize(size.x, size.y)
  pixels?.setSize(canvasHost.clientWidth, canvasHost.clientHeight, renderer.getPixelRatio())
}

/** 把默认机位那一帧里的颜色聚类成色板。换配色、开关灯之后都要重新取一次 */
function refreshPalette() {
  if (mood.style !== 'pixel' || !pixels || !room) return
  const bytes = pixels.capture(renderer, scene, probe)
  if (bytes) pixels.setSwatches(clusterColors(bytes, MAX_SWATCHES))
}

function placeProbe() {
  const home = gridPose()
  probe.aspect = canvasHost.clientWidth / canvasHost.clientHeight
  probe.updateProjectionMatrix()
  probe.position.copy(home.pos)
  probe.lookAt(home.target)
  probe.updateMatrixWorld()
}

/** 按当前的网格疏密重新搭房间，灯的开关状态保持不变 */
function rebuildRoom() {
  const lamp = room?.lampOn ?? mood.lampOn
  if (room) {
    scene.remove(room.group)
    room.dispose()
  }
  setHovered(null)
  roomGrid = measureGrid()
  room = buildRoom(mood, roomGrid)
  room.setLamp(lamp)
  scene.add(room.group)
  if (focused && focusEntry) goTo(focusPose(focusEntry), 0)
  refreshPalette()
}

function applyLook() {
  moodName = looks[style][palette]
  mood = moods[moodName]
  settleAll()
  setHovered(null)
  if (mood.style === 'pixel') pixels ??= new PixelPipeline()
  fitPost()
  scene.background = new THREE.Color(mood.colors.background)
  scene.fog = new THREE.Fog(mood.colors.background, mood.fog.near, mood.fog.far)
  outline.material.color.set(mood.ui.hover)
  if (mood.style === 'toon') {
    ink ??= new InkPipeline(renderer.getPixelRatio())
    ink.setView(camera.near, camera.far)
  }
  if (mood.style === 'pixel' && pixels) {
    pixels.setInk(mood.ink, mood.ui.hover, mood.ui.accent, mood.line, mood.fold)
    pixels.setView(camera.near, camera.far)
  }
  // 换了样子就回到全景
  if (focused) {
    focused = false
    focusEntry = null
    hint.textContent = HINT
    document.body.classList.remove('is-focused')
    showOverview()
    showPanel(panelWasOpen)
  }
  placeProbe()
  rebuildRoom()
  goTo(overviewPose(), 0)

  document.body.classList.toggle('is-pixel', mood.style === 'pixel')

  const root = document.documentElement.style
  root.setProperty('--bg', mood.ui.bg)
  root.setProperty('--fg', mood.ui.fg)
  root.setProperty('--panel', mood.ui.panel)
  root.setProperty('--panel-fg', mood.ui.panelFg)
  root.setProperty('--accent', mood.ui.accent)
  root.setProperty('--panel-accent', mood.ui.panelAccent)
  root.setProperty('--on-accent', mood.ui.onAccent)
  for (const button of styleButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.style === style))
  }
  for (const button of paletteButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.palette === palette))
  }
  // 漫画只有黑白一套，天色选哪个都一样，这一组就先变灰
  palettes.setAttribute('aria-disabled', String(style === 'toon'))
  renderHeading()
}

let rebuildTimer = 0

function resize() {
  const width = canvasHost.clientWidth
  const height = canvasHost.clientHeight
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  // 拖到清晰度不同的屏幕上时，像素比会变
  const ratio = Math.min(window.devicePixelRatio, 2)
  if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio)
  renderer.setSize(width, height)
  fitPost()
  placeProbe()
  applyLimits(overviewPose().distance)
  if (!focused) goTo(overviewPose(), 0)
  // 画面像素的疏密变了（换了清晰度不同的屏幕），贴图要重画才对得上格子。等窗口不再变了再做
  window.clearTimeout(rebuildTimer)
  rebuildTimer = window.setTimeout(() => {
    if (!room) return
    const grid = measureGrid()
    if (Math.abs(grid.wall / roomGrid.wall - 1) < 0.05 && Math.abs(grid.floor / roomGrid.floor - 1) < 0.08) return
    rebuildRoom()
  }, 240)
}

// ---------- 标题 ----------

const HEADING = '欢迎来我的小房间'

/**
 * 像素风下把标题画成点阵字：先用 12px 的宋体画在一张小画布上（Windows 上它是点阵字体），
 * 再不插值地放大两倍。当前的宋体不是点阵的，就退回普通文字。
 */
function renderHeading() {
  heading.replaceChildren()
  if (mood.style !== 'pixel') {
    heading.textContent = HEADING
    return
  }
  const font = '12px "SimSun", "宋体"'
  const small = document.createElement('canvas')
  const g = small.getContext('2d', { willReadFrequently: true })!
  g.font = font
  small.width = Math.ceil(g.measureText(HEADING).width) + 2
  small.height = 16
  g.font = font
  g.textBaseline = 'top'
  // 文字颜色有半秒的过渡动画，刚换配色时算出来的还是旧颜色，所以直接读变量
  g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--fg').trim()
  g.fillText(HEADING, 1, 2)

  // 点阵字体的像素要么全透明要么全实；有半透明的像素就说明它是抗锯齿画出来的
  const data = g.getImageData(0, 0, small.width, small.height).data
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 0 && data[i] !== 255) {
      heading.textContent = HEADING
      return
    }
  }
  const scale = 2
  const big = document.createElement('canvas')
  big.width = small.width * scale
  big.height = small.height * scale
  big.setAttribute('role', 'img')
  big.setAttribute('aria-label', HEADING)
  const b = big.getContext('2d')!
  b.imageSmoothingEnabled = false
  b.drawImage(small, 0, 0, big.width, big.height)
  heading.append(big)
}

// ---------- 小动画 ----------

/** 点一下之后会动起来的那几种反应 */
const ANIMATED = new Set<Reaction>(['jump', 'squash', 'wiggle', 'drawer', 'purr'])

interface Bounce {
  object: THREE.Object3D
  reaction: Reaction
  start: number
  duration: number
  /** 动画开始前的位置、朝向、大小，放完后原样恢复 */
  position: THREE.Vector3
  rotation: THREE.Euler
  scale: THREE.Vector3
}
const bounces: Bounce[] = []

function settle(bounce: Bounce) {
  bounce.object.position.copy(bounce.position)
  bounce.object.rotation.copy(bounce.rotation)
  bounce.object.scale.copy(bounce.scale)
}

function settleAll() {
  for (const bounce of bounces) settle(bounce)
  bounces.length = 0
}

function playReaction(reaction: Reaction, object: THREE.Object3D) {
  // 这个物件上还有动画没放完，先复位
  for (let i = bounces.length - 1; i >= 0; i--) {
    if (bounces[i].object === object) {
      settle(bounces[i])
      bounces.splice(i, 1)
    }
  }
  if (reduceMotion || !ANIMATED.has(reaction)) return
  bounces.push({
    object,
    reaction,
    start: performance.now(),
    duration: 560,
    position: object.position.clone(),
    rotation: object.rotation.clone(),
    scale: object.scale.clone(),
  })
}

function stepBounces(now: number) {
  for (let i = bounces.length - 1; i >= 0; i--) {
    const bounce = bounces[i]
    const t = (now - bounce.start) / bounce.duration
    if (t >= 1) {
      settle(bounce)
      bounces.splice(i, 1)
      continue
    }
    const object = bounce.object
    const wave = Math.sin(Math.PI * t)
    const fade = 1 - t
    switch (bounce.reaction) {
      case 'jump':
        object.position.y = bounce.position.y + 0.04 * Math.abs(Math.sin(Math.PI * 2 * t)) * (1 - t * 0.4)
        break
      case 'squash':
        object.scale.set(bounce.scale.x * (1 + 0.16 * wave), bounce.scale.y * (1 - 0.3 * wave), bounce.scale.z * (1 + 0.16 * wave))
        break
      case 'wiggle':
        object.rotation.z = bounce.rotation.z + 0.2 * Math.sin(Math.PI * 6 * t) * fade
        break
      case 'drawer':
        object.position.z = bounce.position.z + 0.16 * wave
        break
      case 'purr':
        object.position.y = bounce.position.y + 0.02 * wave
        break
    }
  }
}

// ---------- 对话框 ----------

let saying = 0
let hideDialog: number | undefined

function hushDialog() {
  saying += 1
  window.clearTimeout(hideDialog)
  dialog.hidden = true
}

/** 底部的对话框里一个字一个字打出来说的话，过一会儿自己收起 */
function say(text: string, name = '') {
  const token = ++saying
  window.clearTimeout(hideDialog)
  const chars = Array.from(text)
  dialogName.textContent = name
  dialogName.hidden = name === ''
  dialog.hidden = false
  let shown = 0
  const type = () => {
    if (token !== saying) return
    shown += 1
    dialogText.textContent = chars.slice(0, shown).join('')
    if (shown < chars.length) window.setTimeout(type, 34)
  }
  if (reduceMotion) dialogText.textContent = text
  else {
    dialogText.textContent = ''
    window.setTimeout(type, 34)
  }
  // 打完之后至少停两秒多，留出读的时间
  hideDialog = window.setTimeout(() => {
    if (token === saying) dialog.hidden = true
  }, reduceMotion ? 2800 : 2400 + chars.length * 110)
}

// ---------- 拾取与悬停 ----------

const raycaster = new THREE.Raycaster()
// 只为了好点中才加的东西放在这一层：相机看不到，拾取的光线看得到
raycaster.layers.enable(PICK_LAYER)
const pointer = new THREE.Vector2()
let pointerDirty = false
let hovered: Interactive | null = null

function setPointer(clientX: number, clientY: number) {
  const bounds = canvasHost.getBoundingClientRect()
  pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1
  pointer.y = -((clientY - bounds.top) / bounds.height) * 2 + 1
  tooltip.style.left = `${clientX - bounds.left}px`
  tooltip.style.top = `${clientY - bounds.top}px`
  pointerDirty = true
}

function updateHover() {
  raycaster.setFromCamera(pointer, camera)
  // 对整间房做拾取，这样被桌子、显示器挡住的东西不会被误选
  const hits = raycaster.intersectObject(room.group, true)
  // 从点中的那一块往上找，离它最近的登记过的物件就是它（键盘算键盘，桌面算书桌）
  const owner = (hit: THREE.Intersection) => {
    for (let node: THREE.Object3D | null | undefined = hit.object; node; node = node.parent) {
      if (node.userData.interactive) return node.userData.interactive as Interactive
    }
    return null
  }
  let next: Interactive | null = null
  for (const hit of hits) {
    const found = owner(hit)
    if (found) {
      next = found
      break
    }
  }
  setHovered(next)
}

function tooltipText(entry: Interactive) {
  const thing = thingById.get(entry.id)
  if (!thing) return entry.id
  if (thing.reaction === 'lamp') return room.lampOn ? `${thing.name} · 点一下关灯` : `${thing.name} · 点一下开灯`
  return thing.section ? `${thing.name} · ${thing.section}` : thing.name
}

function setHovered(next: Interactive | null) {
  if (hovered && hovered !== next && mood.style === 'pixel') {
    hovered.object.traverse((node) => node.layers.set(0))
  }
  hovered = next
  renderer.domElement.classList.toggle('is-pointer', next !== null)
  tooltip.hidden = next === null
  outline.visible = false
  if (!next) return
  if (mood.style === 'pixel') {
    // 像素风：把这件东西额外放到悬停层，后期只给它描一圈边
    next.object.traverse((node) => node.layers.enable(HOVER_LAYER))
  } else {
    outline.setFromObject(next.object)
    outline.visible = true
  }
  tooltip.textContent = tooltipText(next)
}

// ---------- 点击 ----------

/** 每样东西说过几句话了，轮换着来 */
const said = new Map<string, number>()

function activate(entry: Interactive) {
  const thing = thingById.get(entry.id)
  if (!thing) return
  const reaction = thing.reaction ?? 'none'
  if (reaction === 'lamp') {
    room.setLamp(!room.lampOn)
    tooltip.textContent = tooltipText(entry)
    say(room.lampOn ? `${thing.name}亮了。` : `${thing.name}关了。`, thing.name)
    // 屋里的颜色变了，色板重新取一次
    refreshPalette()
    return
  }
  // 猫醒过来、手机亮起来
  room.poke(thing.id, performance.now())
  if (thing.section) {
    // 床这类东西点进去之前先做个小动作
    if (reaction !== 'none') playReaction(reaction, entry.object)
    openSection(thing, entry)
    return
  }
  playReaction(reaction, entry.object)
  const count = said.get(thing.id) ?? 0
  said.set(thing.id, count + 1)
  // 电子钟报的是真实时间
  if (thing.id === 'led') {
    const now = new Date()
    say(`现在是 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}。`, thing.name)
    return
  }
  const lines = thing.lines ?? []
  if (lines.length) say(lines[count % lines.length], thing.name)
}

function openSection(thing: Thing, entry: Interactive) {
  hushDialog()
  panelWasOpen = !panel.hidden
  focused = true
  focusEntry = entry
  hint.textContent = HINT_FOCUS
  document.body.classList.add('is-focused')
  // 镜头要挪走了，鼠标底下马上就是别的东西，先把手里的提示收起来
  setHovered(null)
  showSection(thing)
  goTo(focusPose(entry), 900)
}

// ---------- 导览面板 ----------

function showPanel(open: boolean) {
  panel.hidden = !open
  panelOpen.hidden = open
  document.body.classList.toggle('panel-open', open)
}

function setPanelOpen(open: boolean) {
  showPanel(open)
  setHovered(null)
  // 面板会挤占画面，镜头要重新取景
  if (focused && focusEntry) goTo(focusPose(focusEntry), 500)
  else goTo(overviewPose(), 600)
}

function showOverview() {
  panelTitle.textContent = '每样东西都是一个入口'
  const list = document.createElement('div')
  list.className = 'entries'
  for (const thing of sections) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'entry'
    const item = document.createElement('span')
    item.className = 'entry-item'
    item.textContent = thing.name
    const section = document.createElement('span')
    section.className = 'entry-section'
    section.textContent = thing.section ?? ''
    button.append(item, section)
    button.addEventListener('click', () => {
      const target = room.interactives.find((entry) => entry.id === thing.id)
      if (target) activate(target)
    })
    list.append(button)
  }
  const note = document.createElement('p')
  note.className = 'note'
  note.textContent = '房间里的东西都能点：灯可以开关，猫和桌上的小物件会回应你。'
  panelBody.replaceChildren(list, note)
}

function showSection(thing: Thing) {
  panelTitle.textContent = thing.section!
  const where = document.createElement('p')
  where.className = 'where'
  where.textContent = `房间里的${thing.name}`
  const blurb = document.createElement('p')
  blurb.className = 'blurb'
  blurb.textContent = thing.blurb ?? ''
  const note = document.createElement('p')
  note.className = 'note'
  note.textContent = '设计定稿后，这里放这个板块的真实内容。'
  const back = document.createElement('button')
  back.type = 'button'
  back.className = 'back'
  back.textContent = '返回全景'
  back.addEventListener('click', backToOverview)
  panelBody.replaceChildren(where, blurb, note, back)
  showPanel(true)
}

// ---------- 事件 ----------

styleButtons.forEach((button) => {
  button.addEventListener('click', () => {
    style = button.dataset.style as StyleName
    applyLook()
  })
})
paletteButtons.forEach((button) => {
  button.addEventListener('click', () => {
    palette = button.dataset.palette as PaletteName
    applyLook()
  })
})
panelClose.addEventListener('click', () => setPanelOpen(false))
panelOpen.addEventListener('click', () => {
  showOverview()
  setPanelOpen(true)
})
// 键盘上的 Esc 退出特写
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && focused) backToOverview()
})

// 记下按下时的位置：拖动超过几像素就算转动视角，不算点击
let pressed: { x: number; y: number } | null = null
renderer.domElement.addEventListener('pointerdown', (event) => {
  pressed = { x: event.clientX, y: event.clientY }
})
renderer.domElement.addEventListener('pointermove', (event) => {
  setPointer(event.clientX, event.clientY)
})
renderer.domElement.addEventListener('pointerleave', () => {
  setHovered(null)
})
renderer.domElement.addEventListener('pointerup', (event) => {
  setPointer(event.clientX, event.clientY)
  updateHover()
  if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 6 && hovered) {
    activate(hovered)
  }
  pressed = null
})

window.addEventListener('resize', resize)

// ---------- 启动与渲染循环 ----------

/**
 * 页面刚打开时画布可能还没排好版（宽高是 0），那时量不出画面像素的疏密。等它有了大小再开始
 */
function boot() {
  if (canvasHost.clientWidth < 1 || canvasHost.clientHeight < 1) {
    window.requestAnimationFrame(boot)
    return
  }
  applyLook()
  showPanel(false)
  resize()
  showOverview()
}

boot()

// 开发时把几样东西挂在窗口上，方便在控制台和自动化测试里查看画面
if (import.meta.env.DEV) {
  Object.defineProperty(window, '__room', {
    value: {
      renderer,
      scene,
      camera,
      probe,
      controls,
      THREE,
      get room() {
        return room
      },
      get pixels() {
        return pixels
      },
      get mood() {
        return mood
      },
    },
    writable: true,
  })
}

let lastRatioCheck = 0

/** 平移不能把房间拖出画面 */
function clampPan() {
  const target = controls.target
  const clamped = new THREE.Vector3(THREE.MathUtils.clamp(target.x, -2.7, 2.7), THREE.MathUtils.clamp(target.y, 0.3, 2.0), THREE.MathUtils.clamp(target.z, -0.2, 1.4))
  const shift = clamped.sub(target)
  if (shift.lengthSq() > 0) {
    controls.target.add(shift)
    camera.position.add(shift)
  }
}

renderer.setAnimationLoop(() => {
  const now = performance.now()
  if (pointerDirty) {
    updateHover()
    pointerDirty = false
  }
  if (tween) {
    const t = Math.min(1, (now - tween.start) / tween.duration)
    const k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    camera.position.lerpVectors(tween.fromPos, tween.toPos, k)
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, k)
    if (t >= 1) tween = null
  }
  stepBounces(now)
  // 屏幕的像素比不一定伴着 resize 事件变（比如页面被缩放），隔一会儿对一次
  if (now - lastRatioCheck > 500) {
    lastRatioCheck = now
    if (Math.min(window.devicePixelRatio, 2) !== renderer.getPixelRatio()) resize()
  }
  clampPan()
  controls.update()
  room.tick(now)
  if (mood.style === 'pixel' && pixels) {
    // 像素风：低分辨率出画，再放大
    pixels.render(renderer, scene, camera, hovered !== null, reduceMotion ? 0 : now / 1000)
  } else {
    // 其余风格直接出画；漫画走墨线网点管线
    if (ink && mood.style === 'toon') ink.render(renderer, scene, camera)
    else renderer.render(scene, camera)
    // 悬停线框最后叠上去，始终保持清晰
    if (outline.visible) {
      renderer.autoClear = false
      renderer.clearDepth()
      renderer.render(overlay, camera)
      renderer.autoClear = true
    }
  }
})
