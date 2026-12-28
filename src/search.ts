import type { Thing } from './addresses.ts'
import { almost } from './almost.ts'
import type { Body } from './bodies.ts'
import { PLACES, anywhere, around, suggestions, wayOf, waysOf, type Moment, type Place, type Row, type Section } from './lists.ts'
import { SHELVES, countOf, shelfOf } from './shelves.ts'
import { button, iconButton, node } from './ui.ts'
import { alsoCalled, locale, tr } from './words.ts'

/** What has a name of its own: a thing with a card, or a tour, which brings its own way to `go`. */
export type Goal = Pick<Body, 'name' | 'key' | 'kind' | 'rank' | 'also' | 'deep'> & { id: string; go?: () => void }

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd')
const squeeze = (text: string) => plain(text).replace(/[^\p{L}\p{N}]/gu, '')

/** How well something fits, best first: the whole name, start of the name, start of a word, inside the name, kind of object or another name. In any language, the English words find it, too. */
const [WHOLE, KIND] = [-1, 3]
function ranked<T extends Pick<Body, 'name' | 'key' | 'kind' | 'rank' | 'also'>>(query: string, bodies: readonly T[]) {
  const q = squeeze(query)
  if (!q) return []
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
  const score = (b: T) => isCalled(b) ? WHOLE : Math.min(scoreOf(b.name), scoreOf(b.key), [b.kind, tr(b.kind), b.also ?? '', alsoCalled(b.key)].some(isKind) ? KIND : Infinity)
  return bodies.map((b) => ({ b, s: score(b) })).filter((x) => x.s < Infinity).sort((x, y) => x.s - y.s || y.b.rank - x.b.rank)
}
export const find = <T extends Pick<Body, 'name' | 'key' | 'kind' | 'rank' | 'also'>>(query: string, bodies: readonly T[]) => ranked(query, bodies).map(({ b }) => b)

/** A line among what was found: a thing, or a list. */
export interface Hit {
  to: string | Place
  name: string
  kind: string
}
/** Fewer letters would lead to nearly every list. */
const ENOUGH = 3
/** Words that say nothing, and words for the same. */
const EMPTY = new Set(['of', 'the', 'in', 'to', 'cua'])
const SAME: Record<string, string> = { biggest: 'largest', nearest: 'closest', furthest: 'farthest' }
const wordsIn = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !EMPTY.has(w)).map((w) => SAME[w] ?? w)
/** Whether some words are all in a text, in any order, as somebody asks: "saturn moons" for the moons of Saturn. One alone would fit to too much. */
function asks(query: string, texts: string[]) {
  const [asked, words] = [wordsIn(query), texts.flatMap(wordsIn)]
  return asked.length > 1 && asked.every((w) => words.some((x) => x.startsWith(w.length > ENOUGH ? w.replace(/s$/, '') : w)))
}

/** What a word leads to: what has this name, lists of what it means, everything else that fits. If that is nothing, then what is spelled or sounds nearly the same. `answers` are the places to start, which can be asked for. */
export function look(query: string, goals: readonly Goal[], answers: readonly Row[] = []): { hits: Hit[]; nearly: boolean } {
  const hit = ({ id, name, kind }: Goal): Hit => ({ to: id, name, kind: tr(kind) })
  const q = squeeze(query)
  const one = q.replace(/s$/, '')
  const fits = q.length < ENOUGH ? [] : PLACES.flatMap((p) => {
    const words = p.words.map(squeeze)
    const whole = words.some((w) => w === q || w.replace(/s$/, '') === one)
    return whole || words.some((w) => w.startsWith(q)) || asks(query, [...p.words, ...(p.more ?? [])]) ? [{ whole, hit: { to: p.place, name: p.name, kind: tr`List of ${p.count.toLocaleString(locale)}` } }] : []
  })
  const [exact, partly] = [true, false].map((whole) => fits.filter((f) => f.whole === whole).map((f) => f.hit))
  const found = ranked(query, goals)
  const of = (fit: (s: number) => boolean) => found.filter(({ s }) => fit(s)).map(({ b }) => hit(b))
  const asked = answers.flatMap(({ to, name, about }) => (asks(query, [about!]) ? [{ to, name, kind: about! }] : []))
  const hits = [...of((s) => s === WHOLE), ...asked, ...exact, ...of((s) => s > WHOLE && s < KIND), ...partly, ...of((s) => s === KIND)]
  if (hits.length || !q) return { hits, nearly: false }
  return { hits: almost(q, goals, ({ name, key }) => [name, key].flatMap((x) => [x, ...x.split(/\s+/).filter((w) => w.length > 4)]).map(squeeze)).map(hit), nearly: true }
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
    this.el.append(...(full && row.size ? [disk(row.size, full)] : []), node('span', '', name, about), value)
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
  /** Somebody has chosen from that list, so it opens there again, as far down as it was. */
  private kept: number | null = null
  private unfolded = false
  /** What the view was about when it opened. */
  private here: Thing['id'] | null = null
  /** The sections on the screen, with their lines as far as they have been made. */
  private shown: { rows: Row[]; lines: Line[] }[] = []
  /** All lists that may still grow. */
  private longs: Long[] = []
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
    Object.assign(input, { type: 'text', placeholder: tr('Find'), autocomplete: 'off', spellcheck: false, enterKeyHint: 'go', role: 'combobox', ariaLabel: tr('Find an object'), ariaExpanded: 'false', ariaAutoComplete: 'list' })
    input.setAttribute('aria-controls', list.id)
    this.count.role = 'status'
    // On a phone, the keyboard covers the button that opened it.
    const shut = iconButton('close', tr('Close'), () => this.leave(), 'close')
    root.append(input, shut, lists, this.count)
    opener.ariaExpanded = 'false'
    this.watch = new IntersectionObserver((seen) => {
      if (seen.some((x) => x.isIntersecting)) this.grow()
    }, { root: lists, rootMargin: '600px' })

    // A press on the list or the button must not take the focus from the field, where somebody can go on typing.
    for (const el of [lists, opener]) el.addEventListener('mousedown', (e) => e.preventDefault())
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

  /** Opens with all shelves, at a list, or at the one that somebody has just chosen from. `typing` puts the focus into the field. */
  show(typing = true, place: Place | null = null) {
    const { activeElement: from } = document
    this.origin = from instanceof HTMLButtonElement && !this.root.contains(from) ? from : null
    const again = place ? null : this.kept
    this.kept = null
    if (again === null) this.place = place
    this.here = this.on.at()
    this.input.value = ''
    this.toggle(true)
    this.update(again !== null)
    this.lists.scrollTop = again ?? 0
    if (typing) this.input.focus()
    else this.rest()
  }

  close() {
    if (!this.open) return
    this.toggle(false)
    this.input.blur()
  }

  /** From a list back to all shelves. False if it is there already. */
  back() {
    if (!this.place || this.typed) return false
    this.go(null)
    return true
  }

  /** Shows what has arrived or changed since. */
  refresh() {
    if (!this.open || this.typed) return
    const sections = this.sections()
    const same = sections.length === this.shown.length && sections.every(({ rows }, i) => rows.length === this.shown[i].rows.length)
    if (!same) return this.redraw()
    const at = this.on.at()
    sections.forEach(({ rows }, i) => {
      this.shown[i].rows = rows
      this.shown[i].lines.forEach((line, k) => line.set(rows[k], at))
    })
  }

  /** Something has come or gone, like a spacecraft at the end of its flight. Nobody loses their place in the list. */
  private redraw() {
    const { scrollTop } = this.lists
    const now = document.activeElement
    const lines = () => this.shown.flatMap((section) => section.lines)
    const to = lines().find(({ el }) => el === now)?.to
    const { shelf, way } = now instanceof HTMLElement && this.shelves.contains(now) ? now.dataset : {}
    const inside = this.shelves.contains(now)
    this.browse()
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

  private leave() {
    this.close()
    if (this.origin?.isConnected && this.origin.checkVisibility()) this.origin.focus()
  }

  private choose(to: Hit['to']) {
    if (typeof to !== 'string') return this.go(to)
    this.kept = this.place && !this.typed ? this.lists.scrollTop : null
    this.close()
    const goal = this.goals.find(({ id }) => id === to)
    if (goal?.go) goal.go()
    else this.on.choose(to)
  }

  /** To a list, or back to all shelves, to the one that somebody comes from. */
  private go(place: Place | null) {
    const from = this.place?.shelf
    this.place = place
    this.unfolded = false
    this.input.value = ''
    this.update()
    this.lists.scrollTop = 0
    // Who goes on with the keyboard stays in the field, and hears what is there now.
    if (document.activeElement === this.input && !this.on.touches()) {
      const way = place && wayOf(place)
      this.count.textContent = way ? `${shelfOf(place.shelf).name}, ${way.name}, ${tr`List of ${way.count.toLocaleString(locale)}`}` : tr('Everything')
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
      this.leave()
    } else if (this.hits.length && field) {
      if (down) {
        e.preventDefault()
        this.mark((this.active + down + this.hits.length) % this.hits.length)
      } else if (e.key === 'Enter' && this.hits[this.active]) this.choose(this.hits[this.active].to)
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
    const from = now.getBoundingClientRect()
    const next = all.map((el) => ({ el, at: el.getBoundingClientRect() }))
      .filter(({ at }) => (down ? (at.top - from.top) * down >= Math.min(at.height, from.height) / 2 : Math.abs(at.top - from.top) < 2 && (at.left - from.left) * across > 0))
      .sort((a, b) => Math.abs(a.at.top - from.top) - Math.abs(b.at.top - from.top) || Math.abs(a.at.left - from.left) - Math.abs(b.at.left - from.left))[0]
    if (next) {
      this.on.moved()
      next.el.focus()
    } else if (down < 0) this.input.focus()
  }

  /** What was found, or the shelves while nothing is typed. */
  private update(again = false) {
    const { typed } = this
    this.list.hidden = !typed
    this.input.ariaExpanded = String(typed)
    this.input.removeAttribute('aria-activedescendant')
    this.why.textContent = this.count.textContent = ''
    this.shelves.hidden = false
    if (!typed) {
      this.hits = []
      this.list.replaceChildren()
      return again ? this.refresh() : this.browse()
    }
    const { hits, nearly } = look(this.input.value, this.goals, suggestions(this.on.moment()))
    this.hits = hits
    const nothing = tr('Nothing by this name.')
    this.why.textContent = !nearly ? '' : hits.length ? `${nothing} ${tr('Did you mean one of these?')}` : nothing
    this.count.textContent = nearly ? this.why.textContent : tr`${hits.length} found`
    // Who has found nothing can look through everything.
    this.shelves.hidden = hits.length > 0
    if (!hits.length) {
      this.place = null
      this.list.replaceChildren()
      return this.browse()
    }
    this.longs = [new Long(this.list, hits.length, (i) => {
      const el = node('li', '', node('span', '', hits[i].name), node('small', '', hits[i].kind))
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
    if (this.place) return wayOf(this.place).sections(m).filter(({ rows, fold }) => rows.length && (!fold || this.unfolded))
    const near = this.here && around(this.here, m)
    return [...(near ? [near] : []), { title: tr('Good places to start'), rows: suggestions(m) }]
  }

  private draw({ title, note, full, rows, fold }: Section) {
    const list = node('ul')
    const lines: Line[] = []
    const mine = { rows, lines }
    this.shown.push(mine)
    this.longs.push(new Long(list, rows.length, (i) => {
      // By the time that this one is made, the clock may have gone on.
      lines[i] = new Line(mine.rows[i], full, (to) => this.choose(to), this.on.at())
      return node('li', '', lines[i].el)
    }))
    const heading = title ?? fold
    return node('section', '', ...(heading ? [node('h3', '', heading)] : []), ...(note ? [node('p', 'note', note)] : []), list)
  }

  private browse() {
    this.shown = []
    this.longs = []
    const drawn = this.sections().map((section) => this.draw(section))
    const { place } = this
    if (!place) {
      const tiles = SHELVES.map((s) => {
        const el = button('', () => this.go({ shelf: s.id }), 'shelf')
        el.dataset.shelf = s.id
        el.append(node('b', '', countOf(s).toLocaleString(locale)), node('span', '', s.name))
        return el
      })
      const random = button('', () => this.choose(anywhere(this.on.moment())), 'entry')
      random.append(node('span', '', node('span', '', tr('Anywhere')), node('small', '', tr('Something you did not look for'))))
      const start = drawn.pop()!
      start.append(random)
      this.shelves.replaceChildren(...drawn, ...(drawn.length ? [node('h3', '', tr('Everything'))] : []), node('div', 'everything', ...tiles), start)
      return this.follow()
    }
    const [way, ways] = [wayOf(place), waysOf(place)]
    const title = node('h2', '', shelfOf(place.shelf).name)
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
    const folded = this.unfolded ? undefined : way.sections(this.on.moment()).find(({ fold, rows }) => fold && rows.length)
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
    this.shelves.replaceChildren(node('div', 'head', back, title, node('small', '', way.count.toLocaleString(locale))), ...(ways.length > 1 ? [choice] : []), ...drawn, ...(more ? [more] : []))
    this.follow()
  }

  /** Another part of the same shelf, or another order. */
  private turn(way: string) {
    const focused = this.shelves.contains(document.activeElement)
    this.place = { shelf: this.place!.shelf, way }
    this.unfolded = false
    this.browse()
    this.lists.scrollTop = 0
    if (focused) this.choice(way)?.focus()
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
