import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import './style.css'
import { things, type Reaction, type Thing } from './content'
import { InkPipeline } from './scene/ink'
import { looks, moods, pixelPalette, type Mood, type MoodName, type PaletteName, type StyleName } from './scene/palette'
import { HOVER_LAYER, PixelPipeline } from './scene/pixel'
import { ROOM_BOUNDS, buildRoom, type Interactive, type RoomBuild } from './scene/room'

function el<T extends HTMLElement>(selector: string) {
  return document.querySelector<T>(selector)!
}

const canvasHost = el('#app')
const titleblock = el('.titleblock')
const heading = el('h1')
const tooltip = el('#tooltip')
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
/** 低分辨率画面大约多高（像素）。越小色块越大 */
const PIXEL_HEIGHT = 240

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.1
canvasHost.appendChild(renderer.domElement)

const scene = new THREE.Scene()
scene.fog = new THREE.Fog('#000000', 13, 30)

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100)

const controls = new OrbitControls(camera, renderer.domElement)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.enablePan = false
controls.minDistance = 1.5
// 只能从敞开的前侧和右侧看，不会绕到墙后面去
controls.minPolarAngle = 0.3
controls.maxPolarAngle = 1.45
controls.minAzimuthAngle = -0.4
controls.maxAzimuthAngle = 1.3

// ---------- 相机取景 ----------

// 默认机位：从右前上方看向房间中心
const HOME_TARGET = new THREE.Vector3(0.1, 0.95, -0.15)
const HOME_DIR = new THREE.Vector3(0.58, 0.46, 0.68).normalize()

interface Pose {
  pos: THREE.Vector3
  target: THREE.Vector3
}

/** 以 dir 为观察方向时，画面朝右和朝上的世界方向 */
function screenAxes(dir: THREE.Vector3) {
  const forward = dir.clone().negate()
  const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize()
  const up = new THREE.Vector3().crossVectors(right, forward).normalize()
  return { right, up }
}

/** 从默认机位看过去，房间在画面里的宽高比。用来比较两种取景区域哪边能把房间放得更大 */
const ROOM_ASPECT = 1.25

interface Region {
  x: number
  y: number
  w: number
  h: number
}

/** 这个区域能把房间放到多大 */
function roomScale(region: Region) {
  return Math.min(region.w / ROOM_ASPECT, region.h)
}

/**
 * 画面里留给 3D 房间的区域（像素）。
 * 房间放在标题块的右边，或者标题块的下面，哪边放得更大用哪边；右边还要让开展开时的导览面板。
 */
function freeRegion(): Region {
  const width = window.innerWidth
  const height = window.innerHeight
  const side = 24
  const bottom = side + 60
  // 窄屏时导览面板贴在底部，不占右边的宽度
  const panelSpace = panel.hidden || width <= NARROW ? 0 : PANEL_WIDTH + side * 2
  // 特写时标题块是透明的，不用让开
  const block = focused ? DOMRect.fromRect({ x: 0, y: 0, width: 0, height: 0 }) : titleblock.getBoundingClientRect()
  const beside = { x: block.right + side, y: side, w: width - panelSpace - side - (block.right + side), h: height - side - bottom }
  const below = { x: side, y: block.bottom + side, w: width - panelSpace - side * 2, h: height - bottom - (block.bottom + side) }
  if (beside.w >= 320 && roomScale(beside) >= roomScale(below)) return beside
  return below
}

/** 注视点默认在屏幕中心。这里算出把注视点挪到留白区域中心所需的世界坐标偏移 */
function regionOffset(dir: THREE.Vector3, distance: number) {
  const region = freeRegion()
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect
  // 注视点所在深度上，一个像素对应的世界长度
  const unit = (2 * tanH * distance) / window.innerWidth
  const toRight = window.innerWidth / 2 - (region.x + region.w / 2)
  const toUp = region.y + region.h / 2 - window.innerHeight / 2
  const { right, up } = screenAxes(dir)
  return right.multiplyScalar(toRight * unit).add(up.multiplyScalar(toUp * unit))
}

/** 全景机位：整间房（含墙体）刚好落进留白区域 */
function overviewPose(): Pose {
  const region = freeRegion()
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
  const tanH = tanV * camera.aspect
  const { right, up } = screenAxes(HOME_DIR)
  let distance = 6
  const v = new THREE.Vector3()
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? ROOM_BOUNDS.max.x : ROOM_BOUNDS.min.x, i & 2 ? ROOM_BOUNDS.max.y : ROOM_BOUNDS.min.y, i & 4 ? ROOM_BOUNDS.max.z : ROOM_BOUNDS.min.z)
    v.sub(HOME_TARGET)
    const along = v.dot(HOME_DIR)
    distance = Math.max(
      distance,
      along + (Math.abs(v.dot(right)) * window.innerWidth) / (tanH * region.w),
      along + (Math.abs(v.dot(up)) * window.innerHeight) / (tanV * region.h),
    )
  }
  const target = HOME_TARGET.clone().add(regionOffset(HOME_DIR, distance))
  return { pos: target.clone().addScaledVector(HOME_DIR, distance), target }
}

/** 特写机位：保持当前的观察方向，镜头推近到某件家具，并把它放在留白区域中央 */
function focusPose(entry: Interactive): Pose {
  room.group.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(entry.object)
  const center = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())
  center.y = Math.max(center.y, 0.7)
  const radius = Math.max(size.x, size.y, size.z) / 2
  const dir = camera.position.clone().sub(controls.target).normalize()
  const distance = THREE.MathUtils.clamp(radius * 3.4 + 0.8, 2.4, 5.5)
  const target = center.add(regionOffset(dir, distance))
  return { pos: target.clone().addScaledVector(dir, distance), target }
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

function backToOverview() {
  focused = false
  document.body.classList.remove('is-focused')
  showOverview()
  goTo(overviewPose(), 900)
}

// ---------- 场景 ----------

let room!: RoomBuild
let mood: Mood = moods.pixelDay
let moodName: MoodName = 'pixelDay'
let style: StyleName = 'pixel'
// 默认进像素风的晴日：最亮、细节最清楚
let palette: PaletteName = 'day'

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

/** 让后期管线的画布和页面画布一样大（按实际像素算，含像素比） */
function fitPost() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2())
  ink?.setSize(size.x, size.y)
  pixels?.setSize(size.x, size.y)
}

function applyLook() {
  moodName = looks[style][palette]
  mood = moods[moodName]
  settleAll()
  setHovered(null)
  if (room) {
    scene.remove(room.group)
    room.dispose()
  }
  room = buildRoom(mood)
  scene.add(room.group)
  scene.background = new THREE.Color(mood.colors.background)
  scene.fog = new THREE.Fog(mood.colors.background, mood.fog.near, mood.fog.far)
  outline.material.color.set(mood.ui.hover)
  if (mood.style === 'toon') {
    ink ??= new InkPipeline(renderer.getPixelRatio())
    ink.setView(camera.near, camera.far)
  }
  if (mood.style === 'pixel') {
    pixels ??= new PixelPipeline(PIXEL_HEIGHT)
    pixels.setSwatches(pixelPalette(mood))
    pixels.setInk(mood.ink, mood.ui.hover, mood.ui.accent)
    pixels.setView(camera.near, camera.far)
  }
  fitPost()
  document.body.classList.toggle('is-pixel', mood.style === 'pixel')

  const root = document.documentElement.style
  root.setProperty('--bg', mood.ui.bg)
  root.setProperty('--ink', mood.ui.ink)
  root.setProperty('--paper', mood.ui.paper)
  root.setProperty('--panel-ink', mood.ui.panelInk)
  root.setProperty('--accent', mood.ui.accent)
  root.setProperty('--panel-accent', mood.ui.panelAccent)
  root.setProperty('--on-accent', mood.ui.onAccent)
  for (const button of styleButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.style === style))
  }
  for (const button of paletteButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.palette === palette))
  }
  // 漫画只有黑白一套，配色选哪个都一样，这一组就先变灰
  palettes.setAttribute('aria-disabled', String(style === 'toon'))
  renderHeading()
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
  fitPost()
  if (!focused) goTo(overviewPose(), 0)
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
  g.fillStyle = getComputedStyle(heading).color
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
const ANIMATED = new Set<Reaction>(['jump', 'squash', 'spin', 'wiggle', 'drawer', 'purr'])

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
    duration: reaction === 'spin' ? 720 : 560,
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
        object.position.y = bounce.position.y + 0.1 * Math.abs(Math.sin(Math.PI * 2 * t)) * (1 - t * 0.4)
        break
      case 'squash':
        object.scale.set(bounce.scale.x * (1 + 0.16 * wave), bounce.scale.y * (1 - 0.3 * wave), bounce.scale.z * (1 + 0.16 * wave))
        break
      case 'spin':
        object.rotation.y = bounce.rotation.y + Math.PI * 2 * (1 - fade * fade * fade)
        break
      case 'wiggle':
        object.rotation.z = bounce.rotation.z + 0.2 * Math.sin(Math.PI * 6 * t) * fade
        break
      case 'drawer':
        object.position.z = bounce.position.z + 0.16 * wave
        break
      case 'purr':
        object.position.y = bounce.position.y + 0.05 * wave
        object.scale.set(bounce.scale.x * (1 + 0.06 * wave), bounce.scale.y * (1 - 0.08 * wave), bounce.scale.z * (1 + 0.06 * wave))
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
const pointer = new THREE.Vector2()
let pointerDirty = false
let hovered: Interactive | null = null

function setPointer(clientX: number, clientY: number) {
  pointer.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1)
  tooltip.style.left = `${clientX}px`
  tooltip.style.top = `${clientY}px`
  pointerDirty = true
}

function updateHover() {
  raycaster.setFromCamera(pointer, camera)
  // 对整间房做拾取，这样被桌子、椅子挡住的物件不会被误选
  const [hit] = raycaster.intersectObject(room.group, true)
  let next: Interactive | null = null
  // 从点中的那一块往上找，离它最近的登记过的物件就是它（键盘算键盘，桌面算书桌）
  for (let node: THREE.Object3D | null | undefined = hit?.object; node; node = node.parent) {
    if (node.userData.interactive) {
      next = node.userData.interactive as Interactive
      break
    }
  }
  setHovered(next)
}

function tooltipText(entry: Interactive) {
  const thing = thingById.get(entry.id)
  if (!thing) return entry.id
  if (thing.reaction === 'lamp') return room.lampOn ? `${thing.name} · 点一下关灯` : `${thing.name} · 点一下开灯`
  if (thing.reaction === 'neon') return `${thing.name} · 点一下开关`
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
  if (thing.reaction === 'lamp' || thing.reaction === 'neon') {
    if (thing.reaction === 'lamp') room.setLamp(!room.lampOn)
    else room.setNeon(!room.neonOn)
    tooltip.textContent = tooltipText(entry)
    say(
      thing.reaction === 'lamp' ? `${thing.name}${room.lampOn ? '亮了' : '关了'}。` : room.neonOn ? '灯带啪地亮了。' : '灯带灭了。',
      thing.name,
    )
    return
  }
  if (thing.section) {
    openSection(thing, entry)
    return
  }
  playReaction(thing.reaction ?? 'none', entry.object)
  const count = said.get(thing.id) ?? 0
  said.set(thing.id, count + 1)
  const lines = thing.lines ?? []
  if (lines.length) say(lines[count % lines.length], thing.name)
}

function openSection(thing: Thing, entry: Interactive) {
  hushDialog()
  focused = true
  document.body.classList.add('is-focused')
  goTo(focusPose(entry), 900)
  showSection(thing)
}

// ---------- 导览面板 ----------

function showPanel(open: boolean) {
  panel.hidden = !open
  panelOpen.hidden = open
  document.body.classList.toggle('panel-open', open)
}

function setPanelOpen(open: boolean) {
  showPanel(open)
  // 面板会挤占画面，全景机位要重新取景
  if (!focused) goTo(overviewPose(), 700)
}

function showOverview() {
  panelTitle.textContent = '每件家具都是一个入口'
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
  panelBody.replaceChildren(list)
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

// 记下按下时的位置：拖动超过几像素就算旋转视角，不算点击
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

// 画面够宽时导览面板默认展开，否则收起，把整个画面留给房间
applyLook()
showPanel(window.innerWidth >= 1500)
resize()
showOverview()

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
