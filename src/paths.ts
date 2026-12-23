import { isProbe, type BodyId } from './bodies.ts'
import { Track, Waves, type Vec3 } from './ephemeris.ts'
import { physical, type SolarSystem } from './system.ts'

/** A line through space, as moments and places. The arrays belong to the line and change with the next call. */
export interface Path {
  count: number
  /** Three numbers per point, km from `center`. */
  points: Float64Array
  center: Vec3
  /** Days from now, one per point, in order. */
  days: Float64Array
  /** Days shown behind the body and ahead of it. */
  back: number
  ahead: number
}

/** Moments at fixed times whose places are remembered, so that running time needs only a few new ones. */
interface Fixed {
  from: number
  to: number
  time(i: number): number
  /** Where the place of moment `i` is stored. */
  slot(i: number): number
  places: Float64Array
}

/**
 * How straight a line may be, as shares of the distance from the point in view (or of the view
 * height, if that is more). Pieces up to SHORT are fine as they are, and pieces up to LONG if
 * they miss the true path by no more than MISS, about half a pixel.
 */
const SHORT = 0.05
const LONG = 1
const MISS = 5e-4

abstract class Line {
  protected readonly system: SolarSystem
  protected readonly id: BodyId
  private points = new Float64Array(3 * 512)
  private days = new Float64Array(512)
  private count = 0

  constructor(id: BodyId, system: SolarSystem) {
    this.id = id
    this.system = system
  }

  /**
   * The line at a moment, placed around `center`, with finer steps where the camera looks closely:
   * around `focus`, in km from the Sun like the center, in a view `height` km high.
   */
  abstract at(t: number, center: Vec3, focus: Vec3, height: number): Path

  /** Joins the fixed moments with now and both ends, in order of time, and refines the result near `focus`. */
  protected join(t: number, fixed: Fixed, center: Vec3, focus: Vec3, height: number, back: number, ahead: number) {
    this.count = 0
    const [fx, fy, fz] = [focus[0] - center[0], focus[1] - center[1], focus[2] - center[2]]
    let [ax, ay, az] = [0, 0, 0]
    let before = 0

    const refine = (day: number, x: number, y: number, z: number, depth: number) => {
      const [dx, dy, dz] = [x - ax, y - ay, z - az]
      const square = dx * dx + dy * dy + dz * dz
      const s = Math.max(0, Math.min(1, ((fx - ax) * dx + (fy - ay) * dy + (fz - az) * dz) / (square || 1)))
      const [ox, oy, oz] = [ax + s * dx - fx, ay + s * dy - fy, az + s * dz - fz]
      const room = Math.max(height * height, ox * ox + oy * oy + oz * oz)
      if (depth < 40 && square > SHORT * SHORT * room) {
        const middle = (before + day) / 2
        const [mx, my, mz] = this.place(t + middle)
        const miss = (mx - (ax + x) / 2) ** 2 + (my - (ay + y) / 2) ** 2 + (mz - (az + z) / 2) ** 2
        if (miss > MISS * MISS * room || square > LONG * LONG * room) {
          refine(middle, mx, my, mz, depth + 1)
          refine(day, x, y, z, depth + 1)
          return
        }
      }
      this.push(day, x, y, z)
      ;[ax, ay, az] = [x, y, z]
      before = day
    }
    const add = (day: number, x: number, y: number, z: number) => {
      if (this.count) return refine(day, x, y, z, 0)
      this.push(day, x, y, z)
      ;[ax, ay, az] = [x, y, z]
      before = day
    }

    const extra = [-back, 0, ahead]
    let i = fixed.from
    let j = 0
    while (i < fixed.to || j < extra.length) {
      const a = i < fixed.to ? fixed.time(i) - t : Infinity
      const b = j < extra.length ? extra[j] : Infinity
      if (a < b) {
        const from = fixed.slot(i++) * 3
        add(a, fixed.places[from], fixed.places[from + 1], fixed.places[from + 2])
      } else {
        const [x, y, z] = this.place(t + b)
        add(b, x, y, z)
        j++
      }
    }
    return { count: this.count, points: this.points, days: this.days, center, back, ahead }
  }

  private push(day: number, x: number, y: number, z: number) {
    if (this.count === this.days.length) {
      const [points, days] = [this.points, this.days]
      this.points = new Float64Array(points.length * 2)
      this.days = new Float64Array(days.length * 2)
      this.points.set(points)
      this.days.set(days)
    }
    this.points[this.count * 3] = x
    this.points[this.count * 3 + 1] = y
    this.points[this.count * 3 + 2] = z
    this.days[this.count++] = day
  }

  protected place(t: number): Vec3 {
    return this.system.curve(this.id).position(t)
  }
}

/** One orbit: half of it behind the body, half ahead. All places come from JPL data. */
class Orbit extends Line {
  private readonly half: number
  /** Number of steps per orbit, and the length of one in days. Moments are whole steps from J2000. */
  private readonly size: number
  private readonly step: number
  private readonly places: Float64Array
  private readonly kept: Float64Array
  /** Where the data of a few moons begins and ends, no further than half an orbit from a date the app can show. */
  private readonly start: number
  private readonly end: number

  constructor(id: BodyId, system: SolarSystem) {
    super(id, system)
    this.half = physical(id)!.orbitDays! / 2
    const { start, end } = system.curve(id).meta
    ;[this.start, this.end] = [start, end]
    const reach = Array.from({ length: 65 }, (_, i) => Math.hypot(...this.place((start + end) / 2 + (i / 32 - 1) * this.half * 0.98)))
    const [far, close] = [Math.max(...reach), Math.min(...reach)]
    // A long orbit rushes through its near end: take more steps the less round it is.
    const e = (far - close) / (far + close)
    this.size = Math.min(1200, Math.ceil((240 * (1 + e) ** 2) / (1 - e * e) ** 1.5))
    this.step = (2 * this.half) / this.size
    this.places = new Float64Array((this.size + 2) * 3)
    this.kept = new Float64Array(this.size + 2).fill(NaN)
  }

  /** Earth is drawn on its own path. Other planets follow the center of mass they share with their moons. */
  protected override place(t: number) {
    if (this.id === 'earth') return this.system.position('earth', t)
    // Adding up days can land a hair outside the data.
    return super.place(Math.max(this.start, Math.min(this.end, t)))
  }

  at(t: number, center: Vec3, focus: Vec3, height: number): Path {
    const { half, step, places, kept } = this
    const [back, ahead] = [Math.min(half, t - this.start), Math.min(half, this.end - t)]
    const fixed: Fixed = {
      from: Math.ceil((t - back) / step),
      to: Math.floor((t + ahead) / step) + 1,
      time: (i) => i * step,
      slot: (i) => {
        const n = kept.length
        const s = ((i % n) + n) % n
        if (kept[s] !== i) {
          kept[s] = i
          places.set(this.place(i * step), s * 3)
        }
        return s
      },
      places,
    }
    this.fetch(fixed)
    return this.join(t, fixed, center, focus, height, back, ahead)
  }

  /** For moons described by waves, many missing places are cheaper to get all at once. */
  private fetch({ from, to }: Fixed) {
    const curve = this.system.curve(this.id)
    if (!(curve instanceof Waves)) return
    const n = this.kept.length
    const slot = (i: number) => ((i % n) + n) % n
    while (from < to && this.kept[slot(from)] === from) from++
    while (to > from && this.kept[slot(to - 1)] === to - 1) to--
    if (to - from < 6) return
    curve.even(from * this.step, this.step, to - from).forEach((p, i) => {
      this.kept[slot(from + i)] = from + i
      this.places.set(p, slot(from + i) * 3)
    })
  }
}

/** The whole flight as JPL has it, from launch to the end of the prediction. */
class Flight extends Line {
  private readonly times: number[] = []
  private readonly places: Float64Array

  constructor(id: BodyId, system: SolarSystem) {
    super(id, system)
    const track = system.curve(id) as Track
    const all: { t: number; p: Vec3 }[] = []
    track.breaks.forEach((from, i, b) => {
      const to = b[i + 1] ?? from
      for (let j = 0; j < (to > from ? 12 : 1); j++) {
        const t = from + ((to - from) * j) / 12
        all.push({ t, p: track.position(t) })
      }
    })
    // Keep a point only where a straight line would miss the path by a visible amount.
    const kept = [0]
    for (let i = 1; i < all.length - 1; i++) {
      const [a, b] = [all[kept.at(-1)!].p, all[i + 1].p]
      const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const square = way[0] ** 2 + way[1] ** 2 + way[2] ** 2
      const misses = all.slice(kept.at(-1)! + 1, i + 1).some(({ p }) => {
        const d = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
        const s = Math.max(0, Math.min(1, (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / square))
        return Math.hypot(d[0] - s * way[0], d[1] - s * way[1], d[2] - s * way[2]) > 2e-4 * Math.hypot(...p)
      })
      if (misses) kept.push(i)
    }
    kept.push(all.length - 1)
    this.times = kept.map((i) => all[i].t)
    this.places = Float64Array.from(kept.flatMap((i) => all[i].p))
  }

  /** Adding up days can land a hair outside the data. */
  protected override place(t: number) {
    return super.place(Math.max(this.times[0], Math.min(this.times.at(-1)!, t)))
  }

  at(t: number, center: Vec3, focus: Vec3, height: number): Path {
    const { times, places } = this
    const [start, end] = [times[0], times.at(-1)!]
    const now = Math.max(start, Math.min(end, t))
    const fixed: Fixed = { from: 0, to: times.length, time: (i) => times[i], slot: (i) => i, places }
    return this.join(now, fixed, center, focus, height, now - start, end - now)
  }
}

export const pathOf = (id: BodyId, system: SolarSystem): Line => (isProbe(id) ? new Flight(id, system) : new Orbit(id, system))
export type { Line }
