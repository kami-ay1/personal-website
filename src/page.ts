/**
 * 把 content.ts 里的内容拼成一整页。结构照着参考站来：
 * 手写签名 → 居中的大标题（胶囊词）→ 词标 → 两行说明 → 一块块"屏幕" → 页脚。
 */
import { about, footer, hero, projects, site, type Project, type Stat } from './content'
import { icon, scene, smiley } from './ink'
import deskUrl from './assets/desk.jpg'
import portraitUrl from './assets/portrait.jpg'

const pad = (n: number) => String(n).padStart(2, '0')

/** 按标点切成一个个词组，每个词组不会被拆到两行（换行只发生在词和词之间） */
function units(text: string, fill: (piece: string) => string = (piece) => piece) {
  return text
    .split(/(?<=[，。；、：])/)
    .map((piece) => `<span class="u">${fill(piece)}</span>`)
    .join('')
}

/** 文案里的 {0} {1} {2} 会被胶囊替掉 */
function heroLine() {
  const chips = hero.slots.map(
    (slot, i) =>
      `<span class="chip" data-slot="${i}" data-edit="胶囊 · 第 ${i + 1} 个词"><i class="chip__icon chip__icon--${slot.tone}">${icon(slot.icon)}</i><span class="chip__word">${slot.words[0]}</span></span>`,
  )
  return units(hero.line, (piece) => piece.replace(/\{(\d)\}/g, (_, i) => chips[Number(i)]))
}

function screenBar(code: string) {
  return `
    <header class="screen__bar">
      <span class="lights" aria-hidden="true"><i class="lights__dot is-solid"></i><i class="lights__dot is-dots"></i><i class="lights__dot is-half"></i></span>
      <span class="screen__code" data-code="${code}">${code}</span>
      <span class="visitor" data-edit="访客头像">${smiley}<span class="visitor__name">访客</span></span>
    </header>`
}

/** 右边的卡片：三张数字卡加一张小柱状图 */
function cards(p: Project) {
  const items = p.stats
    .map(
      (s: Stat) => `
      <article class="card card--${s.tone ?? 'plain'}">
        <span class="card__label">${s.label}</span>
        <strong class="card__value">${s.value}</strong>
        ${s.note ? `<span class="card__note">${s.note}</span>` : ''}
      </article>`,
    )
    .join('')
  const max = Math.max(...p.chart)
  const bars = p.chart
    .map((v, i) => {
      const h = (v / max) * 52
      return `<rect x="${i * 28 + 5}" y="${(58 - h).toFixed(1)}" width="18" height="${h.toFixed(1)}" rx="4" class="${i === p.chart.length - 2 ? 'is-solid' : ''}"/>`
    })
    .join('')
  return `${items}<article class="card card--chart"><span class="card__label">每周完成</span><svg viewBox="0 0 196 64" aria-hidden="true">${bars}</svg></article>`
}

function projectScreen(p: Project, i: number) {
  return `
    <section class="screen reveal" id="${p.id}" data-edit="屏幕 ${pad(i + 1)} · ${p.name}">
      <div class="screen__paper" aria-hidden="true"></div>
      <svg class="screen__ink" aria-hidden="true"><path pathLength="1"/></svg>
      ${screenBar(p.code)}
      <div class="wrap screen__body">
        <figure class="shot" data-shot="0" style="--fx:${p.closeup[0]}%;--fy:${p.closeup[1]}%">
          <div class="shot__stage">${scene(p.scene, p.id)}</div>
          <div class="shot__tabs" role="tablist" aria-label="${p.name}的镜头">
            <button type="button" role="tab" aria-selected="true" data-shot="0">远景</button>
            <button type="button" role="tab" aria-selected="false" data-shot="1">近景</button>
          </div>
        </figure>
        <div class="brief">
          <p class="eyebrow">${p.year} · ${p.role}</p>
          <h2>${p.name}</h2>
          <p class="brief__text">${p.summary}</p>
          <div class="tabs" role="tablist" aria-label="${p.name}的内容">
            <button type="button" role="tab" aria-selected="true" data-tab="0">概览</button>
            <button type="button" role="tab" aria-selected="false" data-tab="1">细节</button>
          </div>
          <div class="bento">
            <div class="bento__pane" data-pane="0">${cards(p)}</div>
            <div class="bento__pane" data-pane="1" hidden>
              <ul class="points">${p.highlights.map((h) => `<li><strong>${h.title}</strong><span>${h.text}</span></li>`).join('')}</ul>
            </div>
          </div>
          ${p.url ? `<a class="button" href="${p.url}" target="_blank" rel="noopener">查看项目${icon('arrow')}</a>` : ''}
        </div>
      </div>
      <dl class="wrap meta" data-edit="信息栏 · ${p.name}">
        <dt>${p.year}</dt><dd class="meta__name">${p.name}</dd>
        <dt>我的角色</dt><dd>${p.role}</dd>
        <dt>描述</dt><dd>${p.description}</dd>
        <dt>技术栈</dt><dd>${p.stack.join('、')}</dd>
        <dt>关注点</dt><dd>${p.focus.join('、')}</dd>
      </dl>
    </section>`
}

function aboutScreen(index: number) {
  const skills = about.skills
    .map(
      (g) => `
      <div class="skill">
        <span class="skill__name">${g.name}</span>
        <span class="skill__items">${g.items.map((it, i) => `<span class="tag${i < g.main ? ' tag--solid' : ''}">${it}</span>`).join('')}</span>
      </div>`,
    )
    .join('')
  return `
    <section class="screen reveal" id="about" data-edit="屏幕 ${pad(index)} · 关于我">
      <div class="screen__paper" aria-hidden="true"></div>
      <svg class="screen__ink" aria-hidden="true"><path pathLength="1"/></svg>
      ${screenBar(about.code)}
      <div class="wrap screen__body">
        <figure class="polaroid" data-edit="头像插画">
          <img src="${portraitUrl}" alt="黑白漫画风格的半身像" width="880" height="880" loading="lazy" />
          <figcaption class="bubble">你好，我是 ${site.name}。</figcaption>
        </figure>
        <div class="brief">
          <p class="eyebrow">关于我</p>
          <h2>${about.title}</h2>
          ${about.paragraphs.map((text) => `<p class="brief__text">${text}</p>`).join('')}
          <div class="skills">${skills}</div>
        </div>
      </div>
      <div class="wrap about-foot">
        <figure class="wide-shot" data-edit="插画 · 书桌">
          <img src="${deskUrl}" alt="黑白漫画：一个人在书桌前用笔记本电脑，桌上一只猫在睡觉" width="1400" height="1101" loading="lazy" />
        </figure>
        <ol class="timeline" data-edit="经历">
          ${about.timeline.map((t) => `<li><span class="timeline__year">${t.year}</span><span class="timeline__event">${t.event}</span></li>`).join('')}
        </ol>
      </div>
    </section>`
}

/** 开场最后一句：怎么联系 */
function hireLine() {
  const first = site.links.find((l) => l.url)
  if (site.email) {
    const other = first ? `，或者去 <a href="${first.url}" target="_blank" rel="noopener">${first.label}</a>` : ''
    return `${hero.hire}<a href="mailto:${site.email}">写信给我</a>${other}。`
  }
  return `${hero.hire}${first ? `去 <a href="${first.url}" target="_blank" rel="noopener">${first.label}</a> 找我` : ''}。`
}

function footerHtml() {
  const links = site.links.filter((l) => l.url)
  const first = links[0]
  const helloHref = site.email ? `mailto:${site.email}` : (first?.url ?? '#about')
  const outside = site.email ? '' : ' target="_blank" rel="noopener"'
  return `
    <footer class="footer reveal" data-edit="页脚">
      <p class="footer__statement">${footer.statement}</p>
      <a class="hello" href="${helloHref}"${outside}>${icon('mail')}${footer.hello}</a>
      <p class="footer__sub">${footer.helloSub}</p>
      <div class="footer__cols">
        <ul>${projects.map((p) => `<li><a href="#${p.id}">${p.name.split(' · ')[0]}</a></li>`).join('')}<li><a href="#about">关于我</a></li></ul>
        <ul>${about.skills.flatMap((g) => g.items.map((it) => `<li>${it}</li>`)).join('')}</ul>
        <ul>${links.map((l) => `<li><a href="${l.url}" target="_blank" rel="noopener">${l.label}</a></li>`).join('')}${site.resume ? `<li><a href="${site.resume}" target="_blank" rel="noopener">下载简历</a></li>` : ''}</ul>
      </div>
      <span class="sig sig--footer" aria-hidden="true">${site.name}</span>
      <p class="footer__year">${new Date().getFullYear()}${site.resume ? '' : first ? ` · <a href="${first.url}" target="_blank" rel="noopener">${first.label}</a>` : ''}</p>
    </footer>`
}

export const page = (): string => `
  <a class="sig" href="#top" data-edit="签名">${site.name}</a>
  <section class="hero">
    <h1 class="hero__line" data-edit="大标题">${heroLine()}<span class="hero__tail">${units(hero.tail)}</span></h1>
    <div class="marks" data-edit="词标" aria-label="常用的技术和合作过的团队">
      ${hero.marks.map((m) => `<span class="mark mark--${m.style}">${m.text}</span>`).join('')}
    </div>
    <p class="hero__now">${hero.now}</p>
    <p class="hero__now">${hireLine()}</p>
  </section>
  <main>${projects.map(projectScreen).join('')}${aboutScreen(projects.length + 1)}</main>
  ${footerHtml()}
  <svg class="defs" aria-hidden="true" focusable="false">
    <filter id="ink-rough" x="-2%" y="-2%" width="104%" height="104%">
      <feTurbulence type="fractalNoise" baseFrequency="0.011 0.019" numOctaves="2" seed="3" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </svg>`
