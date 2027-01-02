/**
 * What would happen to a stone that somebody lets go of at an empty spot, at rest beside both bodies. This is the one thing
 * here besides passing dust that is not out there. Its way is calculated with the pull of the Sun, Earth, and the Moon.
 */
import { spotOf, type BodyId, type SpotId } from './bodies.ts'
import type { Vec3 } from './ephemeris.ts'
import type { SpotCurve } from './lagrange.ts'
import { add, dot, length, physical, radiusOf, scale, sub, type SolarSystem } from './system.ts'
import { RANGE } from './time.ts'

const DAY = 86400
/** For how many days a stone is followed. At the others, nothing would be seen for years, and then other planets count, too. */
const DAYS: Partial<Record<SpotId, number>> = { 'moon-l1': 30, 'moon-l2': 35, 'moon-l3': 30, 'moon-l4': 30, 'moon-l5': 30, 'sun-l1': 180, 'sun-l2': 180 }
export const followedFor = (id: SpotId) => DAYS[id]
/** Whether the data reaches as far as a stone would be followed. */
export const canFall = (id: SpotId, t: number) => DAYS[id] !== undefined && t >= RANGE.start + 1 && t + DAYS[id] < RANGE.end - 1

/** A step is no longer than this share of the time in which the nearest body pulls it around, and never longer than so many days. */
const SHARE = 0.02
const LONGEST = 0.1

/** What pulls at the stone, apart from Earth, which everything is counted from. */
const OTHERS = ['sun', 'moon'] as const

export class Stone {
  readonly id: SpotId
  readonly start: number
  /** When it is no longer followed, or meets a body. */
  readonly end: number
  readonly met?: BodyId
  private readonly system: SolarSystem
  private readonly spot: SpotCurve
  private readonly times: number[] = []
  /** Where it is beside its spot, along axes that turn with both bodies, km. */
  private readonly places: Vec3[] = []

  constructor(id: SpotId, start: number, system: SolarSystem) {
    this.id = id
    this.start = start
    this.system = system
    this.spot = system.curve(id) as SpotCurve
    const end = start + DAYS[id]!
    // Seen from Earth, because whatever else pulls at Earth pulls at the stone in nearly the same way.
    const seen = (t: number) => sub(system.position(id, t), system.position('earth', t))
    const h = 0.005
    let p = seen(start)
    let v = scale(sub(seen(start + h), seen(start - h)), 1 / (2 * h * DAY))
    const around = (t: number) => OTHERS.map((body) => sub(system.position(body, t), system.position('earth', t)))
    const gms = OTHERS.map((body) => physical(body)!.gm!)
    const gm = physical('earth')!.gm!
    const pull = (at: Vec3, others: Vec3[]) => {
      let a = scale(at, -gm / length(at) ** 3)
      others.forEach((other, i) => {
        const way = sub(other, at)
        a = add(a, sub(scale(way, gms[i] / length(way) ** 3), scale(other, gms[i] / length(other) ** 3)))
      })
      return a
    }
    const note = (t: number) => {
      const beside = sub(p, seen(t))
      this.times.push(t)
      this.places.push(this.spot.axes(t).map((axis) => dot(beside, axis)) as Vec3)
    }
    note(start)
    let now = around(start)
    let t = start
    while (t < end) {
      const moon = sub(now[1], p)
      const quick = Math.min(length(p) ** 1.5 / Math.sqrt(gm), length(moon) ** 1.5 / Math.sqrt(gms[1]))
      const days = Math.min(LONGEST, (SHARE * 2 * Math.PI * quick) / DAY, end - t)
      const dt = days * DAY
      const [half, next] = [around(t + days / 2), around(t + days)]
      const [v1, a1] = [v, pull(p, now)]
      const [v2, a2] = [add(v, scale(a1, dt / 2)), pull(add(p, scale(v1, dt / 2)), half)]
      const [v3, a3] = [add(v, scale(a2, dt / 2)), pull(add(p, scale(v2, dt / 2)), half)]
      const [v4, a4] = [add(v, scale(a3, dt)), pull(add(p, scale(v3, dt)), next)]
      const mean = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => scale(add(add(a, d), scale(add(b, c), 2)), dt / 6)
      p = add(p, mean(v1, v2, v3, v4))
      v = add(v, mean(a1, a2, a3, a4))
      now = next
      t = end - t - days < 1e-9 ? end : t + days
      note(t)
      const hit = length(p) < radiusOf('earth') ? 'earth' : length(sub(now[1], p)) < radiusOf('moon') ? 'moon' : undefined
      if (!hit) continue
      this.met = hit
      break
    }
    this.end = t
  }

  /** The step that a moment is in, and how far along. */
  private at(t: number) {
    const { times } = this
    let [low, high] = [0, times.length - 2]
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (times[middle] <= t) low = middle
      else high = middle - 1
    }
    return { i: low, share: Math.max(0, Math.min(1, (t - times[low]) / (times[low + 1] - times[low]))) }
  }

  private beside(t: number): Vec3 {
    const { i, share } = this.at(t)
    return add(scale(this.places[i], 1 - share), scale(this.places[i + 1], share))
  }

  /** How far it is from its spot, km. */
  away(t: number) {
    return length(this.beside(t))
  }

  /** Where it is, km from the Sun. */
  place(t: number): Vec3 {
    const [x, y, z] = this.beside(t)
    const axes = this.spot.axes(t)
    return add(this.system.position(this.id, t), add(scale(axes[0], x), add(scale(axes[1], y), scale(axes[2], z))))
  }

  /** The way it has come beside both bodies, as they stand now, three numbers per point, km from its spot, and how many days from now each was. Gives back how many points there are. */
  trail(t: number, out: Float64Array, days: Float64Array): number {
    const { i } = this.at(t)
    const [x, y, z] = this.spot.axes(t)
    const put = (n: number, [a, b, c]: Vec3) => { for (let k = 0; k < 3; k++) out[n * 3 + k] = a * x[k] + b * y[k] + c * z[k] }
    for (let n = 0; n <= i; n++) {
      put(n, this.places[n])
      days[n] = this.times[n] - t
    }
    put(i + 1, this.beside(t))
    days[i + 1] = 0
    return i + 2
  }
  /** The most points that its way can have. */
  get points() {
    return this.places.length + 1
  }
}

/** What both bodies of a pair pull with at a spot, and both together, as they stand at a moment, km/s^2. For the Sun, Earth and the Moon count as one. */
export function pullsAt(id: SpotId, t: number, system: SolarSystem) {
  const { of } = spotOf(id)!
  const spot = system.curve(id).position(t)
  const small = system.curve(of === 'moon' ? 'moon' : 'earth').position(t)
  const [large, little] = of === 'moon' ? [physical('earth')!.gm!, physical('moon')!.gm!] : [physical('sun')!.gm!, physical('earth')!.gm! + physical('moon')!.gm!]
  const toward = (way: Vec3, gm: number) => scale(way, gm / length(way) ** 3)
  const [a, b] = [toward(scale(spot, -1), large), toward(sub(small, spot), little)]
  return { large: a, small: b, both: add(a, b) }
}
