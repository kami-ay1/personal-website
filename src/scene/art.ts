import {
  clear,
  dither,
  dot,
  ellipse,
  frame,
  hline,
  limb,
  mix,
  outline,
  ramp,
  rect,
  roundRect,
  seeded,
  shade,
  text,
  vline,
  type Px,
} from './px'

/**
 * 房间里的像素画：墙上的海报和相框、屏幕上的画面、LED 数字，还有椅子、坐垫、花和摆件。
 * 小图的尺寸都按「每米多少格」（u）来算，所以默认视角下刚好一格对一个画面像素。
 */

// ---------- 画笔 ----------

/** 按米作画的画笔：坐标都用米，原点在图的左下角；u 是每米多少格 */
function pen(p: Px, u: number) {
  const X = (m: number) => Math.round(m * u)
  const Y = (m: number) => Math.round(p.h - m * u)
  const L = (m: number) => Math.max(1, Math.round(m * u))
  return {
    X,
    Y,
    L,
    /** y 是底边 */
    box: (x: number, y: number, w: number, h: number, c: string) => rect(p, X(x), Y(y + h), L(w), L(h), c),
    disc: (x: number, y: number, rx: number, ry: number, c: string) => ellipse(p, X(x), Y(y), L(rx), L(ry), c),
    /** y 是底边 */
    slab: (x: number, y: number, w: number, h: number, r: number, c: string) => roundRect(p, X(x), Y(y + h), L(w), L(h), L(r), c),
    bone: (ax: number, ay: number, bx: number, by: number, t: number, c: string) => limb(p, X(ax), Y(ay), X(bx), Y(by), L(t), c),
    row: (xa: number, xb: number, y: number, c: string) => hline(p, X(xa), X(xb), Y(y), c),
    col: (x: number, ya: number, yb: number, c: string) => vline(p, X(x), Y(yb), Y(ya), c),
  }
}

/** 一圈只有一格宽的圆环 */
function ellipseRing(p: Px, cx: number, cy: number, r: number, color: string) {
  for (let j = -r; j <= r; j++) {
    const k = 1 - (j * j) / ((r + 0.5) * (r + 0.5))
    if (k <= 0) continue
    const half = Math.floor((r + 0.5) * Math.sqrt(k))
    dot(p, cx - half, cy + j, color)
    dot(p, cx + half, cy + j, color)
    if (Math.abs(j) === r) hline(p, cx - half, cx + half, cy + j, color)
  }
}

/** 五角星。rim 是外面那一圈更亮的边，不要就传 null */
function star(p: Px, cx: number, cy: number, r: number, color: string, rim: string | null) {
  const fill = (radius: number, c: string) => {
    for (let j = -radius; j <= radius; j++) {
      for (let i = -radius; i <= radius; i++) {
        if (i * i + j * j > radius * radius) continue
        // 离五个角尖越近，够得着的距离越远
        const angle = Math.atan2(j, i) + Math.PI / 2
        const k = (((angle * 5) / (Math.PI * 2)) % 1 + 1) % 1
        const reach = radius * (0.42 + 0.58 * (1 - Math.abs(2 * k - 1)))
        if (i * i + j * j <= reach * reach) dot(p, cx + i, cy + j, c)
      }
    }
  }
  if (rim) fill(Math.max(2, Math.round(r * 1.3)), rim)
  fill(r, color)
}

/** 心形，w 是最宽处的宽度，画在 bottom 那一行往上。inverted 为真时尖朝上（黑桃的身子） */
function heart(p: Px, cx: number, bottom: number, w: number, color: string, inverted = false) {
  const h = Math.max(3, Math.round(w * 0.9))
  for (let row = 0; row < h; row++) {
    const j = inverted ? h - 1 - row : row
    const k = j / (h - 1)
    // 上面是两个圆包，过了四成高度往后收成一个尖
    const span = j < h * 0.4 ? Math.sqrt(1 - ((h * 0.4 - j) / (h * 0.4 + 0.5)) ** 2) : (1 - k) / 0.6
    const half = Math.round((w / 2) * span)
    // 两个圆包中间的凹口
    const notch = j < h * 0.3 ? Math.round((w / 4) * (1 - j / (h * 0.3))) : 0
    const y = bottom - h + row
    hline(p, cx - half, cx - notch - 1, y, color)
    hline(p, cx + notch + 1, cx + half, y, color)
  }
}

/** 黑桃、梅花、方块、红桃四种花色，大小由 w 定 */
function suit(p: Px, cx: number, cy: number, w: number, kind: 'spade' | 'club' | 'diamond' | 'heart', color: string) {
  const r = Math.max(2, Math.round(w * 0.28))
  if (kind === 'heart') heart(p, cx, cy + r * 2, w, color)
  else if (kind === 'spade') {
    heart(p, cx, cy + r, w, color, true)
    // 底下一根越来越宽的柄
    for (let j = 0; j <= r; j++) hline(p, cx - Math.round(j * 0.45), cx + Math.round(j * 0.45), cy + r - 1 + j, color)
  } else if (kind === 'diamond') {
    for (let j = -r * 2; j <= r * 2; j++) {
      const half = Math.round(r * (1 - Math.abs(j) / (r * 2 + 1)))
      hline(p, cx - half, cx + half, cy + j, color)
    }
  } else {
    ellipse(p, cx - r * 0.8, cy, r, r, color)
    ellipse(p, cx + r * 0.8, cy, r, r, color)
    ellipse(p, cx, cy - r, r, r, color)
    rect(p, cx - 1, cy, 3, r * 2, color)
  }
}

// ---------- Q 版大头 ----------

export interface Face {
  hair: string
  hairDark: string
  skin: string
  blush: string
  mouth: string
  eye: string
  cloth: string
  clothDark: string
}

export interface FaceOptions {
  /** 肩膀和衣服，默认画 */
  shoulders?: boolean
  hat?: { kind: 'witch' | 'beret' | 'top'; color: string; band?: string; feather?: string }
  /** 星星眼镜 */
  glasses?: string
  /** 别在头发上的四叶草 */
  clover?: string
  blink?: boolean
}

/**
 * 一个 Q 版大头。(x, y) 大致是头顶的位置（脸的中心在它下面一点），s 是头有多宽（格）。
 * 海报、显示器画面、搁架上的摆件都用它。
 */
export function chibi(p: Px, x: number, y: number, s: number, f: Face, o: FaceOptions = {}) {
  const r = (v: number) => Math.round(v)
  const t = Math.max(1, r(s / 36))
  const rx = Math.max(3, r(s * 0.5))
  const ry = Math.max(3, r(s * 0.54))
  const cy = y + r(s * 0.14)

  if (o.shoulders !== false) {
    // 衣服：上窄下宽的一块，两侧背光的地方压暗
    roundRect(p, x - r(s * 0.8), cy + r(s * 0.38), r(s * 1.6), r(s * 1.3), r(s * 0.36), f.cloth)
    rect(p, x - r(s * 0.8), cy + r(s * 0.6), r(s * 0.26), r(s * 1.1), f.clothDark)
    rect(p, x + r(s * 0.54), cy + r(s * 0.6), r(s * 0.26), r(s * 1.1), f.clothDark)
  }
  // 披在后面的长头发
  ellipse(p, x, cy, r(s * 0.63), r(s * 0.76), f.hairDark)
  rect(p, x - r(s * 0.63), cy, r(s * 0.18), r(s * 0.72), f.hairDark)
  rect(p, x + r(s * 0.45), cy, r(s * 0.18), r(s * 0.72), f.hairDark)
  // 脸
  ellipse(p, x, cy, r(s * 0.43), r(s * 0.42), f.skin)
  // 刘海：从头顶盖到眉毛上面，下沿一缕一缕的
  const tooth = Math.max(2, r(s * 0.14))
  for (let dx = -rx; dx <= rx; dx++) {
    const k = 1 - (dx * dx) / (rx * rx)
    if (k <= 0) continue
    const top = cy - r(ry * Math.sqrt(k)) - r(s * 0.04)
    const wave = Math.floor(((dx + rx * 3) % tooth) / Math.max(1, Math.floor(tooth / 2))) % 2
    vline(p, x + dx, top, cy - r(s * 0.1) + wave * t, f.hair)
  }
  // 发丝
  vline(p, x - r(s * 0.2), cy - r(s * 0.46), cy - r(s * 0.2), f.hairDark)
  vline(p, x + r(s * 0.12), cy - r(s * 0.48), cy - r(s * 0.26), f.hairDark)
  // 眼睛和腮红
  for (const side of [-1, 1]) {
    const ex = x + r(side * s * 0.2)
    const ey = cy + r(s * 0.14)
    if (o.blink) {
      hline(p, ex - t * 2, ex + t * 2, ey, f.eye)
    } else {
      ellipse(p, ex, ey, Math.max(1, r(s * 0.08)), Math.max(1, r(s * 0.13)), f.eye)
      rect(p, ex - t, ey - r(s * 0.06), t, t, '#ffffff')
      if (t > 1) rect(p, ex, ey + r(s * 0.04), t, t, mix(f.eye, '#ffffff', 0.45))
    }
    rect(p, x + r(side * s * 0.33) - t, cy + r(s * 0.3), t * 2, t, f.blush)
  }
  // 鼻尖和嘴
  rect(p, x, cy + r(s * 0.24), t, t, shade(f.skin, 0.82))
  hline(p, x - t, x + t, cy + r(s * 0.34), f.mouth)

  // 帽子盖在刘海上面
  const hat = o.hat
  if (hat?.kind === 'witch') {
    const brim = cy - r(s * 0.4)
    ellipse(p, x, brim, r(s * 0.72), r(s * 0.13), hat.color)
    const height = r(s * 0.78)
    for (let i = 0; i < height; i++) {
      const half = r(s * 0.46 * (1 - (i / height) * 0.74))
      const lean = r((i / height) ** 1.6 * s * 0.24)
      hline(p, x - half + lean, x + half + lean, brim - i, hat.color)
    }
    rect(p, x - r(s * 0.46), brim - r(s * 0.19), r(s * 0.92), r(s * 0.11), hat.band ?? shade(hat.color, 1.5))
    if (hat.feather) limb(p, x + r(s * 0.38), brim - r(s * 0.12), x + r(s * 0.7), brim - r(s * 0.62), t + 1, hat.feather)
  } else if (hat?.kind === 'beret') {
    ellipse(p, x + r(s * 0.06), cy - r(s * 0.44), r(s * 0.58), r(s * 0.2), hat.color)
    rect(p, x - r(s * 0.52), cy - r(s * 0.44), r(s * 1.16), r(s * 0.1), hat.color)
    rect(p, x + r(s * 0.08), cy - r(s * 0.66), t * 2, t * 2, hat.color)
  } else if (hat?.kind === 'top') {
    // 礼帽：帽筒、帽檐，帽筒下面一圈帽带
    rect(p, x - r(s * 0.34), cy - r(s * 0.98), r(s * 0.68), r(s * 0.62), hat.color)
    rect(p, x - r(s * 0.34), cy - r(s * 0.52), r(s * 0.68), r(s * 0.14), hat.band ?? shade(hat.color, 1.5))
    rect(p, x - r(s * 0.56), cy - r(s * 0.4), r(s * 1.12), r(s * 0.1), hat.color)
  }
  if (o.clover) {
    const gx = x - r(s * 0.46)
    const gy = cy - r(s * 0.42)
    const lobe = Math.max(1, r(s * 0.075))
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ellipse(p, gx + dx * lobe, gy + dy * lobe, lobe, lobe, o.clover)
  }
  if (o.glasses) {
    for (const side of [-1, 1]) star(p, x + r(side * s * 0.2), cy + r(s * 0.14), Math.max(2, r(s * 0.13)), o.glasses, '#ffffff')
  }
}

// ---------- 墙上的海报和相框 ----------

/** 戴紫色魔女帽、白头发的那位 */
export const WITCH: Face = { hair: '#f6f2f4', hairDark: '#c2bad8', skin: '#f8d8c0', blush: '#f4a0b4', mouth: '#c05878', eye: '#c04878', cloth: '#5a2c9c', clothDark: '#42207a' }
/** 白头发、别着四叶草的那位 */
export const CLOVER: Face = { hair: '#eaeee2', hairDark: '#a2b6b2', skin: '#f4d4c0', blush: '#f0a8a8', mouth: '#c87878', eye: '#2c9a86', cloth: '#eceee6', clothDark: '#c2ccc4' }

/**
 * 墙上的画，按编号画：
 * 0 粉底魔女帽，1 很暗的机器人，2 很暗的掌机，3 大红脸，4 白头发肖像，5 暗色肖像，
 * 6 小相框里的梅花，7 四叶草灯牌，8 戴礼帽的肖像，9 红木框的格子画，10 墨绿的小相框，
 * 11 植物挂毯，12 深红的小相框，13 柜子里的小照片（每加 14 换一张）
 * 画多大都按比例来，所以每个相框里刚好一格对一个画面像素。
 */
export function drawPoster(p: Px, kind: number) {
  const { w, h } = p
  const r = (v: number) => Math.round(v)
  const sc = Math.max(1, r(w / 46))
  clear(p)
  switch (kind % 14) {
    case 0: {
      rect(p, 0, 0, w, h, '#ee6aa6')
      dither(p, 0, 0, w, h, '#e25c9c', 0.4)
      dither(p, 0, r(h * 0.68), w, h, '#d85090', 0.5)
      star(p, r(w * 0.11), r(h * 0.5), Math.max(2, r(w * 0.1)), '#f8e47c', '#ffffff')
      chibi(p, r(w * 0.57), r(h * 0.3), w * 0.64, WITCH, { hat: { kind: 'witch', color: '#5a2a86', band: '#e850b0', feather: '#f0a04a' }, glasses: '#f070b0' })
      text(p, r(w * 0.06), r(h * 0.8), 'NO', '#ffffff', sc)
      for (let i = 0; i < 5; i++) rect(p, r(w * 0.4) + i * 4 * sc, r(h * 0.9), 2 * sc, sc, '#ffffff')
      break
    }
    case 1: {
      rect(p, 0, 0, w, h, '#151115')
      const c = '#322830'
      roundRect(p, r(w * 0.2), r(h * 0.16), r(w * 0.6), r(h * 0.42), 3, c)
      rect(p, r(w * 0.2), r(h * 0.56), r(w * 0.6), r(h * 0.05), c)
      rect(p, r(w * 0.3), r(h * 0.28), r(w * 0.1), r(h * 0.06), '#0c090c')
      rect(p, r(w * 0.6), r(h * 0.28), r(w * 0.1), r(h * 0.06), '#0c090c')
      text(p, r(w * 0.28), r(h * 0.7), 'BOT', c, sc)
      break
    }
    case 2: {
      rect(p, 0, 0, w, h, '#1a1315')
      const c = '#3a2828'
      frame(p, r(w * 0.62), r(h * 0.2), r(w * 0.26), r(h * 0.6), c)
      rect(p, r(w * 0.66), r(h * 0.26), r(w * 0.18), r(h * 0.18), '#0e0a0c')
      dot(p, r(w * 0.69), r(h * 0.62), c)
      dot(p, r(w * 0.69), r(h * 0.66), c)
      dot(p, r(w * 0.72), r(h * 0.64), c)
      dot(p, r(w * 0.8), r(h * 0.64), c)
      dot(p, r(w * 0.84), r(h * 0.62), c)
      text(p, r(w * 0.06), r(h * 0.24), 'GAME', c, sc)
      text(p, r(w * 0.06), r(h * 0.4), 'BOY', c, sc)
      text(p, r(w * 0.06), r(h * 0.62), '1989', c, Math.max(1, sc - 1))
      break
    }
    case 3: {
      rect(p, 0, 0, w, h, '#6e1c1c')
      dither(p, 0, 0, w, h, '#7e2622', 0.4)
      const red = '#e64c3c'
      const deep = '#8a201e'
      const line = '#4c0f10'
      const cx = r(w * 0.5)
      const cy = r(h * 0.38)
      const radius = r(w * 0.37)
      ellipse(p, cx, cy, radius, r(radius * 0.92), red)
      // 圆眼镜，镜片里各有一颗心
      const lens = Math.max(3, r(radius * 0.37))
      for (const side of [-1, 1]) {
        ellipseRing(p, cx + r(side * radius * 0.42), cy - r(radius * 0.14), lens, line)
        ellipse(p, cx + r(side * radius * 0.42), cy - r(radius * 0.14), lens - 1, lens - 1, deep)
        heart(p, cx + r(side * radius * 0.42), cy - r(radius * 0.02), Math.max(4, lens), red)
      }
      hline(p, cx - r(radius * 0.1), cx + r(radius * 0.1), cy - r(radius * 0.16), line)
      // 咧到耳根的嘴和一排牙
      const my = cy + r(radius * 0.36)
      for (let j = 0; j < r(radius * 0.3); j++) hline(p, cx - r(radius * 0.74) + j, cx + r(radius * 0.74) - j, my + j, line)
      for (let i = -2; i <= 2; i++) rect(p, cx + i * Math.max(3, r(radius * 0.26)) - 1, my + 1, Math.max(2, r(radius * 0.16)), Math.max(2, r(radius * 0.14)), '#f4e8d8')
      // 四个角上的扑克花色和下面的字
      const s = Math.max(5, r(w * 0.13))
      suit(p, r(w * 0.16), r(h * 0.08), s, 'spade', red)
      suit(p, r(w * 0.84), r(h * 0.08), s, 'club', red)
      suit(p, r(w * 0.14), r(h * 0.9), s, 'club', red)
      suit(p, r(w * 0.5), r(h * 0.92), s, 'spade', red)
      suit(p, r(w * 0.86), r(h * 0.9), s, 'heart', red)
      text(p, r(w * 0.32), r(h * 0.78), 'MO', red, sc)
      break
    }
    case 4: {
      rect(p, 0, 0, w, h, '#2a484c')
      dither(p, 0, 0, r(w * 0.55), r(h * 0.5), '#3e6e68', 0.5)
      chibi(p, r(w * 0.5), r(h * 0.22), w * 0.8, CLOVER, { clover: '#4ac46a' })
      text(p, r(w * 0.07), r(h * 0.82), 'NO', '#ffffff', sc)
      break
    }
    case 5: {
      rect(p, 0, 0, w, h, '#1b1318')
      ellipse(p, r(w * 0.5), r(h * 0.5), r(w * 0.3), r(h * 0.38), '#3c2029')
      ellipse(p, r(w * 0.5), r(h * 0.4), r(w * 0.2), r(h * 0.2), '#55282f')
      dither(p, r(w * 0.25), r(h * 0.3), r(w * 0.5), r(h * 0.5), '#4a222a', 0.3)
      break
    }
    case 6: {
      rect(p, 0, 0, w, h, '#14181a')
      const c = '#2c3e2c'
      const cx = r(w / 2)
      const cy = r(h / 2)
      const lobe = Math.max(2, r(w * 0.17))
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ellipseRing(p, cx + dx * lobe, cy + dy * lobe, lobe, c)
      vline(p, cx, cy + lobe, cy + lobe * 2, c)
      break
    }
    case 7: {
      rect(p, 0, 0, w, h, '#12301c')
      const c = '#5ae04a'
      const cx = r(w / 2)
      const cy = r(h * 0.44)
      const lobe = Math.max(2, r(w * 0.19))
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        ellipse(p, cx + dx * lobe, cy + dy * lobe, lobe, lobe, c)
        ellipse(p, cx + dx * lobe, cy + dy * lobe, Math.max(1, lobe - 2), Math.max(1, lobe - 2), '#1c4424')
      }
      vline(p, cx + 1, cy + lobe, cy + lobe * 2 + 2, c)
      break
    }
    case 8: {
      rect(p, 0, 0, w, h, '#8e8e88')
      rect(p, r(w * 0.16), 0, r(w * 0.68), h, '#a2a29a')
      ellipse(p, r(w * 0.5), r(h * 0.44), r(w * 0.17), r(h * 0.19), '#c8a48c')
      rect(p, r(w * 0.2), r(h * 0.62), r(w * 0.6), h, '#1c1c1e')
      rect(p, r(w * 0.44), r(h * 0.6), r(w * 0.12), r(h * 0.1), '#c8a48c')
      hline(p, r(w * 0.5), r(w * 0.56), r(h * 0.74), '#f0f0ec')
      // 礼帽
      rect(p, r(w * 0.24), r(h * 0.12), r(w * 0.52), r(h * 0.22), '#141416')
      rect(p, r(w * 0.16), r(h * 0.3), r(w * 0.68), r(h * 0.06), '#141416')
      break
    }
    case 9: {
      // 红木框里一格一格的方框，像一面小书架
      frame(p, 0, 0, w, h, '#4c2620')
      const edge = Math.max(2, r(w * 0.035))
      rect(p, edge, edge, w - edge * 2, h - edge * 2, '#241412')
      const c = '#5c3026'
      const pad = Math.max(2, r(w * 0.07))
      frame(p, pad, pad, w - pad * 2, r(h * 0.2), c)
      const cols = 3
      const gap = Math.max(2, r(w * 0.03))
      const cellW = r((w - pad * 2 - gap * (cols - 1)) / cols)
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < cols; col++) frame(p, pad + col * (cellW + gap), r(h * 0.32) + row * r(h * 0.25), cellW, r(h * 0.2), c)
      }
      for (let i = 0; i < 6; i++) dot(p, pad + r((w - pad * 2) * ((i * 0.17 + 0.08) % 1)), r(h * 0.9), c)
      break
    }
    case 10: {
      frame(p, 0, 0, w, h, '#5e3e2c')
      rect(p, 1, 1, w - 2, h - 2, '#0c140e')
      break
    }
    case 11: {
      frame(p, 0, 0, w, h, '#6a4a34')
      const edge = Math.max(2, r(w * 0.03))
      rect(p, edge, edge, w - edge * 2, h - edge * 2, '#1c2416')
      // 一株结红果子的植物
      const cx = r(w * 0.5)
      const base = r(h * 0.8)
      limb(p, cx, base, cx + r(w * 0.04), r(h * 0.2), Math.max(1, r(w * 0.03)), '#34501f')
      const rnd = seeded(303)
      for (let i = 0; i < 9; i++) {
        const ly = r(h * (0.22 + i * 0.065))
        const side = i % 2 ? 1 : -1
        const lx = cx + r(side * w * (0.1 + rnd() * 0.16))
        limb(p, cx + r(w * 0.02), ly + r(h * 0.04), lx, ly, Math.max(1, r(w * 0.025)), '#34501f')
        ellipse(p, lx, ly, Math.max(2, r(w * 0.07)), Math.max(1, r(w * 0.035)), i % 3 ? '#3e5c26' : '#4e7030')
        if (i % 3 !== 1) {
          dot(p, lx + r(side * w * 0.03), ly + 2, '#c8382e')
          dot(p, lx + r(side * w * 0.03) + 1, ly + 2, '#c8382e')
        }
      }
      text(p, r(w * 0.14), r(h * 0.86), 'GLORIA', '#d88a3c', Math.max(1, sc - 1))
      break
    }
    case 12: {
      frame(p, 0, 0, w, h, '#5e3428')
      rect(p, 2, 2, w - 3, h - 3, '#3a0e12')
      break
    }
    default: {
      // 柜子里的小照片：深色的底，一团看不清的人影。13、27、41……各是不同的一张
      const variant = Math.floor(kind / 14)
      const tilt = [0, 0.12, -0.1][variant % 3]
      rect(p, 0, 0, w, h, ['#1c1614', '#1a1810', '#16181a'][variant % 3])
      const hx = r(w * (0.5 + tilt))
      ellipse(p, hx, r(h * 0.64), r(w * 0.26), r(h * 0.3), ['#4a3a34', '#46402c', '#303a40'][variant % 3])
      ellipse(p, hx, r(h * 0.32), r(w * 0.17), r(h * 0.19), ['#6e564a', '#746a4c', '#58666c'][variant % 3])
      dither(p, r(w * 0.14), r(h * 0.12), r(w * 0.72), r(h * 0.7), '#2a221e', 0.3)
    }
  }
}

// ---------- 屏幕 ----------

/** 显示器画面：两位在聊天，隔一会儿眨一下眼。frame 一帧一帧往上加 */
export function drawStream(p: Px, frame: number) {
  clear(p)
  const { w, h } = p
  const r = (v: number) => Math.round(v)
  ramp(p, 0, 0, w, h, ['#e888d0', '#c86cc8', '#9a58bc', '#6c3ea8'])
  for (let i = 0; i < 3; i++) limb(p, w * (0.05 + i * 0.32), h, w * (0.3 + i * 0.32), 0, 2, '#ee9fdc')
  const s = w * 0.37
  chibi(p, r(w * 0.28), r(h * 0.26), s, CLOVER, { hat: { kind: 'beret', color: '#2a2c5e' }, clover: '#4ac46a', blink: frame % 9 === 4 })
  chibi(p, r(w * 0.72), r(h * 0.24), s, WITCH, {
    hat: { kind: 'witch', color: '#4c2c80', band: '#f060b0', feather: '#f0903a' },
    glasses: '#f878b8',
    blink: (frame + 5) % 11 === 8,
  })
  // 上面一条字幕
  const bar = Math.max(3, r(h * 0.07))
  const bw = Math.max(8, r(w * 0.12))
  rect(p, r(w / 2) - bw, Math.max(2, r(h * 0.09)), bw * 2, bar, '#f4f0f8')
}

/** 那块小红屏：一排红红青青的柱子随着音乐忽高忽低 */
export function drawMeter(p: Px, frame: number, colors: { bg: string; red: string; cyan: string }) {
  clear(p)
  const { w, h } = p
  const r = (v: number) => Math.round(v)
  rect(p, 0, 0, w, h, colors.bg)
  const pitch = Math.max(5, r(w / 15))
  const n = Math.floor((w - 6) / pitch)
  const rnd = seeded(41)
  for (let i = 0; i < n; i++) {
    const base = 0.2 + rnd() * 0.5
    const wave = 0.5 + 0.5 * Math.sin(frame * 0.9 + i * 1.3 + rnd() * 6)
    const height = Math.max(2, r((h * 0.66) * (base * 0.5 + wave * 0.5)))
    const x = 4 + i * pitch
    rect(p, x, h - 4 - height, 2, height, i % 2 ? colors.cyan : colors.red)
    const short = Math.max(1, r(height * 0.6))
    rect(p, x + 3, h - 4 - short, 1, short, i % 2 ? colors.red : colors.cyan)
  }
  // 右上角一小行红字，下面一条台面
  for (let i = 0; i < 3; i++) rect(p, w - 20 + i * 6, 4, 4, 2, colors.red)
  hline(p, 2, w - 3, h - 3, '#2c2c3c')
}

/** 桌上那台小仪器：荧光绿的折线图，下面填满，旁边几颗小叉 */
export function drawScope(p: Px, frame: number, colors: { bezel: string; bg: string; line: string; fill: string; sparkle: string }) {
  clear(p)
  const { w, h } = p
  const r = (v: number) => Math.round(v)
  rect(p, 0, 0, w, h, colors.bezel)
  rect(p, 2, 2, w - 4, h - 4, colors.bg)
  const left = 4
  const right = w - 4
  const base = h - 5
  const shift = (frame % 6) * 0.7
  for (let x = left; x < right; x++) {
    const k = ((x + shift) / (right - left)) * Math.PI * 3.2
    const height = Math.abs(Math.sin(k)) * (h * 0.5) * (0.6 + 0.4 * Math.sin(k * 0.37 + 1))
    const top = r(base - Math.max(1, height))
    vline(p, x, top + 1, base, colors.fill)
    dot(p, x, top, colors.line)
  }
  for (const [fx, fy] of [[0.14, 0.22], [0.36, 0.12], [0.6, 0.26], [0.82, 0.14]]) {
    const cx = r(w * fx)
    const cy = r(h * fy)
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) dot(p, cx + dx, cy + dy, colors.sparkle)
  }
}

const SEGMENTS: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abfgcd', ' ': '' }
/** 七段数码管的每一段在 7×13 的格子里占哪儿：[x, y, 宽, 高] */
const SEGMENT_BOX: Record<string, [number, number, number, number]> = { a: [1, 0, 5, 2], b: [5, 1, 2, 5], c: [5, 7, 2, 5], d: [1, 11, 5, 2], e: [0, 7, 2, 5], f: [0, 1, 2, 5], g: [1, 6, 5, 2] }

/**
 * 斗柜上的 LED 钟。text 是要显示的字，比如“~ 20:30”或者“~ 20 30”（冒号眨掉了）；
 * 没点亮的段留着一点暗红，像真的数码管
 */
export function drawLed(p: Px, text: string, colors: { panel: string; on: string; off: string }) {
  clear(p)
  const { w, h } = p
  rect(p, 0, 0, w, h, colors.panel)
  const scale = Math.max(1, Math.floor(h / 16))
  const digitW = 7 * scale
  const gap = Math.max(2, scale * 2)
  const colonW = 2 * scale
  const chars = Array.from(text)
  const total = chars.reduce((sum, ch) => sum + (ch === ':' || ch === ' ' ? colonW + gap : digitW + gap), -gap)
  let x = Math.round((w - total) / 2)
  const top = Math.round((h - 13 * scale) / 2)
  for (const ch of chars) {
    if (ch === ':') {
      rect(p, x, top + 3 * scale, colonW, 2 * scale, colors.on)
      rect(p, x, top + 8 * scale, colonW, 2 * scale, colors.on)
      x += colonW + gap
      continue
    }
    if (ch === ' ') {
      x += colonW + gap
      continue
    }
    if (ch === '~') {
      rect(p, x, top + 5 * scale, 2 * scale, scale, colors.on)
      rect(p, x + 2 * scale, top + 4 * scale, 2 * scale, scale, colors.on)
      rect(p, x + 4 * scale, top + 5 * scale, 2 * scale, scale, colors.on)
      x += digitW + gap
      continue
    }
    const lit = SEGMENTS[ch] ?? ''
    for (const [name, [sx, sy, sw, sh]] of Object.entries(SEGMENT_BOX)) {
      rect(p, x + sx * scale, top + sy * scale, sw * scale, sh * scale, lit.includes(name) ? colors.on : colors.off)
    }
    x += digitW + gap
  }
}

/** 立在书桌上的手机。lit：屏幕亮着（有人发消息来了） */
export function drawPhone(p: Px, lit: boolean, glow: string) {
  clear(p)
  const { w, h } = p
  rect(p, 0, 0, w, h, '#34323f')
  rect(p, 1, 1, w - 2, h - 2, lit ? shade(glow, 0.4) : '#1c2238')
  if (lit) {
    // 状态条和两条消息气泡
    rect(p, 2, 2, w - 4, 1, '#ffffff')
    rect(p, 2, 5, w - 4, 3, shade(glow, 1.2))
    rect(p, 2, 9, w - 6, 3, '#ffffff')
  } else {
    // 灭着的屏幕上剩一道斜斜的反光
    rect(p, 2, 3, Math.max(1, w - 6), 1, '#4a5680')
    rect(p, 2, 4, 1, 4, '#4a5680')
  }
}

// ---------- 键盘和顶灯 ----------

/** 键盘占了多大（米）。原点在左下角 */
export const KEYBOARD = { w: 0.49, h: 0.05 }

/** 从前面看的键盘：底下是机身，上面露出几排键帽 */
export function drawKeyboard(p: Px, u: number, colors: { body: string; key: string; pressed: string }) {
  const g = pen(p, u)
  clear(p)
  const { w } = KEYBOARD
  g.box(0, 0, w, 0.03, colors.body)
  g.row(0.006, w - 0.006, 0.006, shade(colors.body, 0.6))
  const cols = 15
  const pitch = (w - 0.024) / cols
  for (let row = 0; row < 3; row++) {
    const y = 0.03 + row * 0.007
    for (let col = 0; col < cols; col++) {
      // 最前排中间是空格键
      if (row === 0 && col > 3 && col < 11) {
        if (col === 4) g.box(0.012 + 4 * pitch, y, pitch * 7 - 0.006, 0.007, colors.key)
        continue
      }
      g.box(0.012 + col * pitch, y, pitch - 0.006, 0.007, col === 6 && row === 1 ? colors.pressed : colors.key)
    }
  }
}

/** 顶上那盏条形吊灯占了多大（米）。原点在左下角 */
export const LAMP = { w: 0.87, h: 0.14 }

/** 条形吊灯：上面一根黑色的外壳，下面是一个上宽下窄的奶黄色灯罩 */
export function drawLamp(p: Px, u: number, colors: { housing: string; housingEdge: string; shade: string; shadeDark: string }) {
  clear(p)
  const { w, h } = p
  const bar = Math.max(2, Math.round(0.062 * u))
  roundRect(p, 0, 0, w, bar, Math.max(1, Math.round(0.012 * u)), colors.housing)
  hline(p, 2, w - 3, 1, colors.housingEdge)
  const taper = Math.round(0.05 * u)
  for (let y = bar; y < h; y++) {
    const inset = Math.round(taper * ((y - bar) / Math.max(1, h - 1 - bar)))
    hline(p, inset, w - 1 - inset, y, colors.shade)
  }
  hline(p, taper, w - 1 - taper, h - 1, colors.shadeDark)
}

// ---------- 猫和椅子 ----------

/** 蜷在床上的猫占了多大（米）。原点在左下角 */
export const CAT = { w: 0.44, h: 0.24 }

export function drawCat(p: Px, u: number, fur: string, dark: string, cream: string, line: string, awake: boolean) {
  const g = pen(p, u)
  /** 身子、脑袋、耳朵、尾巴。ox、oy 是朝哪个方向挪了几米（描边用） */
  const shape = (c: string, ox = 0, oy = 0) => {
    g.disc(0.19 + ox, 0.105 + oy, 0.18, 0.09, c)
    g.disc(0.315 + ox, 0.135 + oy, 0.066, 0.06, c)
    // 耳朵
    g.bone(0.276 + ox, 0.17 + oy, 0.268 + ox, 0.215 + oy, 0.02, c)
    g.bone(0.354 + ox, 0.17 + oy, 0.362 + ox, 0.215 + oy, 0.02, c)
    // 尾巴从身子后面绕到前面
    g.bone(0.05 + ox, 0.05 + oy, 0.13 + ox, 0.024 + oy, 0.026, c)
    g.bone(0.13 + ox, 0.024 + oy, 0.25 + ox, 0.022 + oy, 0.026, c)
  }
  // 先朝四个方向用描边色各画一遍，轮廓就留下来了
  clear(p)
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) shape(line, dx / u, dy / u)
  shape(fur)

  // 背上的虎斑纹、尾巴尖、头顶两道
  for (const x of [0.085, 0.13, 0.175, 0.22]) g.bone(x, 0.19, x + 0.004, 0.145, 0.012, dark)
  g.disc(0.05, 0.05, 0.015, 0.015, dark)
  g.bone(0.296, 0.195, 0.294, 0.172, 0.01, dark)
  g.bone(0.334, 0.195, 0.336, 0.172, 0.01, dark)
  // 嘴边和揣在身前的爪子是浅色的
  g.disc(0.338, 0.112, 0.03, 0.018, cream)
  g.disc(0.245, 0.03, 0.04, 0.016, cream)
  // 眼睛、鼻子、胡须
  for (const x of [0.296, 0.336]) {
    if (awake) {
      g.box(x - 0.008, 0.132, 0.016, 0.016, line)
      dot(p, g.X(x), g.Y(0.147), '#ffffff')
    } else {
      g.row(x - 0.011, x + 0.011, 0.138, line)
    }
  }
  dot(p, g.X(0.316), g.Y(0.124), '#e87a8a')
  g.row(0.348, 0.378, 0.118, line)
  g.row(0.348, 0.374, 0.108, line)
  g.row(0.254, 0.284, 0.118, line)
  g.row(0.258, 0.284, 0.108, line)
}

/** 椅子背对着我们。原点在五爪正中间的地面上 */
export const CHAIR = { w: 0.5, h: 0.66 }

export function drawChair(p: Px, u: number, colors: { body: string; light: string }) {
  const g = pen(p, u)
  clear(p)
  // 五爪和轮子
  g.bone(0.25, 0.07, 0.03, 0.03, 0.028, colors.body)
  g.bone(0.25, 0.07, 0.47, 0.03, 0.028, colors.body)
  g.bone(0.25, 0.07, 0.11, 0.02, 0.026, colors.body)
  g.bone(0.25, 0.07, 0.39, 0.02, 0.026, colors.body)
  for (const x of [0.03, 0.47]) g.disc(x, 0.026, 0.026, 0.026, colors.body)
  for (const x of [0.11, 0.39]) g.disc(x, 0.02, 0.024, 0.02, colors.body)
  // 气压杆
  g.box(0.234, 0.07, 0.032, 0.24, colors.body)
  g.col(0.238, 0.09, 0.28, colors.light)
  // 坐垫
  g.slab(0.05, 0.29, 0.4, 0.045, 0.02, colors.body)
  // 靠背：上面一块稍微亮一点的软垫
  g.slab(0.03, 0.36, 0.44, 0.3, 0.035, colors.body)
  g.slab(0.14, 0.45, 0.22, 0.12, 0.025, colors.light)
  g.slab(0.18, 0.48, 0.14, 0.06, 0.02, shade(colors.light, 0.66))
}

// ---------- 坐垫、花和摆件 ----------

/** 地上的绿色坐垫。原点在左下角 */
export const CUSHION = { w: 0.6, h: 0.6 }

export function drawCushion(p: Px, u: number, colors: { base: string; dark: string }) {
  const g = pen(p, u)
  clear(p)
  g.disc(0.3, 0.24, 0.3, 0.24, colors.dark)
  g.disc(0.3, 0.33, 0.27, 0.26, colors.dark)
  g.disc(0.3, 0.37, 0.24, 0.21, colors.base)
  g.disc(0.3, 0.43, 0.14, 0.11, colors.base)
  // 几道褶
  g.bone(0.09, 0.18, 0.24, 0.45, 0.012, colors.dark)
  g.bone(0.51, 0.18, 0.36, 0.45, 0.012, colors.dark)
}

export interface Bouquet {
  stem: string
  leaf: string
  blossoms: string[]
}

/** 一瓶花。原点在瓶底的正中下方，图的原点在左下角 */
export const FLOWERS = { w: 0.26, h: 0.38 }

export function drawFlowers(p: Px, u: number, colors: Bouquet & { vase: string }, ink: string, seed: number) {
  const g = pen(p, u)
  const rnd = seeded(seed)
  clear(p)
  // 花瓶
  g.slab(0.085, 0, 0.09, 0.13, 0.025, colors.vase)
  g.box(0.095, 0.02, 0.012, 0.09, shade(colors.vase, 1.35))
  // 茎和叶
  const heads: [number, number][] = [[0.06, 0.3], [0.13, 0.36], [0.2, 0.31], [0.1, 0.24], [0.17, 0.24]]
  for (const [x, y] of heads) g.bone(0.13, 0.12, x, y, 0.01, colors.stem)
  for (let i = 0; i < 5; i++) g.disc(0.07 + rnd() * 0.12, 0.15 + rnd() * 0.1, 0.02, 0.012, colors.leaf)
  // 花
  heads.forEach(([x, y], i) => {
    const colour = colors.blossoms[i % colors.blossoms.length]
    g.disc(x, y, 0.024, 0.022, colour)
    g.disc(x, y + 0.003, 0.011, 0.01, shade(colour, 0.72))
  })
  outline(p, ink)
}

/** 落地花瓶里插的一大枝。原点在左下角 */
export const SPRAY = { w: 0.3, h: 0.52 }

export function drawSpray(p: Px, u: number, colors: Bouquet, ink: string, seed: number) {
  const g = pen(p, u)
  const rnd = seeded(seed)
  clear(p)
  const tips: [number, number][] = [[0.03, 0.36], [0.08, 0.47], [0.14, 0.5], [0.2, 0.46], [0.26, 0.37], [0.17, 0.3], [0.08, 0.28]]
  // 枝条先朝四个方向用描边色各画一遍，轮廓就留下来了
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    for (const [x, y] of tips) g.bone(0.15 + dx / u, dy / u, x + dx / u, y + dy / u, 0.008, ink)
  }
  for (const [x, y] of tips) {
    g.bone(0.15, 0, x, y, 0.008, colors.stem)
    for (let t = 0.35; t < 0.9; t += 0.22) g.disc(0.15 + (x - 0.15) * t + (rnd() - 0.5) * 0.03, y * t, 0.016, 0.01, colors.leaf)
    const colour = colors.blossoms[Math.floor(rnd() * colors.blossoms.length)]
    g.disc(x, y, 0.017, 0.015, colour)
    g.disc(x + 0.014, y - 0.012, 0.011, 0.01, colour)
  }
}

/** 一小盆多肉。原点在左下角 */
export const POTTED = { w: 0.16, h: 0.2 }

export function drawPotted(p: Px, u: number, colors: { pot: string; band: string; leaf: string; leafLight: string; flower: string }, ink: string, seed: number) {
  const g = pen(p, u)
  const rnd = seeded(seed)
  clear(p)
  for (let i = 0; i < 8; i++) {
    g.disc(0.08 + (rnd() - 0.5) * 0.07, 0.125 + rnd() * 0.055, 0.02, 0.018, i % 3 ? colors.leaf : colors.leafLight)
  }
  for (let i = 0; i < 3; i++) dot(p, g.X(0.055 + i * 0.025), g.Y(0.19), colors.flower)
  // 白盆，腰上一圈蓝
  g.slab(0.035, 0, 0.09, 0.085, 0.012, colors.pot)
  g.box(0.035, 0.06, 0.09, 0.012, colors.band)
  outline(p, ink)
}

/** 搁架上的小摆件：一个站着的 Q 版小人。原点在左下角 */
export const FIGURE = { w: 0.15, h: 0.25 }

export interface FigureLook extends Face {
  hat?: FaceOptions['hat']
}

export function drawFigure(p: Px, u: number, look: FigureLook, ink: string) {
  const g = pen(p, u)
  clear(p)
  // 底座、腿、裙子
  g.slab(0.02, 0, 0.11, 0.012, 0.006, '#a8a4b4')
  g.box(0.052, 0.012, 0.016, 0.05, look.skin)
  g.box(0.082, 0.012, 0.016, 0.05, look.skin)
  g.slab(0.038, 0.055, 0.074, 0.075, 0.02, look.cloth)
  g.box(0.04, 0.06, 0.012, 0.065, look.clothDark)
  chibi(p, g.X(0.075), g.Y(0.235), Math.max(10, Math.round(0.056 * u)), look, { shoulders: false, hat: look.hat })
  outline(p, ink)
}
