import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import 'lxgw-wenkai-webfont/lxgwwenkai-regular.css'
import 'lxgw-wenkai-webfont/lxgwwenkai-bold.css'
import './style.css'
import { projects, skillGroups, timeline } from './content'
import { renderAbout, renderProjects, renderTimeline, wireContact } from './page'
import { createPlanet, type Planet, type TileSkill } from './scene/planet'
import { CameraRig, createPose, type PoseSource } from './scene/rig'

type Section = 'home' | 'skills' | 'projects' | 'experience' | 'about' | 'contact'
/** 在太空里看整个星球的三屏 */
type Flight = 'home' | 'skills' | 'projects'
/** 落到地面、绕着一个落脚点看的三屏 */
type Visit = 'experience' | 'about' | 'contact'

const SECTIONS: Section[] = ['home', 'skills', 'projects', 'experience', 'about', 'contact']

const deg = THREE.MathUtils.degToRad
const PLANET_FOV = 34
/** 落到地面以后视角放宽，才有站在一颗小小星球上的感觉 */
const GROUND_FOV = 62
const Y_AXIS = new THREE.Vector3(0, 1, 0)

/* ---------- 六个镜头姿态。每一项都是 [宽屏, 窄屏] ---------- */

/** 显示在降落刻度上的高度，单位是星球半径。一路递减到 0 */
const ALTITUDE: Record<Section, number> = { home: 2.6, skills: 1.2, projects: 0.75, experience: 0.5, about: 0.06, contact: 0 }

interface FlightSpec {
  /** 星球直径占画面宽度的多少。和 distance 二选一 */
  size?: number
  /** 镜头离星球中心多远 */
  distance?: number
  /** 视角（度）。离得远又想让星球占同样大小时收窄一点，环带也就不会贴到镜头前 */
  fov?: number
  /** 比环带平面高多少（度） */
  elevation: number
  /** 镜头绕到星球的哪一侧：0 是正对小屋，正值往东偏（度） */
  azimuth?: number
  /** 星球中心落在画面的哪儿。x 可以按画面比例算 */
  x: number | ((aspect: number) => number)
  y: number
}

const FLIGHT: Record<Flight, [FlightSpec, FlightSpec]> = {
  home: [
    { size: 0.4, elevation: 16, x: 0.796, y: 0.6 },
    { size: 0.8, elevation: 16, x: 0.5, y: 0.3 },
  ],
  skills: [
    { size: 0.62, elevation: 13, x: 0.68, y: 0.66 },
    { size: 0.8, elevation: 13, x: 0.5, y: 0.33 },
  ],
  // 贴着卫星轨道飞：绕到小屋东边、朝阳的海面上。小屋和塔还探在地平线上，
  // 但探头的位置在画面左下角之外，星球退到画面左下，只露出一道大弧
  projects: [
    { distance: 1.75, elevation: 16, azimuth: 62, x: (aspect) => -0.255 / aspect, y: 1.45 },
    { distance: 2.6, elevation: 16, azimuth: 62, x: (aspect) => -0.356 / aspect, y: 0.829 },
  ],
}

interface VisitSpec {
  range: number
  /** 比落脚点的地平线高多少（度），负数是仰视 */
  elevation: number
  /** 从落脚点的哪一侧看过去：0 是正南，正值往东偏（度） */
  azimuth: number
  /** 落脚点落在画面的哪儿 */
  x: number
  y: number
}

const VISIT: Record<Visit, { anchor: 'path' | 'house' | 'tower'; spec: [VisitSpec, VisitSpec] }> = {
  // 俯视小路：从路的中段正南方看过去，地平线是弯的，云停在文字和塔之间
  experience: {
    anchor: 'path',
    spec: [
      { range: 1, elevation: 38, azimuth: 0, x: 0.62, y: 0.6 },
      { range: 1.4, elevation: 42, azimuth: 0, x: 0.5, y: 0.42 },
    ],
  },
  // 落到地面，从小屋南边偏西一点看过去：正对着屋门，信号塔立在屋子左后方，不压正文
  about: {
    anchor: 'house',
    spec: [
      { range: 0.8, elevation: 10, azimuth: -22, x: 0.6, y: 0.62 },
      { range: 1.1, elevation: 12, azimuth: -22, x: 0.5, y: 0.47 },
    ],
  },
  // 站在塔下往上看
  contact: {
    anchor: 'tower',
    spec: [
      { range: 0.5, elevation: -8, azimuth: -70, x: 0.56, y: 0.82 },
      { range: 0.9, elevation: -6, azimuth: -70, x: 0.5, y: 0.47 },
    ],
  },
}

const isVisit = (section: Section): section is Visit => section in VISIT

/** 降落刻度上的读数：落到地面就写成 0 米 */
function formatAltitude(value: number): string {
  if (value < 0.005) return '0 米'
  return `${value >= 1 ? value.toFixed(1) : value.toFixed(2)} 个星球半径`
}

/* ---------- 页面上的东西 ---------- */

const root = document.documentElement
const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const elements = Object.fromEntries(SECTIONS.map((id) => [id, document.querySelector<HTMLElement>(`#${id}`)!])) as Record<Section, HTMLElement>
const altitudeLabel = document.querySelector<HTMLElement>('[data-altitude]')!
const legend = document.querySelector<HTMLElement>('.legend')!
const list = document.querySelector<HTMLElement>('.skill-list')!
const tip = document.querySelector<HTMLElement>('#tile-tip')!
const stops = Array.from(document.querySelectorAll<HTMLElement>('.stops li[data-stop]'))

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const isNarrow = () => window.innerWidth <= 720

let planet: Planet | null = null
/** 技能屏里按下去锁定的分类 */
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

const cards = renderProjects(document.querySelector<HTMLElement>('.cards')!)
const steps = renderTimeline(document.querySelector<HTMLElement>('.timeline')!)
renderAbout(document.querySelector<HTMLElement>('.intro')!, document.querySelector<HTMLElement>('.photos')!)
wireContact(document.querySelector<HTMLFormElement>('.letter')!)
document.querySelector<HTMLElement>('[data-year]')!.textContent = String(new Date().getFullYear())
// 经历那一屏有多长，看有几段经历：每滚过一段，小旗往前挪一面
root.style.setProperty('--steps', String(timeline.length))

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

  planet = createPlanet(skills, projects.length, timeline.length)
  scene.add(planet.group, planet.space)

  /* ---------- 每个板块的镜头姿态 ---------- */

  const poseOf = (section: Section): PoseSource => {
    const side = isNarrow() ? 1 : 0
    if (!isVisit(section)) {
      const spec = FLIGHT[section][side]
      return () => {
        const aspect = window.innerWidth / window.innerHeight
        return createPose({
          range: spec.size ? 1 / (spec.size * Math.tan(deg(PLANET_FOV) / 2) * aspect) : (spec.distance ?? 5),
          elevation: deg(spec.elevation),
          azimuth: deg(spec.azimuth ?? 0),
          fov: spec.fov ?? PLANET_FOV,
          x: typeof spec.x === 'number' ? spec.x : spec.x(aspect),
          y: spec.y,
          altitude: ALTITUDE[section],
        })
      }
    }
    const { anchor, spec } = { anchor: VISIT[section].anchor, spec: VISIT[section].spec[side] }
    const marker = planet!.anchors[anchor]
    return () => {
      const focus = marker.getWorldPosition(new THREE.Vector3())
      const up = focus.clone().normalize()
      // 落脚点的"正前方"取朝南的方向，也就是朝着环带、朝着镜头的那一边
      return createPose({
        focus,
        up,
        front: up.clone().multiplyScalar(up.y).sub(Y_AXIS),
        range: spec.range,
        elevation: deg(spec.elevation),
        azimuth: deg(spec.azimuth),
        fov: GROUND_FOV,
        x: spec.x,
        y: spec.y,
        altitude: ALTITUDE[section],
      })
    }
  }

  const rig = new CameraRig(poseOf('home'))
  const { camera } = rig

  /** 项目那一屏，卫星停在星球弧线的上方，从左上到右下排成一串 */
  const ray = new THREE.Raycaster()
  const onto = new THREE.Vector2()
  function satelliteSpots(): THREE.Vector3[] {
    const aspect = window.innerWidth / window.innerHeight
    const spec = FLIGHT.projects[isNarrow() ? 1 : 0]
    const layout = isNarrow()
      ? { lift: 1.3, from: -52, to: -26, depth: 3.4 }
      : { lift: 1.22, from: -57, to: -25, depth: 2.5 }
    const height = window.innerHeight
    // 星球在画面里看起来的半径和圆心（像素）。圆心就是镜头姿态里的 x、y
    const radius = (Math.tan(Math.asin(1 / (spec.distance ?? 5))) / Math.tan(deg(spec.fov ?? PLANET_FOV) / 2)) * height * 0.5
    const centerX = (typeof spec.x === 'number' ? spec.x : spec.x(aspect)) * window.innerWidth
    const centerY = spec.y * height
    const count = Math.max(projects.length, 3)
    return Array.from({ length: count }, (_, index) => {
      const angle = deg(THREE.MathUtils.lerp(layout.from, layout.to, count > 1 ? index / (count - 1) : 0.5))
      const x = Math.min(centerX + radius * layout.lift * Math.cos(angle), window.innerWidth * 0.72)
      const y = centerY + radius * layout.lift * Math.sin(angle)
      onto.set((x / window.innerWidth) * 2 - 1, 1 - (y / height) * 2)
      ray.setFromCamera(onto, camera)
      return ray.ray.origin.clone().addScaledVector(ray.ray.direction, layout.depth + index * 0.1)
    })
  }

  /* ---------- 滚动：滚到哪一屏，镜头就挪到哪个姿态 ---------- */

  const sectionInView = (): Section => {
    let current: Section = 'home'
    for (const id of SECTIONS) {
      if (elements[id].getBoundingClientRect().top <= window.innerHeight * 0.5) current = id
    }
    return current
  }

  /** 经历那一屏滚到了第几段。按板块钉在屏幕里的那一段滚动来算，和点时间线时的落点一致 */
  const stepInView = (): number => {
    const rect = elements.experience.getBoundingClientRect()
    const span = rect.height - window.innerHeight
    if (span <= 0 || timeline.length < 2) return 0
    return Math.round(THREE.MathUtils.clamp(-rect.top / span, 0, 1) * (timeline.length - 1))
  }

  let shownFlag = -1

  function setFlag(step: number) {
    shownFlag = step
    planet!.setFlag(step)
    steps.forEach((item, index) => {
      item.classList.toggle('on', index === step)
      item.firstElementChild?.setAttribute('aria-pressed', String(index === step))
    })
  }

  function activate(next: Section, now: number) {
    const previous = active
    active = next
    document.body.dataset.section = next
    for (const stop of stops) {
      const on = stop.dataset.stop === next
      stop.classList.toggle('on', on)
      const link = stop.querySelector('a')
      if (on) link?.setAttribute('aria-current', 'true')
      else link?.removeAttribute('aria-current')
    }
    // 从太空落到地面、再在地面上挪机位，路程更长，飞得稍慢一点
    rig.goTo(poseOf(next), reduceMotion ? 0 : isVisit(next) ? 1400 : 1000, now)
    // 贴到地面看的几屏，地面不再晃，画面才稳；环带就在头顶，牌子要离得远一点才出现
    planet!.setSway(isVisit(next) ? 0 : 1)
    planet!.setGrounded(isVisit(next))
    planet!.setSignals(next === 'contact' ? 1 : 0)
    if (next !== 'projects') planet!.parkSatellites(null)
    if (previous === 'skills') setHovered(-1)
    // 小旗只在经历那一屏升起，飞走了就放下，光圈不留到别的画面里
    setFlag(next === 'experience' ? stepInView() : -1)
  }

  // 滚动事件本身已经是浏览器攒着发的，这里直接算，不再等下一帧
  function onScroll() {
    const now = performance.now()
    const next = sectionInView()
    if (next !== active) activate(next, now)
    if (active === 'experience') {
      const step = stepInView()
      if (step !== shownFlag) setFlag(step)
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true })

  // 点时间线上的一年，镜头旁的小路就升起到那一年的小旗
  steps.forEach((item, index) => {
    item.firstElementChild?.addEventListener('click', () => {
      const rect = elements.experience.getBoundingClientRect()
      const span = rect.height - window.innerHeight
      const top = window.scrollY + rect.top + (timeline.length > 1 ? (index / (timeline.length - 1)) * span : 0)
      window.scrollTo({ top, behavior: reduceMotion ? 'instant' : 'smooth' })
    })
  })

  /* ---------- 项目：指到卡片上，对应的卫星亮起来 ---------- */

  let pressedProject = -1
  let hoveredProject = -1
  const litProject = () => (hoveredProject >= 0 ? hoveredProject : pressedProject)
  const showProject = () => {
    const lit = litProject()
    planet!.setProject(lit)
    cards.forEach((card, index) => card.classList.toggle('on', index === lit))
  }
  cards.forEach((card, index) => {
    const hover = (on: boolean) => {
      hoveredProject = on ? index : -1
      showProject()
    }
    card.addEventListener('pointerenter', () => hover(true))
    card.addEventListener('pointerleave', () => hover(false))
    card.addEventListener('focus', () => hover(true))
    card.addEventListener('blur', () => hover(false))
    // 触屏上没有悬停，点一下让它一直亮着
    card.addEventListener('click', () => {
      pressedProject = pressedProject === index ? -1 : index
      showProject()
    })
  })

  /* ---------- 技能：指到牌子上，它抬起来并报出名字 ---------- */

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
      // 文字层不挡鼠标，但能点的东西照常收走
      const target = event.target
      if (event.pointerType === 'touch' || (target instanceof Element && target.closest('a, button, input, textarea'))) return setHovered(-1)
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
  function frame(now: number) {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    // 系统开了"减少动态效果"时，星球不动，镜头也直接切
    if (!reduceMotion) clock += dt
    rig.update(now, window.innerWidth / window.innerHeight)
    // 在项目那一屏，卫星一直停在这串位置上；画面大小变了也跟着挪
    if (active === 'projects') planet!.parkSatellites(satelliteSpots())
    planet!.update(reduceMotion ? 0 : dt, clock, camera)
    renderer!.render(scene, camera)
    altitudeLabel.textContent = formatAltitude(rig.altitude(now))
    if (hovered >= 0) {
      if (hideTipAt && now > hideTipAt) setHovered(-1)
      else placeTip()
    }
  }
  renderer.setAnimationLoop(frame)

  // 开发时：后台标签页不出帧，在控制台里用 __step(40) 手动推进 40 帧，方便截图检查；
  // __flight、__visit 是六屏的镜头参数，改完再推帧就能试机位；
  // __goTo 让镜头飞向某一屏，配合 __step 的回调能记下飞行路线，检查会不会穿过环带和云
  if (import.meta.env.DEV) {
    Object.assign(window, {
      __camera: camera,
      __planet: planet,
      __flight: FLIGHT,
      __visit: VISIT,
      __goTo(section: Section) {
        activate(section, performance.now())
      },
      __scroll: onScroll,
      __step(count: number, each?: (index: number) => void) {
        const now = performance.now()
        for (let index = 1; index <= count; index++) {
          frame(now + index * 50)
          each?.(index)
        }
        last = performance.now()
      },
    })
  }

  activate('home', performance.now())
}
