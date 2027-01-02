import { accentOf } from './accents.ts'
import { traceOf, type TraceId } from './arms.ts'
import { MARKED, info, spotOf, isMet, isProbe, type BodyId } from './bodies.ts'
import { BORDERS, borderOf, type BorderId } from './borders.ts'
import { figureOf, type FigureId } from './figures.ts'
import { ORBITS, type Orbit } from './orbits.ts'
import { ringPartOf, type RingId } from './ring-parts.ts'
import { strangerOf, textOf, type StrangerId } from './sorts.ts'
import { isPoint } from './system.ts'
import { vistaOf, type VistaId } from './vistas.ts'
import { tr } from './words.ts'

/** What can have a name on the screen. */
export type LabelId = BodyId | Orbit['id'] | BorderId | FigureId | TraceId | VistaId | StrangerId | RingId
type About = { name: string; label?: string; rank: number; parent?: BodyId }
/** What stands there instead of a name comes after all names. */
const instead = (id: LabelId): About | null => { const dot = strangerOf(id); return dot && { name: textOf(dot.sign), rank: 0 } }
const about = (id: LabelId): About => instead(id) ?? ORBITS.find((o) => o.id === id) ?? borderOf(id) ?? figureOf(id) ?? vistaOf(id) ?? traceOf(id) ?? ringPartOf(id) ?? info(id as BodyId)

interface Point {
  x: number
  y: number
}

export interface Placement<Id = BodyId> {
  id: Id
  x: number
  y: number
  /** Radius on screen, px. */
  radius: number
  visible: boolean
  /** The name belongs to a line and not to a place, so nothing marks the point. */
  bare?: true
  /** How much its name matters here, where that differs from what it matters in general. */
  rank?: number
  /** The text on the screen speaks of it, so its name gets its place before the others. */
  first?: boolean
  /** The view is about it, so its name is never left out for being gray. */
  kept?: boolean
  /** It does not belong to what is chosen, so it steps back. */
  aside?: boolean
  /** Where the left end of the name goes, instead of the closest free place. */
  name?: Point
  /** Where a line to that place begins. Without it, none leads there. */
  from?: Point
}

export interface Box {
  l: number
  r: number
  t: number
  b: number
}

interface Item {
  el: HTMLButtonElement
  kind: 'nameless' | 'main' | 'faint' | ''
  width: number
  /** Small words below the name. The stylesheet decides where they show. */
  below?: HTMLElement
  aside?: number
  /** How wide the name is with them, px. */
  reach: number
  /** How much room they need below the name wherever that stands, px. */
  tall: number
  line: SVGPathElement
  /** A dot for what is there, and an open cross for a place where nothing is. */
  dot: SVGCircleElement | SVGPathElement
  ring: SVGCircleElement
  /** Index into SPOTS, kept as long as it stays free so that labels do not hop around. */
  spot: number
  /** Where the name stands on the screen: its left end and its middle line. */
  left: number
  middle: number
  /** Whether there was room for its name in the last picture. */
  room: boolean
  /** For how long there has been room, s. It runs back while there is none, so that a short gap costs little. */
  free: number
  /** Where the name begins relative to the body, eased. The line goes up or down to its height first, and then to the side. Null while hidden. */
  knee: { x: number; y: number } | null
}

/** Where a label may sit: direction from the body, how far the line goes up or down, and how far to the side. */
const around = (reach: number) => [[1, -1], [1, 1], [-1, -1], [-1, 1]].map(([x, y]) => ({ x, y, reach, aside: 14 + reach / 2 }))
const SPOTS = [20, 40, 64, 88].flatMap(around)
/** For planets also right beside them, and farther away. On a small phone, the four closest to the Sun leave no other room for Saturn. */
const MORE_SPOTS = [...SPOTS, ...[1, -1].flatMap((x) => [16, 32, 64].map((aside) => ({ x, y: 0, reach: 0, aside }))), ...[120, 156].flatMap(around)]
/** From this radius on the body itself is easy to see, and its marker goes away. */
export const SEEN = 1.5
/** Planets always get a name if there is room. All others only as long as every name has this much of the screen, px²: about 11 on a phone. */
const AIR = 30000
/** What stands instead of a name only fills up, to no more than so many labels. A large screen has room for more, but the same few words over and over say less than the stars themselves. */
const FULL = 16
const MAIN = 4
/** While the view flies, room can open or close for a single picture. A name waits this long, s, before it comes or goes, or it would flash. */
const LASTS = 0.2
/** Markers closer together than this, in px, say nothing yet: only the most important one is shown. */
const CROWDED = 9

const CROSS = 'M-8 0H-3M3 0H8M0 -8V-3M0 3V8'

export const svg = <K extends keyof SVGElementTagNameMap>(tag: K, className: string) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  el.setAttribute('class', className)
  return el
}
const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
const cross = ([a, b]: [Point, Point], [c, d]: [Point, Point]) =>
  turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0
const apart = (a: Box, b: Box) => a.r < b.l || a.l > b.r || a.b < b.t || a.t > b.b

/** Whether a line runs through a box: it then crosses a diagonal or ends inside. */
const through = (line: [Point, Point], o: Box) =>
  cross(line, [{ x: o.l, y: o.t }, { x: o.r, y: o.b }]) || cross(line, [{ x: o.l, y: o.b }, { x: o.r, y: o.t }]) ||
  line.some((p) => p.x > o.l && p.x < o.r && p.y > o.t && p.y < o.b)

/** Points, lines and names. They lead to true-scale objects, they are never the objects themselves. */
export class Labels {
  hovered: LabelId | null = null
  /** Off, only what is chosen, pointed at or in keyboard focus has a name. */
  names = true
  /** On, what steps back on the screen has no name: whatever is gray there, but never a planet. */
  main = false
  /** Off, only names and lines lead to what is too small to see. */
  dots = true
  /** Until when a body shows that light has just met it. */
  private lit = new Map<LabelId, number>()
  private items = new Map<LabelId, Item>()
  /** How wide words are that stand instead of a name, px. */
  private readonly widths = new Map<string, number>()
  private shown = new Set<LabelId>()
  private readonly calm: () => boolean
  private readonly root: HTMLElement
  private readonly sheet = svg('svg', 'leaders')
  private readonly onSelect: (id: LabelId) => void

  constructor(root: HTMLElement, onSelect: (id: LabelId) => void, calm: () => boolean) {
    this.calm = calm
    this.root = root
    this.onSelect = onSelect
    this.sheet.ariaHidden = 'true'
    root.append(this.sheet)
    for (const { id } of [...MARKED, ...ORBITS, ...BORDERS]) this.make(id)
    const measure = () => {
      this.widths.clear()
      for (const i of this.items.values()) {
        i.width = i.el.offsetWidth
        i.reach = Math.max(i.width, i.below?.offsetWidth ?? 0)
      }
    }
    measure()
    document.fonts.ready.then(measure)
  }

  private make(id: LabelId) {
    const el = document.createElement('button')
    el.className = 'label'
    el.textContent = about(id).name
    // The second click of a double one would take back the first.
    el.addEventListener('click', (e) => e.detail < 2 && this.onSelect(e.detail ? this.closest(id, e.clientX, e.clientY) : id))
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.hovered = id })
    el.addEventListener('pointerleave', () => { if (this.hovered === id) this.hovered = null })
    this.root.append(el)
    const kind = strangerOf(id) ? 'nameless' : about(id).rank >= MAIN ? 'main' : isPoint(id as BodyId) || isProbe(id as BodyId) ? 'faint' : ''
    if (kind) el.classList.add(kind)
    const group = svg('g', kind)
    for (const part of [el, group]) part.style.setProperty('--c', accentOf(id))
    const empty = spotOf(id)
    const [line, dot, ring] = [svg('path', 'line'), empty ? svg('path', 'cross') : svg('circle', 'dot'), svg('circle', 'ring')]
    if (empty) dot.setAttribute('d', CROSS)
    group.append(line, dot, ring)
    this.sheet.append(group)
    const item: Item = { el, kind, line, dot, ring, width: 0, reach: 0, tall: 0, spot: 0, left: 0, middle: 0, room: false, free: 0, knee: null }
    this.items.set(id, item)
    if (empty) {
      el.classList.add('empty')
      this.putBelow(item, tr('Empty spot'))
      item.tall = 17
    }
    return item
  }

  /** For a finger, names are higher than their words, so two can lie over each other. The one whose words are closer is meant. */
  private closest(pressed: LabelId, x: number, y: number) {
    let [best, least] = [pressed, Infinity]
    for (const [id, { el, left, middle, width }] of this.items) {
      const off = Math.abs(y - middle)
      if (el.style.visibility !== 'visible' || el.classList.contains('off') || x < left || x > left + width || off >= Math.min(22, least)) continue
      ;[best, least] = [id, off]
    }
    return best
  }

  /**
   * The hundreds of small moons get theirs when somebody first points at one. Only then its width is read, once. Each reading after a change
   * lays out the whole page again, and on the way out dozens of stars get a name at once. So first all are made, and then all are read.
   */
  private prepare(ids: LabelId[]) {
    const fresh = ids.flatMap((id) => (this.items.has(id) ? [] : [{ id, item: this.make(id) }]))
    for (const { id, item } of fresh) {
      // The same few words come again and again.
      const words = strangerOf(id) && item.el.textContent
      item.width = (words && this.widths.get(words)) || item.el.offsetWidth
      if (words) this.widths.set(words, item.width)
      item.reach = Math.max(item.width, item.below?.offsetWidth ?? 0)
    }
  }

  private item(id: LabelId) {
    if (!this.items.has(id)) this.prepare([id])
    return this.items.get(id)!
  }

  private forget(id: LabelId, { el, line }: Item) {
    el.remove()
    line.parentElement!.remove()
    this.items.delete(id)
  }

  /** Whether the body has a marker right now, or can be seen itself. */
  shows(id: BodyId) {
    return this.shown.has(id)
  }

  /** Whether its name can be read now. */
  reads(id: LabelId) {
    return this.items.get(id)?.el.classList.contains('seen') ?? false
  }

  /** Whether somebody can see that there is something: its dot, its name, or the object itself. */
  sees({ id, radius }: Placement) {
    return this.shown.has(id) && (this.dots || this.reads(id) || radius > SEEN)
  }

  /** Whether there was room for its name in the last picture, or its name stands on without. */
  hasRoom(id: LabelId) {
    return this.steady(id) || (this.items.get(id)?.room ?? false)
  }

  /** Whether its name has stood for a while. Then it stands on through a short time without room. */
  private steady(id: LabelId) {
    const item = this.items.get(id)
    return !!item?.knee && item.free > LASTS && !this.calm()
  }

  /** How many stars without a name to have ready, after all names that can be read. Some of them will find no room for their words. */
  wanted({ l, r, t, b }: Box) {
    let names = 0
    for (const [id, { el }] of this.items) if (el.classList.contains('seen') && !strangerOf(id)) names++
    return Math.max(0, Math.ceil((Math.min(FULL, ((r - l) * (b - t)) / AIR) - names) * 1.5))
  }

  /** How wide its name is, px. */
  widthOf(id: LabelId) {
    return this.item(id).width
  }

  /** The same with the words below it. */
  reachOf(id: LabelId) {
    return this.item(id).reach
  }

  /** Puts small words below a name, which is not wider for that. */
  explain(id: LabelId, words: string) {
    const item = this.item(id)
    this.putBelow(item, words)
    item.reach = Math.max(item.width, item.below!.offsetWidth)
  }
  private putBelow(item: Item, words: string) {
    item.below = document.createElement('small')
    item.below.textContent = words
    // With a space before it, so that it is read as a word of its own.
    item.el.append(' ', item.below)
  }

  /** Those words stand so many pixels beside the middle of the name. */
  moveBelow(id: LabelId, px: number) {
    const item = this.item(id)
    if (!item.below || item.aside === px) return
    item.aside = px
    item.below.style.setProperty('--aside', `${px}px`)
  }

  /** Light has met a body: its marker answers with a ring that fades. */
  light(id: BodyId) {
    this.lit.set(id, performance.now() + 1600)
  }

  /** `picked` is what somebody has chosen, or both ends of a route. `titled` is what the card is about. */
  update(places: Placement<LabelId>[], picked: readonly LabelId[], titled: LabelId | null, screen: Box, blocked: Box[], dt: number) {
    const most = ((screen.r - screen.l) * (screen.b - screen.t)) / AIR
    this.prepare(places.map(({ id }) => id))
    const focused = document.activeElement?.matches('.label:focus-visible') ? document.activeElement : null
    const active = (id: LabelId) => id === this.hovered || this.item(id).el === focused
    const ranked = places.map((p) => ({ p, rank: active(p.id) ? 200 : picked.includes(p.id) ? 100 : p.first ? 50 : p.rank ?? about(p.id).rank }))
      .sort((a, b) => b.rank - a.rank).map(({ p }) => p)
    const onScreen = (p: Placement<LabelId>) => p.visible && p.x > screen.l && p.x < screen.r && p.y > screen.t && p.y < screen.b
    const shown = new Set<Placement<LabelId>>()
    const passed = new Set<Placement<LabelId>>()
    for (const p of ranked) {
      if (!onScreen(p)) continue
      // Moons keep clear of the disk of their planet too. Home is always marked.
      const { parent } = about(p.id)
      const crowded = !picked.includes(p.id) && p.id !== 'earth' && [...shown].some((o) =>
        Math.hypot(p.x - o.x, p.y - o.y) < CROWDED + (o.id === parent ? 5 + Math.max(0, o.radius - SEEN) : 0))
      if (crowded && !this.steady(p.id)) continue
      shown.add(p)
      if (crowded) passed.add(p)
    }
    this.shown = new Set([...shown].map((p) => p.id))
    // A star without a name that has no room for its words is only a dot like all others.
    const bodies = [...shown].filter((p) => !strangerOf(p.id) || this.reads(p.id)).map((p) => {
      const r = p.radius > SEEN ? p.radius * 0.75 : 4
      return { id: p.id, empty: spotOf(p.id) !== undefined, l: p.x - r, r: p.x + r, t: p.y - r, b: p.y + r }
    })
    const taken: Box[] = [...blocked]
    const names: Box[] = []
    const lines: [Point, Point][] = []

    for (const [id, item] of this.items) {
      if (this.shown.has(id)) continue
      item.el.style.visibility = 'hidden'
      item.el.classList.remove('seen')
      for (const part of [item.line, item.dot, item.ring]) part.style.display = 'none'
      item.knee = null
      item.room = false
      item.free = Math.max(0, item.free - dt)
      // Of these there are thousands, and a pointer may pass over many.
      if (!item.free && (isMet(id) || strangerOf(id)) && item.el !== focused && !places.some((p) => p.id === id)) this.forget(id, item)
    }
    for (const p of shown) {
      const item = this.item(p.id)
      const { el, line, dot, ring } = item
      const isActive = active(p.id)
      for (const part of [el, line.parentElement!]) part.classList.toggle('aside', p.aside === true)
      // The line begins above or below the body, and not inside of it.
      const start = p.bare ? 0 : p.radius > SEEN ? p.radius + 3 : 4
      const place = (spot: number) => {
        const s = MORE_SPOTS[spot]
        const x = s.x * s.aside
        const y = s.y * (start + s.reach)
        const from = p.x + x
        const wide = item.tall ? item.reach : item.width
        const box: Box = { l: s.x > 0 ? from : from - wide, r: s.x > 0 ? from + wide : from, t: p.y + y - 11, b: p.y + y + 11 + item.tall }
        const fits = box.l > screen.l && box.r < screen.r && box.t > screen.t && box.b < screen.b
        const knee = { x: p.x, y: p.y + y }
        const parts: [Point, Point][] = [[{ x: p.x, y: p.y + s.y * start }, knee], [knee, { x: from, y: knee.y }]]
        // Straight to the side, the line would begin inside of a globe.
        const free = fits && (s.y !== 0 || p.radius <= SEEN) && taken.every((o) => apart(box, o)) && bodies.every((o) => apart(box, o)) &&
          !lines.some((o) => parts.some((part) => cross(part, o)) || through(o, box)) && !names.some((o) => parts.some((part) => through(part, o))) &&
          // Several empty spots are in one row with the Moon. A line through one of them would seem to belong to it.
          !bodies.some((o) => (o.empty || item.tall) && o.id !== p.id && parts.some((part) => through(part, o)))
        return { spot, x, y, box, parts, free }
      }
      const enough = names.length >= (strangerOf(p.id) ? Math.min(FULL, most) : most) && about(p.id).rank < MAIN
      const steady = this.steady(p.id)
      const gray = item.kind === 'faint' || item.kind === 'nameless' || (p.aside === true && item.kind !== 'main')
      const skipped = this.main && gray && !p.first && !p.kept && !picked.includes(p.id)
      // A second name would only repeat the one on the card.
      const named = isActive || (p.id !== titled && this.names && !skipped && (!enough || steady))
      let best: ReturnType<typeof place> | null = named && !p.name && !passed.has(p) && (isActive || !enough) ? place(item.spot) : null
      const spots = item.tall || about(p.id).rank >= MAIN ? MORE_SPOTS : SPOTS
      if (best && !best.free) best = spots.map((_, i) => place(i)).find((s) => s.free) ?? null
      item.room = best !== null
      item.free = Math.max(0, Math.min(2 * LASTS, item.free + (best ? dt : -dt)))
      if (best) {
        item.spot = best.spot
        taken.push(best.box)
        names.push(best.box)
        lines.push(...best.parts)
        // What is pointed at or chosen answers at once.
        if (!item.knee && item.free < LASTS && !isActive && !picked.includes(p.id) && !this.calm()) best = null
      } else if (named && steady) best = place(item.spot)

      dot.style.display = p.radius <= SEEN && !p.bare && (this.dots || isActive || picked.includes(p.id)) ? '' : 'none'
      const outlined = !p.bare && isActive && !picked.includes(p.id)
      const lit = (this.lit.get(p.id) ?? 0) > performance.now()
      ring.classList.toggle('lit', lit)
      ring.style.display = outlined || lit ? '' : 'none'
      for (const c of [dot, ring]) {
        if (c instanceof SVGCircleElement) {
          c.setAttribute('cx', p.x.toFixed(1))
          c.setAttribute('cy', p.y.toFixed(1))
        } else c.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`)
      }
      ring.setAttribute('r', (p.radius > SEEN ? p.radius + 6 : 9).toFixed(1))

      // Without its name, an object can still be reached by keyboard and screen reader.
      el.classList.toggle('off', !named)
      // Words that stand for nothing in sight would only be more of the same.
      el.style.visibility = best || p.name || (!named && !strangerOf(p.id)) ? 'visible' : 'hidden'
      // Only these get a blur. Safari would stop for seconds to prepare one for each of the hundreds that nobody sees.
      el.classList.toggle('seen', named && (best !== null || p.name !== undefined))
      el.classList.toggle('on', isActive)
      el.classList.toggle('picked', picked.includes(p.id))
      line.style.display = best ? '' : 'none'
      if (!best) {
        const { x, y } = (named && p.name) || p
        if (named && p.name && p.from) {
          // Level at both ends, so that lines from places next to each other never cross.
          const { x: fx, y: fy } = p.from
          line.setAttribute('d', `M${fx.toFixed(1)} ${fy.toFixed(1)}h6L${(x - 14).toFixed(1)} ${y.toFixed(1)}h12`)
          line.style.display = ''
          line.classList.toggle('on', isActive)
        }
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
        item.left = x
        item.middle = y
        item.knee = null
        continue
      }
      const s = item.knee && !this.calm() ? 1 - Math.exp(-dt * 14) : 1
      // Follow the body's size at once and ease only the change of place.
      item.knee = item.knee ? { x: item.knee.x + (best.x - item.knee.x) * s, y: item.knee.y + (best.y - item.knee.y) * s } : { x: best.x, y: best.y }
      const { x, y } = item.knee
      // On whole pixels, so that a hairline stays one.
      const [px, kx, ky] = [p.x, p.x + x, p.y + y].map((v) => Math.round(v) + 0.5)
      const from = p.y + Math.sign(y) * (outlined ? (p.radius > SEEN ? p.radius + 6 : 9) : start)
      line.setAttribute('d', `M${px} ${from.toFixed(1)}V${ky}H${kx}`)
      const left = MORE_SPOTS[best.spot].x > 0 ? kx : kx - item.width
      if (item.tall) el.classList.toggle('west', left < kx)
      el.style.transform = `translate(${left.toFixed(1)}px, ${ky}px)`
      item.left = left
      item.middle = ky
      line.classList.toggle('on', isActive)
    }
  }
}
