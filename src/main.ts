import '@fontsource/zen-dots'
import '@fontsource/zcool-qingke-huangyou'
import '@fontsource/zcool-kuaile'
import '@fontsource-variable/caveat'
import './style.css'
import './dock.css'
import { hero } from './content'
import { page } from './page'
import { mountDock } from './dock'

document.querySelector<HTMLElement>('#app')!.innerHTML = page()
document.body.id = 'top'

/** 屏幕的墨线：按实际尺寸沿纸边画一圈，四个角跟着纸往里弯 */
function drawInk() {
  const bend = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bend')) || 0
  document.querySelectorAll<SVGPathElement>('.screen__ink path').forEach((path) => {
    const box = path.closest('.screen')!.getBoundingClientRect()
    const w = Math.round(box.width)
    const h = Math.round(box.height)
    const r = Math.round(bend * 120)
    path.setAttribute(
      'd',
      `M${r} 0H${w - r}A${r} ${r} 0 0 0 ${w} ${r}V${h - r}A${r} ${r} 0 0 0 ${w - r} ${h}H${r}A${r} ${r} 0 0 0 0 ${h - r}V${r}A${r} ${r} 0 0 0 ${r} 0Z`,
    )
  })
}

/** 屏幕里的两个切换：左边"远景 / 近景"，右边"概览 / 细节" */
function wireTabs() {
  document.querySelectorAll<HTMLElement>('.shot').forEach((shot) => {
    shot.querySelectorAll<HTMLButtonElement>('.shot__tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        shot.dataset.shot = btn.dataset.shot ?? '0'
        shot.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b === btn)))
      })
    })
  })
  document.querySelectorAll<HTMLElement>('.brief').forEach((brief) => {
    brief.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        brief.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)))
        brief.querySelectorAll<HTMLElement>('[data-pane]').forEach((pane) => {
          pane.hidden = pane.dataset.pane !== btn.dataset.tab
        })
      })
    })
  })
}

/** 滚到才出现 */
function reveal() {
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-in')
        io.unobserve(entry.target)
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  )
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el))
}

/** 胶囊里的词每隔几秒换一个，点一下也能换（照参考站）。先量好最长的词，换词时整行就不会跳 */
function heroWords() {
  const chips = Array.from(document.querySelectorAll<HTMLElement>('.chip'))
  const turns = hero.slots.map(() => 0)
  const fit = () => {
    const ruler = document.createElement('span')
    ruler.style.cssText = 'position:absolute;visibility:hidden;white-space:pre'
    chips[0]?.closest('h1')?.appendChild(ruler)
    chips.forEach((chip, i) => {
      const word = chip.querySelector<HTMLElement>('.chip__word')!
      const style = getComputedStyle(word)
      ruler.style.font = style.font
      ruler.style.letterSpacing = style.letterSpacing
      let width = 0
      for (const text of hero.slots[i].words) {
        ruler.textContent = text
        width = Math.max(width, ruler.getBoundingClientRect().width)
      }
      word.style.minWidth = `${Math.ceil(width) + 1}px`
      word.style.textAlign = 'center'
    })
    ruler.remove()
  }
  fit()
  document.fonts.ready.then(fit)
  window.addEventListener('kami:bend', fit)

  const swap = (i: number) => {
    const words = hero.slots[i].words
    if (words.length < 2) return
    turns[i] = (turns[i] + 1) % words.length
    const chip = chips[i]
    chip.querySelector('.chip__word')!.textContent = words[turns[i]]
    chip.classList.remove('is-swap')
    void chip.offsetWidth
    chip.classList.add('is-swap')
  }

  // 轮流换。手动换过之后重新计时，免得刚换完紧接着又自己换一次
  let turn = 0
  let timer = 0
  const start = () => {
    window.clearInterval(timer)
    timer = window.setInterval(() => swap(turn++ % chips.length), 2600)
  }
  start()

  chips.forEach((chip, i) => {
    const manual = () => {
      // 编辑模式下点胶囊是选中它，不换词
      if (document.documentElement.classList.contains('is-editing')) return
      swap(i)
      start()
    }
    chip.addEventListener('click', manual)
    chip.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      manual()
    })
  })
}

window.addEventListener('kami:bend', drawInk)
window.addEventListener('resize', drawInk)
document.fonts.ready.then(drawInk)
new ResizeObserver(drawInk).observe(document.body)

wireTabs()
reveal()
heroWords()
mountDock()
