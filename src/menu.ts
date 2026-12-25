import { ALBUMS, MUSIC_LICENSE, musicConfig, type Album } from './albums.ts'
import { BODIES } from './bodies.ts'
import { GROUPS } from './groups.ts'
import { GUIDES, type Guide } from './guides.ts'
import { version } from '../package.json'
import { REPOSITORY } from './feedback.ts'
import { button, feedbackLink, icon, iconButton, link, node, type IconName } from './ui.ts'
import { language, locale, tr } from './words.ts'

const touch = () => matchMedia('(pointer: coarse)').matches

/** What people can switch, the language if they picked one, how loud the music is, and whether the first flight is still to come. Kept in this browser only. */
const DEFAULTS = { language: '' as '' | 'en' | 'vi', volume: musicConfig.defaultVolume as number, music: true, intro: true, night: true, orbits: true, reverseX: false, reverseY: false, keys: true, sound: true, names: true, dots: true, belts: true, borders: true, band: true, figures: false, details: false }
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

interface Switch { key: Exclude<keyof Settings, 'volume' | 'language'>; name: string; text: string }
const VIEW: Switch[] = [
  { key: 'night', name: tr('Brighten night sides'), text: tr('Off, they are black.') },
  { key: 'orbits', name: tr('Orbits and flight paths'), text: tr('Of planets, moons, stars, and probes.') },
  { key: 'names', name: tr('Names'), text: tr('Off, only what you point at has one.') },
  { key: 'dots', name: tr('Dots'), text: tr('Mark what is too small to see.') },
  { key: 'belts', name: tr('Small bodies'), text: tr`${(GROUPS.reduce((sum, g) => sum + g.shown, 0) + BODIES.filter((b) => b.dot && b.parent).length).toLocaleString(locale)} asteroids, icy bodies, and small moons. Hidden when you come close.` },
  { key: 'borders', name: tr('Invisible borders'), text: tr('Magnetic fields, the heliosphere, the Oort cloud, and the arms of the galaxy. Off, only the one you pick.') },
  { key: 'band', name: tr('Milky Way in the sky'), text: tr('The light of 1.7 billion faint stars, brighter than the eye sees it. In the free view, near the Sun.') },
  { key: 'figures', name: tr('Constellations'), text: tr('As star charts show them. They only look like this from near the Sun.') },
  { key: 'details', name: tr('Detailed cards'), text: tr('With mass, speed, and more.') },
]
const SOUND: Switch[] = [{ key: 'sound', name: tr('Sounds'), text: tr('For controls, light that arrives, and the first flight. Space is silent.') }]
const MUSIC: Switch = { key: 'music', name: tr('Music'), text: tr('One album for the solar system, and another for everything beyond.') }
const CONTROLS: Switch[] = [
  { key: 'reverseX', name: tr('Reverse left and right'), text: tr('When you drag in the free view or on a ride.') },
  { key: 'reverseY', name: tr('Reverse up and down'), text: tr('When you drag in the free view or on a ride.') },
]

/** Only for a real keyboard. Those who control the computer by voice can switch the keys off. */
const KEY_SWITCH: Switch = { key: 'keys', name: tr('Keyboard shortcuts'), text: tr('Off, letters, digits, and signs do nothing.') }

const KEYS: [string, string][] = [
  ['1 2 3', tr('Top, tilted, and free view')], ['4', tr('Sizes side by side')], [tr('Drag'), tr('Move the map, or turn the free view around what you hold')], [tr('Scroll'), tr('Zoom toward the pointer')],
  [tr('Right drag'), tr('Slide in the free view, also Shift and drag')], [tr('Ctrl drag'), tr('Look around in place in the free view')],
  ['W A S D', tr('Fly in the free view, with Shift for more speed')], ['Q E', tr('Fly down and up, or turn the tilted view')], [tr('Arrows'), tr('Move or turn')], ['+ −', tr('Zoom, like the ruler at the bottom')],
  ['H', tr('Whole system')], ['G', tr('Whole galaxy')], ['/', tr('Find an object')], ['L', tr('Ride the light')], ['F', tr('Flash of light from what is in focus')], ['M', tr('Music on and off')], ['C', tr('Share this view')], [tr('Space'), tr('Pause')], [', .', tr('Slower, faster')], ['N', tr('Back to now')], ['Esc', tr('Close, or open this menu')],
]
const GESTURES: [string, string][] = [
  [tr('One finger'), tr('Move the map, or turn the free view around what you hold')], [tr('Pinch'), tr('Zoom')], [tr('Two fingers'), tr('Slide or turn in the free view')], [tr('Tap a name'), tr('Go there')], [tr('Ruler'), tr('Drag it to zoom')],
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
  private readonly back = iconButton('back', tr('Back to the menu'), () => this.go(null))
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
    this.dialog.ariaLabel = tr('Menu')
    const close = iconButton('close', tr('Close'), () => this.close())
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
      const title = node('h1', '', tr(section))
      title.tabIndex = -1
      this.body.replaceChildren(title, ...this.sections[section].content())
      if (focus) title.focus({ preventScroll: true })
    } else {
      const list = (Object.keys(this.sections) as Section[]).map((name) => {
        const el = button('', () => this.go(name))
        el.innerHTML = icon(this.sections[name].icon)
        el.append(tr(name))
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
      node('p', '', tr`From the album “${title}” by ${by}, ${year}`),
      node('ol', 'tracks', ...tracks.map((t) => node('li', '', tr`“${t.title}” by ${by}`))),
      node('p', 'made', tr('Licensed under '), link(MUSIC_LICENSE.url, MUSIC_LICENSE.name), node('br'), link(site, new URL(site).hostname)),
    ]
    return [
      this.switch(MUSIC),
      node('label', 'volume', tr('Volume'), slider),
      ...album(ALBUMS.system, tr('In the solar system')),
      ...album(ALBUMS.beyond, tr('Beyond it')),
      node('p', 'made', tr('Changed for this site: the file format, the volume, and one track fades into the next. The artists do not endorse this site.')),
    ]
  }

  private options() {
    const part = (title: string, list: Switch[]) => [node('h2', '', title), ...list.map((s) => this.switch(s))]
    const speak = (id: 'en' | 'vi', name: string) => {
      const el = button(name, () => {
        if (id === language) return
        this.set('language', id)
        location.reload()
      }, 'text')
      Object.assign(el, { lang: id, ariaPressed: String(id === language) })
      return el
    }
    const languages = node('div', 'choice', speak('en', 'English'), speak('vi', 'Tiếng Việt'))
    languages.role = 'group'
    languages.ariaLabel = tr('Language')
    return [node('h2', '', tr('Language')), languages, ...part(tr('View'), VIEW), ...part(tr('Sound'), SOUND), ...part(tr('Controls'), [...CONTROLS, ...(touch() ? [] : [KEY_SWITCH])])]
  }

  private controls() {
    const row = (key: Node | string, text: string) => node('div', '', node('dt', '', key), node('dd', '', text))
    if (!touch()) return [node('dl', '', ...KEYS.map(([key, text]) => row(key, text)))]
    // A finger cannot hover, so this is where the icons get their names.
    const icons = [...document.querySelectorAll<HTMLButtonElement>('#bar button[data-icon]')].filter((b) => b.offsetWidth).map((b) => {
      const key = node('span')
      key.innerHTML = icon(b.dataset.icon as IconName)
      // The name of this one says what is on now.
      return row(key, b.id === 'next-view' ? tr('Changes the view: top, tilted, or free') : b.ariaLabel ?? '')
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
      row(tr('From the Sun to Pluto'), tr('The first flight again, in half a minute'), () => this.on.flight()),
      ...GUIDES.map((g) => row(g.name, tr`${g.about}. ${g.stops.length} stops`, () => this.on.guide(g))),
    ]
  }

  private about() {
    const sources = button(tr('All sources'), () => this.close(() => this.on.sources()), 'plain')
    sources.insertAdjacentHTML('afterbegin', icon('sources'))
    return [
      // In Luit's own voice.
      node('p', '', tr('It started with The Expanse. I’d seen the series before and read all of the books, and watching it again, I noticed how hard it is to get a sense of how vast and empty our solar system is. So I wanted something that lets you feel it. Nothing special - just our entire solar system, its neighborhood, and our galaxy, at true scale.')),
      node('p', '', tr('There are two rules: true scale, always, and we don’t make anything up; every value, image, and motion has a source you can open. That’s also why you see next to nothing when you zoom out. The planets are all there, they’re just tiny, and space is mostly, well, space.')),
      node('p', '', tr('Have fun getting lost out there! Luit')),
      node('h2', '', tr('What you see')),
      node('p', '', tr('The years from 1950 to 2100. Only “Sizes” leaves out the distances.')),
      node('p', '', tr('Dots, names, and lines are only guides. A line shows where an object has just been, and its whole path once you point at it or pick it. They are white, and yellow for what people built; the dots of the Milky Way are explained in its details. The objects themselves have their true colors. If a moon circles too fast to follow, an even ring stays.')),
      node('p', '', tr('Some things cannot be shown as they are, like the glow around the Sun or a night side. Pick an object to read what was changed.')),
      node('h2', '', tr('Take it along')),
      node('p', '', tr('After the first visit, this also works without a connection, with less detailed maps of places you have not been to. The menu of most browsers can put it on your home screen or among your apps.')),
      sources,
      node('p', 'maker', link('https://claude.com', 'Claude Opus 5.6')),
      node('p', '', tr('An AI model by Anthropic. It wrote all of the code, designed what you see, searched the papers for the values, and tested the result against NASA’s data.')),
      node('p', 'maker', link('https://luitpold.me', 'Luit')),
      node('p', '', tr('The idea, the rules, and the decisions.')),
      node('p', 'made', tr('A personal, non-commercial project.')),
      node('p', 'made links', link(`${REPOSITORY}/releases`, tr`Version ${version}`), link(REPOSITORY, tr('Code')), link(`${BASE}objects/`, tr('All objects')), link(`${BASE}credits.txt`, tr('Credits')), link(`${BASE}imprint/`, tr('Imprint')), link(`${BASE}privacy/`, tr('Privacy'))),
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
      node('p', '', tr('The forms are on GitHub and need an account there. Your view and the version of the site are filled in.')),
      row(tr('Something is wrong'), tr('A value, a name, a picture, or a motion'), 'wrong-data'),
      row(tr('Something does not work'), tr('It stutters, looks broken, or does not react'), 'problem'),
      row(tr('Idea'), tr('Something you would like to see'), 'idea'),
      node('p', 'made', tr('Or write to '), mail, '.'),
    ]
  }
}
