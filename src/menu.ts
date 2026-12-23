import { button, icon, node } from './ui.ts'

/** What people can switch. Kept in this browser only. */
const DEFAULTS = { night: true, orbits: true, reverseX: false, reverseY: false }
export type Settings = typeof DEFAULTS
const KEY = 'settings'

function load(): Settings {
  const settings = { ...DEFAULTS }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      const value = (saved as Partial<Settings> | null)?.[k]
      if (typeof value === 'boolean') settings[k] = value
    }
  } catch { /* Storage is blocked or damaged: the defaults do. */ }
  return settings
}

const SWITCHES: { key: keyof Settings; name: string; text: string }[] = [
  { key: 'night', name: 'Brighten night sides', text: 'Shows the whole globe. Off, night sides are black.' },
  { key: 'orbits', name: 'Orbits and flight paths', text: 'Off, you see space the way it is: without lines.' },
  { key: 'reverseX', name: 'Reverse left and right', text: 'For dragging in the free view and on a ride.' },
  { key: 'reverseY', name: 'Reverse up and down', text: 'For dragging in the free view and on a ride.' },
]

const KEYS: [string, string][] = [
  ['1 2 3', 'Top view, isometric view, free view'], ['Drag', 'Move the map, or turn the free view around what you hold'], ['Scroll', 'Zoom toward the pointer'],
  ['Right drag', 'Slide in the free view, also Shift and drag'], ['Ctrl drag', 'Look around in place in the free view'],
  ['W A S D', 'Fly in the free view, with Shift for more speed'], ['Q E', 'Fly down and up, or turn the isometric view'], ['Arrows', 'Move or turn'], ['+ −', 'Zoom'],
  ['H', 'Whole system'], ['/', 'Find an object'], ['L', 'Ride the light'], ['Space', 'Pause'], [', .', 'Slower, faster'], ['N', 'Back to now'], ['Esc', 'Close, or open this menu'],
]
const GESTURES: [string, string][] = [
  ['One finger', 'Move the map, or turn the free view around what you hold'], ['Pinch', 'Zoom'], ['Two fingers', 'Slide or turn in the free view'], ['Tap a name', 'Go there'],
]

export interface MenuActions {
  /** The person switched something, or the saved settings were just loaded. */
  settings(s: Settings): void
  sources(): void
  opened(): void
  closed(): void
}

/** The pause menu: a list of sections on one side, the chosen section on the other. */
export class Menu {
  private readonly dialog = document.createElement('dialog')
  private readonly settings = load()
  private readonly body = node('div', 'body')
  private readonly on: MenuActions

  constructor(on: MenuActions) {
    this.on = on
    this.dialog.id = 'menu'
    const title = node('h1', '', 'Size of the Solar System')
    title.id = 'menu-title'
    this.dialog.setAttribute('aria-labelledby', title.id)

    const sections: [string, () => Node[]][] = [['Options', () => this.options()], ['Controls', () => this.controls()], ['About', () => this.about()]]
    const tabs = sections.map(([name, render]) => {
      const tab = button(name, () => {
        for (const t of tabs) t.ariaCurrent = String(t === tab)
        this.body.replaceChildren(...render())
      })
      return tab
    })
    const resume = button('Resume', () => this.close(), 'go')
    resume.autofocus = true
    const nav = node('nav', '', resume, ...tabs)
    nav.ariaLabel = 'Menu'
    this.dialog.append(node('div', 'frame', node('header', '', title, node('p', '', 'Paused')), nav, this.body))
    document.body.append(this.dialog)
    tabs[0].click()

    // The dialog itself is only hit outside its content.
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.close() })
    this.dialog.addEventListener('close', () => on.closed())
    on.settings(this.settings)
  }

  get open() {
    return this.dialog.open
  }

  show() {
    if (this.open) return
    this.dialog.showModal()
    this.on.opened()
  }

  close() {
    this.dialog.close()
  }

  private options() {
    return SWITCHES.map(({ key, name, text }) => {
      const el = button('', () => {
        this.settings[key] = !this.settings[key]
        el.ariaChecked = String(this.settings[key])
        try {
          localStorage.setItem(KEY, JSON.stringify(this.settings))
        } catch { /* Works until the page closes. */ }
        this.on.settings(this.settings)
      }, 'switch')
      el.role = 'switch'
      el.ariaChecked = String(this.settings[key])
      el.append(node('span', '', name, node('small', '', text)), node('i'))
      return el
    })
  }

  private controls() {
    const list = matchMedia('(pointer: coarse)').matches ? GESTURES : KEYS
    return [node('dl', '', ...list.map(([key, text]) => node('div', '', node('dt', '', key), node('dd', '', text))))]
  }

  private about() {
    const sources = button('All sources', () => {
      this.close()
      this.on.sources()
    }, 'plain')
    sources.insertAdjacentHTML('afterbegin', icon('sources'))
    return [
      node('p', '', 'The solar system at true scale, from 1950 to 2100. Nothing is enlarged and nothing is made up: every value, image, and motion has a linked source.'),
      node('p', '', 'What cannot be shown as it is, like the glow of the corona or a night side, is described on the card of the object.'),
      node('p', '', 'A personal, non-commercial project.'),
      sources,
    ]
  }
}
