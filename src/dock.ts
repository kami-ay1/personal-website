/**
 * 操作栏（工具层）。
 * 照着参考站的逻辑：浏览 / 编辑切换、夜间切换、工具栏（页面配色、效果、字体、形状、随机骰子）、
 * 恢复默认、会打字说话的小配角。编辑模式下可以点选页面上带 data-edit 的东西，选中框会框出来。
 * 改过的设置记在浏览器里，下次打开还是这样。
 */
import { helperBody, icon, type IconName } from './ink'

type PaletteId = 'plain' | 'grey' | 'cream' | 'ink' | 'night'
type FontId = '' | 'huangyou' | 'kuaile' | 'hand'
type PanelId = 'colours' | 'effects' | 'type' | 'shape'
type Mode = 'view' | 'edit'

interface Palette {
  name: string
  paper: string
  ink: string
  quiet: string
  screen: string
  card: string
  /** 深色纸。选了它就等于开了夜间模式 */
  dark: boolean
}

interface Font {
  name: string
  css: string
  note: string
}

export interface Settings {
  palette: PaletteId
  bg: 'blank' | 'dots' | 'grid'
  bgSize: number
  bend: boolean
  reach: number
  tone: boolean
  misprint: boolean
  motion: boolean
  sound: boolean
  font: FontId
  fontSize: number
  tracking: number
  radius: number
  smooth: number
}

const KEY = 'kami-site:settings'

/* ---------- 纸色和字体 ---------- */

const PALETTES: Record<PaletteId, Palette> = {
  plain: { name: '白纸', paper: '#fbfaf6', ink: '#141414', quiet: '#8a8a85', screen: '#efebe1', card: '#fffdf8', dark: false },
  grey: { name: '铅灰', paper: '#eceef0', ink: '#14171a', quiet: '#7d838a', screen: '#dbe0e5', card: '#f8fafb', dark: false },
  cream: { name: '米纸', paper: '#f5efe2', ink: '#1c1812', quiet: '#8d8270', screen: '#e9e0cc', card: '#fffaf0', dark: false },
  ink: { name: '墨纸', paper: '#121212', ink: '#f1f1ee', quiet: '#8b8e8b', screen: '#1b1b1c', card: '#272728', dark: true },
  night: { name: '夜蓝', paper: '#0f1318', ink: '#e9eef3', quiet: '#8a929b', screen: '#171d25', card: '#202833', dark: true },
}

/** 月亮按钮：从浅色纸换到对应的深色纸，再点回来 */
const NIGHT_OF: Record<PaletteId, PaletteId> = { plain: 'ink', grey: 'night', cream: 'ink', ink: 'ink', night: 'night' }
const DAY_OF: Record<PaletteId, PaletteId> = { plain: 'plain', grey: 'grey', cream: 'cream', ink: 'plain', night: 'grey' }

const FONTS: Record<FontId, Font> = {
  '': { name: '系统黑体', css: 'var(--font-body)', note: '默认' },
  huangyou: { name: '站酷黄油体', css: '"ZCOOL QingKe HuangYou", var(--font-body)', note: '标题' },
  kuaile: { name: '站酷快乐体', css: '"ZCOOL KuaiLe", var(--font-body)', note: '标题' },
  hand: { name: 'Caveat 手写', css: '"Caveat Variable", var(--font-body)', note: '只管字母' },
}

/* ---------- 滑块 ---------- */

const SLIDERS = {
  bgSize: { label: '大小', min: 8, max: 64, step: 2, unit: 'px' },
  reach: { label: '深度', min: 10, max: 100, step: 1, unit: '%' },
  fontSize: { label: '字号', min: 70, max: 150, step: 1, unit: '%' },
  tracking: { label: '字距', min: 50, max: 180, step: 5, unit: '%' },
  radius: { label: '圆角', min: 0, max: 220, step: 5, unit: '%' },
  smooth: { label: '平滑度', min: 0, max: 100, step: 1, unit: '%' },
} as const

type SliderKey = keyof typeof SLIDERS

/* ---------- 小配角说的话 ---------- */

const LINES = {
  edit: '要改哪里？先点一块屏幕，再挑工具。',
  colours: '先换张纸试试。',
  effects: '纸张弯角是我最喜欢的一个。',
  type: '换个字体，整页的气质就不一样了。',
  shape: '圆角拉满，或者把墨线画得歪一点。',
  vibes: ['掷出了', '这套挺配你：', '再来一套，'],
  reset: '恢复原样。',
  night: '熄灯，夜里看书。',
  day: '天亮了。',
}

const defaults = (): Settings => ({
  palette: 'plain',
  bg: 'blank',
  bgSize: 24,
  bend: true,
  reach: 55,
  tone: true,
  misprint: true,
  motion: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  sound: false,
  font: '',
  fontSize: 100,
  tracking: 100,
  radius: 100,
  smooth: 100,
})

const load = (): Settings => {
  const d = defaults()
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
    // 只收认识的那几项，免得旧版本的设置把页面弄坏
    const clean: Partial<Settings> = {}
    for (const key of Object.keys(d) as (keyof Settings)[]) {
      const value = saved[key]
      if (value !== undefined && typeof value === typeof d[key]) (clean as Record<string, unknown>)[key] = value
    }
    return { ...d, ...clean }
  } catch (error) {
    return d
  }
}

/* ---------- 生成提示音（不用任何音频文件） ---------- */

let audio: AudioContext | null = null

export function mountDock(): void {
  const root = document.documentElement
  const base = defaults()
  let settings = load()
  let open: PanelId | null = null
  let selected: HTMLElement | null = null
  let hover: HTMLElement | null = null
  let raf = 0
  let touched = false // 有没有单独改过某一处（这些不存盘，刷新就没了）
  const openAcc = new Set<string>(['bend'])

  document.body.insertAdjacentHTML('beforeend', markup())
  const dock = document.querySelector<HTMLElement>('.dock')!
  const panel = document.querySelector<HTMLElement>('.panel')!
  const inner = panel.querySelector<HTMLElement>('.panel__inner')!
  const ringHover = document.querySelector<HTMLElement>('.ring--hover')!
  const ringSelect = document.querySelector<HTMLElement>('.ring--select')!
  const themeBtn = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')!
  const displacement = document.querySelector<SVGElement>('#ink-rough feDisplacementMap')

  const isEditing = () => root.classList.contains('is-editing')

  /* ---------- 小配角 ---------- */

  const helper = (() => {
    const el = document.querySelector<HTMLElement>('.helper')!
    const typed = el.querySelector<HTMLElement>('.helper__typed')!
    let typeTimer = 0
    let sleepTimer = 0
    let gladTimer = 0
    const show = (text: string) => {
      typed.textContent = text
    }
    const api = {
      say(text: string) {
        window.clearTimeout(typeTimer)
        window.clearTimeout(sleepTimer)
        window.clearTimeout(gladTimer)
        el.classList.remove('is-empty', 'is-asleep')
        el.classList.add('is-glad')
        gladTimer = window.setTimeout(() => el.classList.remove('is-glad'), 700)
        let i = 0
        if (!settings.motion) {
          show(text)
          el.classList.remove('is-typing')
          sleepTimer = window.setTimeout(api.sleep, 9000)
          return
        }
        show('')
        el.classList.add('is-typing')
        const step = () => {
          show(text.slice(0, ++i))
          if (i < text.length) typeTimer = window.setTimeout(step, 46)
          else {
            el.classList.remove('is-typing')
            sleepTimer = window.setTimeout(api.sleep, 9000)
          }
        }
        typeTimer = window.setTimeout(step, 80)
      },
      sleep() {
        el.classList.add('is-asleep')
        el.classList.remove('is-typing', 'is-empty')
        show('Zzz…')
      },
      wake() {
        window.clearTimeout(sleepTimer)
        el.classList.remove('is-asleep')
      },
      hide() {
        window.clearTimeout(typeTimer)
        window.clearTimeout(sleepTimer)
        el.classList.add('is-empty')
        el.classList.remove('is-typing', 'is-asleep')
      },
    }
    return api
  })()

  /* ---------- 把设置写到页面上 ---------- */

  function apply() {
    const p = PALETTES[settings.palette]
    const h = root
    h.dataset.theme = p.dark ? 'night' : 'day'
    h.dataset.palette = settings.palette
    h.dataset.bg = settings.bg
    h.dataset.tone = String(settings.tone)
    h.dataset.misprint = String(settings.misprint)
    h.dataset.motion = String(settings.motion)
    h.dataset.rough = settings.smooth < 100 ? 'true' : 'false'
    const set = (name: string, value: string) => h.style.setProperty(name, value)
    set('--paper', p.paper)
    set('--ink', p.ink)
    set('--quiet', p.quiet)
    set('--screen', p.screen)
    set('--card', p.card)
    set('--bg-size', `${settings.bgSize}px`)
    set('--bend', settings.bend ? (settings.reach / 100).toFixed(2) : '0')
    set('--font-display', FONTS[settings.font].css)
    set('--font-scale', (settings.fontSize / 100).toFixed(3))
    set('--track', (settings.tracking / 100).toFixed(3))
    set('--radius-scale', (settings.radius / 100).toFixed(3))
    displacement?.setAttribute('scale', ((100 - settings.smooth) * 0.09).toFixed(2))
    window.dispatchEvent(new Event('kami:bend'))
  }

  const persist = () => {
    const changed = (Object.keys(base) as (keyof Settings)[]).some((key) => settings[key] !== base[key])
    if (changed) localStorage.setItem(KEY, JSON.stringify(settings))
    else localStorage.removeItem(KEY)
  }

  function blip(freq = 660) {
    if (!settings.sound) return
    try {
      audio ??= new AudioContext()
      if (audio.state === 'suspended') void audio.resume()
      const osc = audio.createOscillator()
      const gain = audio.createGain()
      const now = audio.currentTime
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(0.1, now + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
      osc.connect(gain).connect(audio.destination)
      osc.start()
      osc.stop(now + 0.11)
    } catch (error) {
      // 浏览器不让出声就算了
    }
  }

  const set = (patch: Partial<Settings>) => {
    Object.assign(settings, patch)
    apply()
    persist()
    refresh()
    helper.wake()
  }

  /* ---------- 面板刷新：只改状态，不重画，滑块才不会拖到一半断掉 ---------- */

  const isOn = (el: HTMLElement) => {
    const key = el.dataset.set as keyof Settings
    const value = el.dataset.value
    const current = settings[key]
    if (value === undefined) return Boolean(current)
    if (value === '1') return current === true
    if (value === '0') return current === false
    return String(current) === value
  }

  function refresh() {
    const saved = (Object.keys(base) as (keyof Settings)[]).some((key) => settings[key] !== base[key])
    root.classList.toggle('has-changes', saved || touched)
    panel.querySelectorAll<HTMLElement>('[data-set]').forEach((el) => {
      if (el instanceof HTMLInputElement) return
      const attr = el.getAttribute('role') === 'switch' ? 'aria-checked' : 'aria-pressed'
      el.setAttribute(attr, String(isOn(el)))
    })
    panel.querySelectorAll<HTMLElement>('[data-slider]').forEach((box) => {
      const key = box.dataset.slider as SliderKey
      const spec = SLIDERS[key]
      const value = settings[key]
      const input = box.querySelector('input')!
      const pct = ((value - spec.min) / (spec.max - spec.min)) * 100
      box.querySelector<HTMLElement>('.slider__fill')!.style.width = `${Math.max(0, Math.min(100, pct))}%`
      box.querySelector('.slider__value')!.textContent = `${Math.round(value)}${spec.unit}`
      if (Number(input.value) !== value) input.value = String(value)
    })
    const dark = PALETTES[settings.palette].dark
    themeBtn.innerHTML = icon(dark ? 'sun' : 'moon')
    themeBtn.setAttribute('aria-label', dark ? '切换到日间模式' : '切换到夜间模式')
    themeBtn.title = dark ? '日间模式' : '夜间模式'
  }

  /* ---------- 四个面板 ---------- */

  const seg = (key: keyof Settings, options: [string, string][]) =>
    `<div class="seg">${options.map(([value, label]) => `<button type="button" data-set="${key}" data-value="${value}" aria-pressed="false">${label}</button>`).join('')}</div>`

  const slider = (key: SliderKey) => {
    const spec = SLIDERS[key]
    return `<div class="slider" data-slider="${key}"><div class="slider__fill">${spec.label}</div><span class="slider__value"></span><input type="range" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${settings[key]}" data-set="${key}" aria-label="${spec.label}" /></div>`
  }

  const toggle = (key: 'tone' | 'misprint' | 'motion' | 'sound', label: string) =>
    `<div class="switchrow"><span>${label}</span><button type="button" class="toggle" role="switch" aria-checked="false" aria-label="${label}" data-set="${key}"></button></div>`

  const isScreen = () => selected?.classList.contains('screen') === true

  /** 单独改选中那块屏幕的网点 */
  const localSeg = () => {
    const current = selected?.dataset.toneLevel ?? 'default'
    const options: [string, string][] = [['default', '跟着页面'], ['none', '无'], ['fine', '细'], ['mid', '中'], ['bold', '粗']]
    return `<div class="seg">${options.map(([value, label]) => `<button type="button" data-local="tone" data-value="${value}" aria-pressed="${value === current}">${label}</button>`).join('')}</div>`
  }

  const PANELS: Record<PanelId, () => string> = {
    colours: () => `
      <section class="p-group"><h3>纸面</h3>
        <div class="p-label"><span>底纹</span></div>${seg('bg', [['blank', '空白'], ['dots', '网点'], ['grid', '网格']])}
        <div class="p-label"></div>${slider('bgSize')}
      </section>
      <section class="p-group"><h3>纸色</h3>
        <div class="palettes">${(Object.keys(PALETTES) as PaletteId[])
          .map(
            (id) =>
              `<button type="button" class="palette" data-set="palette" data-value="${id}" aria-pressed="false" aria-label="${PALETTES[id].name}" title="${PALETTES[id].name}">${['paper', 'screen', 'card', 'ink'].map((k) => `<i style="background:${PALETTES[id][k as 'paper' | 'screen' | 'card' | 'ink']}"></i>`).join('')}</button>`,
          )
          .join('')}</div>
        <button type="button" class="p-button" data-action="random-palette">随机一套纸色</button>
      </section>
      ${
        isScreen()
          ? `<section class="p-group"><h3>这块屏幕的网点</h3>${localSeg()}</section>`
          : '<p class="p-hint">编辑模式下点一块屏幕，可以单独改它的网点。</p>'
      }`,
    effects: () => `
      <details class="acc" data-acc="bend"><summary>纸张弯角</summary>
        <div class="acc__body">${seg('bend', [['1', '开'], ['0', '关']])}${slider('reach')}</div>
      </details>
      <details class="acc" data-acc="visual"><summary>视觉</summary>
        <div class="acc__body">${toggle('tone', '网点阴影')}${toggle('misprint', '套印错位')}</div>
      </details>
      <details class="acc" data-acc="motion"><summary>动效</summary>
        <div class="acc__body">${toggle('motion', '让页面动起来')}</div>
      </details>
      <details class="acc" data-acc="sound"><summary>声音</summary>
        <div class="acc__body">${toggle('sound', '操作时的提示音')}</div>
      </details>`,
    type: () => {
      const query = (inner.querySelector<HTMLInputElement>('.search')?.value ?? '').trim()
      const list = (Object.keys(FONTS) as FontId[]).filter((id) => !query || FONTTerms[id].includes(query.toLowerCase()))
      return `
      <section class="p-group"><h3>字体</h3>
        <div class="row">
          <button type="button" class="font" style="font-family:${FONTS[settings.font].css}" data-action="font-current" aria-label="当前字体：${FONTS[settings.font].name}">Aa　${FONTS[settings.font].name}</button>
          <button type="button" class="tool tool--lg" data-action="font-dice" aria-label="换一个字体" title="换一个字体">${icon('dice')}</button>
        </div>
        <div class="p-label"></div>
        <input class="search" type="search" placeholder="找字体…" aria-label="找字体" value="${query}" />
        <div class="fonts">${list
          .map(
            (id) =>
              `<button type="button" class="font" style="font-family:${FONTS[id].css}" data-set="font" data-value="${id}" aria-pressed="false">Aa　${FONTS[id].name}<small>${FONTS[id].note}</small></button>`,
          )
          .join('')}</div>
      </section>
      <section class="p-group"><h3>微调</h3>${slider('fontSize')}${slider('tracking')}</section>
      ${
        selected
          ? `<section class="p-group"><h3>只改选中的这一处</h3>
              <button type="button" class="p-button p-button--ghost" data-action="font-local">把「${FONTS[settings.font].name}」用在这里</button>
              <button type="button" class="p-button p-button--ghost" data-action="font-local-clear">这一处还原</button>
            </section>`
          : '<p class="p-hint">编辑模式下点选一段文字，可以只给它换字体。</p>'
      }`
    },
    shape: () => `
      <section class="p-group"><h3>形状</h3>${slider('radius')}${slider('smooth')}</section>
      <p class="p-hint">平滑度越低，屏幕边上的墨线越像手画的。</p>`,
  }

  /** 搜索字体时用来匹配的字 */
  const FONTTerms: Record<FontId, string> = {
    '': '系统黑体默认 system',
    huangyou: '站酷黄油体标题 huangyou zcool',
    kuaile: '站酷快乐体标题 kuaile zcool',
    hand: 'caveat 手写字母 hand',
  }

  const shortLabel = (el: HTMLElement | null) => (el?.dataset.edit ?? '整页').split(' · ').slice(0, 2).join(' · ')

  function renderPanel() {
    dock.querySelectorAll<HTMLElement>('[data-panel]').forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.panel === open)))
    root.classList.toggle('panel-open', open !== null)
    if (!open) {
      panel.hidden = true
      inner.innerHTML = ''
      return
    }
    inner.innerHTML = `<div class="panel__scope">作用于<b>${shortLabel(selected)}</b></div>${PANELS[open]()}`
    inner.querySelectorAll<HTMLDetailsElement>('details').forEach((d) => {
      d.open = openAcc.has(d.dataset.acc ?? '')
    })
    panel.hidden = false
    refresh()
  }

  const closePanel = () => {
    open = null
    renderPanel()
  }

  /** 重画面板但停在原来的滚动位置 */
  const rerender = () => {
    const top = inner.scrollTop
    renderPanel()
    inner.scrollTop = top
  }

  const openTool = (id: PanelId) => {
    if (open === id) {
      closePanel()
      return
    }
    open = id
    renderPanel()
    blip(740)
    helper.say(LINES[id])
  }

  /* ---------- 选中框 ---------- */

  function place(ring: HTMLElement, el: HTMLElement) {
    const r = el.getBoundingClientRect()
    ring.style.left = `${r.left}px`
    ring.style.top = `${r.top}px`
    ring.style.width = `${r.width}px`
    ring.style.height = `${r.height}px`
    ring.querySelector('.ring__label')!.textContent = el.dataset.edit ?? ''
    return r
  }

  function syncRings() {
    const editing = isEditing()
    ringHover.hidden = !editing || !hover || hover === selected
    if (!ringHover.hidden && hover) place(ringHover, hover)
    ringSelect.hidden = !editing || !selected
    if (!ringSelect.hidden && selected) {
      const r = place(ringSelect, selected)
      ringSelect.querySelector('.ring__size')!.textContent = `${Math.round(r.width)} × ${Math.round(r.height)}`
    }
  }

  const loop = () => {
    syncRings()
    raf = requestAnimationFrame(loop)
  }
  const startRings = () => {
    if (!raf) raf = requestAnimationFrame(loop)
  }
  const stopRings = () => {
    cancelAnimationFrame(raf)
    raf = 0
    syncRings()
  }

  /* ---------- 模式切换 ---------- */

  function setMode(mode: Mode) {
    const editing = mode === 'edit'
    root.classList.toggle('is-editing', editing)
    dock.querySelectorAll<HTMLElement>('[data-tool]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.tool === mode)))
    if (editing) {
      startRings()
      helper.say(LINES.edit)
    } else {
      closePanel()
      selected = null
      hover = null
      stopRings()
      helper.hide()
    }
    blip(editing ? 880 : 520)
  }

  const select = (el: HTMLElement | null) => {
    if (el === selected) return
    selected = el
    if (el) {
      blip(980)
      helper.say(`选中了「${shortLabel(el)}」。`)
    }
    if (open) renderPanel()
  }

  /* ---------- 随机 ---------- */

  const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]

  const vibes = () => {
    set({
      palette: pick(Object.keys(PALETTES) as PaletteId[]),
      bg: pick(['blank', 'dots', 'grid'] as const),
      bgSize: pick([14, 18, 24, 32]),
      bend: Math.random() > 0.25,
      radius: pick([0, 40, 100, 160, 220]),
      smooth: pick([45, 70, 100]),
      font: pick(Object.keys(FONTS) as FontId[]),
    })
    helper.say(`${pick(LINES.vibes)}「${PALETTES[settings.palette].name}」。`)
    blip(620)
    window.setTimeout(() => blip(840), 90)
    const dice = dock.querySelector<HTMLElement>('[data-action="vibes"]')
    dice?.classList.remove('is-roll')
    if (dice) void dice.offsetWidth
    dice?.classList.add('is-roll')
  }

  const reset = () => {
    settings = defaults()
    touched = false
    document.querySelectorAll<HTMLElement>('[data-edit]').forEach((el) => {
      el.removeAttribute('data-tone-level')
      el.style.removeProperty('--font-display')
    })
    set({})
    helper.say(LINES.reset)
    blip(440)
  }

  const toggleTheme = () => {
    const dark = PALETTES[settings.palette].dark
    set({ palette: dark ? DAY_OF[settings.palette] : NIGHT_OF[settings.palette] })
    helper.say(dark ? LINES.day : LINES.night)
    blip(dark ? 760 : 520)
  }

  /* ---------- 事件 ---------- */

  dock.addEventListener('pointerenter', () => helper.wake())

  dock.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    const mode = target.closest<HTMLElement>('[data-tool]')?.dataset.tool as Mode | undefined
    if (mode) {
      setMode(mode)
      return
    }
    const id = target.closest<HTMLElement>('[data-panel]')?.dataset.panel as PanelId | undefined
    if (id) {
      openTool(id)
      return
    }
    const action = target.closest<HTMLElement>('[data-action]')?.dataset.action
    if (action === 'vibes') vibes()
    else if (action === 'reset') reset()
    else if (target.closest('[data-theme-toggle]')) toggleTheme()
  })

  panel.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-action]')
    if (!target) return
    if (target.dataset.action === 'random-palette') {
      const others = (Object.keys(PALETTES) as PaletteId[]).filter((id) => id !== settings.palette)
      const id = pick(others)
      set({ palette: id })
      helper.say(`换成「${PALETTES[id].name}」。`)
      blip(700)
    } else if (target.dataset.action === 'font-dice') {
      const others = (Object.keys(FONTS) as FontId[]).filter((id) => id !== settings.font)
      const id = pick(others)
      set({ font: id })
      helper.say(`「${FONTS[id].name}」怎么样？`)
      blip(700)
      target.classList.remove('is-roll')
      void target.offsetWidth
      target.classList.add('is-roll')
    } else if (target.dataset.action === 'font-local' && selected) {
      selected.style.setProperty('--font-display', FONTS[settings.font].css)
      touched = true
      helper.say('只换了这一处。')
      blip(820)
      refresh()
    } else if (target.dataset.action === 'font-local-clear' && selected) {
      selected.style.removeProperty('--font-display')
      blip(520)
      helper.say('这一处还原了。')
      refresh()
    }
  })

  panel.querySelector<HTMLElement>('.panel__close')!.addEventListener('click', () => closePanel())

  // 记住哪几组是展开的
  inner.addEventListener('toggle', (event) => {
    const d = event.target as HTMLDetailsElement
    if (d.dataset.acc) d.open ? openAcc.add(d.dataset.acc) : openAcc.delete(d.dataset.acc)
  }, true)

  // 找字体：只重画列表
  inner.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement
    if (input.classList.contains('search') && open === 'type') {
      rerender()
      panel.querySelector<HTMLInputElement>('.search')?.focus()
    }
  })

  document.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement
    const key = input.dataset.set as SliderKey | undefined
    if (key && key in SLIDERS && panel.contains(input)) set({ [key]: Number(input.value) } as Partial<Settings>)
  })

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    if (dock.contains(target)) return
    // 设置项：分段按钮、开关、纸色、字体
    const setter = target.closest<HTMLElement>('[data-set]')
    if (setter && panel.contains(setter)) {
      const key = setter.dataset.set as keyof Settings
      const value = setter.dataset.value
      if (value === undefined) {
        const next = !settings[key as 'tone']
        set({ [key]: next } as Partial<Settings>)
        blip(next ? 880 : 440)
      } else if (value === '1' || value === '0') {
        set({ [key]: value === '1' } as Partial<Settings>)
        blip(value === '1' ? 880 : 440)
      } else {
        set({ [key]: value } as Partial<Settings>)
        blip(700)
      }
      return
    }
    // 单独改选中那块屏幕的网点
    const local = target.closest<HTMLElement>('[data-local]')
    if (local && panel.contains(local) && selected) {
      const value = local.dataset.value ?? 'default'
      if (value === 'default') selected.removeAttribute('data-tone-level')
      else selected.dataset.toneLevel = value
      touched = true
      blip(760)
      rerender()
      return
    }
    if (!isEditing()) return
    if (panel.contains(target)) return
    // 点空白处：收起面板、取消选中
    const editable = target.closest<HTMLElement>('[data-edit]')
    if (!editable) {
      if (open) closePanel()
      select(null)
      return
    }
    select(editable)
  })

  document.addEventListener('pointerover', (event) => {
    hover = isEditing() ? (event.target as HTMLElement).closest<HTMLElement>('[data-edit]') : null
  })

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    if (open) closePanel()
    else if (selected) select(null)
  })

  apply()
  refresh()
}

/* ---------- 操作栏的 HTML ---------- */

function markup() {
  const tool = (name: IconName, label: string, attrs = '') =>
    `<button type="button" class="tool tool--lg" aria-label="${label}" title="${label}" ${attrs}>${icon(name)}</button>`
  return `
  <div class="dock" role="toolbar" aria-label="页面工具">
    <div class="helper is-empty" aria-hidden="true">
      <div class="helper__say"><span class="helper__typed"></span><i class="helper__caret"></i></div>
      ${helperBody}
    </div>
    <div class="pill pill--base">
      <div class="switch" role="radiogroup" aria-label="浏览或编辑">
        <i class="switch__thumb"></i>
        <button type="button" class="tool" role="radio" aria-checked="true" data-tool="view" aria-label="浏览模式" title="浏览模式">${icon('cursor')}</button>
        <button type="button" class="tool" role="radio" aria-checked="false" data-tool="edit" aria-label="编辑模式" title="编辑模式">${icon('edit')}</button>
      </div>
      <button type="button" class="tool tool--lg" data-theme-toggle aria-label="切换到夜间模式" title="夜间模式">${icon('moon')}</button>
    </div>
    <div class="pill pill--tools">
      ${tool('colours', '页面配色', 'data-panel="colours" aria-expanded="false"')}
      ${tool('effects', '效果', 'data-panel="effects" aria-expanded="false"')}
      ${tool('type', '字体', 'data-panel="type" aria-expanded="false"')}
      ${tool('shape', '形状', 'data-panel="shape" aria-expanded="false"')}
      <i class="pill__sep"></i>
      ${tool('dice', '随机风格', 'data-action="vibes"')}
    </div>
    <div class="pill pill--reset">${tool('reset', '恢复你的修改', 'data-action="reset"')}</div>
  </div>
  <div class="panel" role="dialog" aria-label="工具面板" hidden>
    <button type="button" class="panel__close" aria-label="关闭">${icon('close')}</button>
    <div class="panel__inner"></div>
  </div>
  <div class="ring ring--hover" hidden><span class="ring__label"></span></div>
  <div class="ring ring--select" hidden>
    <i class="ring__h" data-pos="tl"></i><i class="ring__h" data-pos="tr"></i><i class="ring__h" data-pos="bl"></i><i class="ring__h" data-pos="br"></i>
    <span class="ring__label"></span><span class="ring__size"></span>
  </div>`
}
