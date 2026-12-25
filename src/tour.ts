import { info, type BodyId } from './bodies.ts'
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import { bodyAxes } from './rotation.ts'
import { add, dot, length, radiusOf, scale, sub, unit, type SolarSystem } from './system.ts'

/**
 * The first flight: from the Sun to Earth, Jupiter, Saturn, and Pluto. At a steady speed a planet would come and go
 * within a hundredth of a second. So the distance to each of them grows and shrinks by a power of e: by this one in a
 * second close to it, and by more the longer it takes, because out there is nothing to see. In between, the flight
 * swings around the planet as if in slow motion. It never stands still.
 */
const [NEAR, FAR] = [2.3, 2.6]
const powerAt = (s: number) => NEAR * s + (s > 0 ? FAR * s * s : 0)
/** After how many seconds the distance is so many times larger. */
const secondsTo = (times: number) => (Math.sqrt(NEAR * NEAR + 4 * FAR * Math.log(times)) - NEAR) / (2 * FAR)

const DEG = Math.PI / 180
/**
 * How close it comes and how far away the slowing down begins, in radii. How many seconds it stays, and how far around it
 * swings in the meantime. `narrow` is how much farther away it stays on a narrow screen: 1 to fit all of it, 0 for none.
 */
const WAY = [
  { id: 'sun', off: 4.4, start: 0.3, wait: 2.6, swing: 16 * DEG, narrow: 1 },
  { id: 'earth', off: 3.1, start: 0.7, wait: 3.6, swing: 95 * DEG, narrow: 1 },
  { id: 'jupiter', off: 2.7, start: 0.7, wait: 3.3, swing: 95 * DEG, narrow: 0.5 },
  // Outside of its rings.
  { id: 'saturn', off: 4, start: 0.8, wait: 3.6, swing: 95 * DEG, narrow: 0.5 },
  { id: 'pluto', off: 3.2, start: 1, wait: 4.6, swing: 80 * DEG, narrow: 1 },
] as const satisfies { id: BodyId; off: number; start: number; wait: number; swing: number; narrow: number }[]
type Stop = (typeof WAY)[number]['id']
/** The swing begins before the flight has arrived, and ends after it has left, or it would nearly stop in between. The first one has begun already, and the last one goes on. */
const [OVERLAP, ONGOING] = [1.2, 2.5]
/** Seconds before it leaves that the view begins to turn to what comes next, and how many the turn takes. */
const [EARLY, TURN] = [0.9, 1.7]
/** The way on lies this far from where it leaves a planet, seen from there. So it passes the edge of the planet once more. */
const PASS = 110 * DEG
const ASIDE = 70 * DEG
/** How far above the plane of Earth's orbit it is, at the beginning and at the end of a swing. */
const RISE = [0.12, 0.42] as const
/** At high speed the view is so much wider. */
const WIDER = 0.5

const NORTH: Vec3 = [0, 0, 1]
const smooth = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c) }
const level = ([x, y]: Vec3): Vec3 => unit([x, y, 0])
const turnTo = ([x, y, z]: Vec3) => ({ yaw: Math.atan2(-y, -x), pitch: Math.asin(-z) })

export interface Moment {
  eye: Vec3
  yaw: number
  pitch: number
  /** How much wider than usual the view is, as a factor. */
  wide: number
  /** km/s. */
  speed: number
}

/** `aspect` is the width of the screen divided by its height. */
export function firstFlight(system: SolarSystem, t: number, aspect: number) {
  const bodies = WAY.map(({ id }) => system.position(id, t))
  /** Direction from each to the next. */
  const ways = bodies.slice(1).map((p, i) => unit(sub(p, bodies[i])))

  const stops = WAY.map(({ id, off, start, wait, swing, narrow }, i) => {
    const radius = radiusOf(id)
    const [from, to] = [ways[i - 1], ways[i]] as (Vec3 | undefined)[]
    // Angles count from where it comes from, which is roughly where the Sun is, toward the side on which the way goes on.
    const back = level(scale(from ?? to!, -1))
    const across = cross(NORTH, back)
    // At the Sun, the way on lies exactly opposite of there. Rounding would then pick a side anew in every frame.
    const side = from && to && dot(to, across) < 0 ? scale(across, -1) : across
    const last = to ? Math.acos(Math.max(-1, Math.min(1, dot(level(to), back)))) - PASS : swing / 3
    // From the side that keeps it closer to the day. Farther around than this, it would have to look aside too fast on arrival.
    const first = Math.max(-ASIDE, Math.min(ASIDE, last - (last < 0 ? -swing : swing)))
    const [begins, ends] = [from ? -OVERLAP : -ONGOING, wait + (to ? OVERLAP : ONGOING)]
    const far = radius * off * Math.min(1, aspect) ** -narrow
    // Rings are bright only on the side that the Sun shines on.
    const above = info(id).rings && dot(bodyAxes(id, t)[2], bodies[i]) > 0 ? -1 : 1
    /** Where it is beside the body, `s` seconds after it arrived. */
    const beside = (s: number) => {
      const share = smooth((s - begins) / (ends - begins))
      const angle = first + (last - first) * share
      const flat = add(scale(back, Math.cos(angle)), scale(side, Math.sin(angle)))
      return scale(unit(add(flat, scale(NORTH, above * (RISE[0] + (RISE[1] - RISE[0]) * share)))), far)
    }
    return { id, body: bodies[i], beside, start: radius * start, wait, at: 0, until: Infinity }
  })
  const legs = stops.slice(1).map((next, i) => {
    const here = stops[i]
    const whole = sub(add(next.body, next.beside(-Infinity)), add(here.body, here.beside(Infinity)))
    const half = length(whole) / 2
    here.until = here.at + here.wait + secondsTo(half / here.start)
    next.at = here.until + secondsTo(half / next.start)
    return unit(whole)
  })
  const at = (i: number, s: number) => {
    const { body, beside, start, wait } = stops[i]
    // The way in shrinks as the way out grows. Together they are the path of something that falls past a planet.
    const [before, after] = [i ? start * Math.exp(powerAt(-s)) : 0, legs[i] ? start * Math.exp(powerAt(s - wait)) : 0]
    const off = add(beside(s), add(scale(legs[i - 1] ?? NORTH, -before), scale(legs[i] ?? NORTH, after)))
    return { eye: add(body, off), off, gone: Math.max(before, after) / start }
  }
  const [{ id: end }] = stops.slice(-1)
  const times = (of: (stop: (typeof stops)[number]) => number) => Object.fromEntries(stops.map((stop) => [stop.id, of(stop)])) as Record<Stop, number>
  const [arrives, leaves] = [times((stop) => stop.at), times((stop) => stop.at + stop.wait)]

  return {
    /** When it arrives at each of them and leaves again, in seconds since it began. */
    arrives, leaves,
    seconds: leaves[end],
    at(seconds: number): Moment {
      const i = stops.findIndex(({ until }) => seconds < until)
      const { at: arrived, wait } = stops[i]
      const s = seconds - arrived
      const { eye, off, gone } = at(i, s)
      const here = turnTo(unit(scale(off, -1)))
      const speed = length(sub(at(i, s + 5e-4).off, at(i, s - 5e-4).off)) / 1e-3
      const wide = 1 + WIDER * smooth(Math.log(Math.max(1, gone)) / 6)
      const share = legs[i] ? smooth((s - wait + EARLY) / TURN) : 0
      if (!share) return { eye, ...here, wide, speed }
      const next = turnTo(unit(sub(stops[i + 1].body, eye)))
      const angle = Math.atan2(Math.sin(next.yaw - here.yaw), Math.cos(next.yaw - here.yaw))
      return { eye, yaw: here.yaw + angle * share, pitch: here.pitch + (next.pitch - here.pitch) * share, wide, speed }
    },
  }
}
