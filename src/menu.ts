import { ALBUMS, MUSIC_LICENSE, musicConfig, type Album } from './albums.ts'
import { BODIES } from './bodies.ts'
import { GROUPS } from './groups.ts'
import { GUIDES, type Guide } from './guides.ts'
import { version } from '../package.json'
import { REPOSITORY } from './feedback.ts'
import { button, feedbackLink, icon, iconButton, link, node, type IconName } from './ui.ts'

const touch = () => matchMedia('(pointer: coarse)').matches

/** What people can switch, how loud the music is, and whether the first flight is still to come. Kept in this browser only. */
const DEFAULTS = { volume: musicConfig.defaultVolume as number, music: true, intro: true, night: true, orbits: true, reverseX: false, reverseY: false, keys: true, sound: true, names: true, dots: true, belts: true, borders: true, band: true, figures: false, details: false }
export type Settings = typeof DEFAULTS
const KEY = 'settings'
const BASE = import.meta.env.BASE_URL

function load(): Settings {
  const settings = { ...DEFAULTS }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const known = Object.keys(DEFAULTS).filter((k) => typeof (saved as Partial<Settings> | null)?.[k as keyof Settings] === typeof DEFAULTS[k as keyof Settings])
    Object.assign(settings, Object.fromEntries(known.map((k) => [k, (saved as Settings)[k as keyof Settings]])))
    settings.volume = Math.max(0, Math.min(1, settings.volume))
  } catch { /* Storage is blocked or damaged: the defaults do. */ }
  return settings
}

interface Switch { key: Exclude<keyof Settings, 'volume'>; name: string; text: string }
const VIEW: Switch[] = [
  { key: 'night', name: 'Brighten night sides', text: 'Off, they are black.' },
  { key: 'orbits', name: 'Orbits and flight paths', text: 'Of planets, moons, stars, and probes.' },
  { key: 'names', name: 'Names', text: 'Off, only what you point at has one.' },
  { key: 'dots', name: 'Dots', text: 'Mark what is too small to see.' },
  { key: 'belts', name: 'Small bodies', text: `${(GROUPS.reduce((sum, g) => sum + g.shown, 0) + BODIES.filter((b) => b.dot && b.parent).length).toLocaleString('en-US')} asteroids, icy bodies, and small moons. Hidden when you come close.` },
  { key: 'borders', name: 'Invisible borders', text: 'Magnetic fields, the heliosphere, the Oort cloud, and the arms of the galaxy. Off, only the one you pick.' },
  { key: 'band', name: 'Milky Way in the sky', text: 'The light of 1.7 billion faint stars, brighter than the eye sees it. In the free view, near the Sun.' },
  { key: 'figures', name: 'Constellations', text: 'As star charts show them. They only look like this from near the Sun.' },
  { key: 'details', name: 'Detailed cards', text: 'With mass, speed, and more.' },
]
const SOUND: Switch[] = [{ key: 'sound', name: 'Sounds', text: 'For controls, light that arrives, and the first flight. Space is silent.' }]
const MUSIC: Switch = { key: 'music', name: 'Music', text: 'One album for the solar system, and another for everything beyond.' }
const CONTROLS: Switch[] = [
  { key: 'reverseX', name: 'Reverse left and right', text: 'When you drag in the free view or on a ride.' },
  { key: 'reverseY', name: 'Reverse up and down', text: 'When you drag in the free view or on a ride.' },
]

/** Only for a real keyboard. Those who control the computer by voice can switch the keys off. */
const KEY_SWITCH: Switch = { key: 'keys', name: 'Keyboard shortcuts', text: 'Off, letters, digits, and signs do nothing.' }

const KEYS: [string, string][] = [
  ['1 2 3', 'Top, tilted, and free view'], ['4', 'Sizes side by side'], ['Drag', 'Move the map, or turn the free view around what you hold'], ['Scroll', 'Zoom toward the pointer'],
  ['Right drag', 'Slide in the free view, also Shift and drag'], ['Ctrl drag', 'Look around in place in the free view'],
  ['W A S D', 'Fly in the free view, with Shift for more speed'], ['Q E', 'Fly down and up, or turn the tilted view'], ['Arrows', 'Move or turn'], ['+ −', 'Zoom, like the ruler at the bottom'],
  ['H', 'Whole system'], ['G', 'Whole galaxy'], ['/', 'Find an object'], ['L', 'Ride the light'], ['F', 'Flash of light from what is in focus'], ['M', 'Music on and off'], ['C', 'Share this view'], ['Space', 'Pause'], [', .', 'Slower, faster'], ['N', 'Back to now'], ['Esc', 'Close, or open this menu'],
]
const GESTURES: [string, string][] = [
  ['One finger', 'Move the map, or turn the free view around what you hold'], ['Pinch', 'Zoom'], ['Two fingers', 'Slide or turn in the free view'], ['Tap a name', 'Go there'], ['Ruler', 'Drag it to zoom'],
]

export interface MenuActions {
  /** The person changed something, or the saved settings were just loaded. */
  settings(s: Settings, changed?: keyof Settings): void
  sources(): void
  flight(): void
  guide(of: Guide): void
  /** The link to what is on the screen. */
  view(): string
  opened(): void
  /** Whether something else begins now. */
  closed(more: boolean): void
}

type Section = 'Tours' | 'Music' | 'Options' | 'Controls' | 'Feedback' | 'About'

/** The pause menu: a list of sections, and in its place the one that was chosen. */
export class Menu {
  private readonly dialog = document.createElement('dialog')
  private readonly settings = load()
  private readonly body = node('div', 'body')
  private readonly back = iconButton('back', 'Back to the menu', () => this.go(null))
  private readonly on: MenuActions
  private readonly sections: Record<Section, { icon: IconName; content: () => Node[] }> = {
    Tours: { icon: 'tour', content: () => this.tours() },
    Music: { icon: 'music', content: () => this.music() },
    Options: { icon: 'options', content: () => this.options() },
    Controls: { icon: 'free', content: () => this.controls() },
    Feedback: { icon: 'feedback', content: () => this.feedback() },
    About: { icon: 'about', content: () => this.about() },
  }
  /** What to do once the menu has closed and everybody knows. */
  private then: (() => void) | null = null

  constructor(on: MenuActions) {
    this.on = on
    this.dialog.id = 'menu'
    this.dialog.ariaLabel = 'Menu'
    const close = iconButton('close', 'Close', () => this.close())
    close.autofocus = true
    this.dialog.append(node('div', 'sheet', node('header', '', close, this.back), this.body))
    document.body.append(this.dialog)

    // The dialog itself is only hit outside its content.
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.close() })
    this.dialog.addEventListener('close', () => {
      on.closed(this.then !== null)
      this.then?.()
      this.then = null
    })
    on.settings(this.settings)
  }

  get open() {
    return this.dialog.open
  }

  /** Opens with the list, or at a section. */
  show(section: Section | null = null) {
    if (this.open) return
    this.go(section, false)
    this.dialog.showModal()
    this.on.opened()
  }

  /** To a section, or back to the list with the focus where it was. */
  private go(section: Section | null, focus = true) {
    const from = this.body.querySelector('h1')?.textContent
    this.back.hidden = section === null
    if (section) {
      const title = node('h1', '', section)
      title.tabIndex = -1
      this.body.replaceChildren(title, ...this.sections[section].content())
      if (focus) title.focus({ preventScroll: true })
    } else {
      const list = (Object.keys(this.sections) as Section[]).map((name) => {
        const el = button('', () => this.go(name))
        el.innerHTML = icon(this.sections[name].icon)
        el.append(name)
        return el
      })
      this.body.replaceChildren(node('nav', '', ...list))
      if (focus) list.find((el) => el.textContent === from)?.focus()
    }
    this.body.scrollTop = 0
  }

  close(then: (() => void) | null = null) {
    this.then = then
    this.dialog.close()
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]) {
    this.settings[key] = value
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings))
    } catch { /* Works until the page closes. */ }
    this.on.settings(this.settings, key)
  }

  private switch({ key, name, text }: Switch) {
    const el = button('', () => {
      this.set(key, !this.settings[key])
      el.ariaChecked = String(this.settings[key])
    }, 'switch')
    el.role = 'switch'
    el.ariaChecked = String(this.settings[key])
    el.append(node('span', '', name, node('small', '', text)), node('i'))
    return el
  }

  private music() {
    const slider = node('input')
    Object.assign(slider, { type: 'range', min: '0', max: '1', step: '0.05', value: String(this.settings.volume) })
    slider.addEventListener('input', () => this.set('volume', Number(slider.value)))
    const album = ({ title, by, year, url, site, tracks }: Album, where: string) => [
      node('h2', '', where),
      node('p', 'maker', link(url, title)),
      node('p', '', `From the album “${title}” by ${by}, ${year}`),
      node('ol', 'tracks', ...tracks.map((t) => node('li', '', `“${t.title}” by ${by}`))),
      node('p', 'made', 'Licensed under ', link(MUSIC_LICENSE.url, MUSIC_LICENSE.name), node('br'), link(site, new URL(site).hostname)),
    ]
    return [
      this.switch(MUSIC),
      node('label', 'volume', 'Volume', slider),
      ...album(ALBUMS.system, 'In the solar system'),
      ...album(ALBUMS.beyond, 'Beyond it'),
      node('p', 'made', 'Changed for this site: the file format, the volume, and one track fades into the next. The artists do not endorse this site.'),
    ]
  }

  private options() {
    const part = (title: string, list: Switch[]) => [node('h2', '', title), ...list.map((s) => this.switch(s))]
    return [...part('View', VIEW), ...part('Sound', SOUND), ...part('Controls', [...CONTROLS, ...(touch() ? [] : [KEY_SWITCH])])]
  }

  private controls() {
    const row = (key: Node | string, text: string) => node('div', '', node('dt', '', key), node('dd', '', text))
    if (!touch()) return [node('dl', '', ...KEYS.map(([key, text]) => row(key, text)))]
    // A finger cannot hover, so this is where the icons get their names.
    const icons = [...document.querySelectorAll<HTMLButtonElement>('#bar button[data-icon]')].filter((b) => b.offsetWidth).map((b) => {
      const key = node('span')
      key.innerHTML = icon(b.dataset.icon as IconName)
      return row(key, b.ariaLabel ?? '')
    })
    return [node('dl', '', ...GESTURES.map(([key, text]) => row(key, text)), ...icons)]
  }

  private tours() {
    const row = (name: string, text: string, start: () => void) => {
      const el = button('', () => this.close(start), 'tour')
      el.append(name, node('small', '', text))
      return el
    }
    return [
      row('From the Sun to Pluto', 'The first flight again, in half a minute', () => this.on.flight()),
      ...GUIDES.map((g) => row(g.name, `${g.about}. ${g.stops.length} stops`, () => this.on.guide(g))),
    ]
  }

  private about() {
    const sources = button('All sources', () => this.close(() => this.on.sources()), 'plain')
    sources.insertAdjacentHTML('afterbegin', icon('sources'))
    return [
      // In Luit's own voice.
      node('p', '', 'It started with The Expanse. I’d seen the series before and read all of the books, and watching it again, I noticed how hard it is to get a sense of how vast and empty our solar system is. So I wanted something that lets you feel it. Nothing special - just our entire solar system, its neighborhood, and our galaxy, at true scale.'),
      node('p', '', 'There are two rules: true scale, always, and we don’t make anything up; every value, image, and motion has a source you can open. That’s also why you see next to nothing when you zoom out. The planets are all there, they’re just tiny, and space is mostly, well, space.'),
      node('p', '', 'Have fun getting lost out there! Luit'),
      node('h2', '', 'What you see'),
      node('p', '', 'The years from 1950 to 2100. Only “Sizes” leaves out the distances.'),
      node('p', '', 'Dots, names, and lines are only guides. A line shows where an object has just been, and its whole path once you point at it or pick it. They are white, and yellow for what people built. The objects themselves have their true colors. If a moon circles too fast to follow, an even ring stays.'),
      node('p', '', 'Some things cannot be shown as they are, like the glow around the Sun or a night side. Pick an object to read what was changed.'),
      node('h2', '', 'Take it along'),
      node('p', '', 'After the first visit, this also works without a connection, with less detailed maps of places you have not been to. The menu of most browsers can put it on your home screen or among your apps.'),
      sources,
      node('p', 'maker', link('https://claude.com', 'Claude Opus 5.6')),
      node('p', '', 'An AI model by Anthropic. It wrote all of the code, designed what you see, searched the papers for the values, and tested the result against NASA’s data.'),
      node('p', 'maker', link('https://luitpold.me', 'Luit')),
      node('p', '', 'The idea, the rules, and the decisions.'),
      node('p', 'made', 'A personal, non-commercial project.'),
      node('p', 'made links', link(`${REPOSITORY}/releases`, `Version ${version}`), link(REPOSITORY, 'Code'), link(`${BASE}objects/`, 'All objects'), link(`${BASE}credits.txt`, 'Credits'), link(`${BASE}imprint/`, 'Imprint'), link(`${BASE}privacy/`, 'Privacy')),
    ]
  }

  private feedback() {
    const row = (name: string, text: string, form: Parameters<typeof feedbackLink>[1]) => {
      const el = feedbackLink(name, form, () => this.on.view())
      el.className = 'tour'
      el.append(node('small', '', text))
      return el
    }
    const mail = link('mailto:hi@lui.vn', 'hi@lui.vn')
    mail.target = ''
    return [
      node('p', '', 'The forms are on GitHub and need an account there. Your view and the version of the site are filled in.'),
      row('Something is wrong', 'A value, a name, a picture, or a motion', 'wrong-data'),
      row('Something does not work', 'It stutters, looks broken, or does not react', 'problem'),
      row('Idea', 'Something you would like to see', 'idea'),
      node('p', 'made', 'Or write to ', mail, '.'),
    ]
  }
}
