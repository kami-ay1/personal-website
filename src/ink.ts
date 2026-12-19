/**
 * 页面里所有的"画"都在这里：图标、线稿场景、小头像。
 * 全部是 SVG，颜色跟着页面的墨色和纸色走（var(--ink)、var(--card)），所以换纸色、切夜间都不用改。
 */

/* ---------- 图标 ---------- */

export type IconName =
  | 'cursor'
  | 'edit'
  | 'moon'
  | 'sun'
  | 'colours'
  | 'effects'
  | 'type'
  | 'shape'
  | 'dice'
  | 'reset'
  | 'close'
  | 'code'
  | 'wrench'
  | 'cube'
  | 'pen'
  | 'mail'
  | 'arrow'

/** 图标里"留白"的部分。默认是纸色；放在实心黑底上时改成底色（见 .chip__icon--solid） */
const P = 'fill="var(--icon-paper, var(--card))"'
/** 实心的一小块墨 */
const K = 'fill="currentColor" stroke="none"'

/**
 * 自己画的墨线图标：24×24 的格子，2px 的墨线，和页面里的线稿场景是一路画法。
 * 大标题的胶囊、底部操作栏、页脚的按钮用的都是这一套。
 */
const ICONS: Record<IconName, string> = {
  // 浏览：一个指针
  cursor: `<path d="M6.2 3.4v15.2l4.2-4.3 2.7 5.9 3.1-1.4-2.7-5.8h5.9z" ${P}/>`,
  // 编辑：一支斜着的铅笔，笔尖是实的
  edit: `<path d="M15.2 4.2 19.8 8.8 8.6 20 3.6 20.4 4 15.4z" ${P}/><path d="M12.4 7 17 11.6M4 15.4l4.6 4.6"/><path d="M3.6 20.4l.15-1.9 1.9.15z" ${K}/>`,
  // 夜间：月牙加一颗小星
  moon: `<path d="M13.5 3.9A8.8 8.8 0 1 0 18.7 18.3A8.2 8.2 0 0 1 13.5 3.9z" ${P}/><path d="M6.4 4.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" ${K}/><circle cx="17" cy="8.6" r="1" ${K}/>`,
  // 日间
  sun: `<circle cx="12" cy="12" r="4.1" ${P}/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8"/>`,
  // 页面配色：从左到右三个圆，纸、网点、墨，就是这个站里的三种"颜色"
  colours: `<circle cx="5.8" cy="12" r="3.7" ${P}/><circle cx="12" cy="12" r="3.7" ${P}/><circle cx="12" cy="10.7" r=".8" ${K}/><circle cx="10.9" cy="12.9" r=".8" ${K}/><circle cx="13.1" cy="12.9" r=".8" ${K}/><circle cx="18.2" cy="12" r="3.7" ${K}/><circle cx="18.2" cy="12" r="3.7" fill="none" stroke="currentColor"/>`,
  // 效果：一大一小两颗四角星
  effects: `<path d="M10.6 3.4l1.9 5.3 5.3 1.9-5.3 1.9-1.9 5.3-1.9-5.3-5.3-1.9 5.3-1.9z" ${P}/><path d="M18.6 15l.95 2.25L21.8 18.2l-2.25.95-.95 2.25-.95-2.25-2.25-.95 2.25-.95z" ${K}/>`,
  // 字体：带衬线的 T
  type: `<path d="M5 4.8v2.8M19 4.8v2.8M5 6.2h14M12 6.2v13M8.8 19.2h6.4"/>`,
  // 形状：一个圆角方块和一个圆
  shape: `<rect x="3.6" y="3.6" width="10.6" height="10.6" rx="3.4" ${P}/><circle cx="15.4" cy="15.4" r="5" ${P}/>`,
  // 骰子
  dice: `<rect x="3.8" y="3.8" width="16.4" height="16.4" rx="4" ${P}/><circle cx="8.3" cy="8.3" r="1.55" ${K}/><circle cx="12" cy="12" r="1.55" ${K}/><circle cx="15.7" cy="15.7" r="1.55" ${K}/>`,
  // 恢复：转一圈的箭头
  reset: `<path d="M19.4 12.2A7.3 7.3 0 1 1 17.2 7"/><path d="M17.2 3.4v3.6h-3.6"/>`,
  close: `<path d="M6.8 6.8l10.4 10.4M17.2 6.8 6.8 17.2"/>`,
  // 网站：一个小窗口，里面是尖括号
  code: `<rect x="2.4" y="3.6" width="19.2" height="16.8" rx="2.8" ${P}/><path d="M2.6 8.2h18.8"/><circle cx="5.4" cy="5.9" r="1.1" ${K}/><circle cx="8.2" cy="5.9" r=".9" fill="none" stroke-width="1.3"/><circle cx="10.8" cy="5.9" r=".9" fill="none" stroke-width="1.3"/><path d="M9.4 11 7.2 14.6l2.2 3.6M14.6 11l2.2 3.6-2.2 3.6M13 10.2l-2 8.8"/>`,
  // 工具：一把扳手
  wrench: `<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" ${P}/>`,
  // 设计：一支钢笔尖，笔尖朝左下，中间一道墨缝和一个气孔
  pen: `<path d="M3.8 20.2 6 11.4 11.4 6a3.3 3.3 0 0 1 4.6 0l2 2a3.3 3.3 0 0 1 0 4.6L12.6 18z" ${P}/><path d="M3.8 20.2l6.6-6.6"/><circle cx="11.8" cy="12.2" r="1.15" ${K}/>`,
  // 界面：一个方块，右面涂实，左面排线
  cube: `<path d="M4.2 7.1 12 11.5v9.5l-7.8-4.4z" ${P}/><path d="M12 11.5 19.8 7.1v9.5L12 21z" fill="currentColor" stroke="currentColor"/><path d="M12 2.8 19.8 7.1 12 11.5 4.2 7.1z" ${P}/><path d="M6.4 11.3l5.6 3.2M6.4 13.5l5.6 3.2M6.4 15.7l4.3 2.5" stroke-width="1.1"/>`,
  mail: `<rect x="3" y="5" width="18" height="14" rx="2.6" ${P}/><path d="M4.2 7.2 12 13l7.8-5.8"/>`,
  arrow: `<path d="M7 17 17 7M9.4 7H17v7.6"/>`,
}

export const icon = (name: IconName, cls = ''): string =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`

/* ---------- 小头像和小配角 ---------- */

/** 访客头像：一个墨线画的笑脸 */
export const smiley = `<svg class="avatar" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="var(--card)" stroke="currentColor" stroke-width="2"/><circle cx="11" cy="13" r="1.9" fill="currentColor"/><circle cx="21" cy="13" r="1.9" fill="currentColor"/><path d="M10.5 19c1.6 2.4 3.4 3.5 5.5 3.5s3.9-1.1 5.5-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`

/**
 * 操作栏旁边的小配角。class 里带 is-asleep 时闭眼，带 is-glad 时张嘴。
 * 身体是工具层唯一的颜色（淡紫），和参考站一样。
 */
export const helperBody = `<svg class="helper__body" viewBox="0 0 40 40" aria-hidden="true">
  <path class="helper__foot" d="M11 34.5h18" fill="none" stroke="var(--helper-ink)" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M9 12.5 11 3l7.5 7M31 12.5 29 3l-7.5 7" fill="var(--helper)" stroke="var(--helper-ink)" stroke-width="1.8" stroke-linejoin="round"/>
  <rect x="4" y="9" width="32" height="26" rx="11" fill="var(--helper)" stroke="var(--helper-ink)" stroke-width="1.8"/>
  <g class="helper__eyes">
    <ellipse class="helper__open" cx="15" cy="19" r="2.1" fill="var(--helper-ink)"/>
    <ellipse class="helper__open" cx="25" cy="19" r="2.1" fill="var(--helper-ink)"/>
    <path class="helper__shut" d="M12.6 19.4q2.4 2.2 4.8 0M22.6 19.4q2.4 2.2 4.8 0" fill="none" stroke="var(--helper-ink)" stroke-width="1.6" stroke-linecap="round"/>
  </g>
  <path class="helper__mouth" d="M17.6 24.6q2.4 2 4.8 0" fill="none" stroke="var(--helper-ink)" stroke-width="1.6" stroke-linecap="round"/>
</svg>`

/* ---------- 线稿场景 ---------- */

const INK = 'var(--ink)'
const CARD = 'var(--card)'

/** 网点：gap 是点距，r 是点半径，opacity 越大越灰 */
const tone = (id: string, gap: number, r: number, opacity: number) =>
  `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse"><circle cx="${gap / 2}" cy="${gap / 2}" r="${r}" fill="currentColor" opacity="${opacity}"/></pattern>`

const frame = (fill = 'none') =>
  `<rect x="1.8" y="1.8" width="548.4" height="328.4" rx="14" fill="${fill}" stroke="${INK}" stroke-width="3.4"/>`

const bar = (x: number, y: number, w: number, h = 7, fill = INK) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}"/>`

function board(p: string) {
  const kpis: [number, string, string, number][] = [
    [150, '300+', '合作品牌', 30],
    [282, '18万', '导购', 30],
    [414, '6000万', '在线会员', 24],
  ]
  const bars = [34, 58, 46, 80, 64, 104, 88]
  return `
    ${tone(p + 'dots', 4.2, 0.9, 0.55)}
    ${frame(CARD)}
    <path d="M2 42h548M128 42v288" stroke="${INK}" stroke-width="2.4"/>
    <circle cx="22" cy="21" r="5.5" fill="${INK}"/>
    <circle cx="42" cy="21" r="5.5" fill="url(#${p}dots)" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="62" cy="21" r="5.5" fill="${CARD}" stroke="${INK}" stroke-width="1.8"/>
    <rect x="84" y="13" width="246" height="16" rx="8" fill="${INK}" opacity=".1"/>
    ${bar(16, 64, 84)}${bar(16, 78, 70)}${bar(16, 92, 92)}${bar(16, 106, 62)}
    <rect x="16" y="146" width="90" height="24" rx="12" fill="${INK}"/>
    <text x="61" y="163" text-anchor="middle" font-size="13" font-weight="700" fill="${CARD}">+ 新建</text>
    ${kpis
      .map(
        ([x, value, label, size]) => `
      <rect x="${x}" y="64" width="118" height="86" rx="12" fill="${CARD}" stroke="${INK}" stroke-width="2.4"/>
      <text x="${x + 14}" y="112" font-size="${size}" font-weight="700" fill="${INK}">${value}</text>
      <text x="${x + 14}" y="136" font-size="12" fill="${INK}" opacity=".55">${label}</text>`,
      )
      .join('')}
    <rect x="150" y="166" width="384" height="148" rx="12" fill="${CARD}" stroke="${INK}" stroke-width="2.4"/>
    ${bars
      .map((h, i) => `<rect x="${172 + i * 52}" y="${296 - h}" width="30" height="${h}" rx="5" fill="${i === 5 ? INK : CARD}" stroke="${INK}" stroke-width="2.4"/>`)
      .join('')}
    <polyline points="172,200 224,226 276,212 328,256 380,240 432,184 484,200" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <circle cx="224" cy="226" r="4" fill="${CARD}" stroke="${INK}" stroke-width="2"/>
    <circle cx="432" cy="184" r="4" fill="${CARD}" stroke="${INK}" stroke-width="2"/>`
}

function chat(p: string) {
  const bubbles: [number, number, number, number, 'l' | 'r'][] = [
    [206, 66, 318, 112, 'l'],
    [256, 128, 346, 164, 'r'],
    [206, 180, 336, 238, 'l'],
    [256, 250, 346, 276, 'r'],
  ]
  return `
    ${tone(p + 'dots', 5, 0.8, 0.3)}
    ${tone(p + 'fill', 4, 0.7, 0.7)}
    ${frame(CARD)}
    <rect x="4" y="4" width="544" height="324" fill="url(#${p}dots)"/>
    ${frame()}
    <rect x="186" y="14" width="180" height="304" rx="30" fill="${CARD}" stroke="${INK}" stroke-width="3.2"/>
    <rect x="246" y="28" width="60" height="12" rx="6" fill="${INK}"/>
    ${bubbles
      .map(([x0, y0, x1, y1, side]) => {
        const r = 14
        const tail =
          side === 'l'
            ? `<path d="M${x0 + 12} ${y1 - 1}L${x0 + 2} ${y1 + 12}L${x0 + 26} ${y1 - 1}Z" fill="${CARD}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`
            : `<path d="M${x1 - 12} ${y1 - 1}L${x1 - 2} ${y1 + 12}L${x1 - 26} ${y1 - 1}Z" fill="${INK}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`
        const body =
          side === 'l'
            ? `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="${r}" fill="${CARD}"/>
               <rect x="${x0 + 3}" y="${y0 + 3}" width="${x1 - x0 - 6}" height="${y1 - y0 - 6}" rx="${r - 3}" fill="url(#${p}fill)"/>
               <rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="${r}" fill="none" stroke="${INK}" stroke-width="2.4"/>`
            : `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="${r}" fill="${INK}"/>`
        const lines =
          side === 'r'
            ? y1 - y0 > 40
              ? bar(x0 + 12, y0 + 12, x1 - x0 - 24, 6, CARD) + bar(x0 + 12, y0 + 30, x1 - x0 - 44, 6, CARD)
              : bar(x0 + 12, y0 + 10, x1 - x0 - 24, 6, CARD)
            : ''
        return tail + body + lines
      })
      .join('')}
    <rect x="206" y="280" width="140" height="26" rx="13" fill="${CARD}" stroke="${INK}" stroke-width="2.4"/>
    <rect x="322" y="284" width="20" height="18" rx="9" fill="${INK}"/>`
}

/** 低代码装修编辑器：左边物料，中间画布，右边属性面板 */
function editor(p: string) {
  const box = (x: number, y: number, w: number, h: number, fill = CARD, r = 9) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${INK}" stroke-width="2.4"/>`
  /** 属性面板里一行灰一点的小字 */
  const hint = (x: number, y: number, w: number) => `<g opacity=".42">${bar(x, y, w, 5)}</g>`
  const materials = [0, 1, 2, 3]
    .map(
      (k) => `${box(16, 78 + k * 50, 96, 40)}
      <rect x="26" y="${88 + k * 50}" width="20" height="20" rx="5" fill="${k === 1 ? `url(#${p}dots)` : CARD}" stroke="${INK}" stroke-width="1.8"/>
      ${bar(54, 93 + k * 50, 44)}${hint(54, 103 + k * 50, 30)}`,
    )
    .join('')
  return `
    ${tone(p + 'dots', 4.2, 0.9, 0.5)}
    ${tone(p + 'fill', 4, 0.7, 0.6)}
    ${frame(CARD)}
    <path d="M2 42h548M128 42v290M424 42v290" stroke="${INK}" stroke-width="2.4"/>
    <circle cx="22" cy="21" r="5.5" fill="${INK}"/>
    <circle cx="42" cy="21" r="5.5" fill="url(#${p}dots)" stroke="${INK}" stroke-width="1.8"/>
    <circle cx="62" cy="21" r="5.5" fill="${CARD}" stroke="${INK}" stroke-width="1.8"/>
    ${bar(16, 60, 64)}
    ${materials}
    ${box(142, 58, 268, 262)}
    <rect x="156" y="72" width="240" height="86" rx="8" fill="url(#${p}fill)"/>
    <circle cx="352" cy="98" r="12" fill="${CARD}"/>
    <path d="M156 158v-28l44-32 46 32 40-24 58 40 52-26v38z" fill="${CARD}" opacity=".88"/>
    ${box(156, 170, 112, 92)}
    <rect x="168" y="182" width="88" height="44" rx="5" fill="url(#${p}dots)"/>
    ${bar(168, 238, 60)}${hint(168, 250, 36)}
    ${box(284, 170, 112, 92)}
    <rect x="296" y="182" width="88" height="44" rx="5" fill="url(#${p}fill)"/>
    ${bar(296, 238, 60)}${hint(296, 250, 36)}
    ${box(156, 274, 240, 32)}
    <rect x="166" y="280" width="20" height="20" rx="5" fill="url(#${p}dots)" stroke="${INK}" stroke-width="1.8"/>
    ${bar(194, 288, 120)}
    ${bar(438, 60, 70)}
    ${box(438, 74, 100, 28, CARD, 7)}
    ${bar(450, 85, 44)}
    <path d="M518 84l5 6 5-6" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    ${bar(438, 118, 70)}
    ${box(438, 130, 100, 24, `url(#${p}dots)`, 12)}
    <circle cx="522" cy="142" r="8" fill="${INK}"/>
    ${bar(438, 174, 70)}
    ${box(438, 186, 47, 30, INK, 7)}${box(491, 186, 47, 30)}
    ${bar(438, 232, 70)}
    ${box(438, 244, 100, 26, CARD, 6)}
    ${hint(448, 255, 56)}
    ${box(438, 282, 100, 30, INK, 9)}
    <text x="488" y="302" text-anchor="middle" font-size="13" font-weight="700" fill="${CARD}">保存</text>`
}

/** 生成一个线稿场景。p 是 id 前缀，页面上同时有多个场景时不能重名 */
export const scene = (name: 'board' | 'chat' | 'editor', p: string): string => {
  const body = { board, chat, editor }[name](p)
  return `<svg class="scene" viewBox="0 0 552 332" role="img" aria-label="项目界面线稿">${body}</svg>`
}
