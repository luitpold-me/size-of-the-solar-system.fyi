import type { Thing } from './addresses.ts'
import { almost } from './almost.ts'
import type { Body } from './bodies.ts'
import { PLACES, anywhere, around, isComing, suggestions, wayOf, waysOf, type Moment, type Place, type Row, type Section } from './lists.ts'
import { SHELVES, countOf, shelfOf } from './shelves.ts'
import { button, icon, iconButton, node, onward } from './ui.ts'
import { alsoCalled, language, locale, tr } from './words.ts'

/** What has a name of its own: a thing with a card, or a tour, which brings its own way to `go`. */
export type Goal = Pick<Body, 'name' | 'key' | 'kind' | 'rank' | 'also' | 'deep'> & { id: string; go?: () => void }

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').replace(/ß/g, 'ss')
const squeeze = (text: string) => plain(text).replace(/[^\p{L}\p{N}]/gu, '')

/** Fewer letters would lead to nearly everything. */
const ENOUGH = 3
/** Words that say nothing, and words for the same. */
const EMPTY = new Set(['a', 'of', 'the', 'in', 'to', 'cua', 'der', 'die', 'das', 'des', 'von', 'vom', 'im', 'zum', 'zur'])
const SAME: Record<string, string> = { biggest: 'largest', nearest: 'closest', furthest: 'farthest', sonnennachst: 'nachst', erdnachst: 'nachst', sonnenfernst: 'fernst' }
const BEST = ['largest', 'smallest', 'closest', 'farthest', 'brightest', 'grosst', 'kleinst', 'nachst', 'fernst', 'hellst']
/** German words change their ends: "größter", "größte", and "größten" are one, and so are "Löwe" and "Löwen". */
const bare = (w: string) => (language === 'de' ? w.replace(/(...st)e[rsnm]?$|(...e)n$/, '$1$2') : w)
const wordsIn = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !EMPTY.has(w)).map(bare).map((w) => SAME[w] ?? w)
/** Whether some words are all among others, in any order, as somebody asks: "saturn moons" for the moons of Saturn. German writes those as one word, "Saturnmonde". One alone would fit to too much. Another number is another thing. */
const asks = (asked: string[], words: string[]) => asked.length > 1 && asked.every((w) => words.some((x) => (/^\d+$/.test(w) ? x === w : x.startsWith(w.length > ENOUGH ? w.replace(/s$/, '') : w) || (language === 'de' && w.length > ENOUGH && x.endsWith(w)))))

/** The largest and best known in the other languages of the site. Somebody can think in one and have the page in another. */
export const VIETNAMESE: Record<string, string> = {
  Sun: 'Mặt Trời', Mercury: 'Sao Thủy', Venus: 'Sao Kim', Earth: 'Trái Đất', Moon: 'Mặt Trăng', Mars: 'Sao Hỏa', Jupiter: 'Sao Mộc', Saturn: 'Sao Thổ',
  Uranus: 'Sao Thiên Vương', Neptune: 'Sao Hải Vương', Pluto: 'Sao Diêm Vương', 'Milky Way': 'Ngân Hà',
}
export const GERMAN: Record<string, string> = { Sun: 'Sonne', Mercury: 'Merkur', Earth: 'Erde', Moon: 'Mond', Neptune: 'Neptun', 'Milky Way': 'Milchstraße' }
const elsewhere = (key: string) => [VIETNAMESE[key], GERMAN[key]].filter(Boolean)
type Named = Pick<Body, 'name' | 'key' | 'kind' | 'rank' | 'also'>
/** All words of its names, and with those of its kind. Kept, because everything is asked at every key. */
const known = new WeakMap<Named, { names: string[]; all: string[] }>()
function wordsOf(b: Named) {
  let words = known.get(b)
  if (!words) {
    const names = [b.name, b.key, b.also ?? '', alsoCalled(b.key), ...elsewhere(b.key)].flatMap(wordsIn)
    known.set(b, words = { names, all: [...names, ...wordsIn(b.kind), ...wordsIn(tr(b.kind))] })
  }
  return words
}

/** How well something fits, best first: the whole name, start of the name, start of a word, inside the name, kind of object or another name, and all words somewhere. In any language, the English words find it, too. */
const [WHOLE, KIND, WORDS] = [-1, 3, 4]
function ranked<T extends Named>(query: string, bodies: readonly T[]) {
  const asked = wordsIn(query)
  // Also without what says nothing: "the moon" is the Moon.
  const ways = [...new Set([squeeze(query), plain(query).split(/[^\p{L}\p{N}]+/u).filter((w) => !EMPTY.has(w)).join('')])].filter(Boolean)
  const scores = ways.map((q) => scoring<T>(q))
  const score = (b: T) => {
    const best = Math.min(...scores.map((of) => of(b)))
    return best === Infinity && asks(asked, wordsOf(b).all) ? WORDS : best
  }
  if (!ways.length) return []
  return bodies.map((b) => ({ b, s: score(b) })).filter((x) => x.s < Infinity).sort((x, y) => x.s - y.s || y.b.rank - x.b.rank)
}
function scoring<T extends Named>(q: string) {
  const scoreOf = (name: string) => {
    if (squeeze(name) === q) return WHOLE
    if (squeeze(name).startsWith(q)) return 0
    if (plain(name).split(/\s+/).some((w) => w.startsWith(q))) return 1
    return squeeze(name).includes(q) ? 2 : Infinity
  }
  const isKind = (kind: string) => {
    const words = kind.split(/\s+/).map(squeeze)
    return words.some((w, i) => {
      const rest = words.slice(i).join('')
      return rest.startsWith(q) || [w, rest].includes(q.replace(/s$/, ''))
    })
  }
  /** What else people call it in the language of the page is a name, too. */
  const isCalled = (b: T) => alsoCalled(b.key).split(', ').some((name) => name && squeeze(name) === q)
  return (b: T) => (isCalled(b) || elsewhere(b.key).some((name) => squeeze(name) === q) ? WHOLE : Math.min(scoreOf(b.name), scoreOf(b.key), [b.kind, tr(b.kind), b.also ?? '', alsoCalled(b.key), ...elsewhere(b.key)].some(isKind) ? KIND : Infinity))
}
export const find = <T extends Named>(query: string, bodies: readonly T[]) => ranked(query, bodies).map(({ b }) => b)

/** What the list shows of a thing. */
export type Other = Pick<Goal, 'id' | 'name' | 'kind'> & { /** It is just what somebody has typed. */ first?: boolean }
/** A line among what was found: a thing, or a list. */
export interface Hit {
  to: string | Place
  name: string
  kind: string
}
/** Why these are what was found: they fit, they are spelled or sound nearly the same, or only one of the words fits. */
export type How = 'found' | 'nearly' | 'partly'

/** What a word leads to: what has this name, lists of what it means, everything else that fits. If that is nothing, then what is nearly right. `answers` are the places to start, which can be asked for. */
/** `others` are what else fits, from a list too long to look at here. */
export function look(query: string, goals: readonly Goal[], answers: readonly Row[] = [], others: readonly Other[] = []): { hits: Hit[]; how: How } {
  const hit = ({ id, name, kind }: Other): Hit => ({ to: id, name, kind: tr(kind) })
  const q = squeeze(query)
  const one = q.replace(/s$/, '')
  const asked = wordsIn(query)
  const fits = q.length < ENOUGH ? [] : PLACES.flatMap((p) => {
    const words = p.words.map(squeeze)
    const whole = words.some((w) => w === q || w.replace(/s$/, '') === one)
    return whole || words.some((w) => w.startsWith(q)) || asks(asked, [...p.words, ...(p.more ?? [])].flatMap(wordsIn)) ? [{ whole, hit: { to: p.place, name: p.name, kind: tr`List of ${p.count.toLocaleString(locale)}` } }] : []
  })
  const [exact, partly] = [true, false].map((whole) => fits.filter((f) => f.whole === whole).map((f) => f.hit))
  const found = ranked(query, goals)
  const of = (fit: (s: number) => boolean) => found.filter(({ s }) => fit(s)).map(({ b }) => hit(b))
  // "Largest" alone is a question, too. "Moon" is none.
  const most = asked.length === 1 && asked[0].length > ENOUGH && BEST.find((w) => w.startsWith(asked[0]))
  const answered = answers.flatMap(({ to, name, about }) => {
    const words = wordsIn(about!)
    return asks(asked, words) || (most && words.includes(most)) ? [{ to, name, kind: about! }] : []
  })
  const mine = [...of((s) => s === WHOLE), ...answered, ...exact, ...of((s) => s > WHOLE && s < KIND), ...partly, ...of((s) => s >= KIND)]
  const [ahead, rest] = [true, false].map((first) => others.filter((o) => (o.first ?? false) === first).map(hit))
  const hits = [...ahead, ...mine.filter(({ to }) => !ahead.some((x) => x.to === to)), ...rest.filter(({ to }) => !mine.some((x) => x.to === to))]
  if (hits.length || !q) return { hits, how: 'found' }
  const near = almost(q, goals, ({ name, key }) => [name, key].flatMap((x) => [x, ...x.split(/\s+/).filter((w) => w.length > 4)]).map(squeeze)).map(hit)
  if (near.length || asked.length < 2) return { hits: near, how: 'nearly' }
  // Of "Saturn rings", there is Saturn.
  const alone = asked.filter((w) => w.length >= ENOUGH).flatMap((w) => find(w, goals.filter((goal) => wordsOf(goal).names.includes(w))))
  return { hits: [...new Set(alone)].map(hit), how: 'partly' }
}

/** Something else than going there is done with what somebody finds. */
export interface Ask {
  /** What the field says. */
  words: string
  /** What can be the answer. */
  fits(id: string): boolean
  /** The answer so far. */
  now: Thing['id']
  answer(id: string): void
}

export interface SearchActions {
  choose(id: Goal['id']): void
  /** Somebody went to another line of the list. */
  moved(): void
  /** It has just opened or closed. */
  toggled(open: boolean): void
  /** Whether it stays when a press goes beside it. */
  stays(): boolean
  /** Whether somebody uses fingers, so that a field with the focus would bring up a keyboard that covers half of the screen. */
  touches(): boolean
  /** The date on the clock, and where everything is. */
  moment(): Moment
  /** What the view is about. */
  at(): Thing['id'] | null
  /** What else fits, from lists that are too long to look at. Null while they are still on their way. */
  others(query: string): Other[] | null
  /** A list has opened that is not there yet. */
  wants(): void
}

/** So many lines are made at once. More come while somebody scrolls, or a phone would stand still at a thousand of them. */
const STEP = 60
class Long {
  readonly el: HTMLElement
  /** How many lines there will be. */
  private readonly all: number
  private readonly make: (i: number) => HTMLElement
  private readonly end = node('li', 'edge')
  private made = 0

  constructor(el: HTMLElement, all: number, make: (i: number) => HTMLElement) {
    this.el = el
    this.all = all
    this.make = make
    this.end.role = 'presentation'
    el.replaceChildren()
    this.grow()
  }

  grow(most = this.made + STEP) {
    const next = Array.from({ length: Math.max(0, Math.min(most, this.all) - this.made) }, (_, i) => this.make(this.made + i))
    this.made += next.length
    this.el.append(...next)
    if (this.made < this.all) this.el.append(this.end)
    else this.end.remove()
  }

  /** The line that shows that the list goes on, once somebody has come close to it. */
  get edge() {
    return this.made < this.all ? this.end : null
  }
}

/** The largest disk, the room for it, and how far something wider reaches in from the edge, px. */
const [DISK, ROOM, REACH] = [40, 44, 58]
function disk([wide, high]: [number, number], full: number) {
  const [w, h] = [wide, high].map((km) => (km / full) * DISK)
  if (w * devicePixelRatio < 0.5) return node('i', 'disk')
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse')
  el.setAttribute('class', w > ROOM ? 'disk huge-disk' : 'disk')
  el.setAttribute('aria-hidden', 'true')
  for (const [key, value] of Object.entries({ cx: w > ROOM ? REACH - w / 2 : ROOM / 2, rx: w / 2, ry: h / 2 })) shape.setAttribute(key, value.toFixed(3))
  shape.setAttribute('cy', '50%')
  el.append(shape)
  return el
}

/** A line that can be pressed. What it says and where it leads can change with the clock. */
class Line {
  readonly el: HTMLButtonElement
  private readonly words = [node('span'), node('small'), node('small')]
  private row: Row

  constructor(row: Row, full: number | undefined, go: (to: Row['to']) => void, at: Thing['id'] | null) {
    this.row = row
    const [name, about, value] = this.words
    this.el = button('', () => go(this.row.to), 'entry')
    // Beside disks, what has none leaves the room, so that all names begin at the same place.
    this.el.append(...(full ? [row.size ? disk(row.size, full) : node('i', 'disk')] : []), node('span', '', name, about), value, ...(typeof row.to === 'string' ? [] : [onward()]))
    this.set(row, at)
  }

  get to() {
    return this.row.to
  }

  /** `at` is where the view is. */
  set(row: Row, at: Thing['id'] | null) {
    this.row = row
    this.el.ariaCurrent = row.to === at ? 'true' : null
    ;[row.name, row.about ?? '', row.value ?? ''].forEach((text, i) => { if (this.words[i].textContent !== text) this.words[i].textContent = text })
  }
}

/**
 * Finds things by their name or kind, and shows everything there is while nothing is typed: shelves, what is on each, and
 * places to start. It is there only while somebody searches. What was found follows the ARIA combobox pattern, and the
 * shelves are plain buttons, which the arrow keys reach as well.
 */
export class Search {
  private readonly input = node('input')
  private readonly list = node('ul')
  /** Tells screen readers how many were found. */
  private readonly count = node('p', 'unseen')
  /** Why this is what was found. */
  private readonly why = node('p', 'note')
  private readonly shelves = node('div', 'shelves')
  /** The lines of the list that is open. What is above them stays when they change. */
  private readonly part = node('div')
  private readonly title = node('h2', 'unseen')
  private readonly shut: HTMLButtonElement
  private readonly lists = node('div', 'lists', this.why, this.list, this.shelves)
  private readonly root: HTMLElement
  private readonly opener: HTMLElement
  private readonly goals: readonly Goal[]
  private readonly on: SearchActions
  private hits: Hit[] = []
  private active = 0
  /** The button that opened it, if it had the focus. That is where the focus goes back to. */
  private origin: HTMLElement | null = null
  /** The list that is open. Null for all shelves. */
  private place: Place | null = null
  private unfolded = false
  /** What it has been opened for, if that is not to go somewhere. */
  private ask: Ask | null = null
  /** What the view was about when it opened. */
  private here: Thing['id'] | null = null
  /** The sections on the screen, with their lines as far as they have been made. */
  private shown: { rows: Row[]; lines: Line[]; note: HTMLElement }[] = []
  /** All lists that may still grow. */
  private longs: Long[] = []
  /** What was there before somebody typed, and how far down. It comes back once the field is empty again. */
  private behind: { nodes: ChildNode[]; shown: Search['shown']; longs: Long[]; top: number } | null = null
  /** Something that could fit to what is typed has not arrived yet. */
  private waits = false
  /** When it got its values, by the clock of the computer and by that of the view. */
  private refreshed = 0
  private asOf = 0
  private readonly watch: IntersectionObserver

  constructor(root: HTMLElement, opener: HTMLElement, goals: readonly Goal[], on: SearchActions) {
    this.root = root
    this.opener = opener
    this.goals = goals
    this.on = on
    const { input, list, lists } = this
    list.id = 'found'
    list.role = 'listbox'
    list.ariaLabel = tr('Objects')
    root.tabIndex = -1
    Object.assign(input, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', role: 'combobox', ariaExpanded: 'false', ariaAutoComplete: 'list' })
    input.setAttribute('aria-controls', list.id)
    this.count.role = 'status'
    // On a phone, the keyboard covers the button that opened it. With something in the field, it only empties that.
    this.shut = iconButton('close', tr('Close'), () => (input.value ? this.clear() : this.leave()), 'close')
    root.innerHTML = icon('find')
    root.append(this.title, input, this.shut, lists, this.count)
    opener.ariaExpanded = 'false'
    this.watch = new IntersectionObserver((seen) => {
      if (seen.some((x) => x.isIntersecting)) this.grow()
    }, { root: lists, rootMargin: '600px' })

    // A press on the list or the button must not take the focus from the field, where somebody can go on typing.
    for (const el of [lists, this.shut, opener]) el.addEventListener('mousedown', (e) => e.preventDefault())
    opener.addEventListener('click', () => (this.open ? this.close() : this.show(!on.touches())))
    // Beside a wide view, it goes when somebody goes on there, with the pointer or with the keyboard.
    const beside = (el: EventTarget | null) => el instanceof Node && !root.contains(el) && !opener.contains(el) && !on.stays()
    addEventListener('pointerdown', (e) => { if (this.open && beside(e.target)) this.close() }, true)
    root.addEventListener('focusout', (e) => { if (this.open && beside(e.relatedTarget)) this.close() })
    // Who scrolls with a finger wants to see the list, and not the keyboard on top of it.
    lists.addEventListener('touchmove', () => { if (document.activeElement === input) root.focus({ preventScroll: true }) }, { passive: true })
    input.addEventListener('input', () => this.update())
    root.addEventListener('keydown', (e) => this.key(e))
  }

  get open() {
    return !this.root.hidden
  }

  private get typed() {
    return squeeze(this.input.value) !== ''
  }

  /** Opens with all shelves, at a list, or at the one that somebody has just chosen from. `typing` puts the focus into the field. `from` is the title in the list at which it begins. */
  show(typing = true, place: Place | null = null, from?: string, ask: Ask | null = null) {
    const { activeElement: opener } = document
    this.ask = ask
    this.title.textContent = ask?.words ?? tr('Find')
    this.input.placeholder = ask?.words ?? tr('Type a name')
    this.input.ariaLabel = ask?.words ?? tr('Find an object')
    this.origin = opener instanceof HTMLButtonElement && !this.root.contains(opener) ? opener : null
    this.place = place
    this.here = this.at()
    this.input.value = ''
    this.behind = null
    this.toggle(true)
    this.update()
    this.lists.scrollTop = 0
    if (typing) this.input.focus()
    else this.rest()
    const title = from && [...this.part.querySelectorAll('h3')].find((el) => el.textContent === from)
    if (!title) return
    title.scrollIntoView({ block: 'start' })
    // The keyboard goes on from there, too.
    title.tabIndex = -1
    title.focus({ preventScroll: true })
  }

  close() {
    if (!this.open) return
    this.toggle(false)
    this.input.blur()
  }

  /** One step back: what was typed goes, and then the list. False if all shelves are there already. */
  back() {
    if (this.input.value) {
      this.clear()
      return true
    }
    if (!this.place) return false
    this.go(null)
    return true
  }

  /** Shows what has arrived or changed since. */
  refresh() {
    if (!this.open) return
    if (this.typed) return this.waits ? this.again() : undefined
    const sections = this.sections()
    const same = sections.length === this.shown.length && sections.every(({ rows }, i) => rows.length === this.shown[i].rows.length)
    if (!same) return this.redraw()
    const at = this.at()
    sections.forEach(({ rows, note = '' }, i) => {
      this.shown[i].rows = rows
      if (this.shown[i].note.textContent !== note) this.shown[i].note.textContent = note
      this.shown[i].lines.forEach((line, k) => line.set(rows[k], at))
    })
  }

  private found(others: Other[] | null) {
    const { ask } = this
    if (!ask) return look(this.input.value, this.goals, suggestions(this.on.moment()), others ?? [])
    const some = <T extends { id: string }>(all: readonly T[]) => all.filter(({ id }) => ask.fits(id))
    const { hits, how } = look(this.input.value, some(this.goals), this.fitting(suggestions(this.on.moment())), some(others ?? []))
    // Their number would count what does not fit as well.
    return { hits: hits.filter(({ to }) => typeof to === 'string' || this.counted(to.shelf) === countOf(shelfOf(to.shelf))), how }
  }

  private at() {
    return this.ask?.now ?? this.on.at()
  }

  /** What can be chosen now: everything, or what answers the question. */
  private fitting(rows: Row[]) {
    const { ask } = this
    return ask ? rows.filter(({ to }) => typeof to !== 'string' || ask.fits(to)) : rows
  }

  /** How many things on a shelf can be chosen now. */
  private counted(id: Place['shelf']) {
    const { ask } = this
    return ask ? shelfOf(id).parts.reduce((sum, { all }) => sum + all.filter((x) => ask.fits(x.id)).length, 0) : countOf(shelfOf(id))
  }

  /** The number of the list that is open. */
  private countIn(place: Place) {
    const { count } = wayOf(place)
    return count === countOf(shelfOf(place.shelf)) ? this.counted(place.shelf) : count
  }

  /** Looks once more for what is typed. What comes late comes last, so nobody loses their place. */
  private again() {
    this.refreshed = performance.now()
    const others = this.on.others(this.input.value)
    const { hits, how } = this.found(others)
    // What is pressed at this moment must not be replaced by the same once more.
    if (hits.length && how === 'found' && JSON.stringify(hits) === JSON.stringify(this.hits)) return void (this.waits = others === null)
    const [{ active }, { scrollTop }] = [this, this.lists]
    this.update()
    if (!this.hits.length) return
    this.mark(Math.max(0, active), false)
    this.lists.scrollTop = scrollTop
  }

  /** Something has come or gone, like a spacecraft at the end of its flight. Nobody loses their place in the list. */
  private redraw() {
    const { scrollTop } = this.lists
    const now = document.activeElement
    const lines = () => this.shown.flatMap((section) => section.lines)
    const to = lines().find(({ el }) => el === now)?.to
    const { shelf, way } = now instanceof HTMLElement && this.shelves.contains(now) ? now.dataset : {}
    const inside = this.shelves.contains(now)
    if (this.place) this.fill()
    else this.browse()
    this.lists.scrollTop = scrollTop
    const again = to ? lines().find((line) => line.to === to)?.el : shelf ? this.tile(shelf) : way ? this.choice(way) : null
    if (inside) (again ?? this.shelves.querySelector<HTMLElement>('h2') ?? this.root).focus({ preventScroll: true })
  }

  /** Distances change with the clock, so what shows them follows it, at most once a second. */
  tick() {
    if (!this.open || performance.now() - this.refreshed < 1000) return
    const { moves = Infinity } = this.place ? wayOf(this.place) : { moves: 0 }
    if (Math.abs(this.on.moment().t - this.asOf) > moves) this.refresh()
  }

  /** Empties the field, and brings back what was there before. */
  private clear() {
    this.input.value = ''
    this.update()
    if (!this.on.touches()) this.input.focus()
  }

  private leave() {
    this.close()
    if (this.origin?.isConnected && this.origin.checkVisibility()) this.origin.focus()
  }

  private choose(to: Hit['to']) {
    if (typeof to !== 'string') return this.go(to)
    const { ask } = this
    this.close()
    if (ask) return ask.answer(to)
    const goal = this.goals.find(({ id }) => id === to)
    if (goal?.go) goal.go()
    else this.on.choose(to)
  }

  /** To a list, or back to all shelves, to the one that somebody comes from. */
  private go(place: Place | null) {
    const from = this.typed ? null : this.place?.shelf
    this.place = place
    this.unfolded = false
    this.input.value = ''
    this.behind = null
    this.update()
    this.lists.scrollTop = 0
    // Who goes on with the keyboard stays in the field, and hears what is there now.
    if (document.activeElement === this.input && !this.on.touches()) {
      const way = place && wayOf(place)
      this.count.textContent = way ? `${shelfOf(place.shelf).name}, ${way.name}, ${tr`List of ${this.countIn(place).toLocaleString(locale)}`}` : tr('Everything')
      return
    }
    const tile = !place && from ? this.tile(from) : null
    if (tile && !this.on.touches()) tile.focus()
    else this.rest()
  }

  private tile(shelf: string) {
    return this.shelves.querySelector<HTMLElement>(`[data-shelf="${shelf}"]`)
  }

  private choice(way: string) {
    return this.shelves.querySelector<HTMLElement>(`[data-way="${way}"]`)
  }

  /** The focus rests on what has just opened, where a screen reader begins to read, and no keyboard comes up. */
  private rest() {
    ;(this.shelves.querySelector<HTMLElement>('h2') ?? this.root).focus({ preventScroll: true })
  }

  private toggle(on: boolean) {
    this.root.hidden = !on
    this.opener.ariaExpanded = String(on)
    if (!on) this.count.textContent = ''
    this.on.toggled(on)
  }

  private key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    const field = e.target === this.input
    // Outside of the field, letters would steer the view behind it.
    if (!field) e.stopPropagation()
    const [across, down] = ({ ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, [number, number]>)[e.key] ?? [0, 0]
    if (e.key === 'Escape') {
      // Or the browser would take the same key as a wish to close what lies behind it, too.
      e.preventDefault()
      if (this.input.value) this.clear()
      else this.leave()
    } else if (this.hits.length && field) {
      if (down) {
        e.preventDefault()
        this.mark((this.active + down + this.hits.length) % this.hits.length)
      } else if (e.key === 'Enter' && this.hits[this.active]) {
        // What the focus goes to next must not be pressed by the same key.
        e.preventDefault()
        this.choose(this.hits[this.active].to)
      }
    } else if (down || (across && !field)) {
      e.preventDefault()
      this.step(across, down)
    } else if (!field && e.key.length === 1 && e.key !== ' ') {
      // Whoever types wants to find something. This one only opens the search everywhere else.
      if (e.key === '/') e.preventDefault()
      this.input.focus()
    }
  }

  /** The focus goes to the next button in a direction, and from the first line up to the field. */
  private step(across: number, down: number) {
    // The next lines may not be there yet, if somebody is faster than the computer.
    if (down > 0 && this.longs.some(({ edge }) => edge && edge === document.activeElement?.closest('li')?.nextElementSibling)) this.grow()
    const all = [...this.shelves.querySelectorAll('button')]
    const now = document.activeElement
    if (!(now instanceof HTMLElement) || !this.shelves.contains(now)) {
      if (down < 0 || !all.length) return
      this.on.moved()
      return all[0].focus()
    }
    // The title is as wide as the list, so nothing is right below it.
    if (down > 0 && now.matches('h2')) {
      this.on.moved()
      return (this.shelves.querySelector<HTMLElement>('.ways [aria-pressed="true"]') ?? this.part.querySelector('button') ?? all[0]).focus()
    }
    const from = now.getBoundingClientRect()
    // The title stays in view, and can be closer than the next line, which is hidden below it.
    const last = (el: HTMLElement) => Number(el.closest('.head') !== null)
    const next = all.map((el) => ({ el, at: el.getBoundingClientRect() }))
      .filter(({ at }) => (down ? (at.top - from.top) * down >= Math.min(at.height, from.height) / 2 : Math.abs(at.top - from.top) < 2 && (at.left - from.left) * across > 0))
      .sort((a, b) => last(a.el) - last(b.el) || Math.abs(a.at.top - from.top) - Math.abs(b.at.top - from.top) || Math.abs(a.at.left - from.left) - Math.abs(b.at.left - from.left))[0]
    if (next) {
      this.on.moved()
      next.el.focus()
    } else if (down < 0) this.input.focus()
  }

  /** What was found, or the shelves while nothing is typed. */
  private update() {
    const { typed, behind, shelves, lists } = this
    if (typed && !behind) this.behind = { nodes: [...shelves.childNodes], shown: this.shown, longs: this.longs, top: lists.scrollTop }
    this.shut.ariaLabel = this.input.value ? tr('Clear') : tr('Close')
    this.list.hidden = !typed
    this.input.ariaExpanded = String(typed)
    this.input.removeAttribute('aria-activedescendant')
    this.why.textContent = this.count.textContent = ''
    this.shelves.hidden = false
    if (!typed) {
      this.hits = []
      this.list.replaceChildren()
      this.behind = null
      if (!behind) return this.browse()
      shelves.replaceChildren(...behind.nodes)
      ;({ shown: this.shown, longs: this.longs } = behind)
      lists.scrollTop = behind.top
      this.follow()
      return this.refresh()
    }
    const others = this.on.others(this.input.value)
    this.waits = others === null
    const { hits, how } = this.found(others)
    this.hits = hits
    const nothing = this.waits ? tr('The stars without a name are still on their way.') : tr('Nothing by this name.')
    const why = {
      found: '',
      nearly: hits.length > 1 ? tr('Did you mean one of these?') : tr('Did you mean this?'),
      partly: hits.length > 1 ? tr('These match one of the words.') : tr('This matches one of the words.'),
    }[how]
    this.why.textContent = !hits.length ? nothing : why && `${nothing} ${why}`
    this.count.textContent = this.why.textContent || tr`${hits.length} found`
    // Who has found nothing can look through everything.
    this.shelves.hidden = hits.length > 0
    if (!hits.length) {
      this.list.replaceChildren()
      this.browse()
      return void (lists.scrollTop = 0)
    }
    this.longs = [new Long(this.list, hits.length, (i) => {
      const el = node('li', '', node('span', '', hits[i].name), node('small', '', hits[i].kind), ...(typeof hits[i].to === 'string' ? [] : [onward()]))
      el.id = `found-${i}`
      el.role = 'option'
      el.ariaSelected = 'false'
      el.addEventListener('pointermove', () => this.mark(i))
      el.addEventListener('click', () => this.choose(hits[i].to))
      return el
    })]
    this.follow()
    this.lists.scrollTop = 0
    this.active = -1
    this.mark(0, false)
  }

  private mark(i: number, heard = true) {
    if (i === this.active) return
    if (heard) this.on.moved()
    this.longs[0].grow(i + 1)
    this.list.children[this.active]?.setAttribute('aria-selected', 'false')
    this.active = i
    const el = this.list.children[i]
    el.ariaSelected = 'true'
    if (heard) el.scrollIntoView({ block: 'nearest' })
    this.input.setAttribute('aria-activedescendant', el.id)
  }

  // ---- shelves ----------------------------------------------------------------------------
  /** All sections with lines that are on the screen now. */
  private sections(): Section[] {
    const m = this.on.moment()
    this.refreshed = performance.now()
    this.asOf = m.t
    const fit = (sections: Section[]) => (this.ask ? sections.map((s) => ({ ...s, rows: this.fitting(s.rows) })) : sections)
    if (this.place && !this.typed) return fit(wayOf(this.place).sections(m)).filter(({ rows, fold, title }) => (rows.length || !(title ?? fold)) && (!fold || this.unfolded))
    // Below a name that nothing has, it would look like what was found.
    const near = !this.typed && this.here && around(this.here, m)
    return fit([...(near ? [near] : []), { title: tr('Good places to start'), rows: suggestions(m) }]).filter(({ rows }) => rows.length)
  }

  private draw({ title, note, full, rows, fold }: Section) {
    const list = node('ul')
    const lines: Line[] = []
    const mine = { rows, lines, note: node('p', 'note', note ?? '') }
    this.shown.push(mine)
    this.longs.push(new Long(list, rows.length, (i) => {
      // By the time that this one is made, the clock may have gone on.
      lines[i] = new Line(mine.rows[i], full, (to) => this.choose(to), this.at())
      return node('li', '', lines[i].el)
    }))
    const heading = title ?? fold
    return node('section', full ? 'scaled' : '', ...(heading ? [node('h3', '', heading)] : []), mine.note, ...(rows.length ? [list] : []))
  }

  private browse() {
    const place = this.typed ? null : this.place
    if (!place) {
      const drawn = this.drawn()
      const tiles = SHELVES.filter((s) => this.counted(s.id)).map((s) => {
        const el = button('', () => this.go({ shelf: s.id }), 'shelf')
        el.dataset.shelf = s.id
        el.append(node('b', '', this.counted(s.id).toLocaleString(locale)), node('span', '', s.name))
        return el
      })
      const random = button('', () => this.choose(anywhere(this.on.moment(), this.ask?.fits)), 'entry')
      random.append(node('span', '', node('span', '', tr('Anywhere')), node('small', '', tr('Something you did not look for'))))
      const start = drawn.pop()!
      start.append(random)
      this.shelves.replaceChildren(...drawn, ...(drawn.length || this.typed ? [node('h3', '', tr('Everything'))] : []), node('div', 'everything', ...tiles), start)
      return this.follow()
    }
    const [way, ways] = [wayOf(place), waysOf(place)]
    const title = node('h2', '', way.title ?? shelfOf(place.shelf).name)
    title.tabIndex = -1
    const back = iconButton('back', tr('Everything'), () => this.go(null))
    const choice = node('div', 'ways', ...ways.map((w) => {
      const el = button(w.name, () => this.turn(w.id))
      el.dataset.way = w.id
      el.ariaPressed = String(w.id === way.id)
      // How many moons a planet has says something. How many stars are in another order does not.
      if (place.shelf === 'moons' && w.id !== 'all') el.append(' ', node('small', '', String(w.count)))
      return el
    }))
    choice.role = 'group'
    choice.ariaLabel = tr('Which of them, and in which order')
    this.shelves.replaceChildren(node('div', 'head', back, title, node('small', '', this.countIn(place).toLocaleString(locale))), ...(ways.length > 1 ? [choice] : []), this.part)
    // On a phone, they are in one row, which can be longer than the screen.
    if (way !== ways[0]) this.choice(way.id)?.scrollIntoView({ block: 'nearest', inline: 'center' })
    this.fill()
  }

  private drawn() {
    this.shown = []
    this.longs = []
    return this.sections().map((section) => this.draw(section))
  }

  /** Makes the lines of the list that is open. */
  private fill() {
    if (isComing(this.place!)) this.on.wants()
    const way = wayOf(this.place!)
    const drawn = this.drawn()
    const all = way.sections(this.on.moment())
    const folded = this.unfolded ? undefined : all.find(({ fold, rows }) => fold && rows.length)
    const more = folded && button('', () => {
      const focused = document.activeElement === more
      this.unfolded = true
      const section = this.draw(folded)
      more!.replaceWith(section)
      this.follow()
      // The button was at the lower edge, and what it brings would be below that.
      section.scrollIntoView({ block: 'start' })
      if (focused) this.shown.at(-1)!.lines[0].el.focus()
    }, 'entry')
    more?.append(node('span', '', folded!.fold!), node('small', '', tr('Show')))
    // Lines with a disk are higher, and then all in the list are.
    this.part.className = all.some(({ full }) => full) ? 'part scaled' : 'part'
    this.part.replaceChildren(...drawn, ...(more ? [more] : []))
    this.follow()
  }

  /** Another part of the same shelf, or another order. */
  private turn(way: string) {
    this.place = { shelf: this.place!.shelf, way }
    this.unfolded = false
    for (const el of this.shelves.querySelectorAll<HTMLElement>('.ways button')) el.ariaPressed = String(el.dataset.way === way)
    this.shelves.querySelector('.head h2')!.textContent = wayOf(this.place).title ?? shelfOf(this.place.shelf).name
    this.shelves.querySelector('.head small')!.textContent = this.countIn(this.place).toLocaleString(locale)
    this.fill()
    this.lists.scrollTop = 0
  }

  /** Looks out for the ends of these lists. */
  private follow() {
    this.watch.disconnect()
    for (const { edge } of this.longs) if (edge) this.watch.observe(edge)
  }

  private grow() {
    // Only the first of them that has not ended: those below move on when it grows.
    this.longs.find(({ edge }) => edge)?.grow()
    this.follow()
  }
}
