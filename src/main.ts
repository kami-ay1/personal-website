import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import './style.css'
import { zones, type Zone } from './content'
import { InkPipeline } from './scene/ink'
import { moods, type MoodName } from './scene/palette'
import { ROOM_BOUNDS, buildRoom, type Interactive, type RoomBuild } from './scene/room'

function el<T extends HTMLElement>(selector: string) {
  return document.querySelector<T>(selector)!
}

const canvasHost = el('#app')
const tooltip = el('#tooltip')
const panel = el('#panel')
const panelTitle = el('#panel-title')
const panelBody = el('#panel-body')
const panelClose = el<HTMLButtonElement>('#panel-close')
const panelOpen = el<HTMLButtonElement>('#panel-open')
const moodButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mood]'))
const zoneById = new Map(zones.map((zone) => [zone.id, zone]))
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** 导览面板的宽度，与 style.css 里 #panel 的宽度一致 */
const PANEL_WIDTH = 320
/** 窄屏断点，与 style.css 的 media query 一致 */
const NARROW = 720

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

/** 画面里留给 3D 房间的区域（像素）：避开标题块、底部按钮，以及展开时的导览面板 */
function freeRegion() {
  const width = window.innerWidth
  const height = window.innerHeight
  const narrow = width <= NARROW
  const side = narrow ? 12 : 24
  const top = narrow ? 104 : side
  const bottom = narrow ? 70 : side + 60
  const panelSpace = panel.hidden || narrow ? 0 : PANEL_WIDTH + side * 2
  return { x: side, y: top, w: width - side - panelSpace - side, h: height - top - bottom }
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
let moodName: MoodName = 'cozyNight'

// 悬停时给物件套一个线框。它单独放在一个场景里，最后叠画到画面上：
// 不会被家具挡住，也不会被当成房间的一部分拿去描边
const overlay = new THREE.Scene()
const outline = new THREE.BoxHelper(new THREE.Object3D(), '#ffffff')
outline.material.depthTest = false
outline.material.transparent = true
outline.material.opacity = 0.9
outline.visible = false
overlay.add(outline)

/** 漫画风格的后期管线，第一次切到漫画氛围时才创建 */
let ink: InkPipeline | null = null

/** 让后期管线的画布和页面画布一样大（按实际像素算，含像素比） */
function fitInk() {
  if (!ink) return
  const size = renderer.getDrawingBufferSize(new THREE.Vector2())
  ink.setSize(size.x, size.y)
}

function applyMood(name: MoodName) {
  moodName = name
  const mood = moods[name]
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
  if (mood.render === 'toon') {
    ink ??= new InkPipeline(renderer.getPixelRatio())
    ink.setView(camera.near, camera.far)
    fitInk()
  }

  const root = document.documentElement.style
  root.setProperty('--bg', mood.ui.bg)
  root.setProperty('--ink', mood.ui.ink)
  root.setProperty('--paper', mood.ui.paper)
  root.setProperty('--panel-ink', mood.ui.panelInk)
  root.setProperty('--accent', mood.ui.accent)
  root.setProperty('--panel-accent', mood.ui.panelAccent)
  root.setProperty('--on-accent', mood.ui.onAccent)
  for (const button of moodButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.mood === name))
  }
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
  fitInk()
  if (!focused) goTo(overviewPose(), 0)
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
  for (let node: THREE.Object3D | null | undefined = hit?.object; node; node = node.parent) {
    if (node.userData.interactive) {
      next = node.userData.interactive as Interactive
      break
    }
  }
  setHovered(next)
}

function tooltipText(entry: Interactive) {
  if (entry.id === 'lamp') return room.lampOn ? '落地灯 · 点一下关灯' : '落地灯 · 点一下开灯'
  const zone = zoneById.get(entry.id)
  return zone ? `${zone.item} · ${zone.section}` : entry.label
}

function setHovered(next: Interactive | null) {
  hovered = next
  renderer.domElement.classList.toggle('is-pointer', next !== null)
  tooltip.hidden = next === null
  if (!next) {
    outline.visible = false
    return
  }
  outline.setFromObject(next.object)
  outline.visible = true
  tooltip.textContent = tooltipText(next)
}

function activate(entry: Interactive) {
  if (entry.id === 'lamp') {
    room.setLamp(!room.lampOn)
    tooltip.textContent = tooltipText(entry)
    return
  }
  const zone = zoneById.get(entry.id)
  if (!zone) return
  focused = true
  document.body.classList.add('is-focused')
  goTo(focusPose(entry), 900)
  showZone(zone)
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
  for (const zone of zones) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'entry'
    const item = document.createElement('span')
    item.className = 'entry-item'
    item.textContent = zone.item
    const section = document.createElement('span')
    section.className = 'entry-section'
    section.textContent = zone.section
    button.append(item, section)
    button.addEventListener('click', () => {
      const target = room.interactives.find((entry) => entry.id === zone.id)
      if (target) activate(target)
    })
    list.append(button)
  }
  panelBody.replaceChildren(list)
}

function showZone(zone: Zone) {
  panelTitle.textContent = zone.section
  const where = document.createElement('p')
  where.className = 'where'
  where.textContent = `房间里的${zone.item}`
  const blurb = document.createElement('p')
  blurb.className = 'blurb'
  blurb.textContent = zone.blurb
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

moodButtons.forEach((button) => {
  button.addEventListener('click', () => applyMood(button.dataset.mood as MoodName))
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
applyMood(moodName)
showPanel(window.innerWidth >= 1500)
resize()
showOverview()

renderer.setAnimationLoop(() => {
  if (pointerDirty) {
    updateHover()
    pointerDirty = false
  }
  if (tween) {
    const t = Math.min(1, (performance.now() - tween.start) / tween.duration)
    const k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    camera.position.lerpVectors(tween.fromPos, tween.toPos, k)
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, k)
    if (t >= 1) tween = null
  }
  controls.update()
  // 漫画氛围走后期管线（描边 + 网点），其余氛围直接出画
  if (ink && moods[moodName].render === 'toon') {
    ink.render(renderer, scene, camera)
  } else {
    renderer.render(scene, camera)
  }
  // 悬停线框最后叠上去，始终保持清晰
  if (outline.visible) {
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(overlay, camera)
    renderer.autoClear = true
  }
})
