/** 氛围名称：同一间房，几套“皮肤” */
export type MoodName = 'cozyNight' | 'sunnyDay' | 'darkStudio' | 'manga'

export interface Mood {
  label: string
  lampOn: boolean
  /** lit：写实光照；toon：卡通着色，配合墨线与网点（见 scene/ink.ts） */
  render: 'lit' | 'toon'
  /** 卡通着色的明暗分级：背光、侧光、受光各占多少，只有 toon 用得到 */
  tones: number[]
  /** 雾：远处慢慢融进背景色 */
  fog: { near: number; far: number }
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
  /** 场景配色 */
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
  /** 窗外的景色，画在一张贴图上。ink 风格会再用墨色勾一遍轮廓 */
  sky: {
    style: 'paint' | 'ink'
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

export const moods: Record<MoodName, Mood> = {
  cozyNight: {
    label: '暖夜',
    lampOn: true,
    render: 'lit',
    tones: [],
    fog: { near: 13, far: 30 },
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
    lampOn: false,
    render: 'lit',
    tones: [],
    fog: { near: 13, far: 30 },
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
    label: '暗夜工作室',
    lampOn: true,
    render: 'lit',
    tones: [],
    fog: { near: 13, far: 30 },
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

  // 黑白漫画：只用灰阶，靠三级明暗、墨线和网点分出层次
  manga: {
    label: '漫画',
    lampOn: true,
    render: 'toon',
    tones: [0, 0.25, 1],
    fog: { near: 22, far: 60 },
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
}
