/** 氛围名称：同一间房，几套天色 */
export type MoodName = 'pixelDusk' | 'pixelNight' | 'pixelDay' | 'manga' | 'litDusk' | 'litNight' | 'litDay'
/** 渲染风格：pixel 像素（低分辨率 + 色板），toon 漫画（墨线 + 网点），lit 写实 */
export type StyleName = 'pixel' | 'toon' | 'lit'
/** 天色：每种风格下都有这几套 */
export type PaletteName = 'dusk' | 'night' | 'day'

/** 风格 × 天色 → 氛围。漫画只有一套，天色选哪个都是它 */
export const looks: Record<StyleName, Record<PaletteName, MoodName>> = {
  pixel: { dusk: 'pixelDusk', night: 'pixelNight', day: 'pixelDay' },
  toon: { dusk: 'manga', night: 'manga', day: 'manga' },
  lit: { dusk: 'litDusk', night: 'litNight', day: 'litDay' },
}

/**
 * 屋里的颜色。
 * 写的就是“环境光底下看到的样子”：朝前的面大约是原色，朝上的面更亮，灯照到的地方再往上加。
 */
export interface Colors {
  /** 画面外、房间上方的背景 */
  background: string
  wall: string
  /** 墙上压暗的颗粒 */
  wallSpeck: string
  /** 窗帘：暗、中、亮三种褶 */
  curtain: string[]
  /** 地板的几种木板 */
  floor: string[]
  floorSeam: string
  rug: string
  /** 地毯上的花纹：暗边、亮花、深线 */
  rugTrim: string[]
  /** 深色木家具的正面：柜身、桌腿、桌沿 */
  wood: string
  woodDark: string
  /** 木头朝上的面：柜顶、搁板，是一条亮边 */
  woodTop: string
  /** 桌面 */
  desk: string
  deskDark: string
  metal: string
  /** 窗框、显示器边框、搁板的支架 */
  frame: string
  /** 床垫朝上的面、面上的褶、侧面 */
  bed: string
  bedLight: string
  bedDark: string
  cushion: string
  cushionDark: string
  chair: string
  chairLight: string
  /** 桌上的红色小音箱 */
  accent: string
  plant: string
  plantDark: string
  plantLight: string
  pot: string
  flowers: string[]
  /** 屏幕没亮时的底色 */
  screen: string
  /** 显示器发出来的光 */
  glow: string
  led: string
  /** 桌上那台小仪器的荧光绿 */
  scope: string
  cat: string
}

/** 窗外的景色。高度都是窗外那张画片上的米数，越大越高 */
export interface View {
  /** 天空从上到下分成几档：[这一档的底边在多高, 颜色]，相邻两档之间用抖动过渡 */
  sky: [number, string][]
  /** 天顶的云：亮的一种和暗的一种，没有就是 null */
  cloud: string | null
  cloudDark: string | null
  /** 楼群上面那一圈没散掉的光 */
  haze: string | null
  /** 高楼：楼面、一层一层的楼板线、背光那一侧 */
  tower: string
  towerLine: string
  towerDark: string
  /** 中层的楼、更低一点的楼 */
  block: string
  blockDark: string
  low: string
  /** 没亮的窗 */
  windowDark: string
  /** 亮着的窗 */
  windows: string[]
  /** 一扇窗亮着的概率 */
  lit: number
  /** 霓虹招牌：粉、橙、青、黄、白 */
  signs: [string, string, string, string, string]
  /** 星星的数量 */
  stars: number
  /** 月亮或太阳：[颜色, 横向位置, 纵向位置]（0 到 1），null 表示没有 */
  orb: [string, number, number] | null
  moon: boolean
}

export interface Mood {
  label: string
  style: StyleName
  /** 一进来，顶灯是开着还是关着 */
  lampOn: boolean
  /** 卡通着色的明暗分级。像素和漫画用得到 */
  tones: number[]
  fog: { near: number; far: number }
  /** 轮廓线和折痕各把颜色往墨色里压多深（0 到 1） */
  ink: string
  line: number
  fold: number
  /** 顶灯关着时，屋里那些自己亮着的像素画整体乘的系数 */
  dim: number
  /** 页面浮层的配色（写进 CSS 变量） */
  ui: {
    bg: string
    fg: string
    panel: string
    panelFg: string
    accent: string
    onAccent: string
    panelAccent: string
    /** 悬停时套在家具外面的线框颜色 */
    hover: string
  }
  colors: Colors
  view: View
  /**
   * 灯光。点光源、聚光的强度单位是坎德拉，方向光不随距离衰减。
   * 环境光让屋里的东西大致原色显示，其余几盏只负责各自照亮的一小块
   */
  lights: {
    hemi: { sky: string; ground: string; intensity: number }
    /** 从窗外照进来的光：天光或太阳 */
    window: { color: string; intensity: number }
    /** 顶上那盏条形吊灯，朝下照 */
    ceiling: { color: string; intensity: number }
    /** 显示器照在桌面上的光 */
    screen: { color: string; intensity: number }
    /** 那块小红屏的光 */
    meter: { color: string; intensity: number }
  }
  /** 自己发光的东西比原本亮多少倍。超过 1 的部分会晕开成光 */
  glow: { screen: number; lamp: number; view: number; led: number; scope: number }
  /** 猫、椅子、摆件这些不受灯光影响的像素画整体乘的颜色 */
  sprite: string
}

/** 色板最多收多少个颜色，和 scene/pixel.ts 里的数组长度一致 */
export const MAX_SWATCHES = 128

/** 黄昏那一套窗外：天顶是薰衣草紫，中间一条很亮的粉，往下压成紫红。楼是靛蓝色 */
const DUSK_VIEW: View = {
  sky: [
    [2.52, '#8f95cc'],
    [2.07, '#9a90cc'],
    [1.96, '#c088ca'],
    [1.87, '#ec80c8'],
    [1.61, '#f583c8'],
    [1.49, '#e07fc0'],
    [1.36, '#bc74ba'],
    [1.23, '#9668ae'],
    [1.02, '#7a5ea4'],
    [0.69, '#5c5498'],
  ],
  cloud: '#a4a4dc',
  cloudDark: '#7c7fb8',
  haze: '#d186c7',
  tower: '#4c5194',
  towerLine: '#5f579f',
  towerDark: '#3e3f65',
  block: '#485685',
  blockDark: '#3a3f6c',
  low: '#2f2e4e',
  windowDark: '#3a3560',
  windows: ['#c9b4f0', '#f0a0d0', '#e8ecff', '#8fd0f0'],
  lit: 0.3,
  signs: ['#ff6aa8', '#f0a888', '#a8e0f0', '#f6d08a', '#fff2f8'],
  stars: 0,
  orb: null,
  moon: false,
}

const pixelAndManga: Record<'pixelDusk' | 'pixelNight' | 'pixelDay' | 'manga', Mood> = {
  // ---------- 像素风：黄昏（默认）----------
  // 屋里很暗，几乎都是剪影；亮的地方只有窗外、顶灯和屏幕
  pixelDusk: {
    label: '黄昏',
    style: 'pixel',
    lampOn: true,
    tones: [0, 0.2, 0.4, 0.55, 0.7, 0.82, 0.92, 1],
    fog: { near: 60, far: 120 },
    ink: '#0a0608',
    line: 0.28,
    fold: 0.1,
    dim: 0.72,
    ui: {
      bg: '#0b0707',
      fg: '#f2e6d4',
      panel: '#f6ead6',
      panelFg: '#261a1c',
      accent: '#f26aa8',
      onAccent: '#ffffff',
      panelAccent: '#b03868',
      hover: '#ffffff',
    },
    colors: {
      background: '#0b0707',
      wall: '#2a1a18',
      wallSpeck: '#241614',
      curtain: ['#1a0d0e', '#32161a', '#4a2226'],
      floor: ['#5e342a', '#523026', '#66382c', '#4a2a22'],
      floorSeam: '#1c0f0c',
      rug: '#6a4436',
      rugTrim: ['#3a2420', '#8c5a44', '#241612'],
      wood: '#2e1c1a',
      woodDark: '#1c100e',
      woodTop: '#8a5638',
      desk: '#84563c',
      deskDark: '#2a1814',
      metal: '#6a6a78',
      frame: '#141014',
      bed: '#4c3a3c',
      bedLight: '#5e4a4a',
      bedDark: '#1e1216',
      cushion: '#22422f',
      cushionDark: '#16301f',
      chair: '#121116',
      chairLight: '#26262e',
      accent: '#c8384a',
      plant: '#2c5a34',
      plantDark: '#1c3c22',
      plantLight: '#4a8a4c',
      pot: '#4a3030',
      flowers: ['#d8485a', '#f0ecec', '#e89ab8'],
      screen: '#0e0c12',
      glow: '#e8dcf4',
      led: '#ff4a4a',
      scope: '#c8f060',
      cat: '#d8905c',
    },
    view: DUSK_VIEW,
    lights: {
      hemi: { sky: '#ffffff', ground: '#dcd4d0', intensity: 3.3 },
      window: { color: '#c8a0f0', intensity: 1.2 },
      ceiling: { color: '#ffd9a0', intensity: 5.5 },
      screen: { color: '#efe2ff', intensity: 0.9 },
      meter: { color: '#ff6a6a', intensity: 0.3 },
    },
    glow: { screen: 1.15, lamp: 1.6, view: 1.25, led: 1.6, scope: 1.3 },
    sprite: '#ffffff',
  },

  // ---------- 像素风：夜晚 ----------
  pixelNight: {
    label: '夜晚',
    style: 'pixel',
    lampOn: true,
    tones: [0, 0.2, 0.4, 0.55, 0.7, 0.82, 0.92, 1],
    fog: { near: 60, far: 120 },
    ink: '#04040a',
    line: 0.28,
    fold: 0.1,
    dim: 0.6,
    ui: {
      bg: '#04050a',
      fg: '#e8ecf8',
      panel: '#eef0fa',
      panelFg: '#141830',
      accent: '#4ee8e0',
      onAccent: '#062a28',
      panelAccent: '#1a6c74',
      hover: '#ffffff',
    },
    colors: {
      background: '#04050a',
      wall: '#1c1822',
      wallSpeck: '#17141d',
      curtain: ['#120e16', '#221826', '#2e2234'],
      floor: ['#3e2c2c', '#362626', '#462e2c', '#302222'],
      floorSeam: '#120c0e',
      rug: '#3e3a58',
      rugTrim: ['#201e32', '#5c587e', '#16142a'],
      wood: '#221a1e',
      woodDark: '#141014',
      woodTop: '#6a5638',
      desk: '#46322e',
      deskDark: '#1e1416',
      metal: '#5a5c70',
      frame: '#0e0c12',
      bed: '#38343e',
      bedLight: '#46424c',
      bedDark: '#14121a',
      cushion: '#1c3430',
      cushionDark: '#122420',
      chair: '#0e0e14',
      chairLight: '#20202a',
      accent: '#a83046',
      plant: '#234430',
      plantDark: '#162c1e',
      plantLight: '#3a6a40',
      pot: '#3c2a30',
      flowers: ['#c03c50', '#dcdce4', '#cc86a8'],
      screen: '#0a0a10',
      glow: '#dcdcf8',
      led: '#ff4a4a',
      scope: '#a8e060',
      cat: '#c08458',
    },
    view: {
      sky: [
        [2.52, '#080a1e'],
        [2.07, '#0c1030'],
        [1.61, '#141a50'],
        [1.04, '#20245c'],
        [0.34, '#2a2864'],
      ],
      cloud: '#1c2250',
      cloudDark: '#0a0c24',
      haze: null,
      tower: '#22264e',
      towerLine: '#303462',
      towerDark: '#161834',
      block: '#1e2050',
      blockDark: '#151638',
      low: '#10102c',
      windowDark: '#1c1e48',
      windows: ['#ffe2a0', '#ffd0e0', '#a0f0f8', '#ffffff'],
      lit: 0.6,
      signs: ['#ff6aa8', '#f0a888', '#a8e0f0', '#f6e08a', '#fff2f8'],
      stars: 90,
      orb: ['#fff6d0', 0.74, 0.16],
      moon: true,
    },
    lights: {
      hemi: { sky: '#e8ecff', ground: '#b0aabc', intensity: 3.1 },
      window: { color: '#8098e8', intensity: 0.9 },
      ceiling: { color: '#ffd9a0', intensity: 5.5 },
      screen: { color: '#e6e6ff', intensity: 0.9 },
      meter: { color: '#ff6a6a', intensity: 0.3 },
    },
    glow: { screen: 1.2, lamp: 1.6, view: 1.25, led: 1.6, scope: 1.3 },
    sprite: '#e8e8f4',
  },

  // ---------- 像素风：白天 ----------
  // 顶灯关着，屋里的光全从窗外来
  pixelDay: {
    label: '白天',
    style: 'pixel',
    lampOn: false,
    tones: [0, 0.2, 0.4, 0.55, 0.7, 0.82, 0.92, 1],
    fog: { near: 60, far: 120 },
    ink: '#2a1c18',
    line: 0.22,
    fold: 0.08,
    dim: 0.92,
    ui: {
      bg: '#f2e6d4',
      fg: '#2d2a26',
      panel: '#fffaf1',
      panelFg: '#2d2a26',
      accent: '#e8734a',
      onAccent: '#ffffff',
      panelAccent: '#b4532c',
      hover: '#e8734a',
    },
    colors: {
      background: '#9fd4f0',
      wall: '#6a5048',
      wallSpeck: '#5e463e',
      curtain: ['#3a1c1e', '#5e3034', '#7a4044'],
      floor: ['#6a4a34', '#5e402c', '#745036', '#563a28'],
      floorSeam: '#2e1e14',
      rug: '#74503e',
      rugTrim: ['#3e2a22', '#a07050', '#2a1a14'],
      wood: '#3a2824',
      woodDark: '#241614',
      woodTop: '#8a6240',
      desk: '#6a4a38',
      deskDark: '#34201a',
      metal: '#6a6a78',
      frame: '#18141a',
      bed: '#5e4c4c',
      bedLight: '#6e5a58',
      bedDark: '#261a1c',
      cushion: '#2c4c38',
      cushionDark: '#1e3828',
      chair: '#16151a',
      chairLight: '#2a2a32',
      accent: '#c8384a',
      plant: '#34663c',
      plantDark: '#224a2a',
      plantLight: '#589a58',
      pot: '#563a38',
      flowers: ['#d8485a', '#f0ecec', '#e89ab8'],
      screen: '#0e0c12',
      glow: '#e8dcf4',
      led: '#ff4a4a',
      scope: '#c8f060',
      cat: '#d8905c',
    },
    view: {
      sky: [
        [2.52, '#3d94e4'],
        [1.79, '#62aef0'],
        [1.17, '#98ccf6'],
        [0.55, '#c8e4fa'],
        [-0.07, '#e2f0fc'],
      ],
      cloud: '#ffffff',
      cloudDark: '#c4daf0',
      haze: null,
      tower: '#7c8cb8',
      towerLine: '#94a2c8',
      towerDark: '#6674a0',
      block: '#94a2c4',
      blockDark: '#7c88ae',
      low: '#a8b4cc',
      windowDark: '#5c6c98',
      windows: ['#ffffff'],
      lit: 0.03,
      signs: ['#e8544a', '#f0a060', '#60c8e0', '#f0d080', '#ffffff'],
      stars: 0,
      orb: ['#fff8d8', 0.3, 0.1],
      moon: false,
    },
    lights: {
      hemi: { sky: '#ffffff', ground: '#c0b0a0', intensity: 3.1 },
      window: { color: '#fff0d8', intensity: 2.6 },
      ceiling: { color: '#ffd9a0', intensity: 0 },
      screen: { color: '#efe2ff', intensity: 0.6 },
      meter: { color: '#ff6a6a', intensity: 0.2 },
    },
    glow: { screen: 1.15, lamp: 1.6, view: 1.3, led: 1.6, scope: 1.3 },
    sprite: '#ffffff',
  },

  // ---------- 漫画：黑白的夜 ----------
  manga: {
    label: '暖夜',
    style: 'toon',
    lampOn: true,
    tones: [0, 0.35, 0.7, 1],
    fog: { near: 40, far: 90 },
    ink: '#141414',
    line: 0.4,
    fold: 0.12,
    dim: 0.8,
    ui: {
      bg: '#f6f3ea',
      fg: '#141414',
      panel: '#ffffff',
      panelFg: '#141414',
      accent: '#141414',
      onAccent: '#ffffff',
      panelAccent: '#141414',
      hover: '#8a8a8a',
    },
    colors: {
      background: '#f6f3ea',
      wall: '#ffffff',
      wallSpeck: '#f4f4f4',
      curtain: ['#3a3a3a', '#8a8a8a', '#aaaaaa'],
      floor: ['#e6e6e6', '#dedede', '#ececec', '#d8d8d8'],
      floorSeam: '#9a9a9a',
      rug: '#f0f0f0',
      rugTrim: ['#8a8a8a', '#5a5a5a', '#3a3a3a'],
      wood: '#f0f0f0',
      woodDark: '#a0a0a0',
      woodTop: '#5a5a5a',
      desk: '#e4e4e4',
      deskDark: '#8a8a8a',
      metal: '#b0b0b0',
      frame: '#2a2a2a',
      bed: '#dcdcdc',
      bedLight: '#c4c4c4',
      bedDark: '#7a7a7a',
      cushion: '#6a6a6a',
      cushionDark: '#4a4a4a',
      chair: '#1a1a1a',
      chairLight: '#5a5a5a',
      accent: '#3a3a3a',
      plant: '#6a6a6a',
      plantDark: '#3a3a3a',
      plantLight: '#a8a8a8',
      pot: '#8a8a8a',
      flowers: ['#2a2a2a', '#ffffff', '#b0b0b0'],
      screen: '#ffffff',
      glow: '#ffffff',
      led: '#1a1a1a',
      scope: '#1a1a1a',
      cat: '#c0c0c0',
    },
    view: {
      sky: [
        [2.52, '#8a8a8a'],
        [2.07, '#a2a2a2'],
        [1.61, '#c8c8c8'],
        [1.04, '#b0b0b0'],
        [0.34, '#8e8e8e'],
      ],
      cloud: '#d8d8d8',
      cloudDark: '#7a7a7a',
      haze: null,
      tower: '#5a5a5a',
      towerLine: '#7a7a7a',
      towerDark: '#3e3e3e',
      block: '#8e8e8e',
      blockDark: '#6c6c6c',
      low: '#3a3a3a',
      windowDark: '#2a2a2a',
      windows: ['#ffffff'],
      lit: 0.5,
      signs: ['#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff'],
      stars: 0,
      orb: ['#ffffff', 0.74, 0.16],
      moon: true,
    },
    lights: {
      hemi: { sky: '#ffffff', ground: '#bdbdbd', intensity: 3.4 },
      window: { color: '#ffffff', intensity: 1.6 },
      ceiling: { color: '#ffffff', intensity: 5.5 },
      screen: { color: '#ffffff', intensity: 0 },
      meter: { color: '#ffffff', intensity: 0 },
    },
    glow: { screen: 1, lamp: 1, view: 1, led: 1, scope: 1 },
    sprite: '#ffffff',
  },
}

/** 写实的三套直接用像素风的配色，只是改成平滑着色 */
const smooth = (mood: Mood, label: string): Mood => ({
  ...mood,
  label,
  style: 'lit',
  tones: [],
  fog: { near: 40, far: 100 },
  ink: '#141414',
})
export const moods: Record<MoodName, Mood> = {
  ...pixelAndManga,
  litDusk: smooth(pixelAndManga.pixelDusk, '黄昏'),
  litNight: smooth(pixelAndManga.pixelNight, '夜晚'),
  litDay: smooth(pixelAndManga.pixelDay, '白天'),
}
