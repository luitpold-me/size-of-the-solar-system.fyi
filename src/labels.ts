import { ACCENTS } from './accents.ts'
import { traceOf, type TraceId } from './arms.ts'
import { MARKED, info, type BodyId } from './bodies.ts'
import { BORDERS, borderOf, type BorderId } from './borders.ts'
import { figureOf, type FigureId } from './figures.ts'
import { ORBITS, orbitOf, type OrbitId } from './orbits.ts'
import { vistaOf, type VistaId } from './vistas.ts'

/** What can have a name on the screen. */
export type LabelId = BodyId | OrbitId | BorderId | FigureId | TraceId | VistaId
const about = (id: LabelId): { name: string; label?: string; rank: number; parent?: BodyId } => orbitOf(id) ?? borderOf(id) ?? figureOf(id) ?? traceOf(id) ?? vistaOf(id) ?? info(id as BodyId)

export interface Placement<Id = BodyId> {
  id: Id
  x: number
  y: number
  /** Radius on screen, px. */
  radius: number
  visible: boolean
  /** The name belongs to a line and not to a place, so nothing marks the point. */
  bare?: true
  /** Names find their places in this order, the highest first, instead of by importance. */
  rank?: number
}

export interface Box {
  l: number
  r: number
  t: number
  b: number
}

interface Item {
  el: HTMLButtonElement
  width: number
  line: SVGPathElement
  dot: SVGCircleElement
  ring: SVGCircleElement
  /** Index into SPOTS, kept as long as it stays free so that labels do not hop around. */
  spot: number
  /** Knee of the line relative to the body, eased. Null while hidden. */
  knee: { x: number; y: number } | null
}

/** Where a label may sit: direction from the body, and how far the line reaches out. */
const SPOTS = [20, 40, 64, 88].flatMap((reach) => [[1, -1], [1, 1], [-1, -1], [-1, 1]].map(([x, y]) => ({ x, y, reach })))
const ARM = 10
/** From this radius on the body itself is easy to see, and its marker goes away. */
export const SEEN = 1.5
/** From this radius on, what is chosen needs no second name beside the large one. */
const PLAIN = 30
/** Planets always get a name if there is room. All others only as long as every name has this much of the screen, px²: about 11 on a phone. */
const AIR = 30000
const MAIN = 4
/** Markers closer together than this, in px, say nothing yet: only the most important one is shown. */
const CROWDED = 9

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, className: string) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  el.setAttribute('class', className)
  return el
}
interface Point {
  x: number
  y: number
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
  /** Off, only names and lines lead to what is too small to see. */
  dots = true
  /** Until when a body shows that light has just met it. */
  private lit = new Map<LabelId, number>()
  private items = new Map<LabelId, Item>()
  private shown = new Set<LabelId>()
  private readonly calm: () => boolean
  private readonly root: HTMLElement
  private readonly sheet = svg('svg', 'leaders')
  private readonly onSelect: (id: LabelId) => void

  constructor(root: HTMLElement, onSelect: (id: LabelId) => void, calm: () => boolean) {
    this.calm = calm
    this.root = root
    this.onSelect = onSelect
    root.append(this.sheet)
    for (const { id } of [...MARKED, ...ORBITS, ...BORDERS]) this.make(id)
    const measure = () => { for (const i of this.items.values()) i.width = i.el.offsetWidth }
    measure()
    document.fonts.ready.then(measure)
  }

  private make(id: LabelId) {
    const el = document.createElement('button')
    el.className = 'label'
    const { name, label = name } = about(id)
    el.textContent = label
    el.addEventListener('click', () => this.onSelect(id))
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.hovered = id })
    el.addEventListener('pointerleave', () => { if (this.hovered === id) this.hovered = null })
    this.root.append(el)
    const group = svg('g', '')
    for (const part of [el, group]) part.style.setProperty('--c', ACCENTS[id])
    const [line, dot, ring] = [svg('path', 'line'), svg('circle', 'dot'), svg('circle', 'ring')]
    group.append(line, dot, ring)
    this.sheet.append(group)
    const item: Item = { el, line, dot, ring, width: 0, spot: 0, knee: null }
    this.items.set(id, item)
    return item
  }

  /** The hundreds of small moons get theirs when somebody first points at one. Only then its width is read, once. */
  private item(id: LabelId) {
    let item = this.items.get(id)
    if (!item) {
      item = this.make(id)
      item.width = item.el.offsetWidth
    }
    return item
  }

  /** Whether the body has a marker right now, or can be seen itself. */
  shows(id: BodyId) {
    return this.shown.has(id)
  }

  /** Whether there was room for its name in the last picture. */
  hasRoom(id: LabelId) {
    return !!this.items.get(id)?.knee
  }

  /** Light has met a body: its marker answers with a ring that fades. */
  light(id: BodyId) {
    this.lit.set(id, performance.now() + 1600)
  }

  update(places: Placement<LabelId>[], selected: LabelId | null, screen: Box, blocked: Box[], dt: number) {
    const most = ((screen.r - screen.l) * (screen.b - screen.t)) / AIR
    const focused = document.activeElement?.matches('.label:focus-visible') ? document.activeElement : null
    const active = (id: LabelId) => id === this.hovered || this.item(id).el === focused
    const ranked = places.map((p) => ({ p, rank: active(p.id) ? 200 : p.id === selected ? 100 : p.rank ?? about(p.id).rank }))
      .sort((a, b) => b.rank - a.rank).map(({ p }) => p)
    const onScreen = (p: Placement<LabelId>) => p.visible && p.x > screen.l && p.x < screen.r && p.y > screen.t && p.y < screen.b
    const shown = new Set<Placement<LabelId>>()
    for (const p of ranked) {
      if (!onScreen(p)) continue
      // Moons keep clear of the disk of their planet too. Home is always marked.
      const { parent } = about(p.id)
      const crowded = p.id !== selected && p.id !== 'earth' && [...shown].some((o) =>
        Math.hypot(p.x - o.x, p.y - o.y) < CROWDED + (o.id === parent ? 5 + Math.max(0, o.radius - SEEN) : 0))
      if (!crowded) shown.add(p)
    }
    this.shown = new Set([...shown].map((p) => p.id))
    const bodies = [...shown].map((p) => {
      const r = p.radius > SEEN ? p.radius * 0.75 : 4
      return { l: p.x - r, r: p.x + r, t: p.y - r, b: p.y + r }
    })
    const taken: Box[] = [...blocked]
    const names: Box[] = []
    const lines: [Point, Point][] = []

    for (const [id, item] of this.items) {
      if (this.shown.has(id)) continue
      item.el.style.visibility = 'hidden'
      for (const part of [item.line, item.dot, item.ring]) part.style.display = 'none'
      item.knee = null
    }
    for (const p of shown) {
      const item = this.item(p.id)
      const { el, line, dot, ring } = item
      const isActive = active(p.id)
      const edge = p.radius > SEEN ? p.radius * Math.SQRT1_2 + 2 : 3
      const place = (spot: number) => {
        const s = SPOTS[spot]
        const x = s.x * (edge + s.reach)
        const y = s.y * (edge + s.reach)
        const from = p.x + x + s.x * ARM
        const box: Box = { l: s.x > 0 ? from - 4 : from - item.width + 4, r: s.x > 0 ? from + item.width - 4 : from + 4, t: p.y + y - 11, b: p.y + y + 11 }
        const fits = box.l > screen.l && box.r < screen.r && box.t > screen.t && box.b < screen.b
        const reach: [Point, Point] = [p, { x: p.x + x, y: p.y + y }]
        const free = fits && taken.every((o) => apart(box, o)) && bodies.every((o) => apart(box, o)) &&
          !lines.some((o) => cross(reach, o) || through(o, box)) && !names.some((o) => through(reach, o))
        return { spot, x, y, box, reach, free }
      }
      const named = isActive || (p.id === selected ? p.radius < PLAIN : this.names && (names.length < most || about(p.id).rank >= MAIN))
      let best: ReturnType<typeof place> | null = named ? place(item.spot) : null
      if (best && !best.free) best = SPOTS.map((_, i) => place(i)).find((s) => s.free) ?? null

      dot.style.display = p.radius <= SEEN && !p.bare && (this.dots || isActive || p.id === selected) ? '' : 'none'
      const outlined = !p.bare && (isActive || (p.id === selected && p.radius <= SEEN))
      const lit = (this.lit.get(p.id) ?? 0) > performance.now()
      ring.classList.toggle('lit', lit)
      ring.style.display = outlined || lit ? '' : 'none'
      for (const c of [dot, ring]) {
        c.setAttribute('cx', p.x.toFixed(1))
        c.setAttribute('cy', p.y.toFixed(1))
      }
      ring.setAttribute('r', (p.radius > SEEN ? p.radius + 6 : 9).toFixed(1))

      // Without its name, an object can still be reached by keyboard and screen reader.
      el.classList.toggle('off', !named)
      el.style.visibility = best || !named ? 'visible' : 'hidden'
      line.style.display = best ? '' : 'none'
      if (!best) {
        el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
        item.knee = null
        continue
      }
      item.spot = best.spot
      taken.push(best.box)
      names.push(best.box)
      lines.push(best.reach)
      const s = item.knee && !this.calm() ? 1 - Math.exp(-dt * 14) : 1
      // Follow the body's size at once and ease only the change of place.
      item.knee = item.knee ? { x: item.knee.x + (best.x - item.knee.x) * s, y: item.knee.y + (best.y - item.knee.y) * s } : { x: best.x, y: best.y }
      const { x, y } = item.knee
      const side = SPOTS[best.spot].x
      const start = p.bare ? 0 : isActive || outlined ? (p.radius > SEEN ? p.radius + 6 : 9) : p.radius > SEEN ? p.radius + 3 : 3
      const reach = Math.hypot(x, y) || 1
      const kx = p.x + x
      const ky = p.y + y
      line.setAttribute('d', `M${(p.x + (x / reach) * start).toFixed(1)} ${(p.y + (y / reach) * start).toFixed(1)}L${kx.toFixed(1)} ${ky.toFixed(1)}h${side * ARM}`)
      const left = side > 0 ? kx + ARM : kx - ARM - item.width
      el.style.transform = `translate(${left.toFixed(1)}px, ${ky.toFixed(1)}px)`
      el.classList.toggle('selected', p.id === selected)
      line.classList.toggle('on', isActive || p.id === selected)
    }
  }
}
