import type { BodyId } from './bodies.ts'
import { SOURCES, sourceUrl, type SourceId } from './facts.ts'
import { feedback } from './feedback.ts'
import { tr } from './words.ts'

/**
 * Icons on a 24 px grid: filled, with right angles and full circles. Top and tilted are the same square, seen from above
 * and from the side, and free is a cube, which can be seen from everywhere. What moves by itself is a part of its own, in
 * the order that motion.ts counts them.
 */
const ICONS = {
  // The lines of a list, and the gear of the settings, which begin it.
  menu: '<path d="M2 3h20v3.6H2z"/><path d="M2 10.2h7.4v3.6H2z"/><path d="M2 17.4h7.4V21H2z"/><path d="M15.97 9.93 18.43 9.93 18.43 12.84 15.97 12.84zM22.02 11.99 23.25 14.13 20.73 15.59 19.5 13.45zM23.25 18.27 22.02 20.41 19.5 18.95 20.73 16.81zM18.43 22.47 15.97 22.47 15.97 19.56 18.43 19.56zM12.38 20.41 11.15 18.27 13.67 16.81 14.9 18.95zM11.15 14.13 12.38 11.99 14.9 13.45 13.67 15.59zM17.2 11.61a4.59 4.59 0 1 1 0 9.18 4.59 4.59 0 0 1 0-9.18zM17.2 14.18a2.02 2.02 0 1 0 0 4.03 2.02 2.02 0 0 0 0-4.03z"/>',
  find: '<path fill-rule="evenodd" d="M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 4.4a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2z"/><path d="m16.2 18.4 2.2-2.2 4.4 4.4-2.2 2.2z"/>',
  overview: '<circle cx="12" cy="12" r="3.6"/><g><path d="M12 1.5v3A7.5 7.5 0 1 0 19.5 12h3A10.5 10.5 0 1 1 12 1.5z"/><circle cx="18.2" cy="5.8" r="3"/></g>',
  galaxy: '<circle cx="12" cy="12" r="2.9"/><g><path d="M22.5 13.2C22.5 6.4 17.6 2.6 12.2 2.6 7.6 2.6 4.4 5.6 4 9.2c2-2.4 4.6-3.3 7.4-3.1 4.6.3 7.6 3 7.7 7.1z"/><path d="M1.5 10.8c0 6.8 4.9 10.6 10.3 10.6 4.6 0 7.8-3 8.2-6.6-2 2.4-4.6 3.3-7.4 3.1-4.6-.3-7.6-3-7.7-7.1z"/></g>',
  // A black hole as radio telescopes saw it: a ring of light, brighter on one side.
  hole: '<path fill-rule="evenodd" d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 5.6a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/>',
  row: '<circle cx="2.2" cy="12" r="1.7"/><circle cx="8" cy="12" r="3"/><circle cx="17.8" cy="12" r="5.7"/>',
  top: '<path fill-rule="evenodd" d="M3 3h18v18H3zM8.5 8.5v7h7v-7z"/>',
  // Its top, its left side, and its right side.
  free: '<path d="M12 1.2 20.81 6.28 12 11.37 3.19 6.28z"/><path d="M2.64 7.23 11.46 12.31 11.46 22.49 2.64 17.4z"/><path d="M12.54 12.31 21.36 7.23 21.36 17.4 12.54 22.49z"/>',
  // Two sheets that lie above each other.
  layers: '<path d="M12 2 23.5 8.6 12 15.2.5 8.6z"/><path d="m3.6 12.9 8.4 4.8 8.4-4.8 3.1 1.8L12 21.3.5 14.7z"/>',
  // The sign that maps use for it, with the corners of this site.
  route: '<path fill-rule="evenodd" d="M12 .6 23.4 12 12 23.4.6 12zM7.4 16.4h3.2V13h3v3.3l4.9-4.8-4.9-4.8V10H7.4z"/>',
  swap: '<path d="M8 2v4h12v3H8v4L2 7.5z"/><path d="M16 11v4H4v3h12v4l6-5.5z"/>',
  time: '<path fill-rule="evenodd" d="M12 1.8a10.2 10.2 0 1 0 0 20.4 10.2 10.2 0 0 0 0-20.4zM10.5 6h3v5.2l4 2.3-1.5 2.6-5.5-3.2z"/>',
  // An eye that is crossed out, like the note below.
  hide: '<path fill-rule="evenodd" d="M6.8 5h10.4L24 12l-6.8 7H6.8L0 12zM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"/><path stroke="#000" stroke-width="2.4" paint-order="stroke" d="M2.6 .6 23.4 21.4l-2 2L.6 2.6z"/>',
  show: '<path fill-rule="evenodd" d="M6.8 5h10.4L24 12l-6.8 7H6.8L0 12zM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"/>',
  light: '<path d="M1 10.5h2v3H1z"/><path d="M5 10.5h3v3H5z"/><path d="M10 10.5h3.5v3H10z"/><path d="M15 5l8 7-8 7z"/>',
  flash: '<circle cx="12" cy="12" r="3.6"/><path d="M4.6 4.6 6.7 6.7a7.5 7.5 0 0 0 0 10.6l-2.1 2.1a10.5 10.5 0 0 1 0-14.8zM19.4 4.6a10.5 10.5 0 0 1 0 14.8l-2.1-2.1a7.5 7.5 0 0 0 0-10.6z"/>',
  // It comes down onto a screen.
  install: '<path d="M10.3 1.5h3.4v6h4L12 14 6.3 7.5h4z"/><path d="M2 11h3v8h14v-8h3v11H2z"/>',
  share: '<path d="M3 7h7v3H6v8h12v-4h3v7H3z"/><path d="M12.5 3H21v8.5l-3-3-5.8 5.8-2.5-2.5L15.5 6z"/>',
  details: '<path fill-rule="evenodd" d="M3 3h18v18H3zM7 7h10v2H7zM7 11h10v2H7zM7 15h6v2H7z"/>',
  // A spacecraft with a wing on each side.
  craft: '<path d="M8.5 6h7v12h-7z"/><g><path d="M0 8.5h7v7H0z"/><path d="M17 8.5h7v7h-7z"/></g>',
  // The brackets around what is chosen.
  center: '<path d="M2 2h7v3H5v4H2zM15 2h7v7h-3V5h-4zM2 15h3v4h4v3H2zM19 15h3v7h-7v-3h4z"/><circle cx="12" cy="12" r="3.2"/>',
  // Sputnik. The arc in front of it only shows while it beeps.
  satellites: '<path d="M12.81 8.87 23.15 10.7 22.82 12.57 12.48 10.74zM12.65 10.31 23.97 17.66 22.94 19.26 11.62 11.9zM11.9 11.62 19.26 22.94 17.66 23.97 10.31 12.65zM10.74 12.48 12.57 22.82 10.7 23.15 8.87 12.81z"/><circle cx="9.2" cy="9.2" r="4.9"/><path opacity="0" d="M2.6 9.2A6.6 6.6 0 0 1 9.2 2.6L9.2 0.4A8.8 8.8 0 0 0 0.4 9.2z"/>',
  // A stone on its way down, and three arrows that pull at one place.
  stone: '<path d="M3 2h3v9H3zM10.5 2h3v6h-3zM18 2h3v9h-3z"/><path d="M8.5 11h7l4 4.5-2.5 6H8l-3.5-5.5z"/>',
  pulls: '<path d="M10.5 9h3v6h-3z"/><path d="M0 12l6.5-5v3.5H9v3H6.5V17z"/><path d="M24 12l-6.5-5v3.5H15v3h2.5V17z"/>',
  close: '<path d="m5 2.8 7 7 7-7L21.2 5l-7 7 7 7-2.2 2.2-7-7-7 7L2.8 19l7-7-7-7z"/>',
  back: '<path d="M12.5 2.5 15 5l-5.2 5.2H22v3.6H9.8L15 19l-2.5 2.5L3 12z"/>',
  // A star that has come a long way.
  ages: '<path d="M1 5h9v3H1z"/><path d="M3 10.5h8v3H3z"/><path d="M1 16h9v3H1z"/><circle cx="17.5" cy="12" r="5"/>',
  pause: '<path d="M5 4h5v16H5z"/><path d="M14 4h5v16h-5z"/>',
  play: '<path d="M6 3l15 9-15 9z"/>',
  slower: '<path d="M12 5v14L2 12z"/><path d="M22 5v14l-9-7z"/>',
  faster: '<path d="M12 5v14l10-7z"/><path d="M2 5v14l9-7z"/>',
  // To the moment before, and to the next one.
  skipback: '<path d="M20 4v16L8.5 12z"/><path d="M4 4h3.5v16H4z"/>',
  skip: '<path d="M4 4l11.5 8L4 20z"/><path d="M16.5 4H20v16h-3.5z"/>',
  // Today lies between the past and the future.
  now: '<path d="M1.5 5l8 7-8 7z"/><path d="M10.3 3h3.4v18h-3.4z"/><path d="M22.5 5v14l-8-7z"/>',
  tour: '<path d="M4 2h3v20H4z"/><path d="M9 3h13l-4.5 5L22 13H9z"/>',
  settings: '<path d="M9.8 0.8 14.2 0.8 14.2 6.0 9.8 6.0zM20.6 4.49 22.8 8.31 18.3 10.91 16.1 7.09zM22.8 15.69 20.6 19.51 16.1 16.91 18.3 13.09zM14.2 23.2 9.8 23.2 9.8 18.0 14.2 18.0zM3.4 19.51 1.2 15.69 5.7 13.09 7.9 16.91zM1.2 8.31 3.4 4.49 7.9 7.09 5.7 10.91z"/><path fill-rule="evenodd" d="M12 3.8a8.2 8.2 0 1 0 0 16.4 8.2 8.2 0 0 0 0-16.4zm0 4.8a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8z"/>',
  // A cross to steer with. Up, right, down, left.
  controls: '<path d="M8.5 1h7v6.3L12 10.8 8.5 7.3z"/><path d="M23 8.5v7h-6.3L13.2 12l3.5-3.5z"/><path d="M15.5 23h-7v-6.3l3.5-3.5 3.5 3.5z"/><path d="M1 15.5v-7h6.3l3.5 3.5-3.5 3.5z"/>',
  music: '<g><path d="M8 3h13v12.5h-3V8h-7v10.5H8z"/><circle cx="7.2" cy="18.3" r="3.8"/><circle cx="17.2" cy="15.3" r="3.8"/></g>',
  // The dark edge of the bar cuts through the note.
  mute: '<g><path d="M8 3h13v12.5h-3V8h-7v10.5H8z"/><circle cx="7.2" cy="18.3" r="3.8"/><circle cx="17.2" cy="15.3" r="3.8"/></g><path stroke="#000" stroke-width="2.4" paint-order="stroke" d="M2.6 .6 23.4 21.4l-2 2L.6 2.6z"/>',
  sources: '<path d="M2 4h9v16H2z"/><path d="M13 4h9v16h-9z"/>',
  feedback: '<path d="M2 3h20v14H11l-5 5v-5H2z"/>',
  about: '<path fill-rule="evenodd" d="M3 3h18v18H3zM10.5 6h3v3h-3zM10.5 10.5h3V18h-3z"/>',
  // A label that hangs on something.
  version: '<path fill-rule="evenodd" d="M2 2h10l10 10-10 10L2 12zM7 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z"/>',
  licenses: '<path fill-rule="evenodd" d="M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21zm0 3a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z"/><path fill="none" stroke="currentColor" stroke-width="2.4" d="M14.9 9.8a3.6 3.6 0 1 0 0 4.4"/>',
} as const
export type IconName = keyof typeof ICONS

export const icon = (name: IconName) => `<svg class="icon" data-name="${name}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`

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

/** Puts an icon before the words of a button, in place of the one it had. */
export function setIcon(el: HTMLElement, name: IconName) {
  el.querySelector('.icon')?.remove()
  el.insertAdjacentHTML('afterbegin', icon(name))
  el.dataset.icon = name
}

/** An icon that says enough by itself. Its name shows on hover, to the keyboard, and to screen readers. */
export function iconButton(name: IconName, label: string, onClick: () => void, className = '') {
  const el = button('', onClick, className)
  setIcon(el, name)
  el.ariaLabel = label
  return el
}

/** At the end of a line: it leads to a list, and not away from here. */
export function onward() {
  const el = node('i', 'onward')
  el.innerHTML = icon('back')
  return el
}

/** Closes a sheet. */
export const closer = (onClick: () => void) => iconButton('close', tr('Close'), onClick, 'close')

/** The main action, with an icon before its words. */
export function mainButton(name: IconName, words: string, onClick: () => void, className = 'go') {
  const el = button('', onClick, className)
  el.innerHTML = icon(name)
  el.append(node('span', '', words))
  return el
}

/** An icon within a sentence, and the words it stands for. */
export function glyph(name: IconName, words: string) {
  const el = node('span', 'glyph')
  el.innerHTML = icon(name)
  el.append(node('span', 'unseen', `${words} `))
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
      const number = this.used.indexOf(id) + 1
      const a = link(sourceUrl(id, this.about), String(number))
      a.title = tr`Source ${number}: ${SOURCES[id].label}`
      // Heard after every value, so it is short. The rest is its description.
      a.ariaLabel = tr`Source ${number}`
      el.append(a)
    }
    return el
  }

  /** All sources used so far and the article about the object, if it is about one, folded away until asked for. */
  list(article?: HTMLAnchorElement) {
    const list = node('ol', 'refs')
    // Its values from Wikipedia come from the same article.
    for (const id of this.used) list.append(node('li', '', article && id === 'wikipedia' ? article : link(sourceUrl(id, this.about), SOURCES[id].label)))
    if (article && !list.contains(article)) list.append(node('li', '', article))
    const fold = node('details', '', node('summary', '', tr('Sources'), node('span', '', String(list.children.length))), list)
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
