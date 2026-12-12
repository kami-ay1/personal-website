import { clear, ditherIn, ellipse, hline, limb, maskOf, rect, roundRect, shade, text, type Px } from './px'

/**
 * 坐在桌前打字的小人。这一版的房间里先没有放小人，画法留在这里，以后要加回来直接用。
 */


export interface CharacterFrame {
  /** 0、1 交替：两只手轮流敲键盘 */
  hand: 0 | 1
  eyes: 'open' | 'shut' | 'wide'
  mouth: 'idle' | 'open'
}

/** 小人这整张图占了多大（米）。原点在椅子正下方的地面，x 朝前，y 朝上 */
export const CHARACTER = { x0: -0.27, x1: 0.63, y0: -0.01, y1: 1.42 }

const LOOK = {
  line: '#1b1326',
  hoodie: '#3fb8b0',
  hoodieDark: '#2a8586',
  hoodieLight: '#86e6da',
  skin: '#f2c8a4',
  skinDark: '#d09678',
  hair: '#2e2238',
  hairLight: '#52406a',
  streak: '#ff5fa8',
  phones: '#f4ecdc',
  phonesDark: '#b0a48e',
  pants: '#2e3460',
  pantsDark: '#1d2246',
  shoe: '#f4f0e8',
  sole: '#a8a090',
  sock: '#e8e2d4',
  chair: '#4a4260',
  chairLight: '#5e5680',
  chairDark: '#2c2644',
  metal: '#a8a8b8',
  eye: '#1b1326',
  white: '#ffffff',
  mouth: '#b86068',
  blush: '#f2a894',
  accent: '#ffcf5c',
}

export function drawCharacter(p: Px, u: number, f: CharacterFrame) {
  const k = LOOK
  const X = (m: number) => Math.round((m - CHARACTER.x0) * u)
  const Y = (m: number) => Math.round((CHARACTER.y1 - m) * u)
  const L = (m: number) => Math.max(1, Math.round(m * u))
  let ox = 0
  let oy = 0

  /** 下面这些坐标都是米：box 的 y 是底边 */
  const box = (x: number, y: number, w: number, h: number, c: string) => rect(p, X(x) + ox, Y(y + h) + oy, L(w), L(h), c)
  const disc = (x: number, y: number, rx: number, ry: number, c: string) => ellipse(p, X(x) + ox, Y(y) + oy, L(rx), L(ry), c)
  const slab = (x: number, y: number, w: number, h: number, r: number, c: string) => roundRect(p, X(x) + ox, Y(y + h) + oy, L(w), L(h), L(r), c)
  const bone = (x0: number, y0: number, x1: number, y1: number, t: number, c: string) => limb(p, X(x0) + ox, Y(y0) + oy, X(x1) + ox, Y(y1) + oy, L(t), c)
  const across = (x0: number, x1: number, y: number, c: string) => hline(p, X(x0) + ox, X(x1) + ox, Y(y) + oy, c)
  /** 只撒在 mask 标出的格子上，不会染到图形外面 */
  const speck = (x: number, y: number, w: number, h: number, c: string, amount: number, mask: Uint8Array) =>
    ditherIn(p, X(x), Y(y + h), L(w), L(h), c, amount, mask)
  /** 先用描边色把形状朝四个方向各挪一格画一遍，轮廓就留下来了；再画本体和细节 */
  const stroked = (shape: (c: string) => void, detail?: () => void) => {
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ox = dx
      oy = dy
      shape(k.line)
    }
    ox = 0
    oy = 0
    shape(k.line)
    detail?.()
  }

  clear(p)

  // 椅子：靠背和坐垫
  const back = (c: string) => slab(-0.2, 0.5, 0.1, 0.5, 0.03, c)
  stroked(back, () => {
    back(k.chair)
    box(-0.19, 0.54, 0.02, 0.42, k.chairLight)
  })
  const seat = (c: string) => slab(-0.14, 0.41, 0.38, 0.07, 0.025, c)
  stroked(seat, () => seat(k.chair))

  // 两条腿：大腿往前伸，小腿垂到地面，鞋尖朝前
  const legs = (cloth: string, shoe: string) => {
    const shape = (c: string) => {
      bone(0, 0.52, 0.43, 0.515, 0.125, c)
      bone(0.435, 0.47, 0.425, 0.075, 0.095, c)
      disc(0.455, 0.04, 0.1, 0.04, c)
    }
    stroked(shape, () => {
      bone(0, 0.52, 0.43, 0.515, 0.125, cloth)
      bone(0.435, 0.47, 0.425, 0.075, 0.095, cloth)
      disc(0.455, 0.04, 0.1, 0.04, shoe)
      box(0.385, 0.07, 0.08, 0.028, k.sock)
      across(0.365, 0.545, 0.022, k.sole)
    })
  }

  // 远侧的腿往左上错开一点，颜色压暗
  ox = -L(0.02)
  oy = -L(0.008)
  legs(k.pantsDark, shade(k.shoe, 0.8))
  ox = 0
  oy = 0

  // 椅子的气压杆、五爪和轮子
  box(-0.016, 0.13, 0.032, 0.29, k.metal)
  stroked(
    (c) => {
      bone(0, 0.14, -0.17, 0.04, 0.024, c)
      bone(0, 0.14, 0.17, 0.04, 0.024, c)
    },
    () => {
      bone(0, 0.14, -0.17, 0.04, 0.024, k.chairDark)
      bone(0, 0.14, 0.17, 0.04, 0.024, k.chairDark)
    },
  )
  for (const side of [-1, 1]) {
    disc((side * 0.17), 0.03, 0.024, 0.024, k.line)
    disc((side * 0.17), 0.03, 0.015, 0.015, k.chairDark)
  }

  legs(k.pants, k.shoe)

  // 上身：一件宽大的连帽衫，微微朝前倾
  const torso = (c: string) => {
    slab(-0.125, 0.5, 0.25, 0.56, 0.075, c)
    disc(0.02, 0.74, 0.148, 0.15, c)
    disc(0, 0.96, 0.14, 0.105, c)
    disc(-0.075, 1.02, 0.065, 0.05, c)
  }
  stroked(torso, () => {
    torso(k.hoodie)
    const cloth = maskOf(p, k.hoodie)
    // 背光的一侧和衣摆压暗，肩头提亮
    speck(-0.125, 0.5, 0.08, 0.56, k.hoodieDark, 0.55, cloth)
    speck(-0.125, 0.5, 0.27, 0.05, k.hoodieDark, 0.4, cloth)
    speck(-0.02, 1.03, 0.13, 0.035, k.hoodieLight, 0.5, cloth)
    // 口袋边、帽子堆在后颈的褶、抽绳
    across(0.02, 0.12, 0.78, k.hoodieDark)
    across(-0.12, -0.02, 1.0, k.hoodieDark)
    box(0.045, 0.9, 0.012, 0.06, k.sock)
    box(0.045, 0.885, 0.012, 0.012, k.accent)
  })

  // 远侧的手先画，近侧的手臂盖在它上面
  stroked((c) => disc(0.455, 0.828, 0.05, 0.03, c), () => {
    disc(0.455, 0.828, 0.05, 0.03, k.skinDark)
    across(0.43, 0.48, f.hand ? 0.826 : 0.836, k.line)
  })
  const arm = (c: string) => {
    bone(0.05, 0.99, 0.135, 0.76, 0.1, c)
    bone(0.135, 0.76, 0.33, 0.82, 0.086, c)
  }
  stroked(arm, () => {
    arm(k.hoodie)
    const cloth = maskOf(p, k.hoodie)
    speck(0.03, 0.88, 0.1, 0.14, k.hoodieDark, 0.4, cloth)
    // 袖口
    bone(0.318, 0.817, 0.336, 0.82, 0.086, k.hoodieDark)
  })
  stroked((c) => disc(0.385, 0.827, 0.052, 0.033, c), () => {
    disc(0.385, 0.827, 0.052, 0.033, k.skin)
    across(0.36, 0.425, f.hand ? 0.838 : 0.828, k.skinDark)
  })

  // 脖子和头。鼻子是脸前面凸出来的一小块
  const head = (c: string) => {
    box(0.02, 1.02, 0.075, 0.13, c)
    disc(0.08, 1.24, 0.096, 0.12, c)
    box(0.16, 1.232, 0.034, 0.038, c)
  }
  stroked(head, () => {
    head(k.skin)
    const skin = maskOf(p, k.skin)
    box(0.02, 1.02, 0.075, 0.115, k.skinDark)
    speck(0.02, 1.19, 0.17, 0.05, k.skinDark, 0.6, skin)
    speck(-0.02, 1.2, 0.05, 0.15, k.skinDark, 0.5, skin)
    disc(0.062, 1.245, 0.017, 0.027, k.skinDark)
    speck(0.125, 1.205, 0.05, 0.024, k.blush, 0.5, skin)
    // 眼睛和眉毛
    if (f.eyes === 'shut') across(0.108, 0.138, 1.247, k.eye)
    else if (f.eyes === 'wide') {
      box(0.104, 1.238, 0.04, 0.03, k.white)
      box(0.118, 1.241, 0.016, 0.024, k.eye)
    } else {
      box(0.108, 1.245, 0.032, 0.018, k.eye)
      box(0.132, 1.256, 0.008, 0.008, k.white)
    }
    across(0.106, 0.142, 1.274, k.hair)
    // 嘴
    if (f.mouth === 'open') box(0.148, 1.182, 0.02, 0.018, k.mouth)
    else across(0.15, 0.164, 1.194, k.mouth)
  })

  // 头发盖住后脑和头顶，刘海压到眉毛上面一格栅。后脑勺有一缕染成粉色
  const hair = (c: string) => {
    disc(0.01, 1.25, 0.085, 0.125, c)
    box(-0.01, 1.31, 0.15, 0.085, c)
    disc(0.085, 1.33, 0.09, 0.062, c)
    box(0.115, 1.285, 0.058, 0.026, c)
    box(0.1, 1.27, 0.018, 0.022, c)
    disc(-0.078, 1.18, 0.03, 0.04, c)
    box(-0.03, 1.13, 0.06, 0.1, c)
  }
  stroked(hair, () => {
    hair(k.hair)
    const strands = maskOf(p, k.hair)
    speck(-0.05, 1.335, 0.17, 0.05, k.hairLight, 0.45, strands)
    across(-0.01, 0.11, 1.352, k.hairLight)
    box(-0.062, 1.19, 0.018, 0.09, k.streak)
    box(-0.03, 1.27, 0.014, 0.034, k.streak)
  })

  // 耳机：头梁架在头发上，耳罩扣在耳朵上
  const phones = (c: string) => {
    bone(-0.03, 1.33, -0.005, 1.39, 0.02, c)
    bone(-0.005, 1.39, 0.1, 1.4, 0.02, c)
    bone(0.1, 1.4, 0.16, 1.345, 0.02, c)
    slab(0.034, 1.192, 0.064, 0.092, 0.02, c)
  }
  stroked(phones, () => {
    phones(k.phones)
    slab(0.052, 1.208, 0.03, 0.06, 0.01, k.phonesDark)
  })
}

/** 小人头顶弹出来的感叹号气泡 */
export function drawPing(p: Px) {
  const w = p.w
  const h = p.h
  roundRect(p, 1, 1, w - 2, h - 4, 2, LOOK.line)
  roundRect(p, 2, 2, w - 4, h - 6, 2, '#fff6e0')
  rect(p, Math.floor(w / 2) - 2, h - 4, 4, 2, LOOK.line)
  rect(p, Math.floor(w / 2) - 1, h - 4, 2, 1, '#fff6e0')
  text(p, Math.floor(w / 2) - 2, 3, '!', '#e8485a', 2)
}
