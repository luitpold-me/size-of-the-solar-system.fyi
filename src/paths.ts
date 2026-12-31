import { info, isProbe, type BodyId } from './bodies.ts'
import { Waves, type Curve, type Track, type Vec3 } from './ephemeris.ts'
import { apart, type Ellipse } from './pairs.ts'
import { Sets } from './sets.ts'
import { dot, physical, scale, sub, type SolarSystem } from './system.ts'

/** A line through space, as moments and places. The arrays belong to the line and change with the next call. */
export interface Path {
  count: number
  /** Three numbers per point, km from `center`. */
  points: Float64Array
  center: Vec3
  /** Days from now, one per point, in order. */
  days: Float64Array
  /** Days behind the body until the color has faded out. */
  back: number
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
 * they miss the true path by no more than MISS, about half a pixel. An orbit with a sharp end needs shorter ones there.
 */
const SHORT = 0.05
const LONG = 1
const MISS = 5e-4

export abstract class Line {
  protected readonly system: SolarSystem
  protected readonly id: BodyId
  private points = new Float64Array(3 * 512)
  private days = new Float64Array(512)
  private count = 0
  protected short = SHORT

  constructor(id: BodyId, system: SolarSystem) {
    this.id = id
    this.system = system
  }

  /**
   * The line at a moment, placed around `center`, with finer steps where the camera looks closely:
   * around `focus`, in km from the Sun like the center, in a view `height` km high. Only a `whole`
   * line has to reach beyond the part that is colored: the full orbit, or a flight around the Sun from launch to end.
   */
  abstract at(t: number, center: Vec3, focus: Vec3, height: number, whole: boolean): Path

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
      if (depth < 40 && square > this.short * this.short * room) {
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
      if (this.count) return day > before ? refine(day, x, y, z, 0) : undefined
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
    return { count: this.count, points: this.points, days: this.days, center, back }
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

  /** The point that the line is measured from. */
  center(t: number): Vec3 {
    return this.system.anchor(this.id, t)
  }
}

/** One orbit: half of it behind the body, half ahead. All places come from JPL data, or from an ellipse by JPL where that ends. */
class Orbit extends Line {
  private readonly half: number
  /** Number of steps per orbit, and the length of one in days. Moments are whole steps from J2000. */
  private readonly size: number
  private readonly step: number
  private readonly places: Float64Array
  private readonly kept: Float64Array
  /** Where the data around the moment begins and ends. For a few moons, that is no further than half an orbit from a date the app can show. */
  private start: number
  private end: number
  /** A planet and a moon that circle a point between them have the same orbit, each its part of it, on opposite sides. For all others it is 1. */
  private readonly part: number
  private readonly beyond?: Ellipse

  constructor(id: BodyId, system: SolarSystem, part = 1) {
    super(id, system)
    this.part = part
    this.half = physical(id)!.orbitDays! / 2
    const { meta } = system.curve(id)
    const middle = (meta.start + meta.end) / 2
    const [start, end] = system.curve(id).stretch(middle)
    ;[this.start, this.end] = [start, end]
    this.beyond = meta.kind === 'track' ? meta.beyond : undefined
    // The middle can be in a hole of the data.
    const about = Math.min(middle, end - this.half)
    const reach = Array.from({ length: 65 }, (_, i) => Math.hypot(...this.place(about + (i / 32 - 1) * this.half * 0.98)))
    const [far, close] = [Math.max(...reach), Math.min(...reach)]
    // A long orbit rushes through its near end: take more steps the less round it is.
    const e = this.beyond?.e ?? (meta.kind === 'swing' ? meta.e : (far - close) / (far + close))
    this.short = SHORT * Math.min(1, 4 * (1 - e))
    this.size = Math.min(1200, Math.ceil((240 * (1 + e) ** 2) / (1 - e * e) ** 1.5))
    this.step = (2 * this.half) / this.size
    this.places = new Float64Array((this.size + 2) * 3)
    this.kept = new Float64Array(this.size + 2).fill(NaN)
  }

  /** Earth is drawn on its own path. Other planets follow the center of mass they share with their moons. */
  protected override place(t: number) {
    if (this.id === 'earth') return this.system.position('earth', t)
    if (this.beyond && (t < this.start || t > this.end)) return apart(this.beyond, t)
    // Adding up days can land a hair outside the data.
    return this.own(super.place(Math.max(this.start, Math.min(this.end, t))))
  }

  private own(p: Vec3) {
    return this.part === 1 ? p : scale(p, this.part)
  }

  override center(t: number) {
    return this.part === 1 ? super.center(t) : this.system.curve(info(this.id).parent!).position(t)
  }

  at(t: number, center: Vec3, focus: Vec3, height: number): Path {
    const { half, step, places, kept } = this
    ;[this.start, this.end] = this.system.curve(this.id).stretch(t)
    const [back, ahead] = this.beyond ? [half, half] : [Math.min(half, t - this.start), Math.min(half, this.end - t)]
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
      this.places.set(this.own(p), slot(from + i) * 3)
    })
  }
}

/** A stretch of a flight: some moments and places on it, and how far the probe has turned until then around what it is counted from. */
interface Stretch {
  times: number[]
  places: Float64Array
  turns: number[]
}

/** The flight of a probe as JPL has it, around the Sun or around a planet, whichever it circles at the time. */
class Flight extends Line {
  private readonly stretches = new Map<Curve, Stretch>()
  private curve: Curve

  constructor(id: BodyId, system: SolarSystem) {
    super(id, system)
    this.curve = system.curve(id)
  }

  private stretch() {
    let s = this.stretches.get(this.curve)
    if (!s) this.stretches.set(this.curve, (s = measured(this.curve as Track)))
    return s
  }

  /** Adding up days can land a hair outside the data. */
  protected override place(t: number) {
    const { start, end } = this.curve.meta
    return this.curve.position(Math.max(start, Math.min(end, t)))
  }

  at(t: number, center: Vec3, focus: Vec3, height: number, whole: boolean): Path {
    this.curve = this.system.curve(this.id, t)
    const { times, places, turns } = this.stretch()
    const last = times.length - 1
    const now = Math.max(times[0], Math.min(times[last], t))
    let i = last - 1
    while (i > 0 && times[i] > now) i--
    // Like the line of a planet, the color ends where the probe was half a turn ago, or at its launch.
    const [x, y, z] = this.place(now)
    const turned = turns[i] + angle(places[i * 3], places[i * 3 + 1], places[i * 3 + 2], x, y, z)
    const moment = (k: number, turn: number) => times[k] + (times[k + 1] - times[k]) * Math.min(1, (turn - turns[k]) / (turns[k + 1] - turns[k]))
    let j = i
    while (j > 0 && turns[j] > turned - Math.PI) j--
    const back = turned <= Math.PI ? now - times[0] : Math.max(0, now - moment(j, turned - Math.PI))
    const fixed: Fixed = { from: j, to: i + 1, time: (k) => times[k], slot: (k) => k, places }
    let ahead = 0
    if (whole && this.system.around(this.id, t)) {
      // Years of circling a planet would bury it under lines. One round is what a planet shows, too.
      while (fixed.to < last && turns[fixed.to] < turned + Math.PI) fixed.to++
      ahead = (turns[last] <= turned + Math.PI ? times[last] : Math.max(now, moment(fixed.to - 1, turned + Math.PI))) - now
    } else if (whole) {
      ;[fixed.from, fixed.to, ahead] = [0, last + 1, times[last] - now]
    }
    return this.join(now, fixed, center, focus, height, back, ahead)
  }
}

const angle = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) =>
  Math.atan2(Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx), ax * bx + ay * by + az * bz)

function measured(track: Track): Stretch {
  const all: { t: number; p: Vec3 }[] = []
  track.breaks.forEach((from, i, b) => {
    const to = b[i + 1] ?? from
    for (let j = 0; j < (to > from ? 12 : 1); j++) {
      const t = from + ((to - from) * j) / 12
      const p = track.position(t)
      const before = all.at(-1)?.p
      // Where JPL's path jumps, pieces get so short that most of their points say nothing.
      if (!before || t === b[b.length - 1] || Math.hypot(p[0] - before[0], p[1] - before[1], p[2] - before[2]) > 1e-3 * Math.hypot(...p)) all.push({ t, p })
    }
  })
  // Keep a point only where a straight line would miss the path by a visible amount.
  const kept = [0]
  for (let i = 1; i < all.length - 1; i++) {
    const [a, b] = [all[kept.at(-1)!].p, all[i + 1].p]
    const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const square = way[0] ** 2 + way[1] ** 2 + way[2] ** 2
    // Hundreds of thousands of points come through here within a frame, so nothing is allocated for them.
    let misses = false
    for (let j = i; j > kept.at(-1)! && !misses; j--) {
      const { p } = all[j]
      const [x, y, z] = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
      const s = Math.max(0, Math.min(1, (x * way[0] + y * way[1] + z * way[2]) / square))
      misses = (x - s * way[0]) ** 2 + (y - s * way[1]) ** 2 + (z - s * way[2]) ** 2 > 1e-6 * (p[0] ** 2 + p[1] ** 2 + p[2] ** 2)
    }
    if (misses) kept.push(i)
  }
  kept.push(all.length - 1)
  const turns = [0]
  for (let i = 1; i < kept.length; i++) turns.push(turns[i - 1] + angle(...all[kept[i - 1]].p, ...all[kept[i]].p))
  return { times: kept.map((i) => all[i].t), places: Float64Array.from(kept.flatMap((i) => all[i].p)), turns }
}

export function pathOf(id: BodyId, system: SolarSystem): Line {
  if (isProbe(id) && !(system.curve(id) instanceof Sets)) return new Flight(id, system)
  const partner = system.partner(info(id).parent ?? id)
  return new Orbit(id, system, partner?.moon === id ? 1 - partner.share : 1)
}

/** The way of a planet around the point between it and its moon. */
export const swingOf = ({ moon, share }: { moon: BodyId; share: number }, system: SolarSystem): Line => new Orbit(moon, system, -share)

const HALF = 420
const round = new Float64Array((2 * HALF + 1) * 3)
const never = new Float64Array(2 * HALF + 1)
/** The plane of Earth's orbit. */
const LEVEL: [Vec3, Vec3] = [[1, 0, 0], [0, 1, 0]]

/**
 * A circle in the plane of two directions. The steps are shortest beside the focus and grow with the distance from it,
 * so that the circle stays round there, however large it is. The next circle uses the same arrays.
 */
export function circle(center: Vec3, radius: number, focus: Vec3, height: number, [u, v] = LEVEL): Path {
  const way = sub(focus, center)
  const toward = Math.atan2(dot(way, v), dot(way, u))
  const stretch = Math.max(1, Math.asinh((Math.PI * radius) / height))
  for (let i = -HALF; i <= HALF; i++) {
    const angle = toward + (Math.PI * Math.sinh((stretch * i) / HALF)) / Math.sinh(stretch)
    const [c, s] = [radius * Math.cos(angle), radius * Math.sin(angle)]
    const at = (i + HALF) * 3
    for (let k = 0; k < 3; k++) round[at + k] = c * u[k] + s * v[k]
  }
  return { count: 2 * HALF + 1, points: round, days: never, center, back: 0 }
}
