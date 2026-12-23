import { BODIES, info } from './facts.ts'
import { PARENT, type BodyId } from './system.ts'

export interface Placement {
  id: BodyId
  x: number
  y: number
  /** Radius on screen, px. */
  radius: number
  visible: boolean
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
const SPOTS = [20, 40, 64].flatMap((reach) => [[1, -1], [1, 1], [-1, -1], [-1, 1]].map(([x, y]) => ({ x, y, reach })))
const ARM = 10
/** From this radius on the body itself is easy to see, and its marker goes away. */
const SEEN = 1.5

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
  hovered: BodyId | null = null
  private items = new Map<BodyId, Item>()
  private readonly calm: () => boolean

  constructor(root: HTMLElement, onSelect: (id: BodyId) => void, calm: () => boolean) {
    this.calm = calm
    const sheet = svg('svg', 'leaders')
    root.append(sheet)
    for (const b of BODIES) {
      const el = document.createElement('button')
      el.className = `label ${b.look}`
      el.textContent = b.name
      el.addEventListener('click', () => onSelect(b.id))
      el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.hovered = b.id })
      el.addEventListener('pointerleave', () => { if (this.hovered === b.id) this.hovered = null })
      root.append(el)
      const group = svg('g', b.look)
      const [line, dot, ring] = [svg('path', 'line'), svg('circle', 'dot'), svg('circle', 'ring')]
      group.append(line, dot, ring)
      sheet.append(group)
      this.items.set(b.id, { el, line, dot, ring, width: 0, spot: 0, knee: null })
    }
    const measure = () => { for (const i of this.items.values()) i.width = i.el.offsetWidth }
    measure()
    document.fonts.ready.then(measure)
  }

  update(places: Placement[], selected: BodyId | null, screen: Box, blocked: Box[], dt: number) {
    const active = (id: BodyId) => id === this.hovered || this.items.get(id)!.el.matches(':focus-visible')
    const rank = (p: Placement) => (active(p.id) ? 200 : p.id === selected ? 100 : info(p.id).rank)
    const onScreen = (p: Placement) => p.visible && p.x > screen.l && p.x < screen.r && p.y > screen.t && p.y < screen.b
    // A moon that would sit on its planet's marker says nothing yet.
    const merged = (p: Placement) => {
      const parent = places.find((o) => o.id === PARENT[p.id])
      return parent !== undefined && p.id !== selected && Math.hypot(p.x - parent.x, p.y - parent.y) < 14 + Math.max(0, parent.radius - SEEN)
    }
    const shown = new Set(places.filter((p) => onScreen(p) && !merged(p)))
    const bodies = new Map([...shown].map((p) => {
      const r = p.radius > SEEN ? p.radius * 0.75 : 4
      return [p.id, { l: p.x - r, r: p.x + r, t: p.y - r, b: p.y + r }] as const
    }))
    const taken: Box[] = [...blocked]
    const names: Box[] = []
    const lines: [Point, Point][] = []

    // Without a known position there is nothing to point at.
    for (const [id, { el, line, dot, ring }] of this.items) {
      if (places.some((p) => p.id === id)) continue
      el.style.visibility = 'hidden'
      for (const part of [line, dot, ring]) part.style.display = 'none'
    }
    for (const p of [...places].sort((a, b) => rank(b) - rank(a))) {
      const item = this.items.get(p.id)!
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
        const free = fits && taken.every((o) => apart(box, o)) && [...bodies].every(([, o]) => apart(box, o)) &&
          !lines.some((o) => cross(reach, o) || through(o, box)) && !names.some((o) => through(reach, o))
        return { spot, x, y, box, reach, free }
      }
      let best = shown.has(p) ? place(item.spot) : null
      if (best && !best.free) best = SPOTS.map((_, i) => place(i)).find((s) => s.free) ?? null

      dot.style.display = shown.has(p) && p.radius <= SEEN ? '' : 'none'
      const outlined = shown.has(p) && (isActive || (p.id === selected && p.radius <= SEEN))
      ring.style.display = outlined ? '' : 'none'
      for (const c of [dot, ring]) {
        c.setAttribute('cx', p.x.toFixed(1))
        c.setAttribute('cy', p.y.toFixed(1))
      }
      ring.setAttribute('r', (p.radius > SEEN ? p.radius + 6 : 9).toFixed(1))

      el.style.visibility = best ? 'visible' : 'hidden'
      line.style.display = best ? '' : 'none'
      if (!best) {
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
      const start = isActive || outlined ? (p.radius > SEEN ? p.radius + 6 : 9) : p.radius > SEEN ? p.radius + 3 : 3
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
