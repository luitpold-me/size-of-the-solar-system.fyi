import type { BodyId } from './bodies.ts'
import { SOURCES, sourceUrl, type SourceId } from './facts.ts'
import { feedback } from './feedback.ts'

/** Icons on a 24 px grid, drawn with straight ends to match the type. */
const ICONS = {
  top: '<circle cx="12" cy="12" r="8"/><circle class="fill" cx="12" cy="12" r="1.8"/><circle class="fill" cx="17.7" cy="6.3" r="1.8"/>',
  iso: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>',
  free: '<path d="M20 4L3 11l7 3 3 7z"/>',
  row: '<circle class="fill" cx="3" cy="12" r="1.4"/><circle cx="10" cy="12" r="4.2"/><circle cx="19.2" cy="12" r="2.6"/>',
  turn: '<path d="M19 12a7 7 0 1 1-2.2-5.1M19 3v5h-5"/>',
  slower: '<path d="M11 6l-6 6 6 6M19 6l-6 6 6 6"/>',
  faster: '<path d="M13 6l6 6-6 6M5 6l6 6-6 6"/>',
  pause: '<path d="M8.5 6v12M15.5 6v12"/>',
  play: '<path d="M8 5l10 7-10 7z"/>',
  now: '<path d="M5 12a7 7 0 1 0 2.2-5.1M5 3v5h5M12 8.5V12l2.8 1.8"/>',
  overview: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle class="fill" cx="12" cy="12" r="1.8"/>',
  light: '<circle class="fill" cx="5" cy="12" r="3"/><path d="M11 12h10M17 8l4 4-4 4"/>',
  share: '<circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.6" r="2.6"/><circle cx="17.5" cy="18.4" r="2.6"/><path d="M8.3 10.7l6.9-3.8M8.3 13.3l6.9 3.8"/>',
  sources: '<path d="M5 3h10l4 4v14H5zM9 11h6M9 15h6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  find: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
} as const
export type IconName = keyof typeof ICONS

export const icon = (name: IconName) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`

export function node<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]) {
  const el = document.createElement(tag)
  if (className) el.className = className
  el.append(...children)
  return el
}

export function button(content: string, onClick: () => void, className = '') {
  const el = node('button', className, content)
  el.type = 'button'
  el.addEventListener('click', onClick)
  return el
}

export function link(href: string, ...children: (Node | string)[]) {
  const el = node('a', '', ...children)
  Object.assign(el, { href, target: '_blank', rel: 'noopener' })
  return el
}

/** A link to a form for feedback. It takes along what is in view when somebody follows it. */
export function feedbackLink(text: string, form: Parameters<typeof feedback>[0], view: () => string) {
  const el = link(feedback(form), text)
  for (const type of ['click', 'auxclick', 'contextmenu']) el.addEventListener(type, () => { el.href = feedback(form, view()) })
  return el
}

/** Numbered references like on Wikipedia: small links beside each value, names at the end. */
export class References {
  private used: SourceId[] = []
  private readonly about: BodyId | null

  constructor(about: BodyId | null = null) {
    this.about = about
  }

  cite(ids: readonly SourceId[]) {
    const el = node('sup')
    // One source can give both parts of a value.
    for (const id of new Set(ids)) {
      if (!this.used.includes(id)) this.used.push(id)
      const a = link(sourceUrl(id, this.about), String(this.used.indexOf(id) + 1))
      a.title = `Source: ${SOURCES[id].label}`
      a.ariaLabel = a.title
      el.append(a)
    }
    return el
  }

  /** All sources used so far and the article about the object, if it is about one, folded away until asked for. */
  list(article?: HTMLAnchorElement) {
    const list = node('ol', 'refs')
    for (const id of this.used) list.append(node('li', '', link(sourceUrl(id, this.about), SOURCES[id].label)))
    if (article) list.append(node('li', '', article))
    const fold = node('details', '', node('summary', '', 'Sources', node('span', '', String(list.children.length))), list)
    // Opening happens at the lower edge of a card: keep the list in view while it unfolds.
    fold.addEventListener('toggle', () => {
      const end = performance.now() + 300
      const follow = () => {
        if (!fold.open || !fold.isConnected) return
        fold.scrollIntoView({ block: 'nearest' })
        if (performance.now() < end) requestAnimationFrame(follow)
      }
      follow()
    })
    return fold
  }
}
