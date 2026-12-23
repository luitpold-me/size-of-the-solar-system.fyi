import { frameOf, fromElements } from './elements.ts'

/**
 * Where everything is, made from JPL Horizons data by scripts/build-ephemeris.ts.
 * Times are TDB days since J2000 (JD 2451545.0). Positions are km, ecliptic J2000 axes.
 */
export const J2000 = 2451545.0

export type Vec3 = [number, number, number]

interface Meta {
  id: string
  /** Horizons target and center the samples came from. */
  target: string
  center: string
  start: number
  end: number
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

export interface EphemerisManifest {
  source: string
  retrieved: string
  frame: string
  curves: (TrackMeta | WavesMeta)[]
}

/** A path through space that is known between two dates and nowhere else. */
export abstract class Curve {
  readonly meta: TrackMeta | WavesMeta

  constructor(meta: TrackMeta | WavesMeta) {
    this.meta = meta
  }

  covers(t: number) {
    return t >= this.meta.start && t <= this.meta.end
  }

  /** Position in km. Throws outside the covered range: we never extrapolate. */
  position(t: number): Vec3 {
    if (!this.covers(t)) throw new RangeError(`${this.meta.id}: no JPL data at t=${t}`)
    return this.read(t)
  }

  protected abstract read(t: number): Vec3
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

export class Waves extends Curve {
  private readonly lines: Float64Array
  private readonly frame: [Vec3, Vec3, Vec3]
  /** Adding up hundreds of waves is slow, so it happens once per piece of the orbit. */
  private pieces = new Map<number, Float64Array>()
  /** The last question answered by the sum itself. */
  private last: { t: number; piece: number; p: Vec3 } = { t: NaN, piece: NaN, p: [0, 0, 0] }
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
      // When time races, every question falls into another piece. Prepare one only for a second moment in it.
      if (t === this.last.t) return this.last.p
      if (i !== this.last.piece) {
        this.last = { t, piece: i, p: this.exact(t) }
        return this.last.p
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

export const loadCurves = (manifest: EphemerisManifest, file: ArrayBuffer) =>
  new Map<string, Curve>(manifest.curves.map((m) => [m.id, m.kind === 'track' ? new Track(m, file) : new Waves(m, file)]))
