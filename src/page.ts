import { about, contact, projects, timeline } from './content'

/* ---------- 项目 ---------- */

/** 一张卡片对应一颗卫星，顺序和 projects 一致 */
export function renderProjects(container: HTMLElement): HTMLElement[] {
  return projects.map((project, index) => {
    const url = project.url
    const card = document.createElement(url ? 'a' : 'article')
    if (url && card instanceof HTMLAnchorElement) {
      card.href = url
      card.target = '_blank'
      card.rel = 'noopener noreferrer'
    } else {
      card.tabIndex = 0
    }
    card.className = 'card'
    card.dataset.index = String(index)

    const name = document.createElement('b')
    name.textContent = project.name
    const summary = document.createElement('span')
    summary.textContent = project.summary
    const stack = document.createElement('em')
    for (const item of project.stack) {
      const tag = document.createElement('i')
      tag.textContent = item
      stack.append(tag)
    }
    card.append(name, summary, stack)
    container.append(card)
    return card
  })
}

/* ---------- 经历 ---------- */

export function renderTimeline(container: HTMLElement): HTMLElement[] {
  return timeline.map((entry) => {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    const year = document.createElement('b')
    year.textContent = entry.year
    button.append(year, document.createTextNode(entry.event))
    item.append(button)
    container.append(item)
    return item
  })
}

/* ---------- 关于我 ---------- */

/** 拍立得里暂时放的三张占位插画，用的是星球自己的配色 */
const ART = {
  dawn: `<svg viewBox="0 0 100 100" role="img" aria-label="插画：日出">
    <defs><linearGradient id="art-dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb570"/><stop offset="1" stop-color="#f6dfc4"/></linearGradient></defs>
    <rect width="100" height="100" fill="url(#art-dawn)"/>
    <circle cx="50" cy="63" r="15" fill="#fff3e0"/>
    <path d="M0 70 Q22 52 44 68 T100 64 V100 H0Z" fill="#74c8a0"/>
    <path d="M0 84 Q30 70 58 84 T100 80 V100 H0Z" fill="#3f9a7a"/>
  </svg>`,
  sea: `<svg viewBox="0 0 100 100" role="img" aria-label="插画：海">
    <rect width="100" height="100" fill="#0d2029"/>
    <rect width="100" height="46" fill="#9fd8ea"/>
    <ellipse cx="30" cy="22" rx="12" ry="5" fill="#f9e4d0"/><ellipse cx="39" cy="18" rx="8" ry="4.5" fill="#f9e4d0"/>
    <rect y="46" width="100" height="54" fill="#248493"/>
    <g stroke="#9fd8ea" stroke-width="1.6" fill="none" opacity=".7">
      <path d="M0 60 Q12 56 25 60 T50 60 T75 60 T100 60"/>
      <path d="M0 76 Q12 72 25 76 T50 76 T75 76 T100 76"/>
      <path d="M0 92 Q12 88 25 92 T50 92 T75 92 T100 92"/>
    </g>
    <path d="M52 62 V43 L67 61Z" fill="#f4efe6"/>
    <path d="M49 62 H72 L67 69 H53Z" fill="#5b4a44"/>
  </svg>`,
  night: `<svg viewBox="0 0 100 100" role="img" aria-label="插画：星空">
    <rect width="100" height="100" fill="#0d2029"/>
    <g fill="#f4efe6"><circle cx="14" cy="16" r="1.1"/><circle cx="30" cy="80" r="1"/><circle cx="84" cy="22" r="1.2"/><circle cx="88" cy="74" r=".9"/><circle cx="20" cy="52" r=".8"/><circle cx="70" cy="88" r=".9"/></g>
    <circle cx="58" cy="44" r="17" fill="#74c8a0"/>
    <path d="M41 44 A17 17 0 0 0 75 44 Z" fill="#0a1a21" opacity=".5"/>
    <ellipse cx="58" cy="44" rx="30" ry="7" fill="none" stroke="#f6bd93" stroke-width="2.4" transform="rotate(-14 58 44)"/>
  </svg>`,
} as const

export function renderAbout(intro: HTMLElement, photos: HTMLElement) {
  for (const text of about.paragraphs) {
    const paragraph = document.createElement('p')
    paragraph.textContent = text
    intro.append(paragraph)
  }
  const tilts = [-4, 3, -2, 5]
  about.photos.forEach((photo, index) => {
    const figure = document.createElement('figure')
    figure.className = 'photo'
    figure.style.setProperty('--tilt', `${tilts[index % tilts.length]}deg`)
    const shot = document.createElement('span')
    shot.className = 'shot'
    shot.innerHTML = ART[photo.art]
    const caption = document.createElement('figcaption')
    caption.textContent = photo.caption
    figure.append(shot, caption)
    photos.append(figure)
  })
}

/* ---------- 联系 ---------- */

export function wireContact(form: HTMLFormElement) {
  const elsewhere = form.querySelector<HTMLElement>('.else')!
  for (const link of contact.links) {
    const anchor = document.createElement('a')
    anchor.href = link.url
    anchor.textContent = link.label
    anchor.target = '_blank'
    anchor.rel = 'noopener noreferrer'
    elsewhere.append(' ', anchor)
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const data = new FormData(form)
    const name = String(data.get('name') ?? '').trim()
    const reply = String(data.get('email') ?? '').trim()
    const message = String(data.get('message') ?? '').trim()
    const status = form.querySelector<HTMLElement>('.status')!
    if (!message) {
      status.textContent = '先写两句想说的话吧。'
      return
    }
    if (!contact.email) {
      status.textContent = '留言通道还没开通，请先用下面的方式联系我。'
      return
    }
    // 没有服务器，表单只是替访客把邮件写好
    const body = `你好，我是${name || '一位访客'}。\n\n${message}\n\n我的邮箱：${reply || '（没留）'}`
    const subject = `来自小星球的留言 · ${name || '访客'}`
    location.href = `mailto:${contact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    status.textContent = '已经为你打开邮件应用，点发送我就收到了。'
  })
}
