import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm } from './noise'

/** 环带上的一块技能牌子 */
export interface TileSkill {
  name: string
  group: string
  /** 所属分类的颜色 */
  color: string
}

type TileMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>

/** 地面上的落脚点。镜头落到地面时，会绕着它们转 */
export type Anchor = 'house' | 'tower' | 'path'

export interface Planet {
  group: THREE.Group
  /** 卫星和光圈。它们直接放在场景里，不跟着星球歪 */
  space: THREE.Group
  /** 环带上的技能牌子，顺序和传进来的技能一致 */
  tiles: TileMesh[]
  anchors: Record<Anchor, THREE.Object3D>
  /** 让第 index 面小旗升起来，传 -1 全部放下 */
  setFlag(index: number): void
  /** 让第 index 颗卫星亮起来，传 -1 全部熄灭 */
  setProject(index: number): void
  /** 让卫星飞到给定的位置停住（从近到远排）；传 null 回到各自的轨道 */
  parkSatellites(points: readonly THREE.Vector3[] | null): void
  /** 镜头是不是贴到了地面附近。是的话，环带上的牌子要离得更远才出现 */
  setGrounded(grounded: boolean): void
  /** 地面晃动的幅度，0 到 1。贴近地面看的时候关掉，画面才稳 */
  setSway(amount: number): void
  /** 信号塔往外发信号的强度，0 到 1 */
  setSignals(amount: number): void
  /** 让第 index 块牌子抬起来，amount 是 0 到 1 */
  lift(index: number, amount: number): void
  /** 只点亮某个分类的牌子；传 null 恢复 */
  highlight(group: string | null): void
  update(dt: number, time: number, camera: THREE.Camera): void
  dispose(): void
}

interface TileState {
  mesh: TileMesh
  base: THREE.Color
  hover: number
  lift: number
  /** 离镜头太近时淡出的程度，1 是完全可见 */
  fade: number
}

/** 镜头贴近时会淡出去的东西：云、环带上的牌子和珠子 */
interface Hazer {
  object: THREE.Object3D
  material: THREE.Material
  /** 云原本的大小；牌子和珠子是 1 */
  base: number
  /** 是环带上的东西。淡出的距离跟着镜头离地面多近来变 */
  ring: boolean
  /** 是牌子的话，淡出的程度交给牌子的动画去用 */
  tile?: TileState
}

interface FlagState {
  root: THREE.Group
  cloth: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  glow: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  amount: number
}

interface SatelliteState {
  body: THREE.Group
  shell: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  /** 轨道所在平面的两个方向 */
  axisA: THREE.Vector3
  axisB: THREE.Vector3
  radius: number
  speed: number
  phase: number
  /** 0 在轨道上飞，1 停在 spot */
  parked: number
  parking: boolean
  spot: THREE.Vector3
  lit: number
  glowing: boolean
}

const COLORS = {
  ocean: '#248493',
  sand: '#efd9a7',
  grass: ['#96dab6', '#74c8a0', '#57b690'],
  cloud: '#f9e4d0',
  wall: '#f3e7d3',
  roof: '#5b4a44',
  chimney: '#cdbca8',
  door: '#8a6a52',
  glass: '#ffe3a6',
  glow: '#ffc46b',
  tower: '#6f6058',
  trunk: '#8a6a52',
  leaf: ['#3f9a7a', '#57ad8a', '#2f8a70'],
  path: '#f3dfb8',
  bead: '#f6ead6',
  flagpole: '#7a6a63',
  flag: '#8fa9a3',
  signal: '#ffb570',
  sign: ['#d9b98a', '#c9a878'],
  panel: '#4f86a8',
} as const

const SATELLITE_COLORS = ['#f6bd93', '#b4c2ee', '#98d6bc', '#f2a7a0', '#f3e3b8', '#cde6ef']

const TAU = Math.PI * 2
const UP = new THREE.Vector3(0, 1, 0)
const SIGNAL = new THREE.Color(COLORS.signal)
const deg = THREE.MathUtils.degToRad
/** 小屋所在的纬度。镜头比环带平面高十几度，所以正好能从屋前偏上望见门窗 */
const HOME_LAT = deg(40)
const HOME = new THREE.Vector3(0, Math.sin(HOME_LAT), Math.cos(HOME_LAT))
/** 在小屋那里，朝屏幕右边的方向 */
const EAST = new THREE.Vector3(1, 0, 0)
/** 在小屋那里，沿着球面朝镜头这边走的方向 */
const SOUTH = new THREE.Vector3(0, -Math.cos(HOME_LAT), Math.sin(HOME_LAT))
/** 环带的半径。星球半径是 1 */
const RING_RADIUS = 1.48
/** 海岸线的高度，也就是海面的高度 */
const SHORE = 0.004
/** 信号塔立在小屋的哪个方向：[往东, 往南] */
const TOWER_AT: [number, number] = [-0.225, -0.126]
/** 路牌立在小屋的哪个方向 */
const SIGN_AT: [number, number] = [-0.2, 0.12]
/** 看小屋、看信号塔的两个机位在小屋/塔的哪个方位（从朝南往东量） */
const HOUSE_VIEW = deg(-35)
const TOWER_VIEW = deg(-70)

/** 以小屋为原点，沿球面往东、往南走这么远（弧度）之后的方向 */
function around(east: number, south: number): THREE.Vector3 {
  return new THREE.Vector3().copy(HOME).addScaledVector(EAST, east).addScaledVector(SOUTH, south).normalize()
}

/** 小路从屋门口出发，一路往南走到海边。t 从 0 到 1，返回往东、往南走了多远 */
function pathPoint(t: number): [east: number, south: number] {
  return [0.29 * Math.sin(t * 5.2) * (0.25 + t), 0.135 + 0.62 * t]
}

function nearPath(east: number, south: number): boolean {
  for (let i = 0; i <= 12; i++) {
    const [pathEast, pathSouth] = pathPoint(i / 12)
    if (Math.hypot(pathEast - east, pathSouth - south) < 0.085) return true
  }
  return false
}

const bearing = (east: number, south: number) => Math.atan2(east, south)

function offAngle(a: number, b: number): number {
  let delta = a - b
  while (delta > Math.PI) delta -= TAU
  while (delta < -Math.PI) delta += TAU
  return Math.abs(delta)
}

/** 这个位置会不会挡在镜头和要看的东西之间。参数是相对小屋往东、往南走了多远 */
function inTheWay(east: number, south: number): boolean {
  if (offAngle(bearing(east, south), HOUSE_VIEW) < 0.5) return true
  const fromTowerEast = east - TOWER_AT[0]
  const fromTowerSouth = south - TOWER_AT[1]
  if (Math.hypot(fromTowerEast, fromTowerSouth) < 0.62 && offAngle(bearing(fromTowerEast, fromTowerSouth), TOWER_VIEW) < 0.55) return true
  return Math.hypot(east - SIGN_AT[0], south - SIGN_AT[1]) < 0.08
}

const PLATEAU_EDGE = Math.cos(0.3)
const PLATEAU_CORE = Math.cos(0.16)
const PLATEAU_HEIGHT = 0.03

/** 球面上某个方向的海拔：不到 SHORE 的地方是海 */
function elevation(direction: THREE.Vector3): number {
  const { x, y, z } = direction
  const rolling = fbm(x * 1.9 + 5.2, y * 1.9 + 1.3, z * 1.9 + 8.4) * 2 - 1
  const detail = fbm(x * 5.5 + 2.7, y * 5.5 + 9.1, z * 5.5 + 4.4) * 2 - 1
  // 小屋周围垫起一块大陆，保证一进来看到的是陆地而不是海
  const continent = THREE.MathUtils.smoothstep(direction.dot(HOME), 0.55, 0.97)
  const height = rolling * 0.05 + detail * 0.032 + continent * 0.05 - 0.012
  // 屋子脚下再压平成一块台地，屋子才不会一头翘起来
  const plateau = THREE.MathUtils.smoothstep(direction.dot(HOME), PLATEAU_EDGE, PLATEAU_CORE)
  return THREE.MathUtils.lerp(height, PLATEAU_HEIGHT, plateau)
}

/** 固定种子的随机数，每次生成的星球都长一个样 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function material(color: string, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra })
}

function solid<T extends THREE.Object3D>(object: T): T {
  object.castShadow = true
  object.receiveShadow = true
  return object
}

/** 把一个东西立到球面上：底边贴着地面，头顶朝外。yaw 是它朝哪边转 */
function place(object: THREE.Object3D, direction: THREE.Vector3, sink: number, yaw = 0) {
  const radius = 1 + Math.max(elevation(direction), SHORE) + sink
  object.position.copy(direction).multiplyScalar(radius)
  object.quaternion.setFromUnitVectors(UP, direction)
  object.rotateY(yaw)
}

function buildTerrain(): THREE.BufferGeometry {
  const source = new THREE.IcosahedronGeometry(1, 5)
  const position = source.getAttribute('position') as THREE.BufferAttribute
  const count = position.count
  const heights = new Float32Array(count)
  const cache = new Map<string, number>()
  const point = new THREE.Vector3()

  // 先算出每个顶点的海拔。同一个顶点被好几个三角形共用，算过一次就记下来
  for (let i = 0; i < count; i++) {
    point.fromBufferAttribute(position, i).normalize()
    const key = `${point.x.toFixed(4)},${point.y.toFixed(4)},${point.z.toFixed(4)}`
    let height = cache.get(key)
    if (height === undefined) {
      height = elevation(point)
      cache.set(key, height)
    }
    heights[i] = height
  }

  const vertices: number[] = []
  const colors: number[] = []
  const center = new THREE.Vector3()
  const sand = new THREE.Color(COLORS.sand)
  const grass = COLORS.grass.map((color) => new THREE.Color(color))
  const tint = new THREE.Color()
  // 每个三角形取中心点的高度：在海面以下就整块不要，海岸线因此是一格一格的
  for (let i = 0; i < count; i += 3) {
    center.set(0, 0, 0)
    for (let j = 0; j < 3; j++) center.addScaledVector(point.fromBufferAttribute(position, i + j), 1 / 3)
    const height = elevation(center.normalize())
    if (height < SHORE) continue

    const level = height < 0.009 ? sand : height < 0.028 ? grass[0] : height < 0.046 ? grass[1] : grass[2]
    // 每块三角形的颜色深浅差一点点，拼起来像低多边形的拼贴
    const noise = Math.sin(i * 12.9898) * 43758.5453
    tint.copy(level).multiplyScalar(0.87 + (noise - Math.floor(noise)) * 0.24)
    for (let j = 0; j < 3; j++) {
      point.fromBufferAttribute(position, i + j).multiplyScalar(1 + heights[i + j])
      vertices.push(point.x, point.y, point.z)
      colors.push(tint.r, tint.g, tint.b)
    }
  }
  source.dispose()

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** 主光从哪个方向照过来，要和场景里的太阳一致 */
const SUN = new THREE.Vector3(-4.5, 3.2, 3.8).normalize()

/**
 * 包在星球外面的大气层。视线离星球中心越近越淡，贴着边缘最亮，往外很快散掉：
 * 星球里面的那一圈像蒙了层雾，外面的那一圈是辉光。朝着太阳偏杏色，背着太阳偏青色。
 */
function buildAtmosphere(): THREE.Mesh {
  const uniforms = {
    warm: { value: new THREE.Color('#ffb070').convertLinearToSRGB() },
    cool: { value: new THREE.Color('#49c8c4').convertLinearToSRGB() },
    light: { value: SUN },
  }
  return new THREE.Mesh(
    new THREE.SphereGeometry(1.12, 72, 48),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 warm;
        uniform vec3 cool;
        uniform vec3 light;
        varying vec3 vWorld;
        void main() {
          vec3 normal = normalize(vWorld);
          // 这条视线离星球中心有多远，星球半径算 1
          float across = length(cross(normalize(vWorld - cameraPosition), vWorld));
          float glow;
          if (across < 1.0) {
            float inward = 1.0 - sqrt(1.0 - across * across);
            glow = inward * inward * inward;
          } else {
            glow = exp(-(across - 1.0) * 22.0);
          }
          float lit = smoothstep(-0.35, 0.75, dot(normal, light));
          gl_FragColor = vec4(mix(cool, warm, lit), glow * 0.6);
        }
      `,
    }),
  )
}

function buildHouse(): THREE.Group {
  const house = new THREE.Group()
  const walls = solid(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.11), material(COLORS.wall)))
  walls.position.y = 0.05
  const roofGeometry = new THREE.ConeGeometry(0.112, 0.075, 4)
  roofGeometry.rotateY(Math.PI / 4)
  const roof = solid(new THREE.Mesh(roofGeometry, material(COLORS.roof, { flatShading: true })))
  roof.scale.z = 0.84
  roof.position.y = 0.137
  const chimney = solid(new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.04, 0.018), material(COLORS.chimney)))
  chimney.position.set(0.038, 0.152, -0.024)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.056, 0.004), material(COLORS.door))
  door.position.set(0, 0.028, 0.056)
  house.add(walls, roof, chimney, door)

  const glass = material(COLORS.glass, { emissive: COLORS.glow, emissiveIntensity: 1.8, roughness: 0.5 })
  const panes: [number, number, number, boolean][] = [
    [-0.041, 0.062, 0.0555, false],
    [0.041, 0.062, 0.0555, false],
    [0.0705, 0.062, -0.014, true],
    [-0.0705, 0.062, -0.014, true],
  ]
  for (const [x, y, z, turned] of panes) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.026), glass)
    pane.position.set(x, y, z)
    if (turned) pane.rotation.y = (Math.sign(x) * Math.PI) / 2
    house.add(pane)
  }
  return house
}

function buildTower(): { tower: THREE.Group; lamp: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial> } {
  const tower = new THREE.Group()
  const mast = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.013, 0.24, 6), material(COLORS.tower, { flatShading: true })))
  mast.position.y = 0.12
  tower.add(mast)
  const arms: [number, number, boolean][] = [
    [0.165, 0.052, false],
    [0.195, 0.038, false],
    [0.225, 0.024, false],
    [0.18, 0.044, true],
  ]
  for (const [y, width, turned] of arms) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(width, 0.005, 0.005), material(COLORS.tower))
    arm.position.y = y
    if (turned) arm.rotation.y = Math.PI / 2
    tower.add(arm)
  }
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.011, 12, 8),
    material(COLORS.glass, { emissive: COLORS.glow, emissiveIntensity: 1.6, roughness: 0.5 }),
  )
  lamp.position.y = 0.25
  tower.add(lamp)
  return { tower, lamp }
}

function buildTree(random: () => number): THREE.Group {
  const tree = new THREE.Group()
  const leaf = COLORS.leaf[Math.floor(random() * COLORS.leaf.length)]
  const trunk = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.03, 5), material(COLORS.trunk, { flatShading: true })))
  trunk.position.y = 0.015
  const lower = solid(new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.055, 6), material(leaf, { flatShading: true })))
  lower.position.y = 0.052
  const upper = solid(new THREE.Mesh(new THREE.ConeGeometry(0.023, 0.05, 6), material(leaf, { flatShading: true })))
  upper.position.y = 0.088
  tree.add(trunk, lower, upper)
  tree.rotateY(random() * TAU)
  tree.scale.setScalar(0.9 + random() * 0.5)
  return tree
}

/** 屋旁的路牌：一根杆子，两块指向相反方向的箭头木牌 */
function buildSignpost(): THREE.Group {
  const sign = new THREE.Group()
  const post = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.125, 6), material(COLORS.flagpole, { flatShading: true })))
  post.position.y = 0.0625
  sign.add(post)
  const shape = new THREE.Shape()
  shape.moveTo(-0.04, -0.011)
  shape.lineTo(0.026, -0.011)
  shape.lineTo(0.044, 0)
  shape.lineTo(0.026, 0.011)
  shape.lineTo(-0.04, 0.011)
  shape.closePath()
  const board = new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false })
  COLORS.sign.forEach((color, index) => {
    const plank = solid(new THREE.Mesh(board, material(color)))
    plank.position.set(index === 0 ? 0.012 : -0.012, 0.104 - index * 0.032, -0.0025)
    if (index === 1) plank.rotation.y = Math.PI
    sign.add(plank)
  })
  return sign
}

function buildPath(random: () => number): THREE.Mesh {
  const stone = new THREE.BoxGeometry(0.047, 0.009, 0.062)
  const parts: THREE.BufferGeometry[] = []
  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()
  const orientation = new THREE.Quaternion()
  const turn = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  const steps = 20
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const [east, south] = pathPoint(t)
    const [aheadEast, aheadSouth] = pathPoint(Math.min(1, t + 0.02))
    const direction = around(east, south)
    // 石板顺着路的方向摆，一块压着一点
    orientation.setFromUnitVectors(UP, direction).multiply(turn.setFromAxisAngle(UP, Math.atan2(aheadEast - east, aheadSouth - south)))
    position.copy(direction).multiplyScalar(1 + Math.max(elevation(direction), SHORE) + 0.006)
    scale.set(0.9 + random() * 0.3, 1, 0.85 + random() * 0.3)
    parts.push(stone.clone().applyMatrix4(matrix.compose(position, orientation, scale)))
  }
  stone.dispose()

  const merged = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  const mesh = new THREE.Mesh(merged ?? new THREE.BoxGeometry(), material(COLORS.path))
  mesh.receiveShadow = true
  return mesh
}

function buildFlag(): FlagState {
  const root = new THREE.Group()
  const pole = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.006, 0.09, 6), material(COLORS.flagpole, { flatShading: true })))
  pole.position.y = 0.045
  root.add(pole)
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.09, 0, 0.064, 0.072, 0, 0, 0.058, 0], 3))
  shape.computeVertexNormals()
  const cloth = new THREE.Mesh(
    shape,
    new THREE.MeshStandardMaterial({ color: COLORS.flag, roughness: 0.8, side: THREE.DoubleSide, emissive: COLORS.signal, emissiveIntensity: 0 }),
  )
  cloth.castShadow = true
  root.add(cloth)
  // 亮起来时脚底下有一圈光
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 1, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.signal, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  )
  glow.rotation.x = -Math.PI / 2
  glow.position.y = 0.004
  root.add(glow)
  return { root, cloth, glow, amount: 0 }
}

function buildCloud(random: () => number): { cloud: THREE.Group; puffs: THREE.MeshStandardMaterial } {
  const cloud = new THREE.Group()
  // 镜头凑得太近时整朵云淡出去，所以是半透明的
  const puffs = new THREE.MeshStandardMaterial({ color: COLORS.cloud, roughness: 1, emissive: '#ffd9b8', emissiveIntensity: 0.12, transparent: true })
  // 中间一团大的、抬得高一点，四周围着几团小的，底下是平的
  const lumps: [number, number, number, number][] = [
    [0, 0.03, 0, 0.072],
    [-0.082, 0.004, 0.012, 0.054],
    [0.084, 0, -0.01, 0.058],
    [-0.15, -0.012, 0, 0.04],
    [0.152, -0.014, 0.018, 0.042],
    [0.02, -0.006, 0.062, 0.048],
    [-0.03, 0, -0.06, 0.046],
  ]
  for (const [x, y, z, radius] of lumps) {
    const lump = new THREE.Mesh(new THREE.SphereGeometry(radius * (0.9 + random() * 0.25), 14, 10), puffs)
    lump.position.set(x + (random() - 0.5) * 0.02, y, z + (random() - 0.5) * 0.02)
    lump.castShadow = true
    cloud.add(lump)
  }
  return { cloud, puffs }
}

/** 一朵云停在哪儿：相对小屋的经度、纬度（度），以及大小 */
const CLOUDS: [number, number, number][] = [
  [30, 47, 1.2],
  [-62, 30, 1.1],
  [72, 14, 1.15],
  // 南边的两朵挪到星球两侧：手机首页的文字就在星球正下方，南边的云会飘进文字里
  [96, -38, 1.2],
  [-78, -16, 0.9],
  [-80, 70, 1],
  [110, -22, 1.05],
  [160, 6, 1.1],
  [-150, -10, 1],
  [-160, 40, 1],
  [-95, 62, 0.9],
]

/** 镜头离牌子、离云多近就开始淡出：[开始淡出, 完全看不见]，单位是星球半径 */
const TILE_FADE = [0.9, 1.7] as const
const CLOUD_FADE = [0.7, 1.2] as const
/** 贴到地面看的时候用这一档：环带就在头顶，牌子离得不远就会从画面角落里冒出来，压到文字上 */
const TILE_FADE_GROUNDED = [1.3, 3.3] as const

/** 一圈永远正对镜头的细线，用来做卫星的高亮圈和信号塔发出的信号 */
function buildHalo(): THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
  return new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1, 64),
    new THREE.MeshBasicMaterial({ color: COLORS.signal, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  )
}

function buildSatellite(color: string): { body: THREE.Group; shell: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> } {
  const body = new THREE.Group()
  const shell = solid(
    new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.082, 0.082, 2, 0.022), new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: COLORS.signal, emissiveIntensity: 0 })),
  )
  body.add(shell)
  // 两片太阳能板
  const panel = new THREE.MeshStandardMaterial({ color: COLORS.panel, roughness: 0.4, metalness: 0.2 })
  for (const side of [-1, 1]) {
    const wing = solid(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.004, 0.06), panel))
    wing.position.x = side * 0.1
    body.add(wing)
  }
  return { body, shell }
}

export function createPlanet(skills: TileSkill[], satelliteCount: number, flagCount: number): Planet {
  const random = mulberry32(20261212)
  const group = new THREE.Group()
  // 整颗星球连着环带稍微歪一点，看起来是斜着转的
  group.rotation.z = -0.12

  const ground = new THREE.Group()
  ground.name = 'ground'
  group.add(ground)

  const land = new THREE.Mesh(buildTerrain(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }))
  land.receiveShadow = true
  ground.add(land)

  const ocean = new THREE.Mesh(
    new THREE.SphereGeometry(1 + SHORE - 0.0005, 96, 64),
    new THREE.MeshPhysicalMaterial({
      color: COLORS.ocean,
      roughness: 0.5,
      metalness: 0.02,
      clearcoat: 0.3,
      clearcoatRoughness: 0.45,
    }),
  )
  ocean.receiveShadow = true
  ground.add(ocean)

  group.add(buildAtmosphere())

  // 地面上的落脚点：镜头落到地面时绕着它们转
  const anchor = (direction: THREE.Vector3): THREE.Object3D => {
    const marker = new THREE.Object3D()
    place(marker, direction, 0)
    ground.add(marker)
    return marker
  }
  const anchors = {
    house: anchor(HOME),
    tower: anchor(around(TOWER_AT[0], TOWER_AT[1])),
    path: anchor(around(...pathPoint(0.5))),
  }

  const house = buildHouse()
  house.scale.setScalar(1.8)
  place(house, HOME, 0)
  ground.add(house)

  const { tower, lamp } = buildTower()
  tower.scale.setScalar(1.7)
  place(tower, around(TOWER_AT[0], TOWER_AT[1]), 0)
  ground.add(tower)

  const signpost = buildSignpost()
  place(signpost, around(SIGN_AT[0], SIGN_AT[1]), 0)
  ground.add(signpost)

  const spots: [number, number][] = []
  for (let attempt = 0; attempt < 500 && spots.length < 30; attempt++) {
    const radius = 0.27 + random() * 0.5
    const angle = random() * TAU
    const east = Math.cos(angle) * radius
    const south = Math.sin(angle) * radius
    const direction = around(east, south)
    if (elevation(direction) < 0.012) continue
    // 让开信号塔、小路、路牌、镜头的视线和已经种下的树
    if (Math.hypot(east - TOWER_AT[0], south - TOWER_AT[1]) < 0.1) continue
    if (nearPath(east, south)) continue
    if (inTheWay(east, south)) continue
    if (spots.some(([takenEast, takenSouth]) => Math.hypot(takenEast - east, takenSouth - south) < 0.12)) continue
    spots.push([east, south])
    const tree = buildTree(random)
    place(tree, direction, -0.01)
    ground.add(tree)
  }

  ground.add(buildPath(random))

  // 小旗插在小路东边，从靠近小屋的那头一路排到海边
  const flags: FlagState[] = []
  for (let index = 0; index < flagCount; index++) {
    const t = flagCount > 1 ? 0.16 + (0.76 * index) / (flagCount - 1) : 0.5
    const [east, south] = pathPoint(t)
    const flag = buildFlag()
    place(flag.root, around(east + 0.05, south), 0, -deg(25))
    ground.add(flag.root)
    flags.push(flag)
  }

  // 云都停在小屋的侧面和身后，飘过来也不会盖住屋子
  const clouds = new THREE.Group()
  clouds.name = 'clouds'
  group.add(clouds)
  // 镜头贴得很近时会淡出去的东西：云和环带上的牌子
  const hazers: Hazer[] = []
  for (const [longitude, latitude, size] of CLOUDS) {
    const lon = deg(longitude)
    const lat = deg(latitude)
    const direction = new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon))
    const { cloud, puffs } = buildCloud(random)
    cloud.position.copy(direction).multiplyScalar(1.34)
    cloud.quaternion.setFromUnitVectors(UP, direction)
    cloud.rotateY(random() * TAU)
    cloud.scale.setScalar(size)
    clouds.add(cloud)
    hazers.push({ object: cloud, material: puffs, base: size, ring: false })
  }

  // 环带：一块技能牌子配几颗小珠子，连成一串
  const ring = new THREE.Group()
  ring.name = 'ring'
  group.add(ring)
  const tileGeometry = new RoundedBoxGeometry(0.17, 0.085, 0.13, 2, 0.024)
  const beadGeometry = new RoundedBoxGeometry(0.056, 0.052, 0.054, 1, 0.018)
  const beadMaterial = new THREE.MeshStandardMaterial({ color: COLORS.bead, roughness: 0.6, transparent: true })
  const states: TileState[] = []
  skills.forEach((skill, index) => {
    const angle = (index / skills.length) * TAU
    const base = new THREE.Color(skill.color)
    base.offsetHSL(0, 0, ((index % 3) - 1) * 0.035)
    const mesh = new THREE.Mesh(
      tileGeometry,
      new THREE.MeshStandardMaterial({ color: base.clone(), roughness: 0.55, emissive: base.clone(), emissiveIntensity: 0, transparent: true }),
    )
    // 牌子不投影子：一串碎影落在海面上像脏点
    mesh.receiveShadow = true
    mesh.userData.index = index
    mesh.userData.name = skill.name
    mesh.userData.group = skill.group
    mesh.position.set(Math.cos(angle) * RING_RADIUS, 0, Math.sin(angle) * RING_RADIUS)
    mesh.rotation.y = Math.PI / 2 - angle
    ring.add(mesh)
    const state: TileState = { mesh, base, hover: 0, lift: 0, fade: 1 }
    states.push(state)
    hazers.push({ object: mesh, material: mesh.material, base: 1, ring: true, tile: state })

    // 牌子越少，中间垫的小珠子越多，环带始终是连成一串的
    const slot = TAU / skills.length
    const beads = THREE.MathUtils.clamp(Math.round((slot - 0.17) / 0.1), 0, 6)
    for (let step = 1; step <= beads; step++) {
      const bead = new THREE.Mesh(beadGeometry, beadMaterial.clone())
      const at = angle + (step / (beads + 1)) * slot
      bead.position.set(Math.cos(at) * RING_RADIUS, 0, Math.sin(at) * RING_RADIUS)
      bead.rotation.y = Math.PI / 2 - at
      ring.add(bead)
      hazers.push({ object: bead, material: bead.material, base: 1, ring: true })
    }
  })

  // 卫星：一颗卫星是一个项目。各自沿着一条斜轨道飞
  const space = new THREE.Group()
  const count = Math.max(satelliteCount, 3)
  const tilt = new THREE.Quaternion()
  const satellites: SatelliteState[] = []
  for (let index = 0; index < count; index++) {
    const { body, shell } = buildSatellite(SATELLITE_COLORS[index % SATELLITE_COLORS.length])
    space.add(body)
    const ring = buildHalo()
    space.add(ring)
    tilt.setFromEuler(new THREE.Euler([0.55, -0.42, 0.95, 0.3, -0.7, 1.2][index % 6], [0.6, 2.2, 4.1, 3.3, 5.2, 0.9][index % 6], [0.25, -0.3, 0.1, -0.5, 0.4, 0.2][index % 6]))
    satellites.push({
      body,
      shell,
      ring,
      axisA: new THREE.Vector3(1, 0, 0).applyQuaternion(tilt),
      axisB: new THREE.Vector3(0, 0, 1).applyQuaternion(tilt),
      radius: 1.66 + (index % 3) * 0.07,
      speed: [0.12, -0.09, 0.07, 0.1, -0.08, 0.11][index % 6],
      phase: [0.4, 2.4, 4.4, 1.3, 3.6, 5.3][index % 6],
      parked: 0,
      parking: false,
      spot: new THREE.Vector3(0, 1.7, 0),
      lit: 0,
      glowing: false,
    })
  }

  // 信号塔的塔尖一圈一圈往外发信号
  const signals = [buildHalo(), buildHalo(), buildHalo()]
  for (const signal of signals) space.add(signal)

  let filter: string | null = null
  let sway = 1
  let swayTarget = 1
  let signalStrength = 0
  let signalTarget = 0
  let flagIndex = -1
  /** 环带上的东西离镜头多近开始淡出、多远才完全出现，以及它们要去的目标值 */
  let ringNear: number = TILE_FADE[0]
  let ringClear: number = TILE_FADE[1]
  let ringNearTarget: number = TILE_FADE[0]
  let ringClearTarget: number = TILE_FADE[1]

  const orbit = new THREE.Vector3()
  const from = new THREE.Vector3()
  const toward = new THREE.Vector3()
  const heading = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const turned = new THREE.Quaternion()
  const lampAt = new THREE.Vector3()
  const near = new THREE.Vector3()

  return {
    group,
    space,
    tiles: states.map((tile) => tile.mesh),
    anchors,

    setFlag(index) {
      flagIndex = index
    },

    setProject(index) {
      satellites.forEach((satellite, at) => {
        satellite.glowing = at === index
      })
    },

    parkSatellites(points) {
      if (points) {
        satellites.forEach((satellite, index) => {
          const spot = points[Math.min(index, points.length - 1)]
          if (spot) satellite.spot.copy(spot)
          satellite.parking = true
        })
      } else {
        for (const satellite of satellites) satellite.parking = false
      }
    },

    setGrounded(grounded) {
      ringNearTarget = grounded ? TILE_FADE_GROUNDED[0] : TILE_FADE[0]
      ringClearTarget = grounded ? TILE_FADE_GROUNDED[1] : TILE_FADE[1]
    },

    setSway(amount) {
      swayTarget = amount
    },

    setSignals(amount) {
      signalTarget = amount
    },

    lift(index, amount) {
      const tile = states[index]
      if (tile) tile.hover = amount
    },

    highlight(id) {
      filter = id
    },

    update(dt, time, camera) {
      const settle = dt === 0 ? 1 : Math.min(1, dt * 11)
      const drift = dt === 0 ? 1 : Math.min(1, dt * 3)

      // 地面只是轻轻晃，小屋始终待在镜头前；环带和云各自慢慢转
      sway += (swayTarget - sway) * drift
      ground.rotation.y = Math.sin(time * 0.09) * 0.07 * sway
      clouds.rotation.y = ground.rotation.y + Math.sin(time * 0.05) * 0.12 * sway
      ring.rotation.y = time * 0.04
      lamp.material.emissiveIntensity = 1.4 + Math.sin(time * 2.4) * 0.6
      group.updateMatrixWorld()

      // 镜头贴得很近的云和牌子淡出去：落到地面以后环带就在头顶，一大块牌子糊在画面上很难看。
      // 一边淡一边缩小，半透明的时候已经缩得很小，不会像一块半透明的幽灵
      ringNear += (ringNearTarget - ringNear) * drift
      ringClear += (ringClearTarget - ringClear) * drift
      for (const hazer of hazers) {
        hazer.object.getWorldPosition(near)
        const fade = hazer.ring
          ? THREE.MathUtils.smoothstep(near.distanceTo(camera.position), ringNear, ringClear)
          : THREE.MathUtils.smoothstep(near.distanceTo(camera.position), CLOUD_FADE[0], CLOUD_FADE[1])
        hazer.object.visible = fade > 0.01
        hazer.material.opacity = fade
        if (hazer.tile) hazer.tile.fade = fade
        else hazer.object.scale.setScalar(hazer.base * (0.1 + 0.9 * fade * fade))
      }

      flags.forEach((flag, index) => {
        flag.amount += ((index === flagIndex ? 1 : 0) - flag.amount) * settle
        const pulse = 0.5 + 0.5 * Math.sin(time * 3.2)
        // 选中的一面长高、变杏色，脚下的光一圈圈往外扩
        flag.root.scale.set(1 + flag.amount * 0.3, 0.55 + flag.amount * 0.62, 1 + flag.amount * 0.3)
        flag.cloth.material.color.set(COLORS.flag).lerp(SIGNAL, flag.amount)
        flag.cloth.material.emissiveIntensity = flag.amount * 0.6
        flag.cloth.rotation.y = Math.sin(time * 2.1 + index * 1.7) * 0.28
        flag.glow.material.opacity = flag.amount * (0.4 + pulse * 0.45)
        flag.glow.scale.setScalar(0.07 + pulse * 0.04)
      })

      satellites.forEach((satellite, index) => {
        // 沿着轨道飞；需要的时候滑到指定的位置停下来
        const phase = satellite.phase + satellite.speed * time
        orbit.copy(satellite.axisA).multiplyScalar(Math.cos(phase) * satellite.radius).addScaledVector(satellite.axisB, Math.sin(phase) * satellite.radius)
        satellite.parked += ((satellite.parking ? 1 : 0) - satellite.parked) * (dt === 0 ? 1 : Math.min(1, dt * 2.4))
        if (satellite.parked > 0.001) {
          // 绕着星球外面滑过去，不从星球身体里穿过去
          from.copy(orbit).normalize()
          toward.copy(satellite.spot).normalize()
          turn.setFromUnitVectors(from, toward)
          turned.identity().slerp(turn, satellite.parked)
          heading.copy(from).applyQuaternion(turned)
          orbit.copy(heading).multiplyScalar(THREE.MathUtils.lerp(orbit.length(), satellite.spot.length(), satellite.parked))
          orbit.y += Math.sin(time * 0.8 + index * 2.1) * 0.012 * satellite.parked
        }
        satellite.body.position.copy(orbit)
        satellite.body.rotation.set(0.35 * Math.sin(time * 0.25 + index), time * 0.3 + index * 1.3, 0)

        satellite.lit += ((satellite.glowing ? 1 : 0) - satellite.lit) * settle
        satellite.shell.material.emissiveIntensity = satellite.lit * 1.1
        // 停下来给访客看的那几颗放大一点，才看得清样子
        satellite.body.scale.setScalar(1 + satellite.lit * 0.25 + satellite.parked * 0.4)
        satellite.ring.position.copy(orbit)
        satellite.ring.quaternion.copy(camera.quaternion)
        satellite.ring.material.opacity = satellite.lit * (0.42 + 0.22 * Math.sin(time * 3.4))
        // 光圈要把连着太阳能板的整颗卫星都套住
        satellite.ring.scale.setScalar(0.2 + 0.016 * Math.sin(time * 3.4) + satellite.lit * 0.03)
        satellite.ring.visible = satellite.lit > 0.01
      })

      signalStrength += (signalTarget - signalStrength) * drift
      lamp.getWorldPosition(lampAt)
      signals.forEach((signal, index) => {
        const wave = (time * 0.3 + index / signals.length) % 1
        signal.position.copy(lampAt)
        signal.quaternion.copy(camera.quaternion)
        signal.scale.setScalar(0.028 + wave * 0.17)
        signal.material.opacity = signalStrength * (1 - wave) * Math.min(1, wave * 8) * 0.62
        signal.visible = signalStrength > 0.01
      })

      for (const tile of states) {
        const picked = filter !== null && tile.mesh.userData.group === filter
        const wanted = Math.max(tile.hover, picked ? 0.45 : 0)
        tile.lift += (wanted - tile.lift) * settle
        tile.mesh.position.y = tile.lift * 0.15
        tile.mesh.scale.setScalar((1 + tile.lift * 0.3) * (0.1 + 0.9 * tile.fade * tile.fade))
        tile.mesh.material.emissiveIntensity = tile.lift * 0.5
        tile.mesh.material.color.copy(tile.base).multiplyScalar(filter !== null && !picked ? 0.38 : 1)
      }
    },

    dispose() {
      const seen = new Set<THREE.Material>()
      for (const root of [group, space]) {
        root.traverse((object) => {
          if (!(object as THREE.Mesh).isMesh) return
          const mesh = object as THREE.Mesh
          mesh.geometry.dispose()
          for (const item of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            if (!seen.has(item)) {
              seen.add(item)
              item.dispose()
            }
          }
        })
      }
    },
  }
}
