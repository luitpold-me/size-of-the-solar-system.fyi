import { frameOf, fromElements } from './elements.ts'
import { fall, type Field } from './fall.ts'
import type { Ellipse } from './pairs.ts'

/**
 * Where everything is, made from JPL Horizons data by scripts/build-ephemeris.ts.
 * Times are TDB days since J2000 (JD 2451545.0). Positions are km, ecliptic J2000 axes.
 */
export const J2000 = 2451545.0

export type Vec3 = [number, number, number]

interface Path {
  /** The body. A probe that circles a planet for a while has a second curve, with the planet behind an @. */
  id: string
  /** Horizons target and center the samples came from. */
  target: string
  center: string
  start: number
  end: number
}

interface Meta extends Path {
  /** Largest and typical distance from the Horizons samples, km. */
  worstKm: number
  typicalKm: number
}

/** Chebyshev pieces, the representation JPL uses for its own ephemerides. */
export interface TrackMeta extends Meta {
  kind: 'track'
  degree: number
  pieces: number
  /** Length of a piece in days before any halving. One byte per piece says how often it was halved. */
  days: number
  halvings: number
  /** Coefficients are whole multiples of this, grouped by degree, each group as narrow as it can be. */
  quantumKm: number
  groups: { offset: number; bytes: 1 | 2 | 4 | 8 }[]
  /** The largest step in JPL's own path, where two solutions meet. */
  jump?: { t: number; km: number }
  /** The orbit on both sides of the data, for a line that needs more than JPL has. Never a place of the body itself. */
  beyond?: Ellipse
}

/** Orbital elements as sums of waves, for moons that circle too often to be stored piece by piece. */
export interface WavesMeta extends Meta {
  kind: 'waves'
  /** Mean normal of the orbit, and mean distance in km. */
  pole: Vec3
  a: number
  /** Mean motion in radians per day, and a slow trend on top as Chebyshev coefficients. */
  rate: number
  trend: number[]
  /** Waves in a, l, k + ih and q + ip: where they start in the file and how many there are. */
  offset: number
  counts: [number, number, number, number]
  /** Length of the pieces the app turns the waves into while running. */
  days: number
}

/** States at even distances in time, for moons far from their planet. Between them the app follows gravity, see fall.ts. */
export interface FallMeta extends Meta {
  kind: 'fall'
  /** Place in km and speed in km per day as 32-bit numbers: where they begin in the file, and how many states there are. */
  offset: number
  count: number
  /** Moment of the first state, and days from one to the next. */
  first: number
  every: number
}

/** What pulls on the moons of a planet, see Field in fall.ts. */
export interface Pulls {
  gm: number
  flat: number
  pole: Vec3
  /** Length of a step of the calculation, days. */
  step: number
  /** The planet whose moons these are, and the masses of the Sun and the other planets. */
  planet: string
  others: Record<string, number>
}

/** A row of orbits around Earth, for what circles it too often for pieces and is pushed too often for waves, see sets.ts. */
export interface SetsMeta extends Meta {
  kind: 'sets'
  /** Where they begin in the file, and how many there are. */
  offset: number
  count: number
  /** Until when it was measured, if `end` is later. */
  measured?: number
  /** The most that its place jumps from one orbit to the next, km. */
  jumpKm?: number
  /** From when to when nothing is known in between. */
  holes?: [from: number, until: number][]
  /** Its longest time for one turn, days. */
  days: number
  /**
   * How far off a prediction would have been in the past, if it is one that somebody needs: its place after one and two weeks, in km,
   * in half of all cases, and the direction of its orbit after half a year, in degrees, in half of all cases and at most.
   */
  ahead?: { week: number; weeks: number; half: number; most: number }
}

export type CurveMeta = TrackMeta | WavesMeta | FallMeta

/** For the stars, see stars.ts. */
interface StraightMeta extends Path {
  kind: 'straight'
}
/** For the stars of a pair. */
interface SwingMeta extends Path {
  kind: 'swing'
  /** How far from round the orbit is. */
  e: number
  /** The way of the center of mass, which the curve is counted from. */
  base: Curve
  /** Half the length of the ellipse. */
  reachKm: number
}

/** For a place that follows from those of two bodies, see lagrange.ts. */
interface SpotMeta extends Path {
  kind: 'spot'
}

export interface EphemerisManifest {
  source: string
  retrieved: string
  frame: string
  /** By the center that the moons are counted from. */
  pulls: Record<string, Pulls>
  /** One list for each file. The first has everything that the first picture needs, and the rest follows after it. */
  curves: Record<Part, CurveMeta[]>
}
export type Part = 'first' | 'rest'

/** A path through space that is known between two dates and nowhere else. */
export abstract class Curve {
  readonly meta: CurveMeta | SetsMeta | StraightMeta | SwingMeta | SpotMeta

  constructor(meta: CurveMeta | SetsMeta | StraightMeta | SwingMeta | SpotMeta) {
    this.meta = meta
  }

  covers(t: number) {
    return t >= this.meta.start && t <= this.meta.end
  }

  /** From when to when there is data without a hole around a moment. */
  stretch(_t: number): [from: number, to: number] {
    return [this.meta.start, this.meta.end]
  }

  /** Position in km. Throws outside the covered range: we never extrapolate. */
  position(t: number): Vec3 {
    if (!this.covers(t)) throw new RangeError(`${this.meta.id}: no data at t=${t}`)
    return this.read(t)
  }

  protected abstract read(t: number): Vec3

  /** Where the line of its orbit is at a moment. For stars, that reaches beyond the years for which their places count. */
  drawn(t: number): Vec3 {
    return this.position(t)
  }
}

/** Sum of Chebyshev polynomials for three axes; `x` runs from -1 to 1 along the piece. */
function clenshaw(coef: Float64Array, at: number, n: number, x: number): Vec3 {
  const out: Vec3 = [0, 0, 0]
  for (let axis = 0; axis < 3; axis++) {
    const o = at + axis * n
    let d = 0
    let dd = 0
    for (let i = n - 1; i > 0; i--) {
      const next = 2 * x * d - dd + coef[o + i]
      dd = d
      d = next
    }
    out[axis] = x * d - dd + coef[o]
  }
  return out
}

const ARRAYS = { 1: Int8Array, 2: Int16Array, 4: Int32Array, 8: Float64Array }

export class Track extends Curve {
  readonly breaks: Float64Array
  private readonly coef: Float64Array
  private readonly n: number
  private last = 0

  constructor(meta: TrackMeta, file: ArrayBuffer) {
    super(meta)
    const { pieces, quantumKm } = meta
    this.n = meta.degree + 1
    const halvings = new Uint8Array(file, meta.halvings, pieces)
    this.breaks = new Float64Array(pieces + 1)
    let at = 0 // in pieces of full length, so that sums stay exact
    for (let i = 0; i < pieces; i++) {
      this.breaks[i] = meta.start + at * meta.days
      at += 2 ** -halvings[i]
    }
    this.breaks[pieces] = meta.end
    this.coef = new Float64Array(pieces * 3 * this.n)
    meta.groups.forEach(({ offset, bytes }, j) => {
      const group = new ARRAYS[bytes](file, offset, pieces * 3)
      for (let i = 0; i < group.length; i++) this.coef[i * this.n + j] = group[i] * quantumKm
    })
  }

  protected read(t: number) {
    const b = this.breaks
    if (t < b[this.last] || t > b[this.last + 1]) {
      let lo = 0
      let hi = b.length - 2
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        if (b[mid] <= t) lo = mid
        else hi = mid - 1
      }
      this.last = lo
    }
    const [from, to] = [b[this.last], b[this.last + 1]]
    return clenshaw(this.coef, this.last * 3 * this.n, this.n, (2 * (t - from)) / (to - from) - 1)
  }
}

/** Value of a short Chebyshev sum with `x` between -1 and 1. */
export const chebyshev = (c: readonly number[], x: number) => {
  let [d, dd] = [0, 0]
  for (let i = c.length - 1; i > 0; i--) [d, dd] = [2 * x * d - dd + c[i], d]
  return x * d - dd + c[0]
}

const NODES = 13
const MAX_PIECES = 256
/** Now and the ends of the line, for some frames. */
const MAX_ASKED = 16

export class Waves extends Curve {
  private readonly lines: Float64Array
  private readonly frame: [Vec3, Vec3, Vec3]
  /** Adding up hundreds of waves is slow, so it happens once per piece of the orbit. */
  private pieces = new Map<number, Float64Array>()
  /** Pieces that are not prepared yet: how often each was asked for, with the last answer of the sum itself. */
  private asked = new Map<number, { times: number; t: number; p: Vec3 }>()
  private readonly m: WavesMeta

  constructor(meta: WavesMeta, file: ArrayBuffer) {
    super(meta)
    this.m = meta
    this.lines = new Float64Array(file, meta.offset, meta.counts.reduce((a, b) => a + b) * 3)
    this.frame = frameOf(meta.pole)
  }

  /** Mean time for one turn, days. */
  get period() {
    return (2 * Math.PI) / this.m.rate
  }

  /** The sum itself, without any shortcut. */
  exact(t: number): Vec3 {
    return this.even(t, 0, 1)[0]
  }

  /** The sum at evenly spaced moments. From one to the next, each wave turns by the same angle, which is quick to add up. */
  even(from: number, step: number, count: number): Vec3[] {
    const { counts, rate, trend, start, end, a } = this.m
    const sums = new Float64Array(count * 8)
    let at = 0
    counts.forEach((waves, s) => {
      for (let i = 0; i < waves; i++, at += 3) {
        const [w, re, im] = [this.lines[at], this.lines[at + 1], this.lines[at + 2]]
        const [c, d] = [Math.cos(w * from), Math.sin(w * from)]
        const [turnC, turnD] = [Math.cos(w * step), Math.sin(w * step)]
        let x = re * c - im * d
        let y = re * d + im * c
        for (let n = s * 2; n < sums.length; n += 8) {
          sums[n] += x
          sums[n + 1] += y
          const next = x * turnC - y * turnD
          y = x * turnD + y * turnC
          x = next
        }
      }
    })
    return Array.from({ length: count }, (_, i) => {
      const t = from + i * step
      const o = i * 8
      return fromElements({
        a: a * (1 + sums[o]),
        l: rate * t + chebyshev(trend, (2 * (t - start)) / (end - start) - 1) + sums[o + 2],
        k: sums[o + 4], h: sums[o + 5], q: sums[o + 6], p: sums[o + 7],
      }, this.frame)
    })
  }

  protected read(t: number) {
    const { days } = this.m
    const i = Math.floor(t / days)
    let coef = this.pieces.get(i)
    if (!coef) {
      // When time races, a piece is soon left behind. Prepare it only after as many questions as that would cost,
      // and not for all moons in the same frame.
      const before = this.asked.get(i)
      if (before?.t === t) return before.p
      if (!before || before.times < NODES + (this.lines.length % NODES)) {
        const p = this.exact(t)
        if (!before && this.asked.size >= MAX_ASKED) this.asked.clear()
        this.asked.set(i, { times: (before?.times ?? 0) + 1, t, p })
        return p
      }
      coef = new Float64Array(NODES * 3)
      for (let k = 0; k < NODES; k++) {
        const angle = (Math.PI * (k + 0.5)) / NODES
        const p = this.exact((i + 0.5 + 0.5 * Math.cos(angle)) * days)
        for (let axis = 0; axis < 3; axis++) {
          for (let j = 0; j < NODES; j++) coef[axis * NODES + j] += ((j ? 2 : 1) / NODES) * p[axis] * Math.cos(j * angle)
        }
      }
      if (this.pieces.size >= MAX_PIECES) this.pieces.clear()
      this.pieces.set(i, coef)
    }
    return clenshaw(coef, 0, NODES, 2 * (t / days - i) - 1)
  }
}

/** Moments whose pulls are kept: enough for one way through the time between two states. */
const MAX_MOMENTS = 4096

/** Joins the masses with where they are. All moons of a planet ask for the same moments, so the answers are kept. */
export function fieldOf({ gm, flat, pole, planet, others }: Pulls, curves: Map<string, Curve>): Field {
  const kept = new Map<number, Float64Array>()
  const names = Object.keys(others)
  return {
    gm, flat, pole, others: Object.values(others),
    at(t) {
      let places = kept.get(t)
      if (!places) {
        const here = curves.get(planet)!.position(t)
        places = Float64Array.from(names.flatMap((id) => {
          const there = id === 'sun' ? [0, 0, 0] : curves.get(id)!.position(t)
          return there.map((x, axis) => x - here[axis])
        }))
        if (kept.size >= MAX_MOMENTS) kept.clear()
        kept.set(t, places)
      }
      return places
    },
  }
}

/** The motion of a moon, followed up to one step from the state that is nearest in time. */
interface Walk {
  state: number
  step: number
  at: Float64Array
}
/** Further than this many steps away, a walk is left where it is and another one begins. */
const FAR = 4
/** One for now and one for each end of a line, which are asked for in turns. */
const WALKS = 3

export class Fall extends Curve {
  private readonly m: FallMeta
  private readonly states: Float32Array
  private readonly field: Field
  /** Length of a step, days. Steps are counted from J2000, so that all moons of a planet share their moments. */
  private readonly step: number
  /** The first was used last. */
  private readonly walks: Walk[] = []
  private readonly end = new Float64Array(6)

  constructor(meta: FallMeta, file: ArrayBuffer, field: Field, step: number) {
    super(meta)
    this.m = meta
    this.states = new Float32Array(file, meta.offset, meta.count * 6)
    this.field = field
    this.step = step
  }

  protected read(t: number): Vec3 {
    const { step, field, end, states, walks, m: { first, every, count } } = this
    const state = Math.max(0, Math.min(count - 1, Math.round((t - first) / every)))
    const begin = Math.round((first + state * every) / step)
    const goal = Math.round(t / step)
    const away = (w: Walk) => (w.state === state ? Math.abs(w.step - goal) : Infinity)
    let near = 0
    for (let i = 1; i < walks.length; i++) if (away(walks[i]) < away(walks[near])) near = i
    let walk = walks[near]
    if (!walk || away(walk) > FAR) {
      const start = walk
      if (walks.length < WALKS) walks.push({ state, step: 0, at: new Float64Array(6) })
      near = walks.length - 1
      walk = walks[near]
      if (start && away(start) < Math.abs(begin - goal)) {
        walk.step = start.step
        walk.at.set(start.at)
      } else {
        walk.step = begin
        for (let i = 0; i < 6; i++) walk.at[i] = states[state * 6 + i]
      }
      walk.state = state
    }
    for (; near > 0; near--) walks[near] = walks[near - 1]
    walks[0] = walk
    const way = Math.sign(goal - walk.step)
    for (; walk.step !== goal; walk.step += way) fall(walk.at, 0, walk.step * step, way * step, field)
    end.set(walk.at)
    fall(end, 0, goal * step, t - goal * step, field)
    return [end[0], end[1], end[2]]
  }
}

/**
 * In the files, the coefficients of tracks lie as compression likes them best: axis by axis, small negative numbers
 * as small positive ones, and first all lowest bytes, then all second ones. This puts them back. See `fold` in scripts/build-ephemeris.ts.
 */
function unfold({ pieces, groups }: TrackMeta, file: ArrayBuffer) {
  const count = pieces * 3
  for (const { offset, bytes } of groups) {
    const folded = new Uint8Array(file.slice(offset, offset + count * bytes))
    const flat = new Uint8Array(file, offset, count * bytes)
    const values = bytes === 8 ? null : new ARRAYS[bytes](file, offset, count)
    for (let i = 0; i < count; i++) {
      const to = (i % pieces) * 3 + Math.floor(i / pieces)
      let value = 0
      for (let k = 0; k < bytes; k++) {
        const byte = folded[k * count + i]
        if (values) value |= byte << (8 * k)
        else flat[to * bytes + k] = byte
      }
      if (values) values[to] = (value >>> 1) ^ -(value & 1)
    }
  }
}

/** Adds the curves of one file to those that are there. Moons that fall around their planet need the first part. */
export function loadCurves({ curves: metas, pulls }: EphemerisManifest, part: Part, file: ArrayBuffer, curves = new Map<string, Curve>()) {
  const fields = Object.fromEntries(Object.entries(pulls).map(([center, p]) => [center, fieldOf(p, curves)]))
  for (const m of metas[part]) {
    if (m.kind === 'track') unfold(m, file)
    curves.set(m.id, m.kind === 'track' ? new Track(m, file) : m.kind === 'waves' ? new Waves(m, file) : new Fall(m, file, fields[m.center], pulls[m.center].step))
  }
  return curves
}
