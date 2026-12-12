import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import 'lxgw-wenkai-webfont/lxgwwenkai-regular.css'
import 'lxgw-wenkai-webfont/lxgwwenkai-bold.css'
import './style.css'
import { skillGroups } from './content'
import { createPlanet, type Planet, type TileSkill } from './scene/planet'
import { CameraRig, type Pose } from './scene/rig'

type Section = 'home' | 'skills'

/** 每个板块的镜头姿态：离得多远、比环带高多少（度）、星球中心的画面位置、刻度上的高度。[宽屏, 窄屏] */
const POSES: Record<Section, { size: [number, number]; elevation: number; x: [number, number]; y: [number, number]; altitude: number }> = {
  home: { size: [0.4, 0.8], elevation: 16, x: [0.796, 0.5], y: [0.6, 0.3], altitude: 2.6 },
  skills: { size: [0.62, 0.8], elevation: 13, x: [0.68, 0.5], y: [0.66, 0.33], altitude: 1.2 },
}

const root = document.documentElement
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const skillsSection = document.querySelector<HTMLElement>('#skills')!
const altitudeLabel = document.querySelector<HTMLElement>('[data-altitude]')!
const legend = document.querySelector<HTMLElement>('.legend')!
const list = document.querySelector<HTMLElement>('.skill-list')!
const tip = document.querySelector<HTMLElement>('#tile-tip')!
const stops = Array.from(document.querySelectorAll<HTMLElement>('.stops li[data-stop]'))

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const isNarrow = () => window.innerWidth <= 720
const poseOf = (section: Section): Pose => {
  const spec = POSES[section]
  const side = isNarrow() ? 1 : 0
  return { size: spec.size[side], elevation: THREE.MathUtils.degToRad(spec.elevation), x: spec.x[side], y: spec.y[side], altitude: spec.altitude }
}

/* ---------- 文字这一侧：分类按钮和技能清单 ---------- */

let planet: Planet | null = null
let pressed: string | null = null
const skills: TileSkill[] = []
const buttons: HTMLButtonElement[] = []
const items: HTMLLIElement[] = []

function applyFilter(group: string | null) {
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.group === group))
  for (const item of items) item.hidden = group !== null && item.dataset.group !== group
  planet?.highlight(group)
}

for (const group of skillGroups) {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.group = group.id
  button.style.setProperty('--dot', group.color)
  button.setAttribute('aria-pressed', 'false')
  button.textContent = `${group.name} ${group.skills.length}`
  // 按一下锁住这个分类，再按一下放开；指过去只是临时看一眼
  button.addEventListener('click', () => {
    pressed = pressed === group.id ? null : group.id
    applyFilter(pressed)
  })
  button.addEventListener('pointerenter', () => planet?.highlight(group.id))
  button.addEventListener('pointerleave', () => planet?.highlight(pressed))
  button.addEventListener('focus', () => planet?.highlight(group.id))
  button.addEventListener('blur', () => planet?.highlight(pressed))
  legend.append(button)
  buttons.push(button)

  for (const name of group.skills) {
    skills.push({ name, group: group.id, color: group.color })
    const item = document.createElement('li')
    item.dataset.group = group.id
    item.textContent = name
    list.append(item)
    items.push(item)
  }
}

/* ---------- 3D ---------- */

let active: Section = 'home'
let renderer: THREE.WebGLRenderer | null = null
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
} catch {
  renderer = null
}
root.classList.add(renderer ? 'has-3d' : 'no-webgl')

if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.98

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#0d2029')

  // 一点柔和的环境反射，海面和牌子才显得有光泽
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.14
  pmrem.dispose()

  // 光从左前上方来，右下方留出一块暗面，星球才立得住
  const sun = new THREE.DirectionalLight('#ffe2bd', 3.6)
  sun.position.set(-4.5, 3.2, 3.8)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { near: 1, far: 14, left: -1.9, right: 1.9, top: 1.9, bottom: -1.9 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.015
  scene.add(sun)
  scene.add(new THREE.HemisphereLight('#bfe9f2', '#123540', 0.5))
  // 背后两盏轮廓光：右上偏青，左下一抹杏色
  const rim = new THREE.DirectionalLight('#6fe3d6', 1.2)
  rim.position.set(4, 1.2, -3.5)
  scene.add(rim)
  const warm = new THREE.DirectionalLight('#ff9a55', 1.6)
  warm.position.set(-4.5, -2.2, -3)
  scene.add(warm)
  scene.add(new THREE.AmbientLight('#1d4450', 0.35))

  // 远处的星星
  const starPositions: number[] = []
  const starColors: number[] = []
  const starColor = new THREE.Color()
  for (let i = 0; i < 460; i++) {
    const y = Math.random() * 2 - 1
    const angle = Math.random() * Math.PI * 2
    const across = Math.sqrt(1 - y * y)
    starPositions.push(across * Math.cos(angle) * 70, y * 70, across * Math.sin(angle) * 70)
    starColor.set('#f4efe6').multiplyScalar(0.2 + Math.random() * Math.random() * 0.8)
    starColors.push(starColor.r, starColor.g, starColor.b)
  }
  const starGeometry = new THREE.BufferGeometry()
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3))
  starGeometry.setAttribute('color', new THREE.Float32BufferAttribute(starColors, 3))
  scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false })))

  planet = createPlanet(skills)
  scene.add(planet.group)

  const rig = new CameraRig(34)
  const { camera } = rig

  /* ---------- 滚到哪一屏，镜头就挪到哪个姿态 ---------- */

  function activate(next: Section, now: number) {
    active = next
    document.body.dataset.section = next
    for (const stop of stops) {
      const on = stop.dataset.stop === next
      stop.classList.toggle('on', on)
      const link = stop.querySelector('a')
      if (on) link?.setAttribute('aria-current', 'true')
      else link?.removeAttribute('aria-current')
    }
    rig.goTo(poseOf(next), reduceMotion ? 0 : 1000, now)
    if (next === 'home') setHovered(-1)
  }

  const sectionInView = (): Section => (skillsSection.getBoundingClientRect().top <= window.innerHeight * 0.5 ? 'skills' : 'home')

  // 滚动事件本身已经是浏览器攒着发的，这里直接算，不再等下一帧
  window.addEventListener(
    'scroll',
    () => {
      const next = sectionInView()
      if (next !== active) activate(next, performance.now())
    },
    { passive: true },
  )

  /* ---------- 指到牌子上，它抬起来并报出名字 ---------- */

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const anchor = new THREE.Vector3()
  let hovered = -1
  let hideTipAt = 0

  function pick(clientX: number, clientY: number): number {
    if (!planet) return -1
    pointer.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(planet.tiles, false)[0]
    return hit ? ((hit.object.userData.index as number) ?? -1) : -1
  }

  function setHovered(index: number) {
    if (index === hovered) return
    if (hovered >= 0) planet?.lift(hovered, 0)
    hovered = index
    hideTipAt = 0
    if (index < 0 || !planet) {
      tip.hidden = true
      return
    }
    planet.lift(index, 1)
    tip.textContent = String(planet.tiles[index].userData.name)
    tip.hidden = false
    // 先摆到牌子头上再显示，免得在画面角落闪一下
    placeTip()
  }

  function placeTip() {
    if (!planet || hovered < 0) return
    planet.tiles[hovered].getWorldPosition(anchor).project(camera)
    const x = ((anchor.x + 1) / 2) * window.innerWidth
    const y = ((1 - anchor.y) / 2) * window.innerHeight
    tip.style.transform = `translate(${x}px, ${y}px) translate(-50%, calc(-100% - 30px))`
  }

  // 手机上没有悬停，点一下牌子报一次名字
  canvas.addEventListener('pointerdown', (event) => {
    if (active !== 'skills' || event.pointerType === 'mouse') return
    setHovered(pick(event.clientX, event.clientY))
    hideTipAt = performance.now() + 1800
  })

  window.addEventListener(
    'pointermove',
    (event) => {
      if (active !== 'skills') return setHovered(-1)
      // 文字层不挡鼠标，但链接和按钮照常收走
      const target = event.target
      if (event.pointerType === 'touch' || (target instanceof Element && target.closest('a, button'))) return setHovered(-1)
      setHovered(pick(event.clientX, event.clientY))
    },
    { passive: true },
  )

  /* ---------- 尺寸 ---------- */

  let wasNarrow = isNarrow()
  function resize() {
    renderer!.setSize(window.innerWidth, window.innerHeight, false)
    if (isNarrow() !== wasNarrow) {
      wasNarrow = isNarrow()
      rig.goTo(poseOf(active), 0, performance.now())
    }
  }
  window.addEventListener('resize', resize)
  resize()

  /* ---------- 每一帧 ---------- */

  let last = performance.now()
  // 开发时可以用 ?t=秒数 直接看到某个时刻的画面，方便截图检查
  let clock = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('t')) || 0 : 0
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    // 系统开了"减少动态效果"时，星球不动，镜头也直接切
    if (!reduceMotion) clock += dt
    rig.update(now, window.innerWidth / window.innerHeight)
    planet!.update(reduceMotion ? 0 : dt, clock)
    renderer!.render(scene, camera)
    altitudeLabel.textContent = `${rig.altitude(now).toFixed(1)} 个星球半径`
    if (hovered >= 0) {
      if (hideTipAt && now > hideTipAt) setHovered(-1)
      else placeTip()
    }
  })

  activate('home', performance.now())
}
