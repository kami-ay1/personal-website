import { dither, ellipse, erase, frame, hline, mix, rect, roundRect, seeded, shade, text, vline, type Px } from './px'
import type { View } from './palette'

/** 窗外那张画片画了多大范围（米） */
export interface ViewBox {
  x0: number
  x1: number
  y0: number
  y1: number
}

/**
 * 楼和招牌的位置都是照着参考图量的，所以下面直接写参考图上的像素（原点在左上角），
 * 由 layer 换算成画片上的米：参考图每米 325 格，(781, 795) 那一点是后墙墙脚的正中。
 * 画片挂在墙后面 0.7 米，同样的角度落到画片上要往外放一点，墙脚那一行对应画片上 0.1 米的高度。
 */
const REF = { ppm: 325, x: 781, y: 795, scale: 1.0365, lift: 0.108 }

/** 有序抖动的阈值表：0 到 1 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16)

/** 一层画片上的画笔，坐标都用参考图的像素 */
function layer(p: Px, box: ViewBox, u: number) {
  /** 参考图的一格在这张画片上占几格 */
  const k = (u * REF.scale) / REF.ppm
  const gx = (px: number) => Math.round((px - REF.x) * k - box.x0 * u)
  const gy = (py: number) => Math.round(p.h - (((REF.y - py) / REF.ppm) * REF.scale - REF.lift - box.y0) * u)
  const n = (count: number) => Math.max(1, Math.round(count * k))
  /** 参考图上，画片最左、最右、最下是第几格 */
  const span = REF.ppm / REF.scale
  return {
    k,
    left: REF.x + box.x0 * span,
    right: REF.x + box.x1 * span,
    bottom: REF.y - (box.y0 + REF.lift) * span,
    /** 换算成画片上的格子 */
    cell: (x: number, y: number) => ({ x: gx(x), y: gy(y) }),
    /** [左, 顶, 宽, 高] */
    rect: (x: number, y: number, w: number, h: number, c: string) => rect(p, gx(x), gy(y), n(w), n(h), c),
    hline: (x0: number, x1: number, y: number, c: string) => hline(p, gx(x0), gx(x1), gy(y), c),
    vline: (x: number, y0: number, y1: number, c: string) => vline(p, gx(x), gy(y0), gy(y1), c),
    dot: (x: number, y: number, c: string) => rect(p, gx(x), gy(y), n(1), n(1), c),
    frame: (x: number, y: number, w: number, h: number, c: string) => frame(p, gx(x), gy(y), n(w), n(h), c),
    round: (x: number, y: number, w: number, h: number, r: number, c: string) => roundRect(p, gx(x), gy(y), n(w), n(h), Math.max(0, Math.round(r * k)), c),
    /** 擦掉一块，变回透明 */
    clear: (x: number, y: number, w: number, h: number) => erase(p, gx(x), gy(y), n(w), n(h)),
    text: (x: number, y: number, str: string, c: string, scale: number) => text(p, gx(x), gy(y), str, c, Math.max(1, Math.round(scale * k))),
  }
}

/** [左, 顶, 宽]。主要几栋高楼，底都埋在低层的楼里 */
const TOWERS: [number, number, number][] = [
  [548, 139, 64],
  [640, 115, 42],
  [518, 198, 26],
  [692, 186, 22],
  [770, 190, 30],
  [804, 244, 56],
  [862, 232, 58],
  [922, 262, 40],
  [964, 232, 78],
  [1044, 198, 32],
  [1112, 178, 84],
  [1198, 298, 62],
]

/** [左, 顶, 宽, 高, 第几种霓虹色]：楼顶上亮着的小灯牌 */
const ROOF_SIGNS: [number, number, number, number, number][] = [
  [646, 118, 30, 15, 0],
  [556, 132, 20, 7, 3],
  [1120, 171, 24, 7, 2],
]

/** [中心 x, 中心 y, 横向半径, 竖向半径, 浓度]：楼群上面没散掉的霞光 */
const HAZE: [number, number, number, number, number][] = [
  [1270, 240, 130, 120, 0.5],
  [962, 372, 80, 56, 0.5],
  [1066, 250, 64, 52, 0.5],
  [876, 432, 78, 44, 0.4],
  [690, 295, 54, 44, 0.4],
  [515, 330, 54, 34, 0.35],
  [661, 126, 46, 34, 0.4],
]

/**
 * 窗外的城市，画在上下叠在一起的两张画片上：
 * - base：天、楼、招牌的底板，就是平常的亮度
 * - lights：亮着的窗、霓虹招牌、星星和月亮，其余地方透明。这一层会更亮，像素风里晕开成光
 *
 * u 是每米多少格。
 */
export function drawCity(base: Px, lights: Px, view: View, box: ViewBox, u: number) {
  const B = layer(base, box, u)
  const L = layer(lights, box, u)
  const rnd = seeded(17)
  const lit = () => view.windows[Math.floor(rnd() * view.windows.length)]
  const [pink, orange, cyan, yellow, white] = view.signs

  // ---------- 天 ----------
  // 从上到下一档一档的颜色，相邻两档之间用抖动过渡
  const edge = 0.045
  for (let row = 0; row < base.h; row++) {
    const y = box.y1 - (row + 0.5) / u
    let i = 0
    while (i < view.sky.length - 1 && y < view.sky[i][0]) i++
    rect(base, 0, row, base.w, 1, view.sky[i][1])
    const toLower = i < view.sky.length - 1 ? view.sky[i][0] - y : Infinity
    if (toLower < edge) dither(base, 0, row, base.w, 1, view.sky[i + 1][1], 0.5 * (1 - toLower / edge))
    else if (i > 0 && y - view.sky[i - 1][0] < edge) dither(base, 0, row, base.w, 1, view.sky[i - 1][1], 0.5 * (1 - (y - view.sky[i - 1][0]) / edge))
  }

  // 云：又长又薄的几条，底下压暗一行
  if (view.cloud && view.cloudDark) {
    for (let i = 0; i < 9; i++) {
      const cx = B.left + ((i + 0.2 + rnd() * 0.6) / 9) * (B.right - B.left)
      const cy = 92 + rnd() * 56
      const len = 70 + rnd() * 150
      const thick = 4 + rnd() * 4
      for (let j = 0; j < 3; j++) {
        const c = B.cell(cx + (rnd() - 0.5) * len * 0.5, cy + (rnd() - 0.5) * thick * 2)
        ellipse(base, c.x, c.y, Math.round(len * (0.3 + rnd() * 0.3) * B.k), Math.max(1, Math.round(thick * B.k)), view.cloud)
      }
      B.hline(Math.round(cx - len * 0.4), Math.round(cx + len * 0.4), Math.round(cy + thick), view.cloudDark)
    }
  }

  // 星星：大多数一格，少数亮一点的带一个十字
  for (let i = 0; i < view.stars; i++) {
    const x = Math.floor(rnd() * base.w)
    const y = Math.floor(rnd() * base.h * 0.55)
    rect(lights, x, y, 1, 1, '#ffffff')
    if (i % 5 === 0) {
      rect(lights, x - 1, y, 1, 1, '#e8ecff')
      rect(lights, x + 1, y, 1, 1, '#e8ecff')
      rect(lights, x, y - 1, 1, 1, '#e8ecff')
      rect(lights, x, y + 1, 1, 1, '#e8ecff')
    }
  }
  if (view.orb) {
    const [color, rx, ry] = view.orb
    const r = Math.max(3, Math.round(0.13 * u))
    const ox = Math.round(rx * base.w)
    const oy = Math.round(base.h - (2.25 - ry * 0.8 - box.y0) * u)
    if (view.moon) {
      // 月亮：先画圆，再斜着擦掉一块，剩一弯月牙
      ellipse(lights, ox, oy, r, r, '#fff4d0')
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) {
          if ((x - r * 0.5) ** 2 + (y + r * 0.3) ** 2 <= r * r) erase(lights, ox + x, oy + y, 1, 1)
        }
      }
    } else {
      ellipse(lights, ox, oy, r, r, color)
    }
  }

  // 楼群上面没散掉的霞光：一圈一圈的抖动，越靠近中心越密
  if (view.haze) {
    for (const [cx, cy, rx, ry, amount] of HAZE) {
      const c = B.cell(cx, cy)
      const ex = Math.max(2, Math.round(rx * B.k))
      const ey = Math.max(2, Math.round(ry * B.k))
      for (let j = -ey; j <= ey; j++) {
        for (let i = -ex; i <= ex; i++) {
          const d = Math.sqrt((i * i) / (ex * ex) + (j * j) / (ey * ey))
          if (d < 1 && BAYER[((c.y + j) & 3) * 4 + ((c.x + i) & 3)] < amount * (1 - d)) rect(base, c.x + i, c.y + j, 1, 1, view.haze)
        }
      }
    }
  }

  // ---------- 楼 ----------
  /** 远处和中间的楼：一块一块的剪影，楼顶有高有低，身上撒着亮着的窗 */
  const blocks = (topMin: number, topMax: number, width: [number, number], tone: string, chance: number) => {
    let x = B.left - 20
    while (x < B.right + 20) {
      const bw = width[0] + Math.floor(rnd() * (width[1] - width[0]))
      const top = topMin + Math.floor(rnd() * (topMax - topMin))
      B.rect(x, top, bw, 470 - top, tone)
      B.vline(x + bw - 1, top, 470, shade(tone, 0.86))
      for (let wy = top + 4; wy < 440; wy += 6) {
        for (let wx = x + 3; wx < x + bw - 3; wx += 5) {
          if (rnd() < chance) L.dot(wx, wy, lit())
        }
      }
      x += bw + Math.floor(rnd() * 8) - 2
    }
  }
  // 远处的楼被霞光泡得发浅，近一些的才是深色。亮着的窗只是零星几点，大面积是暗的
  blocks(250, 400, [26, 70], mix(view.block, view.haze ?? view.sky[0][1], 0.25), view.lit * 0.14)
  blocks(205, 330, [18, 46], view.blockDark, view.lit * 0.26)

  for (const [x, top, w] of TOWERS) {
    const bottom = 440
    B.rect(x, top, w, bottom - top, view.tower)
    // 背光的那一侧压暗，楼板是一条一条浅色的横线
    const dark = Math.round(w * 0.72)
    B.rect(x + dark, top, w - dark, bottom - top, view.towerDark)
    for (let y = top + 3; y < bottom; y += 3) B.hline(x, x + w - 1, y, view.towerLine)
    B.hline(x, x + w - 1, top, shade(view.tower, 1.25))
    // 楼顶的天线，顶上一颗红色的小灯
    if (rnd() < 0.5) {
      const ax = x + Math.round(w * (0.2 + rnd() * 0.6))
      const tip = top - 14 - Math.floor(rnd() * 8)
      B.vline(ax, tip, top - 1, view.towerDark)
      L.dot(ax, tip - 1, rnd() < 0.6 ? '#ff4a5a' : lit())
    }
    for (let wy = top + 5; wy < bottom; wy += 4) {
      for (let wx = x + 3; wx < x + w - 4; wx += 4) {
        if (rnd() < view.lit) L.rect(wx, wy, 2, 1, rnd() < 0.8 ? view.windows[0] : lit())
      }
    }
  }
  for (const [x, y, w, h, kind] of ROOF_SIGNS) {
    B.rect(x, y, w, h, '#1a1030')
    L.frame(x, y, w, h, view.signs[kind])
  }

  // 低层的楼：一层是一排横着的窗。多半连成一条亮着的长线，偶尔整层是黑的
  let x = B.left - 20
  while (x < B.right + 20) {
    const bw = 50 + Math.floor(rnd() * 80)
    const top = 396 + Math.floor(rnd() * 40)
    const tone = rnd() < 0.5 ? view.low : view.blockDark
    B.rect(x, top, bw, B.bottom - top, tone)
    B.hline(x, x + bw - 1, top, shade(tone, 1.2))
    // 一栋楼里的灯是同一种颜色
    const main = lit()
    for (let wy = top + 7; wy < Math.min(B.bottom, 720); wy += 8) {
      if (rnd() < 0.55) {
        const from = x + 3 + Math.floor(rnd() * 10)
        L.rect(from, wy, Math.max(10, bw - 8 - (from - x) - Math.floor(rnd() * 16)), 2, rnd() < 0.75 ? main : lit())
      } else {
        for (let wx = x + 3; wx < x + bw - 6; wx += 6) B.rect(wx, wy, 4, 2, view.windowDark)
      }
    }
    x += bw + 2
  }

  // ---------- 招牌 ----------
  // 左边一串横着的霓虹管
  ;[cyan, pink, cyan].forEach((color, i) => L.rect(482, 320 + i * 9, 66, 2, color))
  // 窗正中那块圆角的大灯牌，里面两只亮着的“眼睛”
  B.round(922, 345, 80, 54, 10, '#1a1030')
  L.round(925, 348, 74, 48, 8, pink)
  L.clear(928, 351, 68, 42)
  B.round(932, 360, 60, 24, 8, '#2a1038')
  for (const ex of [946, 976]) {
    L.round(ex, 364, 16, 16, 5, white)
    L.clear(ex + 5, 369, 6, 6)
  }
  // 白底粉字的广告牌
  B.rect(666, 280, 48, 30, '#2a1038')
  L.rect(668, 282, 46, 26, white)
  B.rect(674, 291, 34, 4, pink)
  B.rect(674, 299, 24, 4, pink)
  // 靠右那块桃色的广告牌
  B.rect(1053, 234, 28, 30, '#2a1038')
  L.rect(1055, 236, 26, 26, orange)
  B.rect(1059, 243, 18, 3, '#8a2a4a')
  B.rect(1059, 250, 12, 3, '#8a2a4a')
  // 黄色的小灯箱、青色的“8”、桃色的“MO”
  L.rect(893, 253, 20, 9, yellow)
  B.rect(897, 256, 12, 3, '#6a3a10')
  L.text(1038, 288, '8', cyan, 4)
  L.text(1002, 318, 'MO', orange, 3)
  // 靠左的几根横线和一块小方灯
  ;[cyan, pink, cyan].forEach((color, i) => L.rect(770, 374 + i * 7, 60, 2, color))
  L.rect(872, 372, 13, 12, cyan)
  // 下面一块写着字的粉板
  B.rect(842, 419, 70, 28, '#3a1030')
  L.rect(845, 422, 64, 22, shade(pink, 0.72))
  L.text(852, 424, 'MH:', white, 4)
}
