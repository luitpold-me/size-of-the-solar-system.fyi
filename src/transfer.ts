/**
 * Flights as a probe would make them: one push at Earth, then around the Sun without engines, and the target is there
 * when the probe arrives. Both ends are JPL's positions, the orbit in between is calculated. The dates come from
 * scripts/build-flights.ts.
 */
import { info, isProbe, isStar, type BodyId } from './bodies.ts'
import flights from './data/flights.json' with { type: 'json' }
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import { Line, type Path } from './paths.ts'
import { dot, length, physical, scale, sub, type SolarSystem } from './system.ts'

const DAY = 86400
const HOUR = 1 / 24
const SUN = physical('sun')!.gm!

export interface Transfer {
  to: BodyId
  /** Whole days since J2000. */
  leave: number
  arrive: number
  /** Around the Sun at the start, km and km/s. */
  from: Vec3
  velocity: Vec3
  /** Speed relative to Earth once out of its pull, km/s. */
  away: number
}

/** Stumpff's functions, for which ellipses and hyperbolas are the same. */
function stumpff(z: number): [number, number] {
  if (Math.abs(z) < 1e-4) return [1 / 2 - z / 24, 1 / 6 - z / 120]
  const root = Math.sqrt(Math.abs(z))
  return z > 0 ? [(1 - Math.cos(root)) / z, (root - Math.sin(root)) / (root * z)] : [(1 - Math.cosh(root)) / z, (Math.sinh(root) - root) / (root * -z)]
}

/**
 * Lambert's problem: the velocities at both ends of the orbit around the Sun that leads from one place to another in a
 * given time, the way the planets go and in less than one turn. After Bate, Mueller and White 1971, chapter 5.
 */
export function lambert(from: Vec3, to: Vec3, seconds: number): [Vec3, Vec3] {
  const [r1, r2] = [length(from), length(to)]
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(from, to) / (r1 * r2))))
  const turn = cross(from, to)[2] >= 0 ? angle : 2 * Math.PI - angle
  const a = Math.sin(turn) * Math.sqrt((r1 * r2) / (1 - Math.cos(turn)))
  const reach = (z: number, [c, s]: [number, number]) => r1 + r2 + (a * (z * s - 1)) / Math.sqrt(c)
  const time = (z: number) => {
    const parts = stumpff(z)
    const y = reach(z, parts)
    return y < 0 ? 0 : ((y / parts[0]) ** 1.5 * parts[1] + a * Math.sqrt(y)) / Math.sqrt(SUN)
  }
  // The time grows with z, up to forever at one full turn, so halving always finds it.
  let [low, high] = [-4 * Math.PI ** 2, 4 * Math.PI ** 2]
  for (let i = 0; i < 45; i++) {
    const middle = (low + high) / 2
    if (time(middle) < seconds) low = middle
    else high = middle
  }
  const y = reach(low, stumpff(low))
  const g = a * Math.sqrt(y / SUN)
  return [scale(sub(to, scale(from, 1 - y / r1)), 1 / g), scale(sub(scale(to, 1 - y / r2), from), 1 / g)]
}

/** Where a probe is some seconds after its launch. The same formulas, solved for the place. */
export function along({ from, velocity }: Pick<Transfer, 'from' | 'velocity'>, seconds: number): Vec3 {
  const r = length(from)
  const inverse = 2 / r - dot(velocity, velocity) / SUN
  const [root, tilt] = [Math.sqrt(SUN), dot(from, velocity) / Math.sqrt(SUN)]
  const time = (x: number) => {
    const [c, s] = stumpff(inverse * x * x)
    return (tilt * x * x * c + (1 - inverse * r) * x ** 3 * s + r * x) / root
  }
  let [low, high] = [0, Math.sqrt(r)]
  while (time(high) < seconds) high *= 2
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2
    if (time(middle) < seconds) low = middle
    else high = middle
  }
  const [c, s] = stumpff(inverse * low * low)
  const [f, g] = [1 - (low * low * c) / r, seconds - (low ** 3 * s) / root]
  return [f * from[0] + g * velocity[0], f * from[1] + g * velocity[1], f * from[2] + g * velocity[2]]
}

/** Whether something goes around the Sun like a planet. */
export const isGoal = (id: BodyId) => id !== 'sun' && id !== 'earth' && !info(id).parent && !isProbe(id) && !isStar(id)

/** km/s around the Sun. */
export function velocityOf(id: BodyId, t: number, system: SolarSystem): Vec3 {
  return scale(sub(system.position(id, t + HOUR), system.position(id, t - HOUR)), 1 / (2 * HOUR * DAY))
}

export function flightBetween(to: BodyId, leave: number, arrive: number, system: SolarSystem): Transfer {
  const from = system.position('earth', leave)
  const [velocity] = lambert(from, system.position(to, arrive), (arrive - leave) * DAY)
  return { to, leave, arrive, from, velocity, away: length(sub(velocity, velocityOf('earth', leave, system))) }
}

/** The next launch to a goal on the best day of its launch window. Null if no such flight arrives before the data ends. */
export function nextFlight(to: BodyId, t: number, system: SolarSystem): Transfer | null {
  const next = (flights as Partial<Record<BodyId, number[][]>>)[to]?.find(([leave]) => leave >= t)
  return next ? flightBetween(to, next[0], next[0] + next[1], system) : null
}

/** The line of such a flight, from launch to arrival. */
export class Voyage extends Line {
  private static readonly STEPS = 60
  private readonly places = new Float64Array((Voyage.STEPS + 1) * 3)
  private readonly flight: Transfer

  constructor(flight: Transfer, system: SolarSystem) {
    super(flight.to, system)
    this.flight = flight
    for (let i = 0; i <= Voyage.STEPS; i++) this.places.set(this.place(this.time(i)), i * 3)
  }

  private time(i: number) {
    const { leave, arrive } = this.flight
    return leave + ((arrive - leave) * i) / Voyage.STEPS
  }

  override place(t: number) {
    return along(this.flight, (t - this.flight.leave) * DAY)
  }

  at(t: number, center: Vec3, focus: Vec3, height: number): Path {
    const { leave, arrive } = this.flight
    const now = Math.max(leave, Math.min(arrive, t))
    const fixed = { from: 0, to: Voyage.STEPS + 1, time: (i: number) => this.time(i), slot: (i: number) => i, places: this.places }
    return this.join(now, fixed, center, focus, height, now - leave, arrive - now)
  }
}
