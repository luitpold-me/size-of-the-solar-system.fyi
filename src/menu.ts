import { ALBUMS, MUSIC_LICENSE, musicConfig, type Album } from './albums.ts'
import { BODIES } from './bodies.ts'
import FAINT_STARS from './data/faint-stars.json'
import orbiters from './data/orbiters.json'
import { GROUPS } from './groups.ts'
import { BASICS, GUIDES, type Guide } from './guides.ts'
import { install, wayToInstall, type Way } from './install.ts'
import { version } from '../package.json'
import { REPOSITORY } from './feedback.ts'
import { button, closer, feedbackLink, icon, iconButton, link, mainButton, node, onward, type IconName } from './ui.ts'
import { us } from './units.ts'
import { language, locale, tr, type Language } from './words.ts'

const touch = () => matchMedia('(pointer: coarse)').matches

/** What people can switch, the language if they picked one, units and clock, how loud the music is, and whether the first flight is still to come. Kept in this browser only. */
const DEFAULTS = { language: '' as '' | Language, units: 'metric' as 'metric' | 'us', clock: 'h23' as 'h23' | 'h12', volume: musicConfig.defaultVolume as number, music: true, intro: true, night: true, rings: true, orbits: true, satellites: false, probes: true, reverseX: false, reverseY: false, keys: true, sound: true, names: true, dots: true, belts: true, borders: true, spots: false, band: true, dust: true, corners: true, faint: true, poles: false, trails: false, figures: false, mainNames: false, onlyNames: false, /** Whether the cards show all values. They have a button for it. */ details: false }
export type Settings = typeof DEFAULTS
const KEY = 'settings'
/** What the view shows with only the names, whatever else is on. All of that comes back afterward. */
const ONLY_NAMES = { names: true, dots: false, orbits: false, figures: false, belts: false, satellites: false, borders: false, spots: false, poles: false, trails: false } satisfies Partial<Settings>
const BASE = import.meta.env.BASE_URL

function load(): Settings {
  const settings = { ...DEFAULTS }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const known = Object.keys(DEFAULTS).filter((k) => typeof (saved as Partial<Settings> | null)?.[k as keyof Settings] === typeof DEFAULTS[k as keyof Settings])
    Object.assign(settings, Object.fromEntries(known.map((k) => [k, (saved as Settings)[k as keyof Settings]])))
    settings.volume = Math.max(0, Math.min(1, settings.volume))
    if (settings.clock !== 'h12') settings.clock = 'h23'
  } catch { /* Storage is blocked or damaged: the defaults do. */ }
  return settings
}

type Lever = Exclude<keyof Settings, 'volume' | 'language' | 'units' | 'clock' | 'intro' | 'details'>
/** Some belong together, so that one switch does for both. It is on if any of them is. */
interface Switch { keys: [Lever, ...Lever[]]; name: string; text: string }
const LABELS: Switch[] = [
  { keys: ['names', 'dots'], name: tr('Names and dots'), text: tr('Off, only what you point at has a name.') },
  { keys: ['mainNames'], name: tr('Main names only'), text: tr('Without the gray ones, such as probes and the smallest moons.') },
  { keys: ['onlyNames'], name: tr('Nothing but names'), text: tr('No dots, orbits, or borders. Only a thin line leads from each name to its place.') },
]
/** What the view shows. */
const LAYERS: Switch[] = [
  ...LABELS,
  { keys: ['orbits'], name: tr('Orbits and flight paths'), text: '' },
  { keys: ['figures'], name: tr('Constellations'), text: tr('They only look like this from near the Sun.') },
  { keys: ['belts'], name: tr('Asteroids and small moons'), text: tr`${(GROUPS.reduce((sum, g) => sum + g.shown, 0) + BODIES.filter((b) => b.dot && b.parent).length).toLocaleString(locale)} dots, icy bodies too. Hidden when you come close.` },
  { keys: ['satellites'], name: tr('Satellites'), text: tr`${orbiters.active.toLocaleString(locale)} dots around Earth, much larger than they are. Their list takes 0.4 MB.` },
  { keys: ['probes'], name: tr('Probes and stations'), text: tr('Off, only the one you pick.') },
  { keys: ['borders'], name: tr('Invisible borders'), text: tr('Magnetic fields, the Oort cloud, the arms of the galaxy, and more. Off, only the one you pick.') },
  { keys: ['spots'], name: tr('Lagrange points'), text: tr('Empty spots where small things stay in step with two bodies. Off, only the one you pick.') },
  { keys: ['poles'], name: tr('North'), text: tr('A line through the poles of the globe you pick.') },
]
/** Only among the stars, when somebody travels through time. */
const TRAILS: Switch = { keys: ['trails'], name: tr('Trails of the stars'), text: tr('Lines behind them that show where they came from.') }
const PICTURE: Switch[] = [
  { keys: ['night'], name: tr('Brighten night sides'), text: tr('Off, they are black, except for the lights on Earth.') },
  { keys: ['rings'], name: tr('Brighten faint rings'), text: tr('Off, they are as dark as they really are.') },
  { keys: ['faint'], name: tr`${FAINT_STARS.count.toLocaleString(locale)} faint stars`, text: tr('They light up once you leave for the stars. They take 2.4 MB, so they stay away if your browser saves data.') },
  { keys: ['band'], name: tr('Glow of the Milky Way'), text: tr('The light of 1.7 billion faint stars, brighter than the eye sees it. In the 3D view, near the Sun.') },
  { keys: ['dust', 'corners'], name: tr('Effects'), text: tr('Passing dust when you fly and, on a large screen, darker corners. Neither is real.') },
]
const MUSIC: Switch = { keys: ['music'], name: tr('Music'), text: tr('One album for the solar system, and another for everything beyond.') }
const SOUNDS: Switch = { keys: ['sound'], name: tr('Sounds'), text: tr('For controls, light that arrives, and the first flight. Space is silent.') }
const REVERSE: Switch = { keys: ['reverseX', 'reverseY'], name: tr('Invert look'), text: tr('Inverts the X and Y axes when you turn the camera.') }
/** Only for a real keyboard. Those who control the computer by voice can switch the keys off. */
const KEY_SWITCH: Switch = { keys: ['keys'], name: tr('Keyboard shortcuts'), text: tr('Off, letters, digits, and signs do nothing.') }

const MOD = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'
const KEYS: [string, string][] = [
  ['1 2 3', tr('Seen from above, tilted, and in 3D')], ['4', tr('Sizes side by side')], [tr('Drag'), tr('Turn around what you hold, or move the map')], [tr('Scroll'), tr('Zoom toward the pointer')], [tr('Click beside'), tr('Close the panel, then let go')],
  [tr('Right drag'), tr('Slide, also Shift and drag')], [tr('Ctrl drag'), tr('Look around in place')],
  ['W A S D', tr('Fly, with Shift for more speed')], ['Q E', tr('Fly down and up, or turn the tilted view')], [tr('Arrows'), tr('Move or turn')], ['+ −', tr('Zoom, like the ruler at the bottom')],
  ['H', tr('Whole system')], ['G', tr('Whole galaxy')], [`/ ${MOD} K`, tr('Find an object')], ['L', tr('Ride the light')], ['F', tr('Flash of light from what is in focus')], ['M', tr('Music on and off')], ['C', tr('Share this view')], ['U', tr('Nothing but space')], [tr('Space'), tr('Pause')], [', .', tr('Backward, forward')], ['Page Up Page Down', tr('Next moment and the one before, on the line of the years')], ['N', tr('Back to today')], ['T', tr('Time, and other dates')], ['V', tr('Layers, or what you see')], ['R', tr('Center the view')], ['Esc', tr('Close, let go, or open this menu')],
]
/** Only a narrow or upright screen has it. */
const BOX = tr('The box below')
const boxed = () => getComputedStyle(document.documentElement).getPropertyValue('--layout') === 'tall'
const GESTURES: [string, string][] = [
  [tr('Tap a name'), tr('Go there')], [tr('Tap it again'), tr('Close or open its card')], [tr('Tap beside it'), tr('Close its card, then let go')], [tr('One finger'), tr('Turn around the object, or move the map')], [tr('Pinch'), tr('Zoom to the object, or to the closest one')], [tr('Double tap'), tr('Zoom in')],
  [tr('Two fingers'), tr('Slide or turn')], [tr('Scale'), tr('Touch it and slide to zoom')], [BOX, tr('Pull it up for details, and down for space')], [tr('Center'), tr('Back to the object, upright')],
]

/** A work, its address, a word between, and who made it, with their address. */
const INSPIRATIONS: [string, string, string, string, string][] = [
  ['Travel from the Sun to Jupiter at the Speed of Light', 'https://youtu.be/2BmXK1eRo0Q', tr('by'), 'razvan524', 'https://www.youtube.com/@razvan524'],
  ['Carl Sagan - Pale Blue Dot', 'https://www.youtube.com/watch?v=wupToqz1e2g', tr('by'), 'carlsagandotcom', 'https://www.youtube.com/@carlsagandotcom'],
  ['alpha-Centauri', 'https://de.wikipedia.org/wiki/Alpha-Centauri', tr('with'), 'Harald Lesch', 'https://en.wikipedia.org/wiki/Harald_Lesch'],
  ['Universe Sandbox', 'https://en.wikipedia.org/wiki/Universe_Sandbox', tr('by'), 'Giant Army', 'https://store.steampowered.com/app/230290/Universe_Sandbox/'],
  ['I Fast-Forwarded the Stars 2 Million Years', 'https://www.youtube.com/watch?v=9_ZcoRae1kk', tr('by'), 'Epic Spaceman', 'https://www.youtube.com/@EpicSpaceman'],
]

export interface MenuActions {
  /** The person changed something, or the saved settings were just loaded. These are the ones that count now. */
  settings(s: Settings, changed?: keyof Settings): void
  sources(): void
  flight(): void
  guide(of: Guide): void
  /** The link to what is on the screen. */
  view(): string
  share(): void
  /** The buttons for the ways to look at space. None on a ride, which goes its own way. */
  views(): HTMLElement | null
  /** Whether somebody travels through millions of years. */
  ages(): boolean
  light(): void
  sizes(): void
  route(): void
  travel(): void
  /** Everything but space. */
  hide(): void
  /** What is playing, and who made it. Empty while it is silent. */
  playing(): string
  /** Whether music waits until somebody asks for it, although it is on. */
  silent(): boolean
  /** `before` is whether it was open already, with something else. */
  opened(before: boolean): void
  /** Just before it closes. */
  closes(): void
  /** Whether something else begins now. */
  closed(more: boolean): void
}

export type Section = 'Tours' | 'Music' | 'Settings' | 'Controls' | 'Feedback' | 'About' | 'Install' | 'Layers'

const NAMES: Record<Section, string> = { Tours: tr('Tours'), Music: tr('Music'), Settings: tr('Settings'), Controls: tr('How to move around'), Feedback: tr('Feedback'), About: tr('About'), Install: tr('Put it on your home screen'), Layers: tr('Layers') }

/** What opens from the bar: a list of what there is to do, and in its place the section that was chosen. What the view shows has a button of its own. */
export class Menu {
  private readonly dialog = document.createElement('dialog')
  private readonly settings = load()
  private readonly body = node('div', 'body')
  private readonly back = iconButton('back', tr('Back to the menu'), () => this.up())
  private readonly title = node('h1')
  /** How the line in the list said that it is done. The browser may offer its button only after that. */
  private way: Way | null = null
  /** What is open, or null for the list. */
  section: Section | null = null
  /** What somebody has opened it with. Nothing leads from there to the list, because they have not come from it. */
  private first: Section | null = null
  private readonly on: MenuActions
  private readonly sections: Record<Section, { icon: IconName; content: () => Node[] }> = {
    Tours: { icon: 'tour', content: () => this.tours() },
    Music: { icon: 'music', content: () => this.music() },
    Settings: { icon: 'settings', content: () => this.choices() },
    Controls: { icon: 'controls', content: () => this.controls() },
    Feedback: { icon: 'feedback', content: () => this.feedback() },
    About: { icon: 'about', content: () => this.about() },
    Install: { icon: 'install', content: () => this.install() },
    Layers: { icon: 'layers', content: () => this.layers() },
  }
  /** What to do once the menu has closed and everybody knows. */
  private then: (() => void) | null = null

  constructor(on: MenuActions) {
    this.on = on
    this.dialog.id = 'menu'
    const close = closer(() => this.close())
    close.autofocus = true
    this.title.tabIndex = -1
    this.back.classList.add('back')
    this.dialog.append(node('i', 'grip'), node('header', '', this.back, this.title, close), this.body)
    document.body.append(this.dialog)
    this.dialog.addEventListener('close', () => {
      on.closed(this.then !== null)
      this.then?.()
      this.then = null
    })
    on.settings(this.now)
  }

  /** What counts now: some settings wait while there is nothing but names. */
  private get now(): Settings {
    return this.settings.onlyNames ? { ...this.settings, ...ONLY_NAMES } : this.settings
  }

  get open() {
    return this.dialog.open
  }

  /** Opens with the list, or at a section. `first` is where the way back ends. */
  show(section: Section | null = null, first = section) {
    this.first = first
    this.go(section, false)
    // Never on top of everything: space goes on behind it, and the bar stays in use.
    const before = this.open
    if (!before) this.dialog.show()
    this.on.opened(before)
  }

  /** Back to the list, or to the settings from what is a part of them. False at the place somebody has begun with. */
  up() {
    if (this.section === this.first) return false
    this.go(this.section === 'Music' ? 'Settings' : null)
    return true
  }

  /** Among the stars there are other layers. */
  renew() {
    if (this.open && this.section === 'Layers') this.go('Layers', false)
  }

  /** Another track has begun while the list may be open. */
  tellPlaying(text: string) {
    const line = this.body.querySelector('[data-section="Music"] > span')
    if (!line) return
    line.querySelector('small')?.remove()
    if (text) line.append(node('small', '', text))
  }

  /** Whether an element is a part of it. */
  has(el: EventTarget | null) {
    return el instanceof Node && this.dialog.contains(el)
  }

  /** To a section, or back to the list with the focus where it was. */
  private go(section: Section | null, focus = true) {
    const from = this.section
    this.section = section
    this.back.hidden = section === this.first
    this.back.ariaLabel = section === 'Music' ? tr('Back to the settings') : tr('Back to the menu')
    this.title.textContent = section === 'Install' ? this.installName() : section ? NAMES[section] : tr('Menu')
    this.dialog.ariaLabel = this.title.textContent
    this.body.replaceChildren(...(section ? this.sections[section].content() : this.list()))
    this.body.scrollTop = 0
    if (!focus) return
    const back = this.body.querySelector<HTMLElement>(`[data-section="${from}"]`)
    ;(back ?? this.title).focus({ preventScroll: true })
  }

  /** A line with an icon. What it does begins once the menu has closed. */
  private line(name: IconName, words: string, text: string, act: () => void, stays = false) {
    return this.fill(button('', () => (stays ? act() : this.close(act)), 'line'), name, words, text)
  }

  /** The same for what is on another page. */
  private lineTo(name: IconName, words: string, text: string, href: string) {
    const el = link(href)
    el.className = 'line'
    return this.fill(el, name, words, text)
  }

  private fill(el: HTMLElement, name: IconName, words: string, text: string) {
    el.innerHTML = icon(name)
    el.append(node('span', '', words, ...(text ? [node('small', '', text)] : [])))
    return el
  }

  private list() {
    const to = (section: Section, words = NAMES[section], text = '') => {
      const el = this.line(this.sections[section].icon, words, text, () => this.go(section), true)
      el.dataset.section = section
      return el
    }
    return [
      to('Settings', undefined, tr('Language, units, music, and more')),
      node('h2', '', tr('Explore')),
      to('Tours', tr('Take a tour'), tr('Short trips with a few words')),
      this.line('light', tr('Ride the light'), tr('Travel at the speed of light'), () => this.on.light()),
      this.line('row', tr('Compare sizes'), tr('All planets and Pluto, side by side'), () => this.on.sizes()),
      this.line('route', tr('Directions'), tr('How long it takes to walk to Uranus'), () => this.on.route()),
      this.line('ages', tr('Stars over time'), tr('Watch them move for millions of years'), () => this.on.travel()),
      node('h2', '', tr('General')),
      this.line('share', tr('Share this view'), '', () => this.on.share()), to('Controls'), to('Feedback'),
      node('h2', '', tr('This app')),
      to('About'),
      ...this.installLine(),
      this.line('sources', tr('Sources'), tr('For all values, pictures, and motions'), () => this.on.sources()),
      this.lineTo('version', tr('What’s new'), tr`Version ${version}`, `${REPOSITORY}/releases`),
      this.lineTo('licenses', tr('Credits and licenses'), tr('Data, music, and open source software'), `${BASE}credits.txt`),
      node('p', 'made links', link(REPOSITORY, tr('Source code')), link(`${BASE}objects/`, tr('All objects')), link(`${BASE}imprint/`, tr('Imprint')), link(`${BASE}privacy/`, tr('Privacy'))),
      node('p', 'made', tr('Made in Ho Chi Minh City')),
    ]
  }

  /** Nothing where the browser cannot do it, or where it is done. */
  private installLine() {
    const way = wayToInstall()
    if (!way) return []
    this.way = way
    const words = this.installName()
    const text = tr('Opens like an app, also without a connection')
    const el = way !== 'button' ? this.line('install', words, text, () => this.go('Install'), true) : this.line('install', words, text, async () => {
      await install()
      // The line may have done its work, and whoever used the keyboard goes on from the card.
      if (this.open && this.section === null) this.go(null)
    }, true)
    el.dataset.section = 'Install'
    return [el]
  }

  /** A computer has no home screen. */
  private installName() {
    return touch() ? NAMES.Install : tr('Put it among your apps')
  }

  /** What only the browser itself can do, one step after the other. */
  private install() {
    const steps: Record<Exclude<Way, 'button'>, string[]> = {
      iphone: [tr('Tap Share. If you don’t see it, open the menu of your browser first.'), tr('Scroll down to “Add to Home Screen”. You may have to show all actions first.'), tr('If you see “Open as Web App”, leave it on. Then tap “Add”.')],
      android: [tr('Open the menu of your browser.'), tr('Tap “Add to Home screen” or “Install and create shortcut”.')],
      mac: [tr('Open the File menu of Safari.'), tr('Choose “Add to Dock”. It is there since macOS 14.')],
    }
    const { way } = this
    return [
      node('ol', 'steps', ...(way && way !== 'button' ? steps[way] : []).map((step) => node('li', '', step))),
      // Chrome and Firefox on Android share them.
      ...(way === 'android' ? [] : [node('p', 'made', tr('It keeps its own settings there, apart from those in your browser.'))]),
    ]
  }

  private layers() {
    const views = this.on.views()
    return [
      ...(views ? [node('h2', '', tr('Look from')), views] : []),
      mainButton('hide', tr('Hide everything but space'), () => this.close(() => this.on.hide()), 'plain'),
      node('h2', '', tr('Show')),
      ...(this.on.ages() ? [TRAILS, LAYERS.find(({ keys }) => keys[0] === 'figures')!, ...LABELS] : LAYERS).map((s) => this.switch(s)),
    ]
  }

  close(then: (() => void) | null = null) {
    this.then = then
    this.on.closes()
    this.dialog.close()
  }

  set<K extends keyof Settings>(key: K, value: Settings[K]) {
    this.settings[key] = value
    try {
      localStorage.setItem(KEY, JSON.stringify(this.settings))
    } catch { /* Works until the page closes. */ }
    this.on.settings(this.now, key)
    // The view and the keyboard can switch some of them, too.
    for (const el of this.body.querySelectorAll<HTMLButtonElement>('.switch')) this.tell(el, el.name.split(' ') as Lever[])
  }

  /** Whether a switch is on, and whether it does anything now. */
  private tell(el: HTMLButtonElement, keys: Lever[]) {
    el.ariaChecked = String(this.isOn(keys))
    el.disabled = (this.settings.onlyNames && keys.some((key) => key in ONLY_NAMES)) || (keys[0] === 'mainNames' && !this.now.names)
  }

  private isOn(keys: Lever[]) {
    return keys.some((key) => this.now[key] && !(key === 'music' && this.on.silent()))
  }

  private switch({ keys, name, text }: Switch) {
    const el = button('', () => {
      const on = !this.isOn(keys)
      for (const key of keys) this.set(key, on)
    }, 'switch')
    el.name = keys.join(' ')
    el.role = 'switch'
    this.tell(el, keys)
    // Many of these texts begin with “Off”. As a part of the name, that would sound like the state.
    el.ariaLabel = name
    const words = node('span', '', name)
    if (text) {
      const about = node('small', '', text)
      about.id = `about-${keys[0]}`
      el.setAttribute('aria-describedby', about.id)
      words.append(about)
    }
    el.append(words, node('i'))
    return el
  }

  private volume() {
    const slider = node('input')
    Object.assign(slider, { type: 'range', min: '0', max: '1', step: '0.05', value: String(this.settings.volume) })
    slider.addEventListener('input', () => this.set('volume', Number(slider.value)))
    return node('label', 'volume', tr('Volume'), slider)
  }

  private music() {
    const album = ({ title, by, year, url, site, tracks }: Album, where: string) => [
      node('h2', '', where),
      node('p', 'maker', link(url, title)),
      node('p', '', tr`From the album “${title}” by ${by}, ${year}`),
      node('ol', 'tracks', ...tracks.map((t) => node('li', '', tr`“${t.title}” by ${by}`))),
      node('p', 'made', tr('Licensed under '), link(MUSIC_LICENSE.url, MUSIC_LICENSE.name), node('br'), link(site, new URL(site).hostname)),
    ]
    return [
      this.switch(MUSIC), this.volume(),
      ...album(ALBUMS.system, tr('In the solar system')),
      ...album(ALBUMS.beyond, tr('Beyond it')),
      node('p', 'made', tr('Changed for this site: the file format and the volume. One track fades into the next, and almost silent first seconds are skipped. The artists do not endorse this site.')),
    ]
  }

  private choices() {
    const part = (title: string, list: Switch[]) => [node('h2', '', title), ...list.map((s) => this.switch(s))]
    /** One of several. The row looks like that of a switch, says what is picked, and unfolds all of them. */
    const choice = <T extends string>(name: string, text: string, now: T, all: Record<T, string>, pick: (id: T) => void) => {
      const picked = node('b', '', all[now])
      const list = node('div', '', ...(Object.entries(all) as [T, string][]).map(([id, words]) => {
        const input = node('input')
        Object.assign(input, { type: 'radio', name, checked: id === now })
        input.addEventListener('change', () => {
          picked.textContent = words
          pick(id)
        })
        return node('label', 'option', input, words)
      }))
      list.role = 'radiogroup'
      list.ariaLabel = name
      const el = node('details', 'choice', node('summary', '', node('span', '', name, node('small', '', text)), picked), list)
      // Of those with the same name, only one is open.
      el.name = 'choice'
      return el
    }
    /** These two are in nearly every text, so all of them are written anew. The view stays, it is in the history. */
    const rewrite = (key: 'language' | 'units') => (id: Language | 'metric' | 'us') => {
      this.set(key, id)
      location.reload()
    }
    const names: Record<Language, string> = { en: 'English', de: 'Deutsch', vi: 'Tiếng Việt' }
    const languages = choice(tr('Language'), Object.values(names).join(', '), language, names, rewrite('language'))
    languages.querySelectorAll('label').forEach((el, i) => (el.lang = Object.keys(names)[i]))
    const reset = button(tr('Reset all settings'), () => this.reset(), 'plain')
    const playing = this.on.playing()
    const credits = button('', () => this.go('Music'), 'leads')
    credits.dataset.section = 'Music'
    credits.append(node('span', '', tr('Music and its makers'), ...(playing ? [node('small', '', playing)] : [])), onward())
    return [
      node('h2', '', tr('Language and units')),
      languages,
      choice(tr('Units'), tr('For distances, sizes, and speeds.'), us ? 'us' : 'metric', { metric: tr('Metric'), us: tr('US') }, rewrite('units')),
      choice(tr('Clock'), tr('In your local time.'), this.settings.clock, { h23: tr('24 hours'), h12: tr('12 hours') }, (id) => this.set('clock', id)),
      ...part(tr('Sound'), [MUSIC]), credits, this.switch(SOUNDS),
      ...part(tr('Picture'), PICTURE),
      ...part(tr('Moving around'), [REVERSE, ...(touch() ? [] : [KEY_SWITCH])]),
      reset,
    ]
  }

  /** As on the first visit, but without its flight. A page in another language or with other units has to be written anew. */
  private reset() {
    const anew = this.settings.language !== '' || this.settings.units !== DEFAULTS.units
    const { intro } = this.settings
    for (const key of Object.keys(DEFAULTS) as (keyof Settings)[]) if (this.settings[key] !== DEFAULTS[key]) this.set(key, DEFAULTS[key] as never)
    this.set('intro', intro)
    if (anew) location.reload()
    else this.go('Settings')
  }

  private controls() {
    const row = (key: Node | string, text: string) => node('div', '', node('dt', '', key), node('dd', '', text))
    if (!touch()) return [node('dl', '', ...KEYS.map(([key, text]) => row(key, text)))]
    return [node('dl', '', ...GESTURES.filter(([key]) => key !== BOX || boxed()).map(([key, text]) => row(key, text)))]
  }

  private tours() {
    const row = (name: string, text: string, start: () => void) => {
      const el = button('', () => this.close(start), 'tour')
      el.append(name, node('small', '', text))
      return el
    }
    return [
      row(tr('From the Sun to Pluto'), tr('The first flight again, in half a minute'), () => this.on.flight()),
      ...[BASICS, ...GUIDES].map((g) => row(g.name, tr`${g.about}. ${g.stops.length} stops`, () => this.on.guide(g))),
    ]
  }

  private about() {
    return [
      // In Luit's own voice.
      node('p', '', tr('It started with The Expanse. I’d seen the series before and read all of the books, and watching it again, I noticed how hard it is to get a sense of how vast and empty our solar system is. So I wanted something that lets you feel it. Nothing special - just our entire solar system, its neighborhood, and our galaxy, at true scale.')),
      node('p', '', tr('There are two rules: true scale, always, and we don’t make anything up; every value, image, and motion has a source you can open. That’s also why you see next to nothing when you zoom out. The planets are all there, they’re just tiny, and space is mostly, well, space. The second rule has three exceptions. The dust that passes by as you move isn’t real, it only helps you feel the motion, and you can turn it off in the settings. The stone that you can let go of at a Lagrange point is only calculated. And the stars of other times are calculated from how they move today, which the view says all the time.')),
      node('p', '', tr('Have fun getting lost out there! Luit')),
      node('h2', '', tr('What you see')),
      node('p', '', tr('The years from 1950 to 2100, and for the stars, five million years into the past and into the future. The clock shows your local time, and dates in the texts are UTC. Only “Sizes” leaves out the distances.')),
      node('p', '', tr('Dots, names, and lines are only guides. A line shows where an object has just been, and its whole path once you point at it or pick it. They are white, and yellow for what people built; the dots of the Milky Way are explained on its card. The objects themselves have their true colors, except spacecraft: their colors were chosen by artists, or are missing. Where a moon moves too fast to follow, you see an even ring instead.')),
      node('p', '', tr('Some things cannot be shown as they are, like the glow around the Sun or a night side. Pick an object to read what was changed.')),
      node('h2', '', tr('Take it along')),
      node('p', '', tr('After the first visit, this also works without a connection. Places you have not been to have less detailed maps, and spacecraft you have not been close to cannot be seen up close. The menu of most browsers can put it on your home screen or among your apps.')),
      node('p', 'maker', link('https://claude.com', 'Claude Opus 5.6')),
      node('p', '', tr('An AI model by Anthropic. It wrote all of the code, designed what you see, searched the papers for the values, and tested the result against NASA’s data.')),
      node('p', 'maker', link('https://luitpold.me', 'Luit')),
      node('p', '', tr('The idea, the rules, and the decisions.')),
      node('h2', '', tr('What inspired it')),
      ...INSPIRATIONS.map(([work, at, by, who, where]) => node('p', '', link(at, work), ` ${by} `, link(where, who))),
      node('p', '', tr('And The Expanse, of course. I’m also a Trekkie who’s watched every Star Trek series and movie several times.')),
      node('p', 'made', tr('A personal, non-commercial project.')),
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
