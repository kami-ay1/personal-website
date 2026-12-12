import * as THREE from 'three'

/**
 * 画像素画用的小工具。一张 Px 就是一块整数格点的像素缓冲：
 * 所有图元都直接写进缓冲，不经过画布的抗锯齿，每个格子要么是一个纯色，要么全透明。
 */

export interface Px {
  w: number
  h: number
  /** 每个元素是一个像素，按 ABGR 存（小端），最高位是透明度 */
  data: Uint32Array
  canvas: HTMLCanvasElement
  image: ImageData
  g: CanvasRenderingContext2D
}

export function px(w: number, h: number): Px {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  const image = g.createImageData(canvas.width, canvas.height)
  return { w: canvas.width, h: canvas.height, data: new Uint32Array(image.data.buffer), canvas, image, g }
}

/** 把缓冲里的像素写进画布。生成贴图前要调用一次 */
export function flush(p: Px) {
  p.g.putImageData(p.image, 0, 0)
}

const packed = new Map<string, number>()

function pack(color: string): number {
  let value = packed.get(color)
  if (value === undefined) {
    const n = Number.parseInt(color.slice(1), 16)
    value = 0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)
    packed.set(color, value)
  }
  return value
}

function channels(color: string): [number, number, number] {
  const n = Number.parseInt(color.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const toHex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')

/** 颜色乘一个系数（在显示色相的空间里直接乘，调画面够用） */
export function shade(color: string, k: number): string {
  const [r, g, b] = channels(color)
  return `#${toHex(r * k)}${toHex(g * k)}${toHex(b * k)}`
}

export function mix(a: string, b: string, t: number): string {
  const x = channels(a)
  const y = channels(b)
  return `#${toHex(x[0] + (y[0] - x[0]) * t)}${toHex(x[1] + (y[1] - x[1]) * t)}${toHex(x[2] + (y[2] - x[2]) * t)}`
}

export function luminance(color: string): number {
  const [r, g, b] = channels(color)
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

/**
 * 在线性光的空间里把颜色调暗或调亮。
 * 画面最后会乘一个系数（比如让窗外的灯发亮），画之前先在这里除回去，看起来才是原本的颜色。
 */
export function dim(color: string, k: number): string {
  const s2l = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const l2s = (v: number) => {
    const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
    return c * 255
  }
  const [r, g, b] = channels(color)
  return `#${toHex(l2s(s2l(r) * k))}${toHex(l2s(s2l(g) * k))}${toHex(l2s(s2l(b) * k))}`
}

/** 固定种子的随机数：每次画出来的细节都一样 */
export function seeded(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

// ---------- 图元 ----------

export function clear(p: Px) {
  p.data.fill(0)
}

export function rect(p: Px, x: number, y: number, w: number, h: number, color: string) {
  x = Math.round(x)
  y = Math.round(y)
  const x1 = Math.min(p.w, x + Math.round(w))
  const y1 = Math.min(p.h, y + Math.round(h))
  const value = pack(color)
  for (let j = Math.max(0, y); j < y1; j++) {
    p.data.fill(value, j * p.w + Math.max(0, x), j * p.w + x1)
  }
}

export function dot(p: Px, x: number, y: number, color: string) {
  x = Math.round(x)
  y = Math.round(y)
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return
  p.data[y * p.w + x] = pack(color)
}

/** 从 x0 画到 x1（含两端） */
export function hline(p: Px, x0: number, x1: number, y: number, color: string) {
  rect(p, Math.min(x0, x1), y, Math.abs(x1 - x0) + 1, 1, color)
}

export function vline(p: Px, x: number, y0: number, y1: number, color: string) {
  rect(p, x, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1, color)
}

/** 一格宽的方框 */
export function frame(p: Px, x: number, y: number, w: number, h: number, color: string) {
  hline(p, x, x + w - 1, y, color)
  hline(p, x, x + w - 1, y + h - 1, color)
  vline(p, x, y, y + h - 1, color)
  vline(p, x + w - 1, y, y + h - 1, color)
}

export function ellipse(p: Px, cx: number, cy: number, rx: number, ry: number, color: string) {
  for (let j = -ry; j <= ry; j++) {
    const k = 1 - (j * j) / ((ry + 0.5) * (ry + 0.5))
    if (k <= 0) continue
    const half = Math.floor((rx + 0.5) * Math.sqrt(k))
    hline(p, cx - half, cx + half, cy + j, color)
  }
}

export function roundRect(p: Px, x: number, y: number, w: number, h: number, r: number, color: string) {
  for (let j = 0; j < h; j++) {
    const d = Math.min(j, h - 1 - j)
    let inset = 0
    if (d < r) inset = Math.round(r - Math.sqrt(r * r - (r - d - 0.5) ** 2))
    hline(p, x + inset, x + w - 1 - inset, y + j, color)
  }
}

/** 粗线：离线段不超过 t/2 的格子都填上。画手脚、枝干用 */
export function limb(p: Px, x0: number, y0: number, x1: number, y1: number, t: number, color: string) {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - t))
  const maxX = Math.min(p.w - 1, Math.ceil(Math.max(x0, x1) + t))
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - t))
  const maxY = Math.min(p.h - 1, Math.ceil(Math.max(y0, y1) + t))
  const dx = x1 - x0
  const dy = y1 - y0
  const length = dx * dx + dy * dy
  const reach = (t + 0.5) * (t + 0.5) / 4
  const value = pack(color)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const u = length > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / length)) : 0
      const ex = x - (x0 + dx * u)
      const ey = y - (y0 + dy * u)
      if (ex * ex + ey * ey <= reach) p.data[y * p.w + x] = value
    }
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/** 有序抖动：按 amount（0 到 1）的比例撒上棋盘小格子 */
export function dither(p: Px, x: number, y: number, w: number, h: number, color: string, amount: number) {
  if (amount <= 0) return
  if (amount >= 1) {
    rect(p, x, y, w, h, color)
    return
  }
  const value = pack(color)
  const limit = amount * 16
  const x0 = Math.round(x)
  const y0 = Math.round(y)
  for (let j = 0; j < h; j++) {
    const yy = y0 + j
    if (yy < 0 || yy >= p.h) continue
    for (let i = 0; i < w; i++) {
      const xx = x0 + i
      if (xx < 0 || xx >= p.w) continue
      if (BAYER[(yy & 3) * 4 + (xx & 3)] < limit) p.data[yy * p.w + xx] = value
    }
  }
}

/** 竖向渐变：相邻两档颜色之间用抖动过渡，是一级一级的色带 */
export function ramp(p: Px, x: number, y: number, w: number, h: number, stops: string[]) {
  const last = stops.length - 1
  for (let j = 0; j < h; j++) {
    const t = (h <= 1 ? 0.5 : j / (h - 1)) * last
    const i = Math.min(last - 1, Math.floor(t))
    hline(p, x, x + w - 1, y + j, stops[i])
    dither(p, x, y + j, w, 1, stops[i + 1], t - i)
  }
}

/** 撒颗粒：每个格子有 density 的概率染上随机一种颜色 */
export function speckle(p: Px, x: number, y: number, w: number, h: number, colors: string[], rnd: () => number, density: number) {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (rnd() < density) dot(p, x + i, y + j, colors[Math.floor(rnd() * colors.length)])
    }
  }
}

/** 读一个格子的颜色（0xRRGGBB），透明返回 -1 */
export function get(p: Px, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return -1
  const v = p.data[y * p.w + x]
  if ((v >>> 24) === 0) return -1
  return ((v & 0xff) << 16) | (v & 0xff00) | ((v >> 16) & 0xff)
}

export function opaque(p: Px, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < p.w && y < p.h && p.data[y * p.w + x] >>> 24 !== 0
}

/** 给已经画好的图形描一圈边：紧挨着不透明格子的透明格子染上 color */
export function outline(p: Px, color: string) {
  const source = p.data.slice()
  const value = pack(color)
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < p.w && y < p.h && source[y * p.w + x] >>> 24 !== 0
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      if (source[y * p.w + x] >>> 24 !== 0) continue
      if (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1)) p.data[y * p.w + x] = value
    }
  }
}

/** 把一块区域里的颜色整体乘一个系数。画被挡在后面的那条手脚时压暗用 */
export function tint(p: Px, x: number, y: number, w: number, h: number, k: number) {
  for (let j = Math.max(0, y); j < Math.min(p.h, y + h); j++) {
    for (let i = Math.max(0, x); i < Math.min(p.w, x + w); i++) {
      const v = p.data[j * p.w + i]
      if (v >>> 24 === 0) continue
      p.data[j * p.w + i] = 0xff000000 | (Math.min(255, ((v >> 16) & 255) * k) << 16) | (Math.min(255, ((v >> 8) & 255) * k) << 8) | Math.min(255, (v & 255) * k)
    }
  }
}

/** 擦掉一块，变回透明 */
export function erase(p: Px, x: number, y: number, w: number, h: number) {
  x = Math.round(x)
  y = Math.round(y)
  for (let j = Math.max(0, y); j < Math.min(p.h, y + Math.round(h)); j++) {
    for (let i = Math.max(0, x); i < Math.min(p.w, x + Math.round(w)); i++) p.data[j * p.w + i] = 0
  }
}

/** 此刻是这个颜色的所有格子。用来给刚画好的图形加明暗，又不染到外面去 */
export function maskOf(p: Px, color: string): Uint8Array {
  const value = pack(color)
  const mask = new Uint8Array(p.w * p.h)
  for (let i = 0; i < mask.length; i++) mask[i] = p.data[i] === value ? 1 : 0
  return mask
}

/** 只撒在掩码标出的格子上 */
export function ditherIn(p: Px, x: number, y: number, w: number, h: number, color: string, amount: number, mask: Uint8Array) {
  const value = pack(color)
  const limit = amount * 16
  for (let j = 0; j < h; j++) {
    const yy = Math.round(y) + j
    if (yy < 0 || yy >= p.h) continue
    for (let i = 0; i < w; i++) {
      const xx = Math.round(x) + i
      if (xx < 0 || xx >= p.w || !mask[yy * p.w + xx]) continue
      if (BAYER[(yy & 3) * 4 + (xx & 3)] < limit) p.data[yy * p.w + xx] = value
    }
  }
}

// ---------- 字 ----------

/** 3×5 的点阵字，每行三位，从上往下 */
const FONT: Record<string, string> = {
  A: '010101111101101',
  B: '110101110101110',
  C: '011100100100011',
  D: '110101101101110',
  E: '111100110100111',
  F: '111100110100100',
  G: '011100101101011',
  H: '101101111101101',
  I: '111010010010111',
  J: '011001001101010',
  K: '101101110101101',
  L: '100100100100111',
  M: '101111111101101',
  N: '110101101101101',
  O: '010101101101010',
  P: '110101110100100',
  Q: '010101101110011',
  R: '110101110101101',
  S: '011100010001110',
  T: '111010010010010',
  U: '101101101101011',
  V: '101101101101010',
  W: '101101101111101',
  X: '101101010101101',
  Y: '101101010010010',
  Z: '111001010100111',
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '111001111100111',
  '3': '111001011001111',
  '4': '101101111001001',
  '5': '111100111001111',
  '6': '111100111101111',
  '7': '111001001010010',
  '8': '111101111101111',
  '9': '111101111001111',
  ':': '000010000010000',
  '-': '000000111000000',
  '.': '000000000000010',
  '!': '010010010000010',
  '/': '001001010100100',
  '?': '110001010000010',
  ' ': '000000000000000',
}

/** 一个字宽几格 */
export const GLYPH_W = 4

export function text(p: Px, x: number, y: number, str: string, color: string, scale = 1) {
  let cursor = x
  for (const ch of str.toUpperCase()) {
    const bits = FONT[ch] ?? FONT['?']
    for (let i = 0; i < 15; i++) {
      if (bits[i] === '1') rect(p, cursor + (i % 3) * scale, y + Math.floor(i / 3) * scale, scale, scale, color)
    }
    cursor += GLYPH_W * scale
  }
}

/** 按字符画填好的图。rows 的每个字符在 map 里查颜色，查不到就留空 */
export function grid(p: Px, x: number, y: number, rows: string[], map: Record<string, string>, scale = 1) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const color = map[row[i]]
      if (color) rect(p, x + i * scale, y + j * scale, scale, scale, color)
    }
  })
}

// ---------- 变成贴图和网格 ----------

export function texture(p: Px, pixel: boolean, repeat = false): THREE.CanvasTexture {
  flush(p)
  const map = new THREE.CanvasTexture(p.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  if (pixel) {
    // 像素风：不插值，放大后每个格点都是一个方块
    map.magFilter = THREE.NearestFilter
    map.minFilter = THREE.NearestFilter
    map.generateMipmaps = false
  } else {
    map.anisotropy = 8
  }
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping
  return map
}

/**
 * 把一张带透明部分的像素画变成网格：每一横段不透明的格子合成一个长方形。
 * 这样小人、绿植的轮廓就是真实的几何边缘——拾取、描边、悬停、投影都自动按形状算，不用管透明。
 * 原点在画面的左下角，每个格子边长 texel。
 */
export function pixelMesh(p: Px, texel: number): THREE.BufferGeometry {
  const solid = (x: number, y: number) => opaque(p, x, y)
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  let vertex = 0
  const yUp = (y: number) => (p.h - 1 - y) * texel
  const vAt = (y: number) => 1 - y / p.h
  // 先列出每一行的横段，再把上下相邻、左右一致的横段竖着合并
  interface Run {
    x0: number
    x1: number
    y: number
    y1: number
  }
  const runs: Run[] = []
  let above = new Map<number, Run>()
  for (let y = 0; y < p.h; y++) {
    const current = new Map<number, Run>()
    for (let x = 0; x < p.w; ) {
      if (!solid(x, y)) {
        x++
        continue
      }
      const start = x
      while (x < p.w && solid(x, y)) x++
      const same = above.get(start)
      if (same && same.x1 === x) {
        same.y1 = y
        current.set(start, same)
      } else {
        const run = { x0: start, x1: x, y, y1: y }
        runs.push(run)
        current.set(start, run)
      }
    }
    above = current
  }
  for (const run of runs) {
    const left = run.x0 * texel
    const right = run.x1 * texel
    const bottom = yUp(run.y1)
    const top = yUp(run.y) + texel
    const u0 = run.x0 / p.w
    const u1 = run.x1 / p.w
    const v0 = vAt(run.y1 + 1)
    const v1 = vAt(run.y)
    positions.push(left, bottom, 0, right, bottom, 0, left, top, 0, right, top, 0)
    uvs.push(u0, v0, u1, v0, u0, v1, u1, v1)
    indices.push(vertex, vertex + 1, vertex + 2, vertex + 2, vertex + 1, vertex + 3)
    vertex += 4
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  // 画面正对着观众，法线都朝前
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 3).fill(0).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3))
  geometry.setIndex(indices)
  return geometry
}
