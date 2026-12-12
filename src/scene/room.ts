import * as THREE from 'three'
import type { Mood } from './palette'
import { clear, dim, dither, flush, frame, hline, limb, mix, pixelMesh, px, rect, seeded, shade, texture, vline, type Px } from './px'
import {
  CAT,
  CHAIR,
  CLOVER,
  CUSHION,
  FIGURE,
  FLOWERS,
  KEYBOARD,
  LAMP,
  POTTED,
  SPRAY,
  WITCH,
  drawCat,
  drawChair,
  drawCushion,
  drawFigure,
  drawFlowers,
  drawKeyboard,
  drawLamp,
  drawLed,
  drawMeter,
  drawPhone,
  drawPotted,
  drawPoster,
  drawScope,
  drawSpray,
  drawStream,
  type FigureLook,
} from './art'
import { drawCity } from './city'

/**
 * 专门放“只用来点中”的东西的一层：相机不在这一层，所以画不出来；拾取的光线在，所以点得到
 */
export const PICK_LAYER = 2

/** 可点击的物件。id 对应 content.ts 里的名字和反应 */
export interface Interactive {
  id: string
  object: THREE.Object3D
}

export interface RoomBuild {
  group: THREE.Group
  interactives: Interactive[]
  /** 顶灯开着没有 */
  lampOn: boolean
  setLamp: (on: boolean) => void
  /** 点了一下某样东西之后，房间自己要做的反应：猫醒过来、手机亮起来 */
  poke: (id: string, time: number) => void
  /** 每帧调用一次：屏幕上的画面、LED 钟上的时间 */
  tick: (time: number) => void
  dispose: () => void
}

/** 墙上的一个矩形对齐到画面像素之后的位置和大小 */
export interface Snapped {
  x: number
  y: number
  w: number
  h: number
  /** 宽高各是多少个画面像素 */
  pw: number
  ph: number
}

/** 默认视角下画面像素的疏密（每米多少格）。像素风里它决定贴图要画多细 */
export interface Grid {
  /** 墙上，横向 */
  wall: number
  /** 墙上，竖向。镜头是俯着看的，会比横向略疏 */
  wallY: number
  /** 水平的面上朝着观众的方向，被压得很扁 */
  floor: number
  /** 离墙 z 米的那一层，横向 */
  at: (z: number) => number
  /** 把离墙 z 米（默认贴着墙）、正对着观众的一个矩形对齐到画面像素：左、下两边落在格点上，宽高取整 */
  snapRect: (x0: number, y0: number, x1: number, y1: number, z?: number) => Snapped
}

// 房间布局（米）。镜头正对着后墙看：x 向右，y 向上，z 朝观众，后墙朝观众的这一面在 z = 0。
// 家具的位置都是照着参考图量的：参考图每米 325 格，画面的横向中点、墙脚的正中是 (0, 0)。
const WALL_TOP = 2.3
const WALL_DEPTH = 0.3
const WALL_HALF = 9
/** 窗洞：从窗台一直到顶 */
const WIN = { x0: -1.0, x1: 1.4, y0: 0.4, y1: 2.21 }
/** 窗外那张画片画了多大范围、挂在墙后多深 */
const VIEW = { x0: -1.9, x1: 2.6, y0: -0.2, y1: 2.7 }
const VIEW_DEPTH = -0.7
/** 左边的斗柜：下面的柜子顶在 low，上面一层敞着的格子顶在 top */
const DRESSER = { x0: -2.31, x1: -1.37, z0: 0.02, z1: 0.46, low: 0.6, top: 1.0 }
/** 矮矮的大床垫，从斗柜前面一直铺到房间中间 */
const BED = { x0: -1.76, x1: -0.02, z0: 0.5, z1: 1.6, top: 0.32 }
/** 长长的矮书桌，桌面靠墙放着一只显示器架 */
const DESK = { x0: 0.14, x1: 1.7, z0: 0.08, z1: 0.62, top: 0.57 }
const RISER = { x0: 0.14, x1: 1.19, z0: 0.12, z1: 0.36, top: 0.7 }
/** 书桌右边的抽屉柜 */
const PEDESTAL = { x0: 1.7, x1: 2.01, z0: 0.08, z1: 0.56, top: 0.63 }
/** 椅子在书桌前面的位置 */
const CHAIR_AT = { x: 1.25, z: 1.1 }
/** 书桌前的地毯 */
const RUG = { x0: 0.1, x1: 1.8, z0: 0.6, z1: 2.3 }
/** 右墙上的两层搁板（板面有多高）、底下的小柜子 */
const SHELVES = [1.6, 1.0]
const SHELF_X = { x0: 2.08, x1: 3.3 }
const CABINET = { x0: 2.06, x1: 3.3, z0: 0.05, z1: 0.45, top: 0.45 }
/** 条形吊灯的左下角 */
const LAMP_AT = { x: 0.477, y: 2.145, z: 0.3 }

/** 镜头取景要知道的：墙有多高，房间的主体在 x 的哪一段 */
export const STAGE = { top: WALL_TOP, x0: -2.4, x1: 2.4 }

/** [左, 下, 右, 上, 第几张画]。左墙上的海报和相框 */
const LEFT_POSTERS: [number, number, number, number, number][] = [
  [-2.4, 1.714, -2.02, 2.215, 0],
  [-1.954, 1.929, -1.76, 2.215, 1],
  [-1.708, 1.942, -1.298, 2.215, 2],
  [-1.941, 1.283, -1.529, 1.809, 4],
  [-2.4, 1.052, -2.0, 1.692, 3],
  [-1.495, 1.483, -1.262, 1.825, 5],
  [-1.495, 1.148, -1.265, 1.42, 8],
  [-1.982, 1.092, -1.775, 1.262, 6],
  [-1.76, 1.105, -1.615, 1.254, 7],
  // 再往左的两张，镜头拉远的时候才看得到
  [-3.05, 1.75, -2.7, 2.1, 5],
  [-2.95, 1.2, -2.75, 1.36, 6],
]
/** 窗户右边那段墙上的画 */
const RIGHT_POSTERS: [number, number, number, number, number][] = [
  [1.52, 1.517, 1.966, 2.049, 9],
  [1.53, 1.32, 1.668, 1.48, 10],
  [1.51, 1.138, 1.655, 1.295, 12],
  [1.5, 0.963, 1.63, 1.108, 10],
  [1.692, 1.025, 1.997, 1.443, 11],
]

/** 搁架上的小摆件长什么样 */
const TOP_HAT: FigureLook = { ...WITCH, hat: { kind: 'top', color: '#4a2c7a', band: '#e0385a' }, cloth: '#6a3cb0', clothDark: '#4c2888' }
const BERET: FigureLook = { ...CLOVER, hat: { kind: 'beret', color: '#2a2c5e' } }
const WITCH_HAT: FigureLook = { ...WITCH, hat: { kind: 'witch', color: '#4c2c80', band: '#f060b0', feather: '#f0903a' } }

/** 场景里的表面：写实氛围是标准材质，像素和漫画是卡通材质 */
type Surface = THREE.MeshToonMaterial | THREE.MeshStandardMaterial

/** 一个面上的颜色，或者已经做好的材质、贴了图的受光材质 */
type Skin = string | THREE.Material

interface Ctx {
  group: THREE.Group
  mood: Mood
  c: Mood['colors']
  /** 卡通着色的明暗分级贴图，写实氛围下为 null */
  gradientMap: THREE.DataTexture | null
  /** 像素风：贴图不插值 */
  pixel: boolean
  grid: Grid
  interactives: Interactive[]
  /** 搭建时创建的几何体、材质、贴图，换氛围时统一释放 */
  disposables: { dispose(): void }[]
  /** 同一种颜色共用的受光材质 */
  paints: Map<string, Surface>
  /** 小摆件、花、猫这些像素画的轮廓线用什么颜色 */
  edge: string
  /** 自己会发光的材质。顶灯关了，跟着顶灯的那些要变暗 */
  glows: { material: THREE.MeshBasicMaterial; base: THREE.Color; amount: number; lamp: boolean }[]
  /** 海报、猫、椅子这些不受灯光影响的像素画，顶灯关着时整体压暗一点 */
  spriteMats: THREE.MeshBasicMaterial[]
  /** 系统要求减少动效 */
  still: boolean
  ticks: ((time: number) => void)[]
  pokes: Map<string, (time: number) => void>
}

// ---------- 小工具 ----------

function track<T extends { dispose(): void }>(ctx: Ctx, resource: T): T {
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

/** 受光的材质。写实氛围用标准材质；像素和漫画换成卡通材质，明暗只分几级 */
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
  return track(ctx, new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra }))
}

/** 一种颜色一个受光材质，同一个氛围里重复使用 */
function paint(ctx: Ctx, color: string): Surface {
  let found = ctx.paints.get(color)
  if (!found) {
    found = mat(ctx, color)
    ctx.paints.set(color, found)
  }
  return found
}

/** 不受灯光影响的材质：自己发光的东西、像素画用它 */
function unlit(ctx: Ctx, options: { map?: THREE.Texture | null; color?: string; glow?: number; transparent?: boolean } = {}) {
  const material = new THREE.MeshBasicMaterial({ map: options.map ?? null, toneMapped: false, transparent: options.transparent ?? false, depthWrite: !options.transparent })
  material.color.set(options.color ?? '#ffffff').multiplyScalar(options.glow ?? 1)
  return track(ctx, material)
}

/** 自己会发光的材质。lamp 为真时跟着顶灯的开关亮灭 */
function glow(ctx: Ctx, color: string, amount: number, options: { map?: THREE.Texture | null; lamp?: boolean } = {}) {
  const material = unlit(ctx, { map: options.map ?? null, color, glow: amount })
  ctx.glows.push({ material, base: new THREE.Color(color), amount, lamp: options.lamp ?? false })
  return material
}

/** 不受灯光影响的像素画用的材质：顶灯关着时跟着暗一点 */
function deco(ctx: Ctx, map: THREE.Texture, amount = 1) {
  const material = unlit(ctx, { map, glow: amount })
  ctx.spriteMats.push(material)
  return material
}

function mesh(ctx: Ctx, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(track(ctx, geometry), material)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

/**
 * 一个方块。skin 从左到右是：右、左、上、下、前、后六个面，只传一个就是六个面都一样。
 * 朝上的面通常给一个更浅的颜色，看起来是被灯照到的
 */
function block(ctx: Ctx, w: number, h: number, d: number, skin: Skin | Skin[], x = 0, y = 0, z = 0) {
  const faces = Array.isArray(skin) ? skin : [skin, skin, skin, skin, skin, skin]
  return mesh(ctx, new THREE.BoxGeometry(w, h, d), faces.map((face) => (typeof face === 'string' ? paint(ctx, face) : face)), x, y, z)
}

/** 一根圆管 */
function cyl(ctx: Ctx, rTop: number, rBottom: number, height: number, material: THREE.Material, x = 0, y = 0, z = 0, segments = 12) {
  return mesh(ctx, new THREE.CylinderGeometry(rTop, rBottom, height, segments), material, x, y, z)
}

function tex(ctx: Ctx, art: Px, repeat = false) {
  return track(ctx, texture(art, ctx.pixel, repeat))
}

/** 一张像素画变成正对着观众的网格，画面的左下角放在 (x, y, z)。每个格子是 grid.at(z) 分之一米 */
function sprite(ctx: Ctx, art: Px, x: number, y: number, z: number, material: THREE.Material) {
  return mesh(ctx, track(ctx, pixelMesh(art, 1 / ctx.grid.at(z))), material, x, y, z)
}

/** 站在地上的一张像素画。原点在画面底边的正中，x 是底边中心的位置 */
function standing(ctx: Ctx, art: Px, x: number, y: number, z: number, material: THREE.Material) {
  const holder = new THREE.Group()
  holder.position.set(x, y, z)
  holder.add(sprite(ctx, art, -art.w / ctx.grid.at(z) / 2, 0, 0, material))
  return holder
}

/** 一张 w × h 米的空白像素画和它的贴图。按它离墙 z 米处的疏密来画 */
function sheet(ctx: Ctx, w: number, h: number, z: number) {
  const u = ctx.grid.at(z)
  const image = px(w * u, h * u)
  const map = tex(ctx, image)
  return {
    image,
    map,
    u,
    /** 画完之后调用，贴图才会更新 */
    refresh: () => {
      flush(image)
      map.needsUpdate = true
    },
  }
}

/** 一张贴在某个面上的贴图。宽高按每米多少格来画 */
function faceSheet(ctx: Ctx, w: number, h: number, wide: number, tall: number) {
  const image = px(w * wide, h * tall)
  return { image, map: tex(ctx, image) }
}

/** 一块会动的画面：画面编号变了才重画一次贴图 */
function screen(ctx: Ctx, image: Px, draw: (frame: number) => void) {
  const map = tex(ctx, image)
  let shown = -1
  const show = (frame: number) => {
    if (frame === shown) return
    shown = frame
    draw(frame)
    flush(image)
    map.needsUpdate = true
  }
  return { map, show }
}

/** 每隔 period 毫秒换到下一帧画面，一共 frames 帧。系统要求减少动效时停在第一帧 */
function loop(ctx: Ctx, show: (frame: number) => void, period: number, frames: number) {
  show(0)
  ctx.ticks.push((time) => show(ctx.still ? 0 : Math.floor(time / period) % frames))
}

/** 搁架上的小摆件：一个站着的 Q 版小人 */
function figure(ctx: Ctx, x: number, y: number, z: number, look: FigureLook) {
  const s = sheet(ctx, FIGURE.w, FIGURE.h, z)
  drawFigure(s.image, s.u, look, ctx.edge)
  s.refresh()
  return standing(ctx, s.image, x, y, z, deco(ctx, s.map))
}

/** 一小盆多肉，白盆 */
function pot(ctx: Ctx, x: number, y: number, z: number, seed: number) {
  const { c } = ctx
  const s = sheet(ctx, POTTED.w, POTTED.h, z)
  drawPotted(
    s.image,
    s.u,
    { pot: '#e8e4dc', band: mix(c.accent, '#ffffff', 0.4), leaf: c.plant, leafLight: c.plantLight, flower: c.flowers[0] },
    ctx.edge,
    seed,
  )
  s.refresh()
  return standing(ctx, s.image, x, y, z, deco(ctx, s.map))
}

/** 一瓶花 */
function bouquet(ctx: Ctx, x: number, y: number, z: number, seed: number) {
  const { c } = ctx
  const s = sheet(ctx, FLOWERS.w, FLOWERS.h, z)
  drawFlowers(s.image, s.u, { vase: c.pot, stem: c.plantDark, leaf: c.plant, blossoms: c.flowers }, ctx.edge, seed)
  s.refresh()
  return standing(ctx, s.image, x, y, z, deco(ctx, s.map))
}


// ---------- 贴图 ----------

/** 墙：抹灰的颗粒，顶上一条和天花板交界的暗线，靠近地面渐渐压暗。每 2.4 米重复一次 */
function drawWall(p: Px, c: Mood['colors']) {
  const { w, h } = p
  const rnd = seeded(31)
  clear(p)
  rect(p, 0, 0, w, h, c.wall)
  // 两格见方的小色块，放大看是一粒一粒的
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const r = rnd()
      if (r < 0.07) rect(p, x, y, 2, 2, shade(c.wall, 1.07))
      else if (r < 0.13) rect(p, x, y, 2, 2, c.wallSpeck)
    }
  }
  rect(p, 0, 0, w, Math.max(1, Math.round(h * 0.004)), shade(c.wall, 0.45))
  const low = Math.round(h * 0.14)
  for (let i = 0; i < low; i++) dither(p, 0, h - low + i, w, 1, shade(c.wall, 0.78), 0.5 * (1 - i / low))
}

/** 地板：一排排木板，板与板的缝和板的接头都是深色线。左右无缝，可以平铺 */
function drawFloor(p: Px, c: Mood['colors']) {
  const { w, h } = p
  const rnd = seeded(23)
  clear(p)
  const planks = 10
  for (let row = 0; row < planks; row++) {
    const y0 = Math.round((row * h) / planks)
    const y1 = Math.round(((row + 1) * h) / planks)
    // 这一排的几块板，长度加起来正好是一整张，换到下一张时接得上
    const lengths: number[] = []
    for (let i = 0; i < 3; i++) lengths.push(0.3 + rnd() * 0.5)
    const total = lengths.reduce((sum, n) => sum + n, 0)
    let x0 = 0
    for (const n of lengths) {
      const x1 = Math.min(w, Math.round(((x0 / w) * total + n) * (w / total)))
      const base = c.floor[Math.floor(rnd() * c.floor.length)]
      if (x1 > x0) {
        rect(p, x0, y0, x1 - x0, Math.max(1, y1 - y0 - 1), base)
        for (let k = 0; k < 5; k++) {
          const gx = x0 + Math.floor(rnd() * Math.max(1, x1 - x0 - 12))
          rect(p, gx, y0 + 1, Math.min(6 + Math.floor(rnd() * 10), w - gx), 1, shade(base, 0.9))
        }
      }
      vline(p, x0, y0, Math.max(y0, y1 - 2), c.floorSeam)
      x0 = x1
      if (x0 >= w) break
    }
    hline(p, 0, w - 1, Math.max(y0 + 1, y1 - 1), c.floorSeam)
  }
}

/** 地毯：两圈边，里面斜线交叉成菱形格子，每个格子里一朵四瓣的小花 */
function drawRug(p: Px, c: Mood['colors']) {
  const { w, h } = p
  const [dark, light, deep] = c.rugTrim
  clear(p)
  rect(p, 0, 0, w, h, c.rug)
  frame(p, 1, 1, w - 2, h - 2, light)
  if (h > 14) frame(p, 4, 4, w - 8, h - 8, deep)
  const cell = Math.max(14, Math.round(h / 3.5))
  const half = Math.round(cell / 2)
  for (let row = 0, y = 7; y < h + cell; y += half, row++) {
    for (let x = 7 - cell + (row % 2) * half; x < w + cell; x += cell) {
      limb(p, x, y + half, x + half, y, 1, dark)
      limb(p, x + half, y, x + cell, y + half, 1, dark)
      rect(p, x + half - 1, y + half - 3, 3, 2, light)
      rect(p, x + half - 1, y + half + 2, 3, 2, light)
      rect(p, x + half - 3, y + half - 1, 2, 3, light)
      rect(p, x + half + 2, y + half - 1, 2, 3, light)
      rect(p, x + half - 1, y + half - 1, 2, 2, deep)
    }
  }
}

/** 床垫朝上的那一面：靠墙的一边一圈浅色的滚边，上面斜着几道褶。画布的上沿是靠墙的那条边 */
function drawBedTop(p: Px, c: Mood['colors']) {
  const { w, h } = p
  const rnd = seeded(29)
  clear(p)
  rect(p, 0, 0, w, h, c.bed)
  const rim = Math.max(1, Math.round(h * 0.1))
  rect(p, 0, 0, w, rim, c.bedLight)
  hline(p, 0, w - 1, rim, shade(c.bed, 0.82))
  for (let i = 0; i < 8; i++) {
    const x = Math.floor(rnd() * w)
    limb(p, x, rim, x + Math.round(h * (0.3 + rnd() * 0.4)), rim + Math.round(h * (0.3 + rnd() * 0.55)), 1, c.bedDark)
  }
  dither(p, 0, rim, w, h - rim, c.bedDark, 0.05)
}

/** 桌面：几道木纹和拼板的缝。画布的下沿是靠观众的那条边 */
function drawDeskTop(p: Px, c: Mood['colors']) {
  const { w, h } = p
  const rnd = seeded(12)
  clear(p)
  rect(p, 0, 0, w, h, c.desk)
  for (const t of [0.34, 0.67]) hline(p, 0, w - 1, Math.round(h * t), shade(c.desk, 0.8))
  for (let i = 0; i < w; i++) {
    const x = Math.floor(rnd() * w)
    const y = Math.floor(rnd() * h)
    rect(p, x, y, Math.min(6 + Math.floor(rnd() * 22), w - x), 1, shade(c.desk, rnd() < 0.6 ? 0.92 : 1.07))
  }
  if (h > 3) hline(p, 0, w - 1, h - 1, shade(c.desk, 1.12))
}

/** 显示器架的正面：深色的木板，右边一扇门 */
function drawRiserFront(p: Px, c: Mood['colors']) {
  const { w, h } = p
  clear(p)
  rect(p, 0, 0, w, h, c.wood)
  hline(p, 0, w - 1, 0, shade(c.wood, 1.35))
  const door = Math.round(w * 0.74)
  frame(p, door + 2, 2, w - door - 5, h - 4, shade(c.wood, 1.45))
  if (h > 8) rect(p, door + 6, Math.round(h / 2), 3, Math.max(1, Math.round(h * 0.14)), shade(c.wood, 2))
}

/** 斗柜下面的柜子正面：暗红色的木头，看得见的那一格里是一格抽屉 */
function drawChestFront(p: Px, c: Mood['colors']) {
  const { w, h } = p
  clear(p)
  rect(p, 0, 0, w, h, c.wood)
  const line = shade(c.wood, 1.8)
  const drawer = Math.round(h * 0.4)
  frame(p, 3, 3, w - 6, drawer, line)
  rect(p, Math.round(w * 0.4), 3 + Math.round(drawer / 2), Math.round(w * 0.2), Math.max(1, Math.round(h * 0.014)), line)
}

/** 斗柜里那台音箱的正面：一层斜着交叉的网 */
function drawGrille(p: Px, c: Mood['colors']) {
  const { w, h } = p
  clear(p)
  rect(p, 0, 0, w, h, mix(c.wood, c.woodTop, 0.4))
  const line = c.woodDark
  const step = Math.max(3, Math.round(w / 9))
  for (let k = -h; k < w + h; k += step) {
    for (let i = 0; i < h; i++) {
      if (k + i >= 0 && k + i < w) rect(p, k + i, i, 1, 1, line)
      if (k - i >= 0 && k - i < w) rect(p, k - i, i, 1, 1, line)
    }
  }
  frame(p, 0, 0, w, h, c.woodDark)
}

/** 窗帘：一道褶的两边暗、中间亮 */
function drawCurtain(p: Px, c: Mood['colors']) {
  const { w, h } = p
  clear(p)
  for (let x = 0; x < w; x++) {
    const t = (Math.cos((x / w) * Math.PI * 2 * 5) + 1) / 2
    vline(p, x, 0, h - 1, mix(c.curtain[0], c.curtain[1], t))
  }
}

/** 主机的前面板：几道光驱的缝和两颗小红灯 */
function drawTowerFront(p: Px, c: Mood['colors']) {
  const { w, h } = p
  clear(p)
  rect(p, 0, 0, w, h, shade(c.woodDark, 1.15))
  const line = shade(c.woodDark, 1.8)
  for (const t of [0.1, 0.2, 0.3]) {
    rect(p, 3, Math.round(h * t), Math.max(2, w - 10), 1, line)
    rect(p, w - 5, Math.round(h * t), 2, 1, line)
  }
  rect(p, Math.round(w * 0.3), Math.round(h * 0.62), 2, 2, c.led)
  rect(p, Math.round(w * 0.45), Math.round(h * 0.62), 2, 2, c.led)
}

/** 桌上那个红色小音箱的正面：中间凹进去一块更亮的 */
function drawCubeFront(p: Px, c: Mood['colors']) {
  const { w, h } = p
  clear(p)
  rect(p, 0, 0, w, h, c.accent)
  const inset = Math.max(2, Math.round(w * 0.14))
  rect(p, inset, inset, w - inset * 2, Math.max(1, h - inset - 1), shade(c.accent, 1.35))
  frame(p, inset, inset, w - inset * 2, Math.max(2, h - inset), shade(c.accent, 0.6))
}

// ---------- 房间的各个部分 ----------

/** 墙、地板、窗和窗外 */
function buildShell(ctx: Ctx) {
  const { group, c, grid, mood } = ctx

  // 墙：一整块开了窗洞的板。光只能从窗洞进来，所以洞是真的
  const shape = new THREE.Shape()
  shape.moveTo(-WALL_HALF, 0)
  shape.lineTo(WALL_HALF, 0)
  shape.lineTo(WALL_HALF, WALL_TOP)
  shape.lineTo(-WALL_HALF, WALL_TOP)
  shape.closePath()
  const hole = new THREE.Path()
  hole.moveTo(WIN.x0, WIN.y0)
  hole.lineTo(WIN.x0, WIN.y1)
  hole.lineTo(WIN.x1, WIN.y1)
  hole.lineTo(WIN.x1, WIN.y0)
  hole.closePath()
  shape.holes.push(hole)
  const wallArt = px(Math.max(1, Math.round(0.3 * grid.wall)) * 8, Math.max(1, Math.round(WALL_TOP * grid.wallY)))
  drawWall(wallArt, c)
  const wallMap = tex(ctx, wallArt, true)
  // 这块几何的贴图坐标直接就是世界坐标（米），所以每 2.4 米重复一次
  wallMap.repeat.set(1 / 2.4, 1 / WALL_TOP)
  const wall = new THREE.Mesh(track(ctx, new THREE.ExtrudeGeometry(shape, { depth: WALL_DEPTH, bevelEnabled: false })), [
    mat(ctx, '#ffffff', { map: wallMap }),
    paint(ctx, shade(c.wall, 0.6)),
  ])
  wall.position.z = -WALL_DEPTH
  wall.castShadow = true
  wall.receiveShadow = true
  group.add(mark(ctx, wall, 'wall'))

  // 窗户右边：挂画的那段墙和左边一样是暗的；过去一根深色的立柱，再过去是暖色的、放搁板的那面墙
  group.add(block(ctx, 0.1, WALL_TOP, 0.02, c.frame, 2.08, WALL_TOP / 2, 0.01))
  group.add(block(ctx, 3.5 - 2.13, WALL_TOP, 0.006, mix(c.wall, c.woodTop, 0.5), (2.13 + 3.5) / 2, WALL_TOP / 2, 0.003))

  // 地板：一直铺到镜头底下，不管怎么拉远都不会露底
  const FLOOR_W = 40
  const FLOOR_L = 70
  const floorArt = px(Math.max(1, Math.round(3.2 * grid.wall)), Math.max(1, Math.round(1.3 * grid.floor)))
  drawFloor(floorArt, c)
  const floorMap = tex(ctx, floorArt, true)
  floorMap.repeat.set(FLOOR_W / 3.2, FLOOR_L / 1.3)
  const floor = mesh(ctx, new THREE.PlaneGeometry(FLOOR_W, FLOOR_L), mat(ctx, '#ffffff', { map: floorMap }), 0, 0, FLOOR_L / 2 - 8)
  floor.rotation.x = -Math.PI / 2
  floor.castShadow = false
  group.add(mark(ctx, floor, 'floor'))

  // 窗外的城市：两张叠在一起的画片贴在窗洞后面。一张是天和楼，一张只画亮着的灯
  const cityU = grid.at(VIEW_DEPTH)
  const cityArt = px((VIEW.x1 - VIEW.x0) * cityU, (VIEW.y1 - VIEW.y0) * cityU)
  const cityLamps = px(cityArt.w, cityArt.h)
  drawCity(cityArt, cityLamps, mood.view, VIEW, cityU)
  const citySize = new THREE.PlaneGeometry(VIEW.x1 - VIEW.x0, VIEW.y1 - VIEW.y0)
  const cityX = (VIEW.x0 + VIEW.x1) / 2
  const cityY = (VIEW.y0 + VIEW.y1) / 2
  const city = mesh(ctx, track(ctx, citySize), unlit(ctx, { map: tex(ctx, cityArt) }), cityX, cityY, VIEW_DEPTH)
  const cityGlow = mesh(ctx, citySize, unlit(ctx, { map: tex(ctx, cityLamps), glow: mood.glow.view, transparent: true }), cityX, cityY, VIEW_DEPTH + 0.004)
  for (const layer of [city, cityGlow]) {
    layer.castShadow = false
    layer.receiveShadow = false
    group.add(layer)
  }

  // 窗框：外框从墙的背面一直包到墙面前面一点，窗棂只有一根手指厚
  const frameMat = paint(ctx, c.frame)
  const windowGroup = new THREE.Group()
  const deep = WALL_DEPTH + 0.04
  const outer: [number, number, number, number][] = [
    [WIN.x0 - 0.05, WIN.x1 + 0.12, WIN.y1, WALL_TOP],
    [WIN.x0 - 0.05, WIN.x1 + 0.12, 0.37, WIN.y0],
    [WIN.x0 - 0.05, WIN.x0, 0.37, WALL_TOP],
    [WIN.x1, WIN.x1 + 0.12, 0, WALL_TOP],
  ]
  for (const [x0, x1, y0, y1] of outer) windowGroup.add(block(ctx, x1 - x0, y1 - y0, deep, frameMat, (x0 + x1) / 2, (y0 + y1) / 2, 0.02 - deep / 2))
  const bars: [number, number, number, number][] = [
    [-0.218, -0.049, WIN.y0, 2.06],
    [-0.218, WIN.x1, 2.06, 2.115],
    [0.935, 0.98, WIN.y0, WIN.y1],
  ]
  for (const [x0, x1, y0, y1] of bars) windowGroup.add(block(ctx, x1 - x0, y1 - y0, 0.08, frameMat, (x0 + x1) / 2, (y0 + y1) / 2, 0.01))
  // 窗台板伸出来一点
  windowGroup.add(block(ctx, WIN.x1 - WIN.x0 + 0.32, 0.014, 0.12, paint(ctx, shade(c.frame, 1.6)), (WIN.x0 + WIN.x1) / 2 + 0.035, 0.377, 0.08))
  // 完全透明的“玻璃”：只为让窗口的任何位置都能点中
  const glass = new THREE.Mesh(
    track(ctx, new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0)),
    track(ctx, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })),
  )
  glass.position.set((WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, 0.06)
  windowGroup.add(glass)
  group.add(mark(ctx, windowGroup, 'window'))

  // 窗户左边挂着的深色窗帘，搭在窗框前面
  const curtainArt = px(Math.max(1, Math.round(0.2 * grid.wall)), Math.max(1, Math.round(1.9 * grid.wallY)))
  drawCurtain(curtainArt, c)
  const side = paint(ctx, c.curtain[0])
  group.add(
    mark(
      ctx,
      block(ctx, 0.2, 1.9, 0.07, [side, side, side, side, mat(ctx, '#ffffff', { map: tex(ctx, curtainArt) }), side], -1.072, 1.35, 0.065),
      'curtain',
    ),
  )
}

/** 左边的斗柜：下面是柜子，上面一层敞着的格子里放着相片和一台音箱，LED 钟摆在格子前面 */
function buildDresser(ctx: Ctx) {
  const { c, grid, mood } = ctx
  const width = DRESSER.x1 - DRESSER.x0
  const depth = DRESSER.z1 - DRESSER.z0
  const cx = (DRESSER.x0 + DRESSER.x1) / 2
  const cz = (DRESSER.z0 + DRESSER.z1) / 2
  const u = grid.at(DRESSER.z1)
  const dresser = new THREE.Group()

  // 下面的柜子：朝上的一面是一条亮边
  const chest = faceSheet(ctx, width, DRESSER.low, u, u)
  drawChestFront(chest.image, c)
  dresser.add(
    block(ctx, width, DRESSER.low, depth, [c.woodDark, c.woodDark, c.woodTop, c.woodDark, mat(ctx, '#ffffff', { map: chest.map }), c.woodDark], cx, DRESSER.low / 2, cz),
  )

  // 上面一层敞着的格子：顶板、背板、两边的侧板
  const inner = DRESSER.top - DRESSER.low
  const back = shade(c.woodDark, 1.25)
  dresser.add(block(ctx, width, 0.03, 0.22, [c.woodDark, c.woodDark, c.woodTop, back, c.wood, c.woodDark], cx, DRESSER.top - 0.015, DRESSER.z0 + 0.11))
  dresser.add(block(ctx, width, inner - 0.03, 0.02, back, cx, DRESSER.low + (inner - 0.03) / 2, DRESSER.z0 + 0.01))
  for (const x of [DRESSER.x0 + 0.0125, DRESSER.x1 - 0.0125]) {
    dresser.add(block(ctx, 0.025, inner - 0.03, 0.2, c.wood, x, DRESSER.low + (inner - 0.03) / 2, DRESSER.z0 + 0.12))
  }
  ctx.group.add(mark(ctx, dresser, 'dresser'))

  // 格子里靠着背板立着的三张小照片
  const photos = new THREE.Group()
  const rim = paint(ctx, mix(c.woodTop, c.accent, 0.35))
  const frames: [number, number][] = [
    [-2.117, 13],
    [-1.927, 27],
    [-1.81, 41],
  ]
  for (const [x, kind] of frames) {
    const photo = faceSheet(ctx, 0.1, 0.15, u, u)
    drawPoster(photo.image, kind)
    const frame = block(ctx, 0.11, 0.17, 0.012, rim, x, DRESSER.low + 0.085, 0.11)
    frame.rotation.x = -0.1
    const picture = mesh(ctx, new THREE.PlaneGeometry(0.1, 0.15), deco(ctx, photo.map), 0, 0, 0.0065)
    picture.castShadow = false
    frame.add(picture)
    photos.add(frame)
  }
  ctx.group.add(mark(ctx, photos, 'photos'))

  // 格子右边立着一台音箱，正面是一层网
  const grille = faceSheet(ctx, 0.26, 0.31, u, u)
  drawGrille(grille.image, c)
  const speaker = block(
    ctx,
    0.26,
    0.31,
    0.17,
    [c.woodDark, c.woodDark, c.wood, c.woodDark, mat(ctx, '#ffffff', { map: grille.map }), c.woodDark],
    -1.49,
    DRESSER.low + 0.155,
    0.14,
  )
  ctx.group.add(mark(ctx, speaker, 'speaker'))

  // LED 钟摆在格子前面的柜顶上，报的是真实时间
  const led = faceSheet(ctx, 0.37, 0.13, u, u)
  const ledColors = { panel: '#160e0e', on: c.led, off: shade(c.led, 0.2) }
  let shown = ''
  const showClock = (text: string) => {
    if (text === shown) return
    shown = text
    drawLed(led.image, text, ledColors)
    flush(led.image)
    led.map.needsUpdate = true
  }
  const clockText = (colon: boolean) => {
    const now = new Date()
    return `~ ${String(now.getHours()).padStart(2, '0')}${colon ? ':' : ' '}${String(now.getMinutes()).padStart(2, '0')}`
  }
  showClock(clockText(true))
  const clock = block(
    ctx,
    0.37,
    0.13,
    0.14,
    [c.woodDark, c.woodDark, c.wood, c.woodDark, glow(ctx, '#ffffff', mood.glow.led, { map: led.map }), c.woodDark],
    -1.975,
    DRESSER.low + 0.065,
    0.36,
  )
  ctx.group.add(mark(ctx, clock, 'led'))
  // 冒号一秒闪一下
  ctx.ticks.push(() => showClock(clockText(ctx.still || new Date().getSeconds() % 2 === 0)))
}

/** 左边的大床垫，靠斗柜那一头蜷着一只猫 */
function buildBed(ctx: Ctx) {
  const { c, grid, mood } = ctx
  const length = BED.x1 - BED.x0
  const depth = BED.z1 - BED.z0
  const topArt = px(length * grid.wall, depth * grid.floor)
  drawBedTop(topArt, c)
  const under = shade(c.bedDark, 0.55)
  const bed = new THREE.Group()
  bed.position.set((BED.x0 + BED.x1) / 2, 0, (BED.z0 + BED.z1) / 2)
  // 床垫底下垫着一层陷在阴影里的床板
  bed.add(
    block(
      ctx,
      length,
      0.22,
      depth,
      [shade(c.bedDark, 1.5), shade(c.bedDark, 0.8), mat(ctx, '#ffffff', { map: tex(ctx, topArt) }), under, c.bedDark, c.bedDark],
      0,
      BED.top - 0.11,
      0,
    ),
  )
  bed.add(block(ctx, length - 0.06, 0.1, depth - 0.06, under, 0, 0.05, -0.02))
  ctx.group.add(mark(ctx, bed, 'about'))

  const cat = sheet(ctx, CAT.w, CAT.h, 0.72)
  const fur = c.cat
  const dark = shade(c.cat, 0.74)
  const cream = '#e8d8c0'
  const draw = (awake: boolean) => {
    drawCat(cat.image, cat.u, fur, dark, cream, mood.ink, awake)
    cat.refresh()
  }
  draw(false)
  ctx.group.add(mark(ctx, standing(ctx, cat.image, -1.5, BED.top, 0.72, deco(ctx, cat.map)), 'cat'))
  let awakeUntil = -1
  ctx.pokes.set('cat', (time) => {
    awakeUntil = time + 2200
  })
  ctx.ticks.push((time) => draw(time < awakeUntil))
}

/** 斗柜前面地上的绿色坐垫 */
function buildCushion(ctx: Ctx) {
  const { c } = ctx
  const s = sheet(ctx, CUSHION.w, CUSHION.h, 0.62)
  drawCushion(s.image, s.u, { base: c.cushion, dark: c.cushionDark })
  s.refresh()
  ctx.group.add(mark(ctx, standing(ctx, s.image, -2.22, 0, 0.62, deco(ctx, s.map)), 'cushion'))
}

/** 书桌前的地毯 */
function buildRug(ctx: Ctx) {
  const { c, grid } = ctx
  const width = RUG.x1 - RUG.x0
  const depth = RUG.z1 - RUG.z0
  const art = px(width * grid.wall, depth * grid.floor)
  drawRug(art, c)
  const rug = block(
    ctx,
    width,
    0.012,
    depth,
    [c.rugTrim[1], c.rugTrim[1], mat(ctx, '#ffffff', { map: tex(ctx, art) }), c.rugTrim[0], c.rugTrim[1], c.rugTrim[1]],
    (RUG.x0 + RUG.x1) / 2,
    0.006,
    (RUG.z0 + RUG.z1) / 2,
  )
  rug.castShadow = false
  ctx.group.add(mark(ctx, rug, 'rug'))
}

/** 书桌前面的椅子，背对着我们 */
function buildChair(ctx: Ctx) {
  const { c } = ctx
  const s = sheet(ctx, CHAIR.w, CHAIR.h, CHAIR_AT.z)
  drawChair(s.image, s.u, { body: c.chair, light: c.chairLight })
  s.refresh()
  ctx.group.add(mark(ctx, standing(ctx, s.image, CHAIR_AT.x, 0, CHAIR_AT.z, deco(ctx, s.map)), 'chair'))
}

/** 窗前的长书桌和桌上的东西。显示器是“项目作品”入口，手机是“联系我”入口 */
function buildDesk(ctx: Ctx) {
  const { c, grid, mood } = ctx
  const cx = (DESK.x0 + DESK.x1) / 2
  const cz = (DESK.z0 + DESK.z1) / 2
  const width = DESK.x1 - DESK.x0
  const depth = DESK.z1 - DESK.z0
  const thickness = 0.035
  const legHeight = DESK.top - thickness
  const bezel = paint(ctx, c.frame)

  const desk = new THREE.Group()
  // 桌面：朝上的那一面是浅色的木头
  const topArt = px(width * grid.wall, depth * grid.floor)
  drawDeskTop(topArt, c)
  desk.add(
    block(
      ctx,
      width,
      thickness,
      depth,
      [c.deskDark, c.deskDark, mat(ctx, '#ffffff', { map: tex(ctx, topArt) }), c.deskDark, shade(c.desk, 0.72), c.deskDark],
      cx,
      DESK.top - thickness / 2,
      cz,
    ),
  )
  // 几块板子做的桌腿，最右边那块就是桌子的头
  for (const left of [DESK.x0, 0.403, 0.625, 1.031, DESK.x1 - 0.09]) {
    desk.add(block(ctx, 0.09, legHeight, depth - 0.06, c.deskDark, left + 0.045, legHeight / 2, cz + 0.02))
  }
  // 靠墙的挡板和底下的一根横撑
  desk.add(block(ctx, width, legHeight, 0.02, shade(c.deskDark, 0.8), cx, legHeight / 2, DESK.z0 + 0.03))
  desk.add(block(ctx, width, 0.05, 0.03, c.deskDark, cx, 0.06, DESK.z0 + 0.06))
  // 桌面上靠墙的显示器架：一块矮柜，显示器站在它后面
  const riserHeight = RISER.top - DESK.top
  const riserWidth = RISER.x1 - RISER.x0
  const riserArt = px(riserWidth * grid.wall, riserHeight * grid.wallY)
  drawRiserFront(riserArt, c)
  desk.add(
    block(
      ctx,
      riserWidth,
      riserHeight,
      RISER.z1 - RISER.z0,
      [c.woodDark, c.woodDark, c.woodTop, c.woodDark, mat(ctx, '#ffffff', { map: tex(ctx, riserArt) }), c.woodDark],
      (RISER.x0 + RISER.x1) / 2,
      (RISER.top + DESK.top) / 2,
      (RISER.z0 + RISER.z1) / 2,
    ),
  )
  ctx.group.add(mark(ctx, desk, 'desk'))

  // 显示器：画面里两位在聊天
  const monitor = new THREE.Group()
  monitor.position.set(0.79, DESK.top, 0.17)
  monitor.add(block(ctx, 0.26, 0.012, 0.16, bezel, 0, 0.006, 0))
  monitor.add(block(ctx, 0.05, 0.12, 0.04, bezel, 0, 0.07, -0.03))
  monitor.add(block(ctx, 0.6, 0.42, 0.03, bezel, 0, 0.31, 0))
  const streamArt = px(0.56 * grid.wall, 0.38 * grid.wallY)
  const stream = screen(ctx, streamArt, (f) => drawStream(streamArt, f))
  const display = mesh(ctx, new THREE.PlaneGeometry(0.56, 0.38), glow(ctx, '#ffffff', mood.glow.screen, { map: stream.map }), 0, 0.31, 0.0165)
  display.castShadow = false
  display.receiveShadow = false
  monitor.add(display)
  ctx.group.add(mark(ctx, monitor, 'projects'))
  loop(ctx, stream.show, 260, 12)

  // 显示器架左端那台小仪器：荧光绿的折线图
  const scopeColors = { bezel: '#12301c', bg: '#0c1410', line: c.scope, fill: shade(c.scope, 0.72), sparkle: c.scope }
  const scopeArt = px(0.26 * grid.wall, 0.145 * grid.wallY)
  const scope = screen(ctx, scopeArt, (f) => drawScope(scopeArt, f, scopeColors))
  ctx.group.add(
    mark(
      ctx,
      block(
        ctx,
        0.26,
        0.145,
        0.14,
        [c.woodDark, c.woodDark, '#164026', c.woodDark, glow(ctx, '#ffffff', mood.glow.scope, { map: scope.map }), c.woodDark],
        0.294,
        RISER.top + 0.0725,
        0.29,
      ),
      'scope',
    ),
  )
  loop(ctx, scope.show, 130, 6)

  // 桌上的红色小音箱
  const cubeArt = px(0.17 * grid.wall, 0.1 * grid.wallY)
  drawCubeFront(cubeArt, c)
  ctx.group.add(
    mark(
      ctx,
      block(
        ctx,
        0.17,
        0.1,
        0.13,
        [shade(c.accent, 0.75), shade(c.accent, 0.6), shade(c.accent, 1.3), c.accent, mat(ctx, '#ffffff', { map: tex(ctx, cubeArt) }), c.accent],
        0.35,
        DESK.top + 0.05,
        0.465,
      ),
      'cube',
    ),
  )

  // 键盘贴在桌子的前沿。机身不跟着配色变
  const keys = sheet(ctx, KEYBOARD.w, KEYBOARD.h, 0.575)
  drawKeyboard(keys.image, keys.u, { body: '#3a3848', key: '#9a96ae', pressed: '#5e5a74' })
  keys.refresh()
  ctx.group.add(mark(ctx, standing(ctx, keys.image, 0.725, DESK.top, 0.575, deco(ctx, keys.map, 1.15)), 'keyboard'))

  // 手机斜靠着显示器架站着。有人发消息来的时候屏幕亮一下
  const phoneArt = px(8, 14)
  const phoneMap = tex(ctx, phoneArt)
  const dark = paint(ctx, '#34323f')
  const phoneFace = unlit(ctx, { map: phoneMap })
  let phoneLit = false
  const showPhone = (lit: boolean) => {
    phoneLit = lit
    drawPhone(phoneArt, lit, c.glow)
    flush(phoneArt)
    phoneMap.needsUpdate = true
    phoneFace.color.set(lit ? '#ffffff' : '#b8b8c8').multiplyScalar(lit ? 1.5 : 1)
  }
  showPhone(false)
  const phone = block(ctx, 0.074, 0.148, 0.009, [dark, dark, dark, dark, phoneFace, dark], 1.07, DESK.top + 0.0725, 0.395)
  phone.rotation.x = -0.2
  ctx.group.add(mark(ctx, phone, 'contact'))
  // 手机只有指甲盖大，外面罩一个看不见的方块帮它接住点击。悬停和特写仍然算在手机身上
  const reach = new THREE.Mesh(track(ctx, new THREE.BoxGeometry(0.16, 0.2, 0.08)), dark)
  reach.layers.set(PICK_LAYER)
  reach.position.set(1.07, DESK.top + 0.08, 0.4)
  reach.userData.interactive = { id: 'contact', object: phone }
  ctx.group.add(reach)
  let phoneUntil = -1
  ctx.pokes.set('contact', (time) => {
    phoneUntil = time + 6000
  })
  ctx.ticks.push((time) => {
    if (phoneLit !== (time < phoneUntil)) showPhone(time < phoneUntil)
  })

  // 右边那块小红屏：一排红红青青的柱子
  const meterColors = { bg: '#0c0a0e', red: '#ff4a4a', cyan: '#6ae0f0' }
  const meterArt = px(0.35 * grid.wall, 0.23 * grid.wallY)
  const meterScreen = screen(ctx, meterArt, (f) => drawMeter(meterArt, f, meterColors))
  const meter = new THREE.Group()
  meter.position.set(1.41, DESK.top, 0.2)
  meter.add(block(ctx, 0.22, 0.012, 0.15, bezel, 0, 0.006, 0))
  meter.add(block(ctx, 0.05, 0.05, 0.04, bezel, 0, 0.035, -0.02))
  meter.add(block(ctx, 0.37, 0.255, 0.025, bezel, 0, 0.1475, 0))
  const bars = mesh(ctx, new THREE.PlaneGeometry(0.35, 0.23), glow(ctx, '#ffffff', mood.glow.screen, { map: meterScreen.map }), 0, 0.1475, 0.014)
  bars.castShadow = false
  meter.add(bars)
  ctx.group.add(mark(ctx, meter, 'meter'))
  loop(ctx, meterScreen.show, 90, 24)

  // 主机塞在桌子左边的格子里
  const towerArt = px(0.21 * grid.wall, 0.4 * grid.wallY)
  drawTowerFront(towerArt, c)
  ctx.group.add(
    mark(
      ctx,
      block(ctx, 0.21, 0.4, 0.4, [c.woodDark, c.woodDark, c.woodDark, c.woodDark, mat(ctx, '#ffffff', { map: tex(ctx, towerArt) }), c.woodDark], 0.295, 0.2, 0.33),
      'tower',
    ),
  )

  // 显示器架右端一小瓶红花
  ctx.group.add(mark(ctx, bouquet(ctx, 1.1, RISER.top, 0.3, 17), 'flowers'))

  // 床和书桌之间，窗前立着一只高花瓶，插着一大枝红花
  const vase = new THREE.Group()
  vase.position.set(-0.07, 0, 0.4)
  vase.add(cyl(ctx, 0.05, 0.07, 0.5, paint(ctx, c.pot), 0, 0.25, 0))
  const spray = sheet(ctx, SPRAY.w, SPRAY.h, 0.4)
  drawSpray(spray.image, spray.u, { stem: c.plantDark, leaf: c.plant, blossoms: c.flowers }, ctx.edge, 61)
  spray.refresh()
  vase.add(standing(ctx, spray.image, 0, 0.48, 0, deco(ctx, spray.map)))
  ctx.group.add(mark(ctx, vase, 'flowers'))
}

/** 书桌右边的抽屉柜，顶上放着一瓶花 */
function buildPedestal(ctx: Ctx) {
  const { c } = ctx
  const width = PEDESTAL.x1 - PEDESTAL.x0
  const depth = PEDESTAL.z1 - PEDESTAL.z0
  const cx = (PEDESTAL.x0 + PEDESTAL.x1) / 2
  const cz = (PEDESTAL.z0 + PEDESTAL.z1) / 2
  const body = new THREE.Group()
  body.add(block(ctx, width, PEDESTAL.top - 0.03, depth, [c.woodDark, c.woodDark, c.woodDark, c.woodDark, shade(c.wood, 0.9), c.woodDark], cx, (PEDESTAL.top - 0.03) / 2, cz))
  body.add(block(ctx, width + 0.03, 0.03, depth + 0.03, [c.woodTop, c.woodTop, c.woodTop, c.woodDark, c.woodTop, c.woodDark], cx, PEDESTAL.top - 0.015, cz + 0.01))
  ctx.group.add(mark(ctx, body, 'desk'))

  // 三个抽屉。原点在柜子的正前方，点一下一起往外滑
  const drawers = new THREE.Group()
  drawers.position.set(cx, 0, PEDESTAL.z1)
  for (const y of [0.5, 0.32, 0.14]) {
    drawers.add(block(ctx, width - 0.04, 0.15, 0.02, c.wood, 0, y, 0.01))
    drawers.add(block(ctx, 0.1, 0.016, 0.016, c.metal, 0, y + 0.03, 0.025))
  }
  ctx.group.add(mark(ctx, drawers, 'drawers'))
  ctx.group.add(mark(ctx, bouquet(ctx, 1.86, PEDESTAL.top, 0.3, 5), 'flowers'))
}

/** 右墙：两层搁板，摆着小摆件、花和小盆栽，底下是一个小柜子。整面搁板是“技能与书单”入口 */
function buildShelves(ctx: Ctx) {
  const { c } = ctx
  const lit = mix(c.woodTop, '#ffd9a0', 0.45)
  const unit = new THREE.Group()
  const width = SHELF_X.x1 - SHELF_X.x0
  const cx = (SHELF_X.x0 + SHELF_X.x1) / 2
  for (const y of SHELVES) {
    unit.add(block(ctx, width, 0.045, 0.24, [c.woodTop, c.woodTop, lit, c.woodDark, c.woodTop, c.woodDark], cx, y - 0.0225, 0.15))
    // 贴墙的支架
    for (const x of [SHELF_X.x0 + 0.12, SHELF_X.x0 + 0.66, SHELF_X.x0 + 1.2]) {
      unit.add(block(ctx, 0.025, 0.13, 0.03, c.woodDark, x, y - 0.11, 0.035))
    }
  }
  const cabinetWidth = CABINET.x1 - CABINET.x0
  const cabinetX = (CABINET.x0 + CABINET.x1) / 2
  const cabinetDepth = CABINET.z1 - CABINET.z0
  const cabinetZ = (CABINET.z0 + CABINET.z1) / 2
  unit.add(
    block(
      ctx,
      cabinetWidth,
      CABINET.top - 0.03,
      cabinetDepth,
      [c.woodDark, c.woodDark, c.woodDark, c.woodDark, c.wood, c.woodDark],
      cabinetX,
      (CABINET.top - 0.03) / 2,
      cabinetZ,
    ),
  )
  unit.add(
    block(ctx, cabinetWidth + 0.03, 0.03, cabinetDepth + 0.04, [c.woodTop, c.woodTop, lit, c.woodDark, c.woodTop, c.woodDark], cabinetX, CABINET.top - 0.015, cabinetZ + 0.01),
  )
  ctx.group.add(mark(ctx, unit, 'skills'))

  const [high, low] = SHELVES
  const figures = new THREE.Group()
  figures.add(figure(ctx, 2.17, high, 0.2, TOP_HAT), figure(ctx, 2.33, high, 0.2, BERET), figure(ctx, 2.49, high, 0.2, WITCH_HAT))
  figures.add(figure(ctx, 2.14, CABINET.top, 0.3, BERET), figure(ctx, 2.3, CABINET.top, 0.3, TOP_HAT))
  ctx.group.add(mark(ctx, figures, 'figurines'))

  const pots = new THREE.Group()
  pots.add(pot(ctx, 2.68, high, 0.2, 1), pot(ctx, 2.15, low, 0.2, 3), pot(ctx, 2.29, low, 0.2, 5), pot(ctx, 2.7, low, 0.2, 9), pot(ctx, 2.47, CABINET.top, 0.3, 11))
  ctx.group.add(mark(ctx, pots, 'potted'))

  ctx.group.add(mark(ctx, bouquet(ctx, 2.48, low, 0.2, 7), 'flowers'))
}

/** 墙上的画：左墙一组，窗户右边一组，都是“照片墙”入口 */
function buildPosters(ctx: Ctx) {
  const { c, grid } = ctx
  const hang = (list: [number, number, number, number, number][]) => {
    const wall = new THREE.Group()
    const rim = paint(ctx, c.frame)
    for (const [x0, y0, x1, y1, kind] of list) {
      // 相框里的画对齐到画面像素，一格刚好是一个画面像素
      const inner = grid.snapRect(x0, y0, x1, y1)
      const picture = px(inner.pw, inner.ph)
      drawPoster(picture, kind)
      wall.add(block(ctx, inner.w + 0.014, inner.h + 0.014, 0.014, rim, inner.x + inner.w / 2, inner.y + inner.h / 2, 0.007))
      const art = mesh(ctx, new THREE.PlaneGeometry(inner.w, inner.h), deco(ctx, tex(ctx, picture)), inner.x + inner.w / 2, inner.y + inner.h / 2, 0.0145)
      art.castShadow = false
      wall.add(art)
    }
    ctx.group.add(mark(ctx, wall, 'gallery'))
  }
  hang(LEFT_POSTERS)
  hang(RIGHT_POSTERS)
}

/** 顶上吊下来的条形吊灯 */
function buildLamp(ctx: Ctx) {
  const { c, mood } = ctx
  const s = sheet(ctx, LAMP.w, LAMP.h, LAMP_AT.z)
  // 灯罩乘上一个亮度之后才是发光的颜色，所以先在这里把颜色除回去，看到的就是奶黄色
  drawLamp(s.image, s.u, {
    housing: '#0c0a0c',
    housingEdge: shade(c.frame, 1.9),
    shade: dim('#f2dc8c', 1 / mood.glow.lamp),
    shadeDark: dim('#d8b868', 1 / mood.glow.lamp),
  })
  s.refresh()
  const lamp = standing(ctx, s.image, LAMP_AT.x + LAMP.w / 2, LAMP_AT.y, LAMP_AT.z, glow(ctx, '#ffffff', mood.glow.lamp, { map: s.map, lamp: true }))
  // 灯不该挡住它自己发出来的光
  lamp.children[0].castShadow = false
  ctx.group.add(mark(ctx, lamp, 'lamp'))
}

/** 灯光：环境光让屋里的东西大致是原色、朝上的面更亮；窗外的天光、吊灯、两块屏幕各自照亮一小块 */
function buildLights(ctx: Ctx) {
  const { group, mood } = ctx
  const l = mood.lights
  group.add(new THREE.HemisphereLight(l.hemi.sky, l.hemi.ground, l.hemi.intensity))

  // 从窗外照进来的天光。墙挡着它，只有窗洞里能漏进来
  const sky = new THREE.DirectionalLight(l.window.color, l.window.intensity)
  sky.position.set(0.2, 5.2, -2.2)
  sky.target.position.set(0.2, 0.3, 1.2)
  sky.castShadow = true
  sky.shadow.mapSize.set(2048, 2048)
  sky.shadow.camera.left = -5
  sky.shadow.camera.right = 5
  sky.shadow.camera.top = 5
  sky.shadow.camera.bottom = -5
  sky.shadow.camera.near = 0.5
  sky.shadow.camera.far = 16
  sky.shadow.bias = -0.0004
  sky.shadow.normalBias = 0.03
  sky.shadow.camera.updateProjectionMatrix()
  group.add(sky, sky.target)

  // 顶上那盏条形吊灯，朝下照
  const ceiling = new THREE.SpotLight(l.ceiling.color, l.ceiling.intensity, 0, 0.95, 0.6, 2)
  ceiling.position.set(LAMP_AT.x + LAMP.w / 2, LAMP_AT.y, LAMP_AT.z)
  ceiling.target.position.set(LAMP_AT.x + LAMP.w / 2, 0, LAMP_AT.z + 0.2)
  ceiling.castShadow = true
  ceiling.shadow.mapSize.set(1024, 1024)
  ceiling.shadow.camera.near = 0.2
  ceiling.shadow.camera.far = 6
  ceiling.shadow.bias = -0.004
  ceiling.shadow.normalBias = 0.03
  group.add(ceiling, ceiling.target)

  // 显示器和那块小红屏照在桌面上的光
  const screenLight = new THREE.PointLight(l.screen.color, l.screen.intensity, 0, 2)
  screenLight.position.set(0.79, 0.95, 0.5)
  const meter = new THREE.PointLight(l.meter.color, l.meter.intensity, 0, 2)
  meter.position.set(1.41, 0.72, 0.4)
  group.add(screenLight, meter)

  return { ceiling, screen: screenLight }
}

/** 搭建整间房。布局是固定的，氛围只决定配色、窗外的景色、贴图和灯光 */
export function buildRoom(mood: Mood, grid: Grid): RoomBuild {
  const ctx: Ctx = {
    group: new THREE.Group(),
    mood,
    c: mood.colors,
    gradientMap: null,
    pixel: mood.style === 'pixel',
    grid,
    interactives: [],
    disposables: [],
    paints: new Map(),
    edge: shade(mood.colors.woodDark, 0.75),
    glows: [],
    spriteMats: [],
    still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    ticks: [],
    pokes: new Map(),
  }
  if (mood.style !== 'lit') ctx.gradientMap = makeGradientMap(ctx, mood.tones)
  buildShell(ctx)
  buildDresser(ctx)
  buildBed(ctx)
  buildCushion(ctx)
  buildDesk(ctx)
  buildChair(ctx)
  buildPedestal(ctx)
  buildRug(ctx)
  buildShelves(ctx)
  buildPosters(ctx)
  buildLamp(ctx)
  const lights = buildLights(ctx)

  let lampOn = mood.lampOn
  const apply = () => {
    lights.ceiling.visible = lampOn
    for (const item of ctx.glows) item.material.color.copy(item.base).multiplyScalar(item.lamp && !lampOn ? 0.16 : item.amount)
    // 顶灯关了，屋里那些自己亮着的像素画也跟着暗一点
    for (const material of ctx.spriteMats) material.color.set(mood.sprite).multiplyScalar(lampOn ? 1 : mood.dim)
  }
  apply()

  return {
    group: ctx.group,
    interactives: ctx.interactives,
    get lampOn() {
      return lampOn
    },
    setLamp: (on: boolean) => {
      lampOn = on
      apply()
    },
    poke: (id, time) => ctx.pokes.get(id)?.(time),
    tick: (time) => {
      lights.screen.intensity = mood.lights.screen.intensity * (1 + 0.06 * Math.sin(time * 0.021))
      for (const tick of ctx.ticks) tick(time)
    },
    dispose: () => {
      for (const d of ctx.disposables) d.dispose()
    },
  }
}
