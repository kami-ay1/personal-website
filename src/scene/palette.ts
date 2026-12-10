import { Color } from 'three'

/** 氛围名称：同一间房，几套“皮肤” */
export type MoodName = 'pixelNight' | 'pixelDay' | 'pixelNeon' | 'manga' | 'cozyNight' | 'sunnyDay' | 'darkStudio'
/** 渲染风格：pixel 像素（低分辨率 + 色板），toon 漫画（墨线 + 网点），lit 写实 */
export type StyleName = 'pixel' | 'toon' | 'lit'
/** 配色：每种风格下都有这几套，像素风里就是换色板 */
export type PaletteName = 'night' | 'day' | 'neon'

/** 风格 × 配色 → 氛围。漫画只有一套，配色选哪个都是它 */
export const looks: Record<StyleName, Record<PaletteName, MoodName>> = {
  pixel: { night: 'pixelNight', day: 'pixelDay', neon: 'pixelNeon' },
  toon: { night: 'manga', day: 'manga', neon: 'manga' },
  lit: { night: 'cozyNight', day: 'sunnyDay', neon: 'darkStudio' },
}

export interface Mood {
  label: string
  style: StyleName
  lampOn: boolean
  /** 卡通着色的明暗分级：背光、侧光、受光各占多少。像素和漫画用得到 */
  tones: number[]
  /** 雾：远处慢慢融进背景色 */
  fog: { near: number; far: number }
  /** 描边用的墨色 */
  ink: string
  /** 像素风色板里一定要有的颜色：高光、星星这类不受光照的东西 */
  swatches: string[]
  /** 页面浮层的配色（写进 CSS 变量） */
  ui: {
    bg: string
    ink: string
    paper: string
    panelInk: string
    accent: string
    panelAccent: string
    onAccent: string
    /** 悬停时套在家具外面的线框颜色 */
    hover: string
  }
  /** 场景配色。像素风里相近的颜色故意共用同一个值，色板才小得起来 */
  colors: {
    background: string
    wall: string
    wallTrim: string
    floor: string
    floorStripe: string
    wood: string
    woodDark: string
    fabric: string
    pillow: string
    accent: string
    plant: string
    pot: string
    screen: string
    glow: string
    rug: string
    rugBlob: string[]
    metal: string
    frame: string
    books: string[]
    cat: string
  }
  /** 窗外的景色，画在一张贴图上 */
  sky: {
    /** paint 平涂，ink 加墨线勾边，pixel 小画布像素图 */
    style: 'paint' | 'ink' | 'pixel'
    stars: boolean
    top: string
    bottom: string
    ground: string
    orb: string | null
    orbGlow: string
    clouds: string | null
    city: string | null
    cityWindows: string
    hills: string | null
  }
  /** 灯光。点光源强度单位是坎德拉，方向光不随距离衰减 */
  lights: {
    hemi: { sky: string; ground: string; intensity: number }
    sun: { color: string; intensity: number; position: [number, number, number] }
    fill: { color: string; intensity: number; position: [number, number, number] }
    lamp: { color: string; intensity: number }
    monitor: { color: string; intensity: number }
    accents: { color: string; intensity: number; position: [number, number, number]; distance: number }[]
  }
  /** 自发光强度 */
  emissive: { screen: number; lamp: number; neon: number }
}

/** 色板最多收多少个颜色，和 scene/pixel.ts 里的数组长度一致 */
export const MAX_SWATCHES = 128

/** 离灯近、会被灯照亮的物体。只有它们需要“被灯照亮”的颜色 */
const NEAR_LAMP = new Set(['wall', 'wallTrim', 'floor', 'floorStripe', 'wood', 'woodDark', 'pillow', 'fabric', 'pot', 'rugBlob'])
/** 窗外的光落得到的地方 */
const IN_DAYLIGHT = new Set(['floor', 'floorStripe', 'pillow', 'rugBlob'])
/** 不受光的像素画（显示器、墙上的画）和页面背景，直接用本色 */
const UNLIT = new Set(['background', 'pillow', 'accent', 'plant', 'glow', 'screen', 'rugBlob'])

/**
 * 像素风的色板不是手写的：场景里每个颜色在背光、侧光、受光三档下各是什么样，
 * 被灯照亮、被窗外的光照亮后又是什么样，算出来收在一起。
 * 画面上的颜色量化时正好能落回色板，每个面就是一块干净的纯色。
 */
export function pixelPalette(mood: Mood): string[] {
  const { hemi, fill, lamp, sun } = mood.lights
  // 卡通材质里，光对颜色的作用就是乘上“光强 / π”
  const ambient = new Color(hemi.sky).multiplyScalar(hemi.intensity / Math.PI)
  const key = new Color(fill.color).multiplyScalar(fill.intensity / Math.PI)
  const bulb = new Color(lamp.color).multiplyScalar(lamp.intensity / Math.PI)
  const daylight = new Color(sun.color).multiplyScalar(sun.intensity / Math.PI)
  const lit = ambient.clone().add(key)
  const swatches: Color[] = []

  const add = (color: Color) => {
    const next = color.clone()
    next.r = Math.min(1, next.r)
    next.g = Math.min(1, next.g)
    next.b = Math.min(1, next.b)
    // 和已经收下的颜色很接近就不重复收
    const near = swatches.some((seen) => Math.abs(seen.r - next.r) + Math.abs(seen.g - next.g) + Math.abs(seen.b - next.b) < 0.08)
    if (!near) swatches.push(next)
  }

  for (const hex of mood.swatches) add(new Color(hex))
  const sky = mood.sky
  for (const hex of [sky.top, sky.bottom, sky.ground, sky.orb, sky.clouds, sky.hills, sky.city, sky.cityWindows]) {
    if (hex) add(new Color(hex))
  }

  // 背光、侧光、受光
  const levels = mood.tones.map((tone) => ambient.clone().add(key.clone().multiplyScalar(tone)))
  const counted = new Set<string>()
  for (const [name, value] of Object.entries(mood.colors)) {
    for (const hex of Array.isArray(value) ? value : [value]) {
      const albedo = new Color(hex)
      // 同一个颜色出现在好几样东西上，三档明暗只算一次
      if (!counted.has(hex)) {
        counted.add(hex)
        for (const level of levels) add(albedo.clone().multiply(level))
      }
      // 被灯照亮只取近、远两档：档数一多，交界处的抖动花纹会连成一片杂色
      if (NEAR_LAMP.has(name)) {
        for (const level of levels.slice(1)) {
          for (const strength of [0.5, 1.5]) add(albedo.clone().multiply(level.clone().add(bulb.clone().multiplyScalar(strength))))
        }
      }
      if (IN_DAYLIGHT.has(name)) add(albedo.clone().multiply(lit.clone().add(daylight)))
      if (UNLIT.has(name)) add(albedo.clone())
    }
  }
  return swatches.slice(0, MAX_SWATCHES).map((color) => `#${color.getHexString()}`)
}

export const moods: Record<MoodName, Mood> = {
  // ---------- 像素风 ----------
  // 主光从正上方偏前打下来：顶面最亮，正面居中，侧面最暗，每个物体正好三种颜色
  pixelNight: {
    label: '暖夜',
    style: 'pixel',
    lampOn: true,
    tones: [0, 0.45, 1],
    fog: { near: 40, far: 90 },
    ink: '#15132a',
    swatches: ['#ffffff'],
    ui: {
      bg: '#15132a',
      ink: '#fff4d6',
      paper: '#232047',
      panelInk: '#fff4d6',
      accent: '#ffcf5c',
      panelAccent: '#ffcf5c',
      onAccent: '#15132a',
      hover: '#ffffff',
    },
    colors: {
      background: '#15132a',
      wall: '#f2e6c8',
      wallTrim: '#f2e6c8',
      floor: '#c98b5a',
      floorStripe: '#b9784a',
      wood: '#e3a565',
      woodDark: '#8f5a35',
      fabric: '#e8964f',
      pillow: '#fff3dc',
      accent: '#ffb547',
      plant: '#6cc45a',
      pot: '#e8964f',
      screen: '#15132a',
      glow: '#8ff3e6',
      rug: '#fff3dc',
      rugBlob: ['#e8964f', '#4a5aa8'],
      metal: '#aeb6cc',
      frame: '#8f5a35',
      books: ['#ef6351', '#5b9bd5', '#f2c14e', '#6cc45a', '#a77bd6', '#fff3dc'],
      cat: '#f0a05a',
    },
    sky: {
      style: 'pixel',
      stars: true,
      top: '#0c1030',
      bottom: '#27367a',
      ground: '#0a0d24',
      orb: '#fff3c4',
      orbGlow: 'rgba(0, 0, 0, 0)',
      clouds: null,
      city: null,
      cityWindows: '#ffe9a8',
      hills: null,
    },
    lights: {
      hemi: { sky: '#5a6ab8', ground: '#5a6ab8', intensity: 1.05 },
      sun: { color: '#b8c4ff', intensity: 2.2, position: [1.2, 4.4, -8] },
      fill: { color: '#b8c4ff', intensity: 2.3, position: [0, 8, 2] },
      lamp: { color: '#ffb347', intensity: 9 },
      monitor: { color: '#8ff3e6', intensity: 0 },
      accents: [],
    },
    emissive: { screen: 0, lamp: 0.6, neon: 0 },
  },

  pixelDay: {
    label: '晴日',
    style: 'pixel',
    lampOn: false,
    tones: [0, 0.45, 1],
    fog: { near: 40, far: 90 },
    ink: '#2b1d2e',
    swatches: ['#ffffff'],
    ui: {
      bg: '#7fc3ec',
      ink: '#2b1d2e',
      paper: '#fff6dc',
      panelInk: '#2b1d2e',
      accent: '#e8734a',
      panelAccent: '#b4532c',
      onAccent: '#fff6dc',
      hover: '#ffffff',
    },
    colors: {
      background: '#7fc3ec',
      wall: '#fff3da',
      wallTrim: '#fff3da',
      floor: '#e6b877',
      floorStripe: '#d9a866',
      wood: '#e8b071',
      woodDark: '#a86a3c',
      fabric: '#8fd18a',
      pillow: '#fffaf0',
      accent: '#f28c4b',
      plant: '#6cc45a',
      pot: '#f28c4b',
      screen: '#2b2f3a',
      glow: '#8ff0e8',
      rug: '#fffaf0',
      rugBlob: ['#f28c4b', '#4a90d9'],
      metal: '#c2c8d8',
      frame: '#a86a3c',
      books: ['#e8544a', '#4a8fd9', '#f5c542', '#6cc45a', '#9a6fd0', '#fffaf0'],
      cat: '#f0a05a',
    },
    sky: {
      style: 'pixel',
      stars: false,
      top: '#3d9ee8',
      bottom: '#a8dcf5',
      ground: '#7fbf5a',
      orb: '#ffe45c',
      orbGlow: 'rgba(0, 0, 0, 0)',
      clouds: '#ffffff',
      city: null,
      cityWindows: '#ffffff',
      hills: '#5aa84a',
    },
    lights: {
      hemi: { sky: '#ffffff', ground: '#ffffff', intensity: 0.75 },
      sun: { color: '#fff1cf', intensity: 5, position: [1.2, 4.4, -8] },
      fill: { color: '#fff6e6', intensity: 2.39, position: [0, 8, 2] },
      lamp: { color: '#ffb347', intensity: 8 },
      monitor: { color: '#8ff3e6', intensity: 0 },
      accents: [],
    },
    emissive: { screen: 0, lamp: 0.5, neon: 0 },
  },

  pixelNeon: {
    label: '暗夜',
    style: 'pixel',
    lampOn: true,
    tones: [0, 0.45, 1],
    fog: { near: 40, far: 90 },
    ink: '#07050f',
    swatches: ['#ffffff'],
    ui: {
      bg: '#0d0a1e',
      ink: '#ece9ff',
      paper: '#1c1638',
      panelInk: '#ece9ff',
      accent: '#40f0e8',
      panelAccent: '#40f0e8',
      onAccent: '#062a28',
      hover: '#ffffff',
    },
    colors: {
      background: '#0d0a1e',
      wall: '#4a4270',
      wallTrim: '#6a5f9a',
      floor: '#3a2a4a',
      floorStripe: '#33243f',
      wood: '#7a5aa0',
      woodDark: '#3d2d5c',
      fabric: '#4a3f78',
      pillow: '#c94a9a',
      accent: '#ff7ad9',
      plant: '#3fae8a',
      pot: '#c94a9a',
      screen: '#0d0a1e',
      glow: '#40f0e8',
      rug: '#4a3f78',
      rugBlob: ['#c94a9a', '#40f0e8'],
      metal: '#8a8aa8',
      frame: '#3d2d5c',
      books: ['#40f0e8', '#ff3d9a', '#b388ff', '#ffd98a', '#ff7ad9', '#e8e8ff'],
      cat: '#e8b04a',
    },
    sky: {
      style: 'pixel',
      stars: true,
      top: '#070418',
      bottom: '#1c1450',
      ground: '#05030f',
      orb: null,
      orbGlow: 'rgba(0, 0, 0, 0)',
      clouds: null,
      city: '#120e2e',
      cityWindows: '#ffd98a',
      hills: null,
    },
    lights: {
      hemi: { sky: '#8a6ad8', ground: '#8a6ad8', intensity: 1.25 },
      sun: { color: '#7a5ad8', intensity: 1.2, position: [0.4, 6, -8] },
      fill: { color: '#c0a0ff', intensity: 2.2, position: [0, 8, 2] },
      lamp: { color: '#ffa04a', intensity: 8 },
      monitor: { color: '#40f0e8', intensity: 3 },
      accents: [
        { color: '#ff2d9a', intensity: 3.5, position: [1.6, 0.12, -1.2], distance: 3 },
        { color: '#30e8e0', intensity: 4, position: [-2.05, 2.0, -2.2], distance: 3 },
      ],
    },
    emissive: { screen: 1.5, lamp: 0.6, neon: 2.5 },
  },

  // ---------- 漫画 ----------
  manga: {
    label: '暖夜',
    style: 'toon',
    lampOn: true,
    tones: [0, 0.25, 1],
    fog: { near: 22, far: 60 },
    ink: '#141414',
    swatches: [],
    ui: {
      bg: '#f6f3ea',
      ink: '#141414',
      paper: '#ffffff',
      panelInk: '#141414',
      accent: '#141414',
      panelAccent: '#141414',
      onAccent: '#ffffff',
      hover: '#8a8a8a',
    },
    colors: {
      background: '#f6f3ea',
      wall: '#ffffff',
      wallTrim: '#ffffff',
      floor: '#f0f0f0',
      floorStripe: '#e2e2e2',
      wood: '#f7f7f7',
      woodDark: '#9a9a9a',
      fabric: '#ffffff',
      pillow: '#dcdcdc',
      accent: '#c4c4c4',
      plant: '#8a8a8a',
      pot: '#d0d0d0',
      screen: '#ffffff',
      glow: '#ffffff',
      rug: '#ffffff',
      rugBlob: ['#a0a0a0', '#3a3a3a', '#a0a0a0'],
      metal: '#b0b0b0',
      frame: '#3a3a3a',
      books: ['#ffffff', '#c4c4c4', '#8a8a8a', '#e6e6e6', '#a0a0a0', '#666666', '#d2d2d2'],
      cat: '#d6d6d6',
    },
    sky: {
      style: 'ink',
      stars: false,
      top: '#a8a8a8',
      bottom: '#e8e8e8',
      ground: '#cfcfcf',
      orb: '#ffffff',
      orbGlow: 'rgba(0, 0, 0, 0)',
      clouds: '#ffffff',
      city: null,
      cityWindows: '#ffffff',
      hills: '#bdbdbd',
    },
    // 主光从观众这一侧打过来：朝前的面留白，侧面和左墙落进阴影，窗外的光在地上留下一块亮斑
    lights: {
      hemi: { sky: '#ffffff', ground: '#bdbdbd', intensity: 1.3 },
      sun: { color: '#ffffff', intensity: 3.6, position: [1.2, 4.4, -8] },
      fill: { color: '#ffffff', intensity: 2.8, position: [0, 2.5, 9] },
      lamp: { color: '#ffffff', intensity: 3.5 },
      monitor: { color: '#ffffff', intensity: 0 },
      accents: [],
    },
    emissive: { screen: 0, lamp: 0.7, neon: 0 },
  },

  // ---------- 写实 ----------
  cozyNight: {
    label: '暖夜',
    style: 'lit',
    lampOn: true,
    tones: [],
    fog: { near: 13, far: 30 },
    ink: '#141414',
    swatches: [],
    ui: {
      bg: '#131b33',
      ink: '#f3ecdf',
      paper: '#f6efe2',
      panelInk: '#1f2440',
      accent: '#f0a04b',
      panelAccent: '#b4571a',
      onAccent: '#1f2440',
      hover: '#f0a04b',
    },
    colors: {
      background: '#131b33',
      wall: '#2d3554',
      wallTrim: '#e9e2d6',
      floor: '#8a5a3c',
      floorStripe: '#7c4f34',
      wood: '#b97a44',
      woodDark: '#74472a',
      fabric: '#efe3cf',
      pillow: '#f6ecdc',
      accent: '#ffb347',
      plant: '#4f8f5f',
      pot: '#ddd6ca',
      screen: '#1d2a33',
      glow: '#9fe6e3',
      rug: '#efe3d0',
      rugBlob: ['#e8944a', '#33406b', '#e8944a'],
      metal: '#9a9da8',
      frame: '#c58a52',
      books: ['#e8944a', '#7fa7d9', '#c9575a', '#6fae7a', '#e9d9a8', '#8d7bc4', '#f3ecdf'],
      cat: '#e8853a',
    },
    sky: {
      style: 'paint',
      stars: false,
      top: '#0e1738',
      bottom: '#2b4180',
      ground: '#0b1128',
      orb: '#ffe9a8',
      orbGlow: 'rgba(255, 233, 168, 0.35)',
      clouds: '#8fa3d9',
      city: null,
      cityWindows: '#ffe9a8',
      hills: null,
    },
    lights: {
      hemi: { sky: '#7c8bd0', ground: '#2a2030', intensity: 0.9 },
      sun: { color: '#a9bdff', intensity: 2.4, position: [0.4, 6, -8] },
      fill: { color: '#8f9fd8', intensity: 0.55, position: [4, 6, 6] },
      lamp: { color: '#ffb060', intensity: 16 },
      monitor: { color: '#8fe3e6', intensity: 3 },
      accents: [],
    },
    emissive: { screen: 1.1, lamp: 1.6, neon: 0 },
  },

  sunnyDay: {
    label: '晴日',
    style: 'lit',
    lampOn: false,
    tones: [],
    fog: { near: 13, far: 30 },
    ink: '#141414',
    swatches: [],
    ui: {
      bg: '#f3e6d4',
      ink: '#2d2a26',
      paper: '#fffaf1',
      panelInk: '#2d2a26',
      accent: '#c86f45',
      panelAccent: '#b4532c',
      onAccent: '#fff8ef',
      hover: '#c86f45',
    },
    colors: {
      background: '#f3e6d4',
      wall: '#f6efe0',
      wallTrim: '#e6d6bf',
      floor: '#e2c089',
      floorStripe: '#d6b37a',
      wood: '#d9ab6a',
      woodDark: '#b98a4e',
      fabric: '#a9c29b',
      pillow: '#f3ead6',
      accent: '#d98a5f',
      plant: '#6fae7a',
      pot: '#d9825a',
      screen: '#2b2f33',
      glow: '#bfe9ff',
      rug: '#dcae78',
      rugBlob: ['#cf9a5e', '#cf9a5e', '#cf9a5e'],
      metal: '#c9c9c9',
      frame: '#d9ab6a',
      books: ['#d98a5f', '#8fb3d9', '#c9575a', '#6fae7a', '#e9d9a8', '#8d7bc4', '#f3ead6'],
      cat: '#e8853a',
    },
    sky: {
      style: 'paint',
      stars: false,
      top: '#7fc3ec',
      bottom: '#cfeaf7',
      ground: '#b9d9a6',
      orb: '#fff3b0',
      orbGlow: 'rgba(255, 243, 176, 0.45)',
      clouds: '#ffffff',
      city: null,
      cityWindows: '#fff3b0',
      hills: '#a8cfa0',
    },
    lights: {
      hemi: { sky: '#ffffff', ground: '#d9c7a8', intensity: 2.0 },
      sun: { color: '#fff1cf', intensity: 6, position: [1.2, 4.4, -8] },
      fill: { color: '#fff6e6', intensity: 0.9, position: [4, 6, 6] },
      lamp: { color: '#ffb060', intensity: 10 },
      monitor: { color: '#8fe3e6', intensity: 0 },
      accents: [],
    },
    emissive: { screen: 0, lamp: 1.2, neon: 0 },
  },

  darkStudio: {
    label: '暗夜',
    style: 'lit',
    lampOn: true,
    tones: [],
    fog: { near: 13, far: 30 },
    ink: '#141414',
    swatches: [],
    ui: {
      bg: '#0c0c12',
      ink: '#ece9f3',
      paper: '#1c1c27',
      panelInk: '#ece9f3',
      accent: '#4de9e0',
      panelAccent: '#4de9e0',
      onAccent: '#062a28',
      hover: '#4de9e0',
    },
    colors: {
      background: '#0c0c12',
      wall: '#22222e',
      wallTrim: '#3a3a4a',
      floor: '#3a2721',
      floorStripe: '#32201b',
      wood: '#9a6238',
      woodDark: '#4a3324',
      fabric: '#3d3d4c',
      pillow: '#b3366b',
      accent: '#ff9a3c',
      plant: '#3f8f6b',
      pot: '#343442',
      screen: '#0f1a1c',
      glow: '#38e8e0',
      rug: '#4a2570',
      rugBlob: ['#6a3398', '#6a3398', '#6a3398'],
      metal: '#7a7a88',
      frame: '#3d3d4c',
      books: ['#38e8e0', '#ff2d9a', '#ff9a3c', '#4a7bd9', '#8d7bc4', '#ece9f3', '#4a9a6a'],
      cat: '#d8a05a',
    },
    sky: {
      style: 'paint',
      stars: false,
      top: '#070a18',
      bottom: '#1c2750',
      ground: '#0a0d1a',
      orb: null,
      orbGlow: 'rgba(0, 0, 0, 0)',
      clouds: null,
      city: '#0e1226',
      cityWindows: '#ffd98a',
      hills: null,
    },
    lights: {
      hemi: { sky: '#4a5288', ground: '#1a1020', intensity: 0.6 },
      sun: { color: '#5a6ab0', intensity: 0.8, position: [0.4, 6, -8] },
      fill: { color: '#6a6a9a', intensity: 0.3, position: [4, 6, 6] },
      lamp: { color: '#ffa04a', intensity: 14 },
      monitor: { color: '#40f0e8', intensity: 4 },
      accents: [
        { color: '#ff2d9a', intensity: 3.5, position: [1.6, 0.12, -1.2], distance: 3 },
        { color: '#30e8e0', intensity: 4, position: [-2.05, 2.0, -2.2], distance: 3 },
      ],
    },
    emissive: { screen: 1.8, lamp: 1.6, neon: 3 },
  },
}
