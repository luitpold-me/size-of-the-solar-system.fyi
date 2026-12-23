import type { Vec3 } from './ephemeris.ts'
import { AU_KM, add, length, radiusOf, scale, sub, unit, type SolarSystem } from './system.ts'

/** Seconds at the highest speed. */
const CRUISE = 8
/** Close to Earth and Pluto, the distance to them changes by this power of e each second. */
const GROWTH = 3
/** Where that begins and ends, km. */
const CLOSE = 400

export interface Leg {
  seconds: number
  /** How far it has come after that many seconds, km, and how fast it is there, km/s. */
  at(seconds: number): { gone: number; speed: number }
}

/**
 * A flight between two points, `km` apart. A steady speed would leave no time to see a planet disappear:
 * it would shrink to a point in about two hundredths of a second. So the speed grows with the distance,
 * stays the same for a while, and falls as it grew.
 */
export function legOf(km: number): Leg {
  const top = (km + 2 * CLOSE) / (2 / GROWTH + CRUISE)
  const ramp = Math.log(top / (GROWTH * CLOSE)) / GROWTH
  const seconds = 2 * ramp + CRUISE
  const near = (s: number) => ({ gone: CLOSE * (Math.exp(GROWTH * s) - 1), speed: GROWTH * CLOSE * Math.exp(GROWTH * s) })
  return {
    seconds,
    at(asked) {
      if (asked >= seconds) return { gone: km, speed: 0 }
      const s = Math.max(0, asked)
      if (s <= ramp) return near(s)
      if (s < seconds - ramp) return { gone: near(ramp).gone + top * (s - ramp), speed: top }
      const { gone, speed } = near(seconds - s)
      return { gone: km - gone, speed }
    },
  }
}

const smooth = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c) }
const mix = (a: Vec3, b: Vec3, share: number) => unit(add(scale(a, 1 - share), scale(b, share)))
/** Across a direction and level with Earth's orbit, and up from both. */
const across = ([x, y]: Vec3): Vec3 => unit([y, -x, 0])

/**
 * The first flight, straight from Earth to Pluto. The view goes back to the Sun, because that is where everything is:
 * ahead, there would be nothing to see until the last moment. `aspect` is the width of the screen divided by its height.
 */
export function firstFlight(system: SolarSystem, t: number, seconds: number, aspect: number) {
  const [earth, pluto] = [system.position('earth', t), system.position('pluto', t)]
  const narrow = Math.min(1, aspect)
  const way = unit(sub(pluto, earth))
  const start = add(earth, scale(unit(add(way, [0, 0, 0.35])), (radiusOf('earth') * 3.6) / narrow))
  // Behind Pluto, with the distant Sun beside it on a wide screen, and above it on a tall one.
  const outward = unit(pluto)
  const aside = aspect > 1 ? add(scale(across(outward), 0.55), [0, 0, 0.2]) : ([0, 0, 0.42] as Vec3)
  const end = add(pluto, scale(unit(add(outward, aside)), (radiusOf('pluto') * 6.5) / Math.sqrt(narrow)))

  const whole = sub(end, start)
  const km = length(whole)
  const leg = legOf(km)
  const { gone, speed } = leg.at(seconds)
  const eye = add(start, scale(whole, gone / km))
  const left = km - gone
  const to = (p: Vec3) => unit(sub(p, eye))
  const back = to(scale(earth, 1 - smooth(gone / (6 * AU_KM))))
  // Pluto comes from behind and moves into the view while the flight slows down.
  const arriving = smooth(1 - (Math.log(left + 1) - Math.log(3e3)) / Math.log(300))
  const ahead = mix(back, mix(to(pluto), to([0, 0, 0]), aspect > 1 ? 0.45 : 0.25), arriving)
  return { eye, ahead, speed, gone: length(sub(eye, earth)), seconds: leg.seconds }
}
