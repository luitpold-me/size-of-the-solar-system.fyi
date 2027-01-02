/** What shows how empty spots lie with both of their bodies: dotted lines between them, and arrows for what pulls there. */
import { PLAIN, SIGNAL } from './accents.ts'
import { spotOf, type SpotId } from './bodies.ts'
import { svg, type Box } from './labels.ts'
import type { PairId } from './lagrange.ts'
import { PathLine, type Frame, type SolarScene } from './scene.ts'
import { fiveOf } from './spots.ts'
import { pullsAt } from './stone.ts'
import { dot, length, scale, sub, type SolarSystem } from './system.ts'
import type { Vec3 } from './ephemeris.ts'
import { tr } from './words.ts'

/** From one dot of a line to the next, px, before it is rounded to what stays the same while somebody zooms a little. */
const DOTS = 12
/** The share of that which is drawn. */
const DRAWN = 0.35
/** The lines are only drawn around the middle of the view, to so many times its height. */
const REACH = 3
/** Free around a spot, px, so that its cross stands alone. */
const FREE = 13
/** So long is the arrow for the strongest pull, px. Below the last, only its tip is there. */
const [LONGEST, TIP] = [110, 7]
/** Words begin so far from the spot, px, so that they are not over its brackets. */
const CLEAR = 22
/** About the width of a letter of these words, px. */
const LETTER = 7.5

const [ON, OFF] = [0, -1]

export interface Around {
  frame: Frame
  /** How many px one km is at a place. */
  pxAt(p: Vec3): number
  /** Where a place is on the screen, or null behind the eye. */
  onScreen(p: Vec3): { x: number; y: number } | null
}

export class SpotMarks {
  private readonly lines: Record<PairId, { line: PathLine; light: number }>
  private points = new Float64Array(3 * 4096)
  private days = new Float64Array(4096)
  private count = 0
  private readonly system: SolarSystem
  private readonly sheet = svg('svg', 'leaders')
  private readonly arrows = ['', '', 'both'].map((kind) => {
    const group = svg('g', `pull ${kind}`)
    const [shaft, text] = [svg('path', ''), svg('text', '')]
    group.append(shaft, text)
    return { shaft, text }
  })

  constructor(scene: SolarScene, system: SolarSystem, root: Element) {
    this.system = system
    const make = () => {
      const line = new PathLine(PLAIN)
      line.mesh.visible = false
      scene.add(line)
      return { line, light: 0 }
    }
    this.lines = { moon: make(), sun: make() }
    this.sheet.ariaHidden = 'true'
    this.sheet.style.display = 'none'
    this.sheet.style.setProperty('--c', SIGNAL)
    this.sheet.append(...this.arrows.map(({ shaft }) => shaft.parentElement!))
    root.append(this.sheet)
  }

  /** Lines between both bodies of a pair and its five spots. `strength` is 0 for none. */
  draw(of: PairId, t: number, strength: number, fade: number, { frame, pxAt }: Around) {
    const mine = this.lines[of]
    mine.light += (strength - mine.light) * fade
    if (mine.light < 0.01) mine.light = 0
    mine.line.mesh.visible = mine.light > 0
    if (!mine.light) return
    const [large, small] = fiveOf(`points-${of}`)!.bodies.map((id) => this.system.position(id, t))
    const at = (n: number) => this.system.position(`${of}-l${n}` as SpotId, t)
    const [l1, l2, l3, l4, l5] = [1, 2, 3, 4, 5].map(at)
    this.count = 0
    const gap = (p: Vec3) => FREE / pxAt(p)
    const free = { l1: gap(l1), l2: gap(l2), l3: gap(l3), l4: gap(l4), l5: gap(l5) }
    for (const [a, b, before, after] of [
      [l3, large, free.l3, 0], [large, l1, 0, free.l1], [l1, small, free.l1, 0], [small, l2, 0, free.l2],
      [large, l4, 0, free.l4], [small, l4, 0, free.l4], [large, l5, 0, free.l5], [small, l5, 0, free.l5],
    ] as [Vec3, Vec3, number, number][]) this.stretch(a, b, before, after, frame)
    // From close to one spot, all lines can be out of view.
    mine.line.mesh.visible = this.count > 0
    if (this.count) mine.line.set({ count: this.count, points: this.points, days: this.days, center: frame.focus, back: 1 }, mine.light, 0, false, frame)
  }

  /** One dotted line. Its dots stay where they are in space, and are made anew once the view is half or twice as high. */
  private stretch(a: Vec3, b: Vec3, before: number, after: number, { focus, height }: Frame) {
    const way = sub(b, a)
    const long = length(way)
    const u = scale(way, 1 / long)
    const from = sub(a, focus)
    const closest = -dot(from, u)
    const beside = Math.sqrt(Math.max(0, dot(from, from) - closest * closest))
    const reach = Math.sqrt(Math.max(0, (REACH * height) ** 2 - beside * beside))
    const period = 2 ** Math.round(Math.log2((DOTS * height) / innerHeight))
    const [start, end] = [Math.max(before, closest - reach), Math.min(long - after, closest + reach)]
    for (let i = Math.ceil(start / period); (i + DRAWN) * period < end; i++) {
      if ((this.count + 4) * 3 > this.points.length) this.grow()
      this.push(from, u, i * period, OFF)
      this.push(from, u, i * period, ON)
      this.push(from, u, (i + DRAWN) * period, ON)
      this.push(from, u, (i + DRAWN) * period, OFF)
    }
  }

  private push(from: Vec3, u: Vec3, along: number, day: number) {
    const o = this.count * 3
    for (let k = 0; k < 3; k++) this.points[o + k] = from[k] + u[k] * along
    this.days[this.count++] = day
  }

  private grow() {
    const [points, days] = [new Float64Array(this.points.length * 2), new Float64Array(this.days.length * 2)]
    points.set(this.points)
    days.set(this.days)
    Object.assign(this, { points, days })
  }

  hide() {
    for (const { line } of Object.values(this.lines)) line.mesh.visible = false
    this.pulls(null)
  }

  /** Arrows for the pull of both bodies, and for both together, all to the same scale. Gives back the room that their words take. */
  pulls(id: SpotId | null, t = 0, around?: Around): Box[] {
    const place = id && around!.onScreen(this.system.position(id, t))
    this.sheet.style.display = place ? '' : 'none'
    if (!id || !place) return []
    const { right, up } = around!.frame.basis
    const moon = spotOf(id)!.of === 'moon'
    const { large, small, both } = pullsAt(id, t, this.system)
    const most = Math.max(...[large, small, both].map(length))
    const names = [moon ? tr('Earth') : tr('Sun'), moon ? tr('Moon') : tr('Earth and the Moon'), tr('Both together')]
    const ways = [large, small, both].map((pull) => {
      // Seen at an angle, an arrow is shorter, as everything is.
      const [x, y] = [(dot(pull, right) / most) * LONGEST, (-dot(pull, up) / most) * LONGEST]
      const long = Math.hypot(x, y) || 1
      return { x, y, long, ux: x / long, uy: y / long }
    })
    const [first, second] = ways
    /** Two that pull the same way stand one after the other, so that both together are as long as the third. */
    const same = first.ux * second.ux + first.uy * second.uy > 0.9
    return ways.flatMap(({ x, y, long, ux, uy }, i) => {
      const { shaft, text } = this.arrows[i]
      // Nearly in the same direction, they would lie over each other. So the sum is a little beside its parts.
      const aside = i === 2 ? 5 : 0
      const before = same && i === 1 ? first : { x: 0, y: 0 }
      const [ox, oy] = [place.x + before.x - uy * aside, place.y + before.y + ux * aside]
      const [tx, ty] = [ox + x, oy + y]
      const tip = Math.min(TIP, long)
      const [bx, by] = [tx - ux * tip, ty - uy * tip]
      const half = tip * 0.55
      shaft.setAttribute('d', `M${ox.toFixed(1)} ${oy.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}M${(bx - uy * half).toFixed(1)} ${(by + ux * half).toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}L${(bx + uy * half).toFixed(1)} ${(by - ux * half).toFixed(1)}Z`)
      text.textContent = names[i]
      // The words of both parts are on one side, and those of the sum on the other.
      const side = i === 2 ? 1 : ux * ways[2].ux + uy * ways[2].uy < 0 ? 1 : -1
      // Beside the shaft, or beyond the tip where there is hardly any shaft.
      const beside = long > 30
      const end = same && i === 1 ? 8 : Math.max(8, CLEAR - long)
      const [lx, ly] = beside ? [ox + x * 0.5 - uy * side * 13, oy + y * 0.5 + ux * side * 13] : [tx + ux * end, ty + uy * end]
      text.setAttribute('x', lx.toFixed(1))
      text.setAttribute('y', (ly + 4).toFixed(1))
      const lean = beside ? -uy * side : ux
      const [anchor, share] = lean > 0.3 ? ['start', 0] : lean < -0.3 ? ['end', 1] : ['middle', 0.5]
      text.setAttribute('text-anchor', anchor as string)
      // Close enough, and without reading the layout in every picture.
      const wide = names[i].length * LETTER
      // Names keep clear of the shaft, too, which is slanted. So its room is a row of small boxes.
      const shaftRoom = Array.from({ length: Math.ceil(long / 14) }, (_, k): Box => {
        const [cx, cy] = [ox + ux * k * 14, oy + uy * k * 14]
        return { l: cx - 5, r: cx + 5, t: cy - 5, b: cy + 5 }
      })
      return [...shaftRoom, { l: lx - wide * (share as number), r: lx + wide * (1 - (share as number)), t: ly - 9, b: ly + 9 }]
    })
  }
}
