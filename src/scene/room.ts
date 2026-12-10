import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Mood } from './palette'

/** 可点击的物件。id 对应 content.ts 里的名字和反应 */
export interface Interactive {
  id: string
  object: THREE.Object3D
}

export interface RoomBuild {
  group: THREE.Group
  interactives: Interactive[]
  lampOn: boolean
  neonOn: boolean
  setLamp: (on: boolean) => void
  setNeon: (on: boolean) => void
  /** 每帧调用一次。像素风里显示器上的光标靠它一闪一闪 */
  tick: (time: number) => void
  dispose: () => void
}

// 房间尺寸（米）。原点在室内地面中心：x 向右，z 向观众，y 向上。
// 后墙在 z = Z0，左墙在 x = X0，前侧和右侧敞开（娃娃屋剖视）。
const W = 5.6
const D = 4.8
const H = 2.9
const T = 0.2
const X0 = -W / 2
const Z0 = -D / 2
const DESK_TOP = 0.77
const WIN = { x0: -1.3, x1: 0.3, y0: 1.25, y1: 2.35 }

/** 房间（含墙体、底板）的世界坐标范围，相机取景用 */
export const ROOM_BOUNDS = {
  min: new THREE.Vector3(X0 - T, -T, Z0 - T),
  max: new THREE.Vector3(X0 + W + 0.1, H, Z0 + D + 0.1),
}

/** 场景里的不透明表面：写实氛围是标准材质，像素和漫画是卡通材质 */
type Surface = THREE.MeshStandardMaterial | THREE.MeshToonMaterial

interface Ctx {
  group: THREE.Group
  mood: Mood
  c: Mood['colors']
  /** 卡通着色的明暗分级贴图，写实氛围下为 null */
  gradientMap: THREE.DataTexture | null
  /** 像素风：贴图换成小画布，不插值 */
  pixel: boolean
  interactives: Interactive[]
  /** 搭建时创建的几何体、材质、贴图，换氛围时统一释放 */
  disposables: { dispose(): void }[]
  /** 灯罩、灯泡这类跟着开关变化的材质，“点亮”时的强度记在 userData.on */
  lampMats: Surface[]
  /** 搁板下的霓虹灯带，点一下开关 */
  neonMat: Surface | null
  /** 每帧要做的事（像素风里给显示器的光标计时） */
  tick: ((time: number) => void) | null
}

/** 固定种子的随机数：书、地板接缝这些细节每次搭建都一样 */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function track<T extends { dispose(): void }>(ctx: Ctx, resource: T) {
  ctx.disposables.push(resource)
  return resource
}

/** 把一组物件登记为可点击。它里面没被单独登记的部分，点下去也算点到它 */
function mark<T extends THREE.Object3D>(ctx: Ctx, object: T, id: string) {
  const entry = { id, object }
  object.userData.interactive = entry
  ctx.interactives.push(entry)
  return object
}

/** 卡通着色的明暗分级：一张只有几个像素宽的贴图。采样不插值，所以明暗之间是硬边 */
function makeGradientMap(ctx: Ctx, tones: number[]) {
  const data = Uint8Array.from(tones, (tone) => Math.round(tone * 255))
  const texture = new THREE.DataTexture(data, tones.length, 1, THREE.RedFormat)
  texture.minFilter = THREE.NearestFilter
  texture.magFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return track(ctx, texture)
}

/**
 * 场景里的材质都从这里出。写实氛围用标准材质；
 * 像素和漫画氛围换成卡通材质，明暗只分几级（见 gradientMap），没有渐变。
 */
function mat(ctx: Ctx, color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}): Surface {
  if (ctx.gradientMap) {
    // 卡通材质不认识粗糙度、金属度，只带上它用得着的几项
    const { map, emissive, emissiveIntensity, side } = extra
    const toon: THREE.MeshToonMaterialParameters = {}
    if (map) toon.map = map
    if (emissive) toon.emissive = emissive
    if (emissiveIntensity !== undefined) toon.emissiveIntensity = emissiveIntensity
    if (side !== undefined) toon.side = side
    return track(ctx, new THREE.MeshToonMaterial({ color, gradientMap: ctx.gradientMap, ...toon }))
  }
  return track(ctx, new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...extra }))
}

/** 像素风的贴图：一张小画布，放大时不插值，每个格点就是一个色块 */
function pixelTexture(ctx: Ctx, canvas: HTMLCanvasElement) {
  const texture = track(ctx, new THREE.CanvasTexture(canvas))
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestFilter
  texture.generateMipmaps = false
  return texture
}

/** 圆角方块：小件家具用，边角柔和一点 */
function box(ctx: Ctx, w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0, radius = 0.02) {
  const r = Math.min(radius, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002)
  const g = r > 0.004 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d)
  return shadow(new THREE.Mesh(track(ctx, g), material), x, y, z)
}

function cyl(ctx: Ctx, rTop: number, rBottom: number, height: number, material: THREE.Material, x = 0, y = 0, z = 0, segments = 24) {
  const g = new THREE.CylinderGeometry(rTop, rBottom, height, segments)
  return shadow(new THREE.Mesh(track(ctx, g), material), x, y, z)
}

/** 球体，可用 sx/sy/sz 压扁或拉长 */
function ball(ctx: Ctx, radius: number, material: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(radius, 20, 14)
  const mesh = shadow(new THREE.Mesh(track(ctx, g), material), x, y, z)
  mesh.scale.set(sx, sy, sz)
  return mesh
}

function shadow<T extends THREE.Mesh>(mesh: T, x: number, y: number, z: number) {
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/** 地板贴图：一深一浅的木板条，加上错开的接缝 */
function makeFloorTexture(ctx: Ctx, base: string, stripe: string) {
  if (ctx.pixel) return makePixelFloor(ctx, base, stripe)
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  const rnd = seeded(3)
  const planks = 9
  const w = size / planks
  for (let i = 0; i < planks; i++) {
    g.fillStyle = i % 2 ? base : stripe
    g.fillRect(i * w, 0, w, size)
    g.fillStyle = 'rgba(0, 0, 0, 0.2)'
    g.fillRect(i * w, 0, 3, size)
    g.fillRect(i * w, rnd() * size, w, 3)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return track(ctx, texture)
}

/** 像素风的地板：木板一深一浅，缝是一格宽的深色线，板上撒几笔木纹 */
function makePixelFloor(ctx: Ctx, base: string, stripe: string) {
  const w = 128
  const h = 112
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const rnd = seeded(3)
  const planks = 8
  const pw = w / planks
  const rect = (x: number, y: number, rw: number, rh: number, color: string) => {
    g.fillStyle = color
    g.fillRect(x, y, rw, rh)
  }
  for (let i = 0; i < planks; i++) {
    rect(i * pw, 0, pw, h, i % 2 ? base : stripe)
    rect(i * pw, 0, 1, h, 'rgba(0, 0, 0, 0.35)')
    for (let j = 0, joints = 1 + Math.floor(rnd() * 3); j < joints; j++) rect(i * pw, Math.floor(rnd() * h), pw, 1, 'rgba(0, 0, 0, 0.35)')
    for (let k = 0; k < 6; k++) rect(i * pw + 2 + Math.floor(rnd() * (pw - 6)), Math.floor(rnd() * h), 2 + Math.floor(rnd() * 3), 1, 'rgba(0, 0, 0, 0.16)')
  }
  return pixelTexture(ctx, canvas)
}

/** 窗外的景色，画在紧贴窗洞后方的一张画片上（见 buildShell 的 sky） */
function makeSkyTexture(ctx: Ctx) {
  return ctx.mood.sky.style === 'pixel' ? makePixelSky(ctx) : makePaintedSky(ctx)
}

/**
 * 平涂的窗外景色。
 * 画片和窗洞几乎一一对应，所以这里直接按窗洞来安排景物：
 * x ∈ [410, 819] 是窗洞，x = 614 是中间的窗棂，y = 285 是地平线。
 */
function makePaintedSky(ctx: Ctx) {
  const sky = ctx.mood.sky
  const w = 1024
  const h = 563
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const horizon = 285
  const rnd = seeded(21)

  const grad = g.createLinearGradient(0, 0, 0, horizon)
  grad.addColorStop(0, sky.top)
  grad.addColorStop(1, sky.bottom)
  g.fillStyle = grad
  g.fillRect(0, 0, w, horizon)
  g.fillStyle = sky.ground
  g.fillRect(0, horizon, w, h - horizon)

  // 漫画风格：每个景物先用墨色画一遍放大的轮廓，再画本体，轮廓线就留下来了
  const outline = (draw: (grow: number) => void, grow: number) => {
    if (sky.style !== 'ink') return
    g.fillStyle = '#141414'
    draw(grow)
  }

  if (sky.hills) {
    const hills = (grow: number) => {
      for (const [cx, rx, ry] of [
        [330, 190, 70],
        [640, 260, 95],
        [900, 200, 60],
      ]) {
        g.beginPath()
        g.ellipse(cx, horizon, rx + grow, ry + grow, 0, Math.PI, Math.PI * 2)
        g.fill()
      }
    }
    outline(hills, 5)
    g.fillStyle = sky.hills
    hills(0)
  }

  if (sky.city) {
    let x = 300
    while (x < 980) {
      const bw = 36 + rnd() * 60
      const bh = 40 + rnd() * 120
      g.fillStyle = sky.city
      g.fillRect(x, horizon - bh, bw, bh)
      g.fillStyle = sky.cityWindows
      const cols = Math.floor(bw / 18)
      const rows = Math.floor(bh / 24)
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (rnd() < 0.35) g.fillRect(x + 6 + c * 18, horizon - bh + 8 + r * 24, 7, 10)
        }
      }
      x += bw + 4
    }
  }

  // 月亮或太阳落在左半扇窗里，不会被窗棂切开
  if (sky.orb) {
    const ox = 512
    const oy = 140
    const r = 66
    const disc = (grow: number) => {
      g.beginPath()
      g.arc(ox, oy, r + grow, 0, Math.PI * 2)
      g.fill()
    }
    if (sky.style !== 'ink') {
      const glow = g.createRadialGradient(ox, oy, r * 0.7, ox, oy, r * 3)
      glow.addColorStop(0, sky.orbGlow)
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
      g.fillStyle = glow
      g.fillRect(ox - r * 3, oy - r * 3, r * 6, r * 6)
    }
    outline(disc, 6)
    g.fillStyle = sky.orb
    disc(0)
  }

  if (sky.clouds) {
    const clouds = (grow: number) => {
      for (const [cx, cy, s] of [
        [700, 110, 1],
        [540, 260, 0.8],
        [790, 220, 1.2],
      ]) {
        for (const [dx, dy, r] of [
          [-40, 8, 26],
          [0, 0, 38],
          [46, 10, 24],
        ]) {
          g.beginPath()
          g.arc(cx + dx * s, cy + dy * s, r * s + grow, 0, Math.PI * 2)
          g.fill()
        }
      }
    }
    outline(clouds, 5)
    g.fillStyle = sky.clouds
    clouds(0)
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return track(ctx, texture)
}

/** 像素风的窗外：一张 128×70 的小画布，每个格点一个颜色。窗洞在 x ∈ [51, 102]、y ∈ [8, 43]，地平线在 y = 36 */
function makePixelSky(ctx: Ctx) {
  const sky = ctx.mood.sky
  const w = 128
  const h = 70
  const horizon = 36
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const rect = (x: number, y: number, rw: number, rh: number, color: string) => {
    g.fillStyle = color
    g.fillRect(x, y, rw, rh)
  }
  /** 一个像素圆：沿 y 逐行量出宽度，一格一格填出来，边缘不带抗锯齿 */
  const disc = (cx: number, cy: number, r: number, color: string) => {
    for (let y = -r; y <= r; y++) {
      const half = Math.floor(Math.sqrt(r * r - y * y))
      rect(cx - half, cy + y, half * 2 + 1, 1, color)
    }
  }

  // 天空上下两段颜色，交界处用棋盘格过渡
  rect(0, 0, w, horizon - 5, sky.top)
  rect(0, horizon - 3, w, 3, sky.bottom)
  for (let y = horizon - 5; y < horizon - 3; y++) {
    for (let x = y % 2; x < w; x += 2) rect(x, y, 1, 1, sky.bottom)
  }
  rect(0, horizon, w, h - horizon, sky.ground)

  if (sky.stars) {
    const rnd = seeded(8)
    for (let i = 0; i < 44; i++) rect(Math.floor(rnd() * w), Math.floor(rnd() * (horizon - 10)), 1, 1, '#ffffff')
  }

  // 山：一格一格量高度堆出来，是一层一层的台阶
  if (sky.hills) {
    for (const [cx, rx, ry] of [
      [41, 24, 9],
      [80, 32, 12],
      [112, 25, 7],
    ]) {
      for (let x = cx - rx; x <= cx + rx; x++) {
        const rise = ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2))
        rect(x, horizon - Math.round(rise), 1, Math.round(rise), sky.hills)
      }
    }
  }

  if (sky.city) {
    const rnd = seeded(21)
    for (let x = 37; x < 122; ) {
      const bw = 5 + Math.floor(rnd() * 6)
      const bh = 6 + Math.floor(rnd() * 14)
      rect(x, horizon - bh, bw, bh, sky.city)
      for (let wy = 0; wy < Math.floor((bh - 3) / 3); wy++) {
        for (let wx = 0; wx < Math.floor((bw - 1) / 2); wx++) {
          if (rnd() < 0.4) rect(x + 1 + wx * 2, horizon - bh + 2 + wy * 3, 1, 1, sky.cityWindows)
        }
      }
      x += bw + 1
    }
  }

  if (sky.orb) {
    if (sky.stars) {
      // 月亮：先用月亮的颜色画圆，再用天空的颜色斜着盖掉一块，剩一弯月牙
      disc(64, 18, 8, sky.orb)
      disc(67, 15, 7, sky.top)
    } else {
      disc(64, 18, 8, sky.orb)
    }
  }

  if (sky.clouds) {
    // 云：上面几行是云的颜色，最底下一行是阴影色
    const rows = ['....WWWW....', '..WWWWWWWW..', '.WWWWWWWWWW.', 'WWWWWWWWWWWW', 'SSSSSSSSSSSS']
    for (const [x0, y0] of [
      [66, 9],
      [48, 26],
      [84, 21],
    ]) {
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] === 'W') rect(x0 + x, y0 + y, 1, 1, sky.clouds!)
          else if (row[x] === 'S') rect(x0 + x, y0 + y, 1, 1, sky.bottom)
        }
      })
    }
  }

  rect(0, horizon, w, 1, ctx.mood.ink)
  return pixelTexture(ctx, canvas)
}

/** 像素风的显示器画面：亮色的屏幕底上几行“代码”，色块是单词，光标一闪一闪 */
function makePixelScreen(ctx: Ctx, cursor: boolean) {
  const { c, mood } = ctx
  const w = 48
  const h = 28
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const rect = (x: number, y: number, rw: number, rh: number, color: string) => {
    g.fillStyle = color
    g.fillRect(x, y, rw, rh)
  }
  // 屏幕亮着：底下是显示器的发光色，这样夜里也不会和夜空混成一片
  rect(0, 0, w, h, c.glow)
  rect(0, 0, w, 3, mood.ink)
  rect(w - 6, 1, 4, 1, c.glow)
  const code: { indent: number; words: [number, string][] }[] = [
    { indent: 2, words: [
      [6, mood.ink],
      [3, c.accent],
      [9, mood.ink],
    ] },
    { indent: 4, words: [
      [8, mood.ink],
      [4, c.accent],
    ] },
    { indent: 4, words: [
      [5, c.rugBlob[1]],
      [8, mood.ink],
    ] },
    { indent: 2, words: [[3, mood.ink]] },
    { indent: 2, words: [
      [7, c.accent],
      [5, mood.ink],
    ] },
  ]
  code.forEach((line, i) => {
    let x = line.indent
    for (const [length, color] of line.words) {
      rect(x, 6 + i * 3, length, 2, color)
      x += length + 2
    }
  })
  if (cursor) rect(2, 21, 3, 2, mood.ink)
  return pixelTexture(ctx, canvas)
}

/** 墙上挂的像素小画。X 是墨色，其余字母在 poster 里换成场景配色 */
const POSTERS = [
  ['..X.....X..', '...X...X...', '..GGGGGGG..', '.GG.GGG.GG.', 'GGGGGGGGGGG', 'G.GGGGGGG.G', 'G.G.....G.G', '...GG.GG...'],
  ['.XX...XX.', 'XXWXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'],
  ['..WWWWWW..', '.WWWWWWWW.', '.WWXWWXWW.', '.WWWWWWWW.', '.WWWWWWWW.', '.WW.WW.WW.'],
  ['...XXXX...', '..XRRRRX..', '.XRWRRWRX.', 'XRRRRRRRRX', 'XRWRRRRWRX', 'XXWWWWWWXX', '..XWWWWX..', '..XWWWWX..', '..XWWWWX..'],
  ['....Y....', '...YYY...', 'YYYYYYYYY', '.YYYYYYY.', '..YYYYY..', '.YYY.YYY.', 'YY.....YY'],
]

function poster(ctx: Ctx, index: number) {
  const { c, mood } = ctx
  const inks: Record<string, string> = { X: mood.ink, G: c.plant, R: c.books[0], W: c.pillow, Y: c.accent }
  const rows = POSTERS[index % POSTERS.length]
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(...rows.map((row) => row.length))
  canvas.height = rows.length
  const g = canvas.getContext('2d')!
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (inks[row[x]]) {
        g.fillStyle = inks[row[x]]
        g.fillRect(x, y, 1, 1)
      }
    }
  })
  return track(ctx, new THREE.MeshBasicMaterial({ map: pixelTexture(ctx, canvas), transparent: true, toneMapped: false }))
}

/** 底板、两面墙、踢脚线、窗户和窗外 */
function buildShell(ctx: Ctx) {
  const { group, c } = ctx
  const floorSide = mat(ctx, c.floorStripe)
  const floorTop = mat(ctx, '#ffffff', { map: makeFloorTexture(ctx, c.floor, c.floorStripe) })
  const floor = new THREE.Mesh(track(ctx, new THREE.BoxGeometry(W + T + 0.1, T, D + T + 0.1)), [
    floorSide,
    floorSide,
    floorTop,
    floorSide,
    floorSide,
    floorSide,
  ])
  floor.position.set(0.05, -T / 2, 0.05)
  floor.castShadow = true
  floor.receiveShadow = true
  group.add(mark(ctx, floor, 'floor'))

  const wall = mat(ctx, c.wall)
  const trim = mat(ctx, c.wallTrim)
  const wallZ = Z0 - T / 2
  const walls = new THREE.Group()
  // 后墙分成四块，给窗户留出真正的洞，窗外的光才能照进来
  walls.add(box(ctx, WIN.x0 - (X0 - T), H, T, wall, ((X0 - T) + WIN.x0) / 2, H / 2, wallZ, 0))
  walls.add(box(ctx, X0 + W - WIN.x1, H, T, wall, (WIN.x1 + X0 + W) / 2, H / 2, wallZ, 0))
  walls.add(box(ctx, WIN.x1 - WIN.x0, WIN.y0, T, wall, (WIN.x0 + WIN.x1) / 2, WIN.y0 / 2, wallZ, 0))
  walls.add(box(ctx, WIN.x1 - WIN.x0, H - WIN.y1, T, wall, (WIN.x0 + WIN.x1) / 2, (WIN.y1 + H) / 2, wallZ, 0))
  walls.add(box(ctx, T, H, D, wall, X0 - T / 2, H / 2, 0, 0))
  group.add(mark(ctx, walls, 'wall'))
  // 踢脚线
  const baseboards = new THREE.Group()
  baseboards.add(box(ctx, W, 0.1, 0.025, trim, 0, 0.05, Z0 + 0.0125, 0))
  baseboards.add(box(ctx, 0.025, 0.1, D, trim, X0 + 0.0125, 0.05, 0, 0))
  group.add(mark(ctx, baseboards, 'trim'))

  // 窗框、中间一根窗棂、窗台
  const frame = mat(ctx, c.frame)
  const fw = 0.08
  const cx = (WIN.x0 + WIN.x1) / 2
  const cy = (WIN.y0 + WIN.y1) / 2
  const fz = Z0 - 0.02
  const windowGroup = new THREE.Group()
  windowGroup.add(box(ctx, fw, WIN.y1 - WIN.y0 + fw * 2, 0.16, frame, WIN.x0, cy, fz, 0))
  windowGroup.add(box(ctx, fw, WIN.y1 - WIN.y0 + fw * 2, 0.16, frame, WIN.x1, cy, fz, 0))
  windowGroup.add(box(ctx, WIN.x1 - WIN.x0 - fw, fw, 0.16, frame, cx, WIN.y0, fz, 0))
  windowGroup.add(box(ctx, WIN.x1 - WIN.x0 - fw, fw, 0.16, frame, cx, WIN.y1, fz, 0))
  windowGroup.add(box(ctx, 0.05, WIN.y1 - WIN.y0 - fw, 0.1, frame, cx, cy, fz, 0))
  windowGroup.add(box(ctx, WIN.x1 - WIN.x0 + 0.24, 0.045, 0.3, trim, cx, WIN.y0 - 0.06, Z0 + 0.04, 0.01))
  // 完全透明的“玻璃”：只为让窗口的任何位置都能点中
  const glass = new THREE.Mesh(
    track(ctx, new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0)),
    track(ctx, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
  )
  glass.position.set(cx, cy, Z0 - 0.05)
  windowGroup.add(glass)
  group.add(mark(ctx, windowGroup, 'window'))

  // 窗外的画片贴在墙体厚度之内、紧挨着窗洞外侧。
  // 离墙越远，从高处看时越会从墙顶“冒”出来，所以几乎贴着窗洞放。
  const sky = new THREE.Mesh(
    track(ctx, new THREE.PlaneGeometry(4, 2.2)),
    track(ctx, new THREE.MeshBasicMaterial({ map: makeSkyTexture(ctx), toneMapped: false })),
  )
  sky.position.set(-0.9, 1.5, Z0 - 0.18)
  group.add(sky)
}

/** 书桌和桌上的东西、显示器、桌前的椅子 */
function buildDesk(ctx: Ctx) {
  const { c } = ctx
  const wood = mat(ctx, c.wood)
  const woodDark = mat(ctx, c.woodDark)
  const metal = mat(ctx, c.metal, { metalness: 0.5, roughness: 0.45 })
  const accent = mat(ctx, c.accent)
  const dark = mat(ctx, c.screen)
  const books = c.books.map((color) => mat(ctx, color))
  const pot = mat(ctx, c.pot)
  const plant = mat(ctx, c.plant)

  const desk = new THREE.Group()
  desk.add(box(ctx, 1.7, 0.05, 0.7, wood, -0.5, DESK_TOP - 0.025, -2.03))
  for (const z of [-2.35, -1.71]) {
    desk.add(box(ctx, 0.06, DESK_TOP - 0.05, 0.06, woodDark, -1.32, (DESK_TOP - 0.05) / 2, z, 0.01))
  }
  // 右侧的抽屉柜代替桌腿
  desk.add(box(ctx, 0.5, DESK_TOP - 0.06, 0.62, wood, 0.08, (DESK_TOP - 0.06) / 2, -2.06))
  // 两个抽屉的面板和把手：点一下会一起弹出来
  const drawers = new THREE.Group()
  for (const y of [0.56, 0.33]) {
    drawers.add(box(ctx, 0.42, 0.17, 0.02, woodDark, 0.08, y, -2.06 + 0.315, 0.008))
    drawers.add(box(ctx, 0.1, 0.02, 0.02, metal, 0.08, y, -2.06 + 0.33, 0.008))
  }
  desk.add(mark(ctx, drawers, 'drawers'))
  desk.add(mark(ctx, box(ctx, 0.62, 0.025, 0.2, dark, -0.62, DESK_TOP + 0.0125, -1.9, 0.008), 'keyboard'))
  desk.add(mark(ctx, box(ctx, 0.07, 0.03, 0.11, dark, -0.17, DESK_TOP + 0.015, -1.88, 0.014), 'mouse'))
  const mug = new THREE.Group()
  mug.add(cyl(ctx, 0.045, 0.04, 0.1, accent, 0.08, DESK_TOP + 0.05, -2.0))
  mug.add(shadow(new THREE.Mesh(track(ctx, new THREE.TorusGeometry(0.035, 0.009, 8, 16)), accent), 0.128, DESK_TOP + 0.05, -2.0))
  desk.add(mark(ctx, mug, 'mug'))
  const deskBooks = new THREE.Group()
  deskBooks.add(box(ctx, 0.24, 0.035, 0.17, books[0], -1.18, DESK_TOP + 0.0175, -2.12, 0.006))
  deskBooks.add(box(ctx, 0.2, 0.03, 0.15, books[1], -1.19, DESK_TOP + 0.05, -2.11, 0.006))
  desk.add(mark(ctx, deskBooks, 'deskBooks'))
  // 小盆栽的组放在盆底：晃的时候是整盆从盆底左右摆
  const deskPlant = new THREE.Group()
  deskPlant.position.set(-1.2, DESK_TOP, -1.86)
  deskPlant.add(cyl(ctx, 0.05, 0.038, 0.08, pot, 0, 0.04, 0))
  for (const [dx, dz] of [
    [-0.03, -0.02],
    [0.03, -0.01],
    [0, 0.03],
  ]) {
    deskPlant.add(ball(ctx, 0.045, plant, dx, 0.13, dz, 1, 0.7, 1))
  }
  desk.add(mark(ctx, deskPlant, 'deskPlant'))
  ctx.group.add(mark(ctx, desk, 'desk'))

  // 显示器：屏幕是网站的“项目作品”入口
  const monitor = new THREE.Group()
  monitor.position.set(-0.62, DESK_TOP, -2.2)
  monitor.add(cyl(ctx, 0.12, 0.13, 0.016, metal, 0, 0.008, 0))
  monitor.add(box(ctx, 0.05, 0.24, 0.04, metal, 0, 0.13, -0.02, 0.008))
  monitor.add(box(ctx, 0.68, 0.42, 0.04, dark, 0, 0.44, 0, 0.012))
  if (ctx.pixel) {
    // 像素风：屏幕换成一张会闪光标的像素画
    const away = makePixelScreen(ctx, false)
    const shown = makePixelScreen(ctx, true)
    const display = new THREE.Mesh(track(ctx, new THREE.PlaneGeometry(0.62, 0.36)), track(ctx, new THREE.MeshBasicMaterial({ map: away, toneMapped: false })))
    // 画面要明显比边框的前面更靠前，不然两者深度太近，会有一部分被边框盖住
    display.position.set(0, 0.44, 0.026)
    monitor.add(display)
    ctx.tick = (time) => {
      ;(display.material as THREE.MeshBasicMaterial).map = Math.floor(time / 550) % 2 ? shown : away
    }
  } else {
    const screen = mat(ctx, c.screen, {
      emissive: new THREE.Color(c.glow),
      emissiveIntensity: ctx.mood.emissive.screen,
      roughness: 0.4,
    })
    monitor.add(box(ctx, 0.62, 0.36, 0.006, screen, 0, 0.44, 0.022, 0.004))
  }
  ctx.group.add(mark(ctx, monitor, 'projects'))

  // 椅子：椅背朝向观众
  const chair = new THREE.Group()
  chair.position.set(-0.62, 0, -1.28)
  chair.rotation.y = 0.35
  for (const [x, z] of [
    [-0.17, -0.17],
    [0.17, -0.17],
    [-0.17, 0.17],
    [0.17, 0.17],
  ]) {
    chair.add(cyl(ctx, 0.02, 0.02, 0.44, woodDark, x, 0.22, z, 10))
  }
  chair.add(box(ctx, 0.44, 0.05, 0.44, mat(ctx, c.fabric), 0, 0.465, 0, 0.02))
  for (const x of [-0.17, 0.17]) {
    chair.add(cyl(ctx, 0.02, 0.02, 0.42, woodDark, x, 0.67, 0.2, 10))
  }
  chair.add(box(ctx, 0.42, 0.3, 0.04, wood, 0, 0.84, 0.2, 0.018))
  ctx.group.add(mark(ctx, chair, 'chair'))
}

/** 左后墙角的书架：网站的“技能与书单”入口 */
function buildBookshelf(ctx: Ctx) {
  const { c } = ctx
  const wood = mat(ctx, c.wood)
  const woodDark = mat(ctx, c.woodDark)
  const books = c.books.map((color) => mat(ctx, color))
  const pot = mat(ctx, c.pot)
  const plant = mat(ctx, c.plant)
  const shelf = new THREE.Group()
  shelf.position.set(-2.2, 0, Z0 + 0.15)
  const sw = 0.9
  const sh = 1.6
  const sd = 0.3
  for (const x of [-sw / 2 + 0.02, sw / 2 - 0.02]) {
    shelf.add(box(ctx, 0.04, sh, sd, wood, x, sh / 2, 0, 0.008))
  }
  shelf.add(box(ctx, sw, 0.04, sd, wood, 0, sh - 0.02, 0, 0.008))
  shelf.add(box(ctx, sw, 0.04, sd, wood, 0, 0.02, 0, 0.008))
  shelf.add(box(ctx, sw - 0.08, sh, 0.02, woodDark, 0, sh / 2, -sd / 2 + 0.01, 0))
  const levels = [0.04, 0.42, 0.8, 1.18]
  for (const y of levels.slice(1)) {
    shelf.add(box(ctx, sw - 0.08, 0.03, sd - 0.02, wood, 0, y - 0.015, 0, 0.006))
  }
  // 每层竖着摆一排书
  const rnd = seeded(11)
  levels.forEach((y, i) => {
    const ceiling = (i === levels.length - 1 ? sh - 0.04 : levels[i + 1] - 0.03) - y - 0.02
    let x = -sw / 2 + 0.06
    while (x + 0.07 < sw / 2 - 0.06) {
      const bw = 0.03 + rnd() * 0.035
      const bh = Math.min(ceiling, 0.2 + rnd() * 0.1)
      shelf.add(box(ctx, bw, bh, 0.2 + rnd() * 0.04, books[Math.floor(rnd() * books.length)], x + bw / 2, y + bh / 2, 0.01, 0.006))
      x += bw + (rnd() < 0.12 ? 0.06 : 0.004)
    }
  })
  // 书架顶上的小盆栽和罐子
  shelf.add(cyl(ctx, 0.06, 0.05, 0.14, pot, -0.25, sh + 0.07, 0))
  shelf.add(ball(ctx, 0.09, plant, -0.25, sh + 0.21, 0, 1, 0.8, 1))
  shelf.add(cyl(ctx, 0.05, 0.05, 0.11, books[0], 0.02, sh + 0.055, 0))
  ctx.group.add(mark(ctx, shelf, 'skills'))
}

/** 右侧靠后墙的单人床、床头柜、床上的猫和地上的拖鞋。床是“关于我”入口 */
function buildBed(ctx: Ctx) {
  const { c, mood } = ctx
  const wood = mat(ctx, c.wood)
  const woodDark = mat(ctx, c.woodDark)
  const linen = mat(ctx, c.pillow)
  const quilt = mat(ctx, c.fabric)
  const metal = mat(ctx, c.metal, { metalness: 0.5, roughness: 0.45 })
  const ink = mat(ctx, '#241a14')
  const bx = 1.6
  const bz = -1.3

  const bed = new THREE.Group()
  bed.add(box(ctx, 1.2, 0.12, 2.0, wood, bx, 0.26, bz, 0.02))
  for (const [dx, dz] of [
    [-0.53, -0.93],
    [0.53, -0.93],
    [-0.53, 0.93],
    [0.53, 0.93],
  ]) {
    bed.add(box(ctx, 0.07, 0.2, 0.07, woodDark, bx + dx, 0.1, bz + dz, 0.01))
  }
  bed.add(box(ctx, 1.14, 0.18, 1.94, linen, bx, 0.41, bz, 0.06))
  bed.add(box(ctx, 1.2, 0.76, 0.08, wood, bx, 0.5, Z0 + 0.06, 0.03))
  const pillow = box(ctx, 0.56, 0.12, 0.34, linen, bx, 0.56, -2.0, 0.05)
  pillow.rotation.y = 0.08
  bed.add(mark(ctx, pillow, 'pillow'))
  // 被子连同两侧垂下来的边。组放在被子正中，拍下去时是从中间压扁
  const blanket = new THREE.Group()
  blanket.position.set(bx, 0.53, -1.0)
  blanket.add(box(ctx, 1.24, 0.1, 1.45, quilt, 0, 0, 0, 0.05))
  blanket.add(box(ctx, 1.24, 0.05, 0.22, linen, 0, 0.045, -0.63, 0.02))
  for (const s of [-1, 1]) {
    blanket.add(box(ctx, 0.04, 0.3, 1.45, quilt, s * 0.62, -0.13, 0, 0.015))
  }
  bed.add(mark(ctx, blanket, 'blanket'))
  ctx.group.add(mark(ctx, bed, 'about'))

  // 床头柜和小台灯（台灯跟落地灯共用一个开关）
  const stand = new THREE.Group()
  stand.position.set(2.5, 0, -2.15)
  stand.add(box(ctx, 0.42, 0.46, 0.4, wood, 0, 0.31, 0, 0.02))
  const standDrawer = new THREE.Group()
  standDrawer.add(box(ctx, 0.34, 0.14, 0.02, woodDark, 0, 0.4, 0.205, 0.008))
  standDrawer.add(box(ctx, 0.08, 0.02, 0.02, metal, 0, 0.4, 0.22, 0.008))
  stand.add(mark(ctx, standDrawer, 'standDrawer'))
  for (const [x, z] of [
    [-0.16, -0.15],
    [0.16, -0.15],
    [-0.16, 0.15],
    [0.16, 0.15],
  ]) {
    stand.add(box(ctx, 0.04, 0.08, 0.04, woodDark, x, 0.04, z, 0.008))
  }
  const shade = mat(ctx, c.accent, { emissive: new THREE.Color(c.accent), emissiveIntensity: mood.emissive.lamp * 0.5 })
  ctx.lampMats.push(shade)
  const bedsideLamp = new THREE.Group()
  bedsideLamp.position.set(-0.06, 0.54, -0.06)
  bedsideLamp.add(cyl(ctx, 0.055, 0.065, 0.03, metal, 0, 0.015, 0))
  bedsideLamp.add(cyl(ctx, 0.012, 0.012, 0.2, metal, 0, 0.12, 0, 10))
  bedsideLamp.add(cyl(ctx, 0.07, 0.11, 0.13, shade, 0, 0.26, 0))
  stand.add(mark(ctx, bedsideLamp, 'bedsideLamp'))
  ctx.group.add(mark(ctx, stand, 'nightstand'))

  // 猫：蜷在被子上的彩蛋。闭着眼睛
  const fur = mat(ctx, c.cat)
  const cat = new THREE.Group()
  cat.position.set(1.52, 0.58, -0.75)
  cat.rotation.y = -0.5
  cat.add(ball(ctx, 0.17, fur, 0, 0.1, 0, 1.25, 0.7, 1))
  cat.add(ball(ctx, 0.1, fur, -0.13, 0.17, 0.1))
  for (const side of [-1, 1]) {
    cat.add(box(ctx, 0.034, 0.008, 0.008, ink, -0.13 + side * 0.04, 0.19, 0.194, 0))
  }
  for (const [x, z] of [
    [-0.17, 0.06],
    [-0.1, 0.16],
  ]) {
    cat.add(shadow(new THREE.Mesh(track(ctx, new THREE.ConeGeometry(0.035, 0.07, 8)), fur), x, 0.27, z))
  }
  const tail = shadow(new THREE.Mesh(track(ctx, new THREE.TorusGeometry(0.2, 0.028, 8, 20, Math.PI * 1.25)), fur), 0.02, 0.05, 0)
  tail.rotation.x = -Math.PI / 2
  cat.add(tail)
  ctx.group.add(mark(ctx, cat, 'cat'))

  // 拖鞋
  const slippers = new THREE.Group()
  for (const [x, z, rot] of [
    [1.25, 0.1, 0.3],
    [1.42, 0.16, 0.2],
  ]) {
    const slipper = box(ctx, 0.1, 0.05, 0.24, linen, x, 0.03, z, 0.025)
    slipper.rotation.y = rot
    slippers.add(slipper)
  }
  ctx.group.add(mark(ctx, slippers, 'slippers'))
}

/** 落地灯：弯臂垂在书桌上方，可点击开关 */
function buildFloorLamp(ctx: Ctx) {
  const { c, mood } = ctx
  const metal = mat(ctx, c.metal, { metalness: 0.5, roughness: 0.45 })
  const shade = mat(ctx, c.accent, {
    emissive: new THREE.Color(c.accent),
    emissiveIntensity: mood.emissive.lamp,
    side: THREE.DoubleSide,
  })
  const bulb = mat(ctx, '#fff6dc', { emissive: new THREE.Color('#fff1c9'), emissiveIntensity: 2 })
  ctx.lampMats.push(shade, bulb)

  const lamp = new THREE.Group()
  lamp.position.set(0.72, 0, -1.95)
  lamp.add(cyl(ctx, 0.15, 0.16, 0.03, metal, 0, 0.015, 0))
  lamp.add(cyl(ctx, 0.016, 0.016, 1.85, metal, 0, 0.94, 0, 10))
  // 四分之一圆环做弯臂：从杆顶弯向书桌
  lamp.add(shadow(new THREE.Mesh(track(ctx, new THREE.TorusGeometry(0.32, 0.016, 8, 24, Math.PI / 2)), metal), -0.32, 1.86, 0))
  const bar = cyl(ctx, 0.016, 0.016, 0.22, metal, -0.43, 2.18, 0, 10)
  bar.rotation.z = Math.PI / 2
  lamp.add(bar)
  // 灯罩和灯泡自己不投影，不然墙上会有一大块灯罩形状的黑影
  const hood = cyl(ctx, 0.05, 0.17, 0.2, shade, -0.55, 2.08, 0)
  hood.castShadow = false
  lamp.add(hood)
  const glow = ball(ctx, 0.05, bulb, -0.55, 1.99, 0)
  glow.castShadow = false
  lamp.add(glow)
  ctx.group.add(mark(ctx, lamp, 'lamp'))
}

/** 左前角的大盆绿植。组放在盆底，晃的时候整盆从盆底左右摆 */
function buildPlant(ctx: Ctx) {
  const pot = mat(ctx, ctx.c.pot)
  const leaf = mat(ctx, ctx.c.plant)
  const stem = mat(ctx, new THREE.Color(ctx.c.plant).multiplyScalar(0.8))
  const soil = mat(ctx, '#3a2a20')
  const plant = new THREE.Group()
  plant.position.set(-2.3, 0, 1.85)
  plant.add(cyl(ctx, 0.22, 0.17, 0.4, pot, 0, 0.2, 0))
  plant.add(cyl(ctx, 0.2, 0.2, 0.02, soil, 0, 0.4, 0))
  const rnd = seeded(5)
  const up = new THREE.Vector3(0, 1, 0)
  const along = new THREE.Vector3(1, 0, 0)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rnd() * 0.5
    const tilt = 0.35 + rnd() * 0.35
    const len = 0.5 + rnd() * 0.35
    // 每根茎从盆口沿 dir 伸出，顶端接一片压扁的叶子
    const dir = new THREE.Vector3(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a))
    const stalk = cyl(ctx, 0.009, 0.012, len, stem)
    stalk.position.set(dir.x * (len / 2), 0.4 + dir.y * (len / 2), dir.z * (len / 2))
    stalk.quaternion.setFromUnitVectors(up, dir)
    plant.add(stalk)
    const blade = ball(ctx, 0.17 + rnd() * 0.05, leaf, dir.x * (len + 0.08), 0.4 + dir.y * (len + 0.08), dir.z * (len + 0.08), 1, 0.22, 0.55)
    blade.quaternion.setFromUnitVectors(along, dir)
    plant.add(blade)
  }
  ctx.group.add(mark(ctx, plant, 'plant'))
}

/** 地毯：一块椭圆底，上面几块色斑。组放在地毯正中 */
function buildRug(ctx: Ctx) {
  const blobs = ctx.c.rugBlob.map((color) => mat(ctx, color))
  const rug = new THREE.Group()
  rug.position.set(-0.35, 0, 0.75)
  const base = cyl(ctx, 1, 1, 0.02, mat(ctx, ctx.c.rug), 0, 0.01, 0, 56)
  base.scale.set(1.15, 1, 0.78)
  rug.add(base)
  // [相对地毯中心的 x, z, 半径, 前后压扁程度, 旋转]
  const spots: [number, number, number, number, number][] = [
    [-0.5, 0.12, 0.4, 0.7, 0.3],
    [-0.02, -0.25, 0.32, 0.75, -0.4],
    [0.22, 0.22, 0.26, 0.6, 0.5],
  ]
  spots.forEach(([x, z, r, squash, rot], i) => {
    const spot = cyl(ctx, r, r, 0.012, blobs[i % blobs.length], x, 0.026, z, 40)
    spot.scale.set(1, 1, squash)
    spot.rotation.y = rot
    spot.castShadow = false
    rug.add(spot)
  })
  ctx.group.add(mark(ctx, rug, 'rug'))
}

/** 右前方的一颗懒人沙发，填补床尾到前缘的空地 */
function buildBeanbag(ctx: Ctx) {
  ctx.group.add(mark(ctx, ball(ctx, 0.44, mat(ctx, ctx.c.accent), 2.0, 0.27, 1.3, 1, 0.62, 1), 'beanbag'))
}

/** 左墙上的门：“联系我”入口 */
function buildDoor(ctx: Ctx) {
  const trim = mat(ctx, ctx.c.wallTrim)
  const panel = mat(ctx, ctx.c.woodDark)
  const metal = mat(ctx, ctx.c.metal, { metalness: 0.5, roughness: 0.45 })
  const door = new THREE.Group()
  door.add(box(ctx, 0.05, 2.16, 0.98, trim, X0 + 0.025, 1.08, 0.95, 0))
  door.add(box(ctx, 0.05, 2.08, 0.88, panel, X0 + 0.04, 1.04, 0.95, 0.01))
  door.add(ball(ctx, 0.035, metal, X0 + 0.085, 1.02, 1.28))
  ctx.group.add(mark(ctx, door, 'contact'))
}

/** 相框。挂后墙时 rotY = 0，挂左墙时 rotY = π/2 */
function makeFrame(
  ctx: Ctx,
  frameMat: THREE.Material,
  art: THREE.Material,
  dot: THREE.Material,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  rotY: number,
) {
  const frame = new THREE.Group()
  frame.position.set(x, y, z)
  frame.rotation.y = rotY
  frame.add(box(ctx, w, h, 0.03, frameMat, 0, 0, 0, 0.006))
  const picture = new THREE.Mesh(track(ctx, new THREE.PlaneGeometry(w - 0.07, h - 0.07)), art)
  picture.position.z = 0.018
  picture.receiveShadow = true
  if (ctx.pixel) {
    // 像素画按原来的长宽比缩进相框，不被拉变形
    const image = (art as THREE.MeshBasicMaterial).map!.image as HTMLCanvasElement
    const fit = Math.min((w - 0.07) / image.width, (h - 0.07) / image.height)
    picture.scale.set((image.width * fit) / (w - 0.07), (image.height * fit) / (h - 0.07), 1)
  }
  frame.add(picture)
  const sun = new THREE.Mesh(track(ctx, new THREE.CircleGeometry(Math.min(w, h) * 0.16, 20)), dot)
  sun.position.set(-w * 0.1, -h * 0.04, 0.021)
  // 像素风里画本身有内容，不再叠那个圆点
  sun.visible = !ctx.pixel
  frame.add(sun)
  mark(ctx, frame, 'gallery')
  return frame
}

/** 两面墙上的相框，和书架上方的一块搁板（暗夜配色下，搁板下有一条霓虹灯带） */
function buildWallDecor(ctx: Ctx) {
  const { c, mood } = ctx
  const frameMat = mat(ctx, c.frame)
  const arts = c.books.map((_color, i) => (ctx.pixel ? poster(ctx, i) : mat(ctx, _color)))
  const dot = mat(ctx, c.pillow)
  const wallX = X0 + 0.02
  // 左墙：大小错落的一面照片墙。[y, z, 宽, 高]
  const left: [number, number, number, number][] = [
    [1.72, -1.95, 0.4, 0.5],
    [1.5, -1.35, 0.46, 0.58],
    [1.8, -0.75, 0.36, 0.46],
    [1.08, -1.7, 0.28, 0.36],
    [1.02, -1.1, 0.32, 0.4],
    [1.36, -0.5, 0.26, 0.32],
    [2.12, -1.6, 0.3, 0.38],
  ]
  left.forEach(([y, z, w, h], i) => {
    ctx.group.add(makeFrame(ctx, frameMat, arts[i % arts.length], dot, w, h, wallX, y, z, Math.PI / 2))
  })
  // 后墙：窗户右侧、床上方。[x, y, 宽, 高]
  const back: [number, number, number, number][] = [
    [0.68, 1.82, 0.34, 0.44],
    [1.42, 1.72, 0.44, 0.56],
    [2.05, 1.68, 0.3, 0.38],
  ]
  back.forEach(([x, y, w, h], i) => {
    ctx.group.add(makeFrame(ctx, frameMat, arts[(i + 3) % arts.length], dot, w, h, x, y, Z0 + 0.02, 0))
  })

  // 书架上方的搁板和小摆件
  const wood = mat(ctx, c.wood)
  const shelf = new THREE.Group()
  shelf.position.set(-2.05, 2.08, Z0 + 0.11)
  shelf.add(box(ctx, 1.0, 0.04, 0.2, wood, 0, 0, 0, 0.008))
  const items = new THREE.Group()
  items.add(box(ctx, 0.1, 0.14, 0.08, dot, -0.3, 0.09, 0, 0.01))
  items.add(ball(ctx, 0.06, mat(ctx, c.books[3]), -0.1, 0.07, 0))
  items.add(cyl(ctx, 0.04, 0.032, 0.07, mat(ctx, c.pot), 0.2, 0.055, 0))
  items.add(ball(ctx, 0.06, mat(ctx, c.plant), 0.2, 0.13, 0, 1, 0.8, 1))
  items.add(box(ctx, 0.12, 0.1, 0.1, dot, 0.38, 0.07, 0, 0.01))
  shelf.add(mark(ctx, items, 'shelfItems'))
  const neon = mat(ctx, c.glow, { emissive: new THREE.Color(c.glow), emissiveIntensity: mood.emissive.neon })
  ctx.neonMat = neon
  shelf.add(mark(ctx, box(ctx, 0.9, 0.02, 0.02, neon, 0, -0.03, 0.08, 0.008), 'neon'))
  ctx.group.add(mark(ctx, shelf, 'shelf'))
}
/** 灯光：环境光、主光、穿过窗户的光、落地灯、床头灯、屏幕光和氛围灯。返回跟着开关走的灯 */
function buildLights(ctx: Ctx) {
  const { group, mood } = ctx
  const l = mood.lights

  group.add(new THREE.HemisphereLight(l.hemi.sky, l.hemi.ground, l.hemi.intensity))

  const fill = new THREE.DirectionalLight(l.fill.color, l.fill.intensity)
  fill.position.set(...l.fill.position)
  group.add(fill, fill.target)

  const sun = new THREE.DirectionalLight(l.sun.color, l.sun.intensity)
  sun.position.set(...l.sun.position)
  sun.target.position.set(-0.3, 0, -0.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -5
  sun.shadow.camera.right = 5
  sun.shadow.camera.top = 5
  sun.shadow.camera.bottom = -5
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 30
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  group.add(sun, sun.target)

  // 落地灯的光源藏在灯罩里
  const lamp = new THREE.PointLight(l.lamp.color, l.lamp.intensity, 0, 2)
  lamp.position.set(0.17, 1.88, -1.95)
  lamp.castShadow = true
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.camera.near = 0.1
  lamp.shadow.bias = -0.01
  group.add(lamp)

  // 床头柜上的小台灯，给床铺一圈暖光
  const bedside = new THREE.PointLight(l.lamp.color, l.lamp.intensity * 0.3, 2.5, 2)
  bedside.position.set(2.44, 0.88, -2.21)
  group.add(bedside)

  const monitor = new THREE.PointLight(l.monitor.color, l.monitor.intensity, 3.5, 2)
  monitor.position.set(-0.62, 1.2, -2.0)
  group.add(monitor)

  // 氛围灯。书架上方的那一盏是霓虹灯带发出来的，跟着灯带开关
  const neon: THREE.PointLight[] = []
  for (const a of l.accents) {
    const light = new THREE.PointLight(a.color, a.intensity, a.distance, 2)
    light.position.set(...a.position)
    if (a.position[0] < -1) neon.push(light)
    group.add(light)
  }

  return { lamps: [lamp, bedside], neon }
}

/** 搭建整间房。几何完全共用，氛围只决定配色、窗外景色、贴图和灯光 */
export function buildRoom(mood: Mood): RoomBuild {
  const ctx: Ctx = {
    group: new THREE.Group(),
    mood,
    c: mood.colors,
    gradientMap: null,
    pixel: mood.style === 'pixel',
    interactives: [],
    disposables: [],
    lampMats: [],
    neonMat: null,
    tick: null,
  }
  if (mood.style !== 'lit') ctx.gradientMap = makeGradientMap(ctx, mood.tones)
  buildShell(ctx)
  buildDesk(ctx)
  buildBookshelf(ctx)
  buildBed(ctx)
  buildFloorLamp(ctx)
  buildPlant(ctx)
  buildRug(ctx)
  buildBeanbag(ctx)
  buildDoor(ctx)
  buildWallDecor(ctx)
  const { lamps, neon } = buildLights(ctx)
  for (const m of ctx.lampMats) m.userData.on = m.emissiveIntensity

  let lampOn = mood.lampOn
  let neonOn = mood.emissive.neon > 0
  const setLamp = (on: boolean) => {
    lampOn = on
    for (const light of lamps) light.visible = on
    for (const light of neon) light.visible = on && neonOn
    for (const m of ctx.lampMats) m.emissiveIntensity = on ? m.userData.on : 0
  }
  const setNeon = (on: boolean) => {
    neonOn = on
    for (const light of neon) light.visible = on && lampOn
    if (ctx.neonMat) ctx.neonMat.emissiveIntensity = on ? mood.emissive.neon : 0
  }
  setLamp(mood.lampOn)
  setNeon(neonOn)

  return {
    group: ctx.group,
    interactives: ctx.interactives,
    get lampOn() {
      return lampOn
    },
    get neonOn() {
      return neonOn
    },
    setLamp,
    setNeon,
    tick: (time) => ctx.tick?.(time),
    dispose: () => {
      for (const d of ctx.disposables) d.dispose()
    },
  }
}