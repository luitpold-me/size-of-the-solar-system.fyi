import type { BodyId } from './bodies.ts'
import type { Vec3 } from './ephemeris.ts'
import { add, dot, length, radiusOf, scale, sub, unit, type SolarSystem } from './system.ts'

/**
 * The first flight: from the Sun to Earth, past Jupiter and Saturn, to a stop at Pluto. At a steady speed a planet would
 * come and go within a hundredth of a second. So the distance to each of them grows and shrinks by a power of e: by this
 * one in a second close to it, and by more the longer it takes, because out there is nothing to see. A planet turns from
 * a dot into a globe within a second, and is gone as fast.
 */
const [NEAR, FAR] = [4, 2]
const powerAt = (s: number) => NEAR * s + (s > 0 ? FAR * s * s : 0)
const growthAt = (s: number) => NEAR + 2 * FAR * Math.max(0, s)
/** After how many seconds the distance is so many times larger. */
const secondsTo = (times: number) => (Math.sqrt(NEAR * NEAR + 4 * FAR * Math.log(times)) - NEAR) / (2 * FAR)

const WAY = [
  // The whole Sun, before the flight begins.
  { id: 'sun', off: 4.4, turn: 0.35, start: 0.3, wait: 0 },
  { id: 'earth', off: 3.3, turn: 0.7, start: 0.6, wait: 2 },
  { id: 'jupiter', off: 2.1, turn: 0, start: 0.55, wait: 0 },
  // Outside of its rings.
  { id: 'saturn', off: 3, turn: 0, start: 0.55, wait: 0 },
  { id: 'pluto', off: 3.2, turn: 0.6, start: 2, wait: 0 },
] as const satisfies { id: BodyId; off: number; turn: number; start: number; wait: number }[]
/** Seconds with the Sun before the flight begins, for its direction to be turned to what comes next, and at the end. */
const [FIRST, TURN, LAST] = [1.1, 0.85, 4]
/** How fast the view drifts around what it waits at, radians each second. */
const DRIFT = 0.05
/** At high speed the view is so much wider. */
const WIDER = 0.5

const NORTH: Vec3 = [0, 0, 1]
const smooth = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c) }
/** What of a direction is across another one. */
const across = (v: Vec3, way: Vec3) => sub(v, scale(way, dot(v, way)))
const level = ([x, y]: Vec3): Vec3 => [x, y, 0]
const drifted = ([x, y, z]: Vec3, angle: number): Vec3 => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z]
const turnTo = ([x, y, z]: Vec3) => ({ yaw: Math.atan2(-y, -x), pitch: Math.asin(-z) })

export interface Moment {
  eye: Vec3
  yaw: number
  pitch: number
  /** How much wider than usual the view is, as a factor. */
  wide: number
  /** km/s, and 0 while it waits. */
  speed: number
}

/** `aspect` is the width of the screen divided by its height. */
export function firstFlight(system: SolarSystem, t: number, aspect: number) {
  const narrow = Math.min(1, aspect)
  const bodies = WAY.map(({ id }) => system.position(id, t))
  /** Direction from each to the next. */
  const ways = bodies.slice(1).map((p, i) => unit(sub(p, bodies[i])))

  const stops = WAY.map(({ id, off, turn, start, wait }, i) => {
    const [from, to] = [ways[i - 1], ways[i]] as (Vec3 | undefined)[]
    let side: Vec3
    if (turn) {
      // It shows its day side, a little from the side, and lies beside the way on.
      const day = i ? scale(unit(bodies[i]), -1) : to!
      const aside = across(to && i ? to : [-day[1], day[0], 0], day)
      side = add(scale(day, Math.cos(turn)), scale(unit(add(unit(aside), scale(NORTH, 0.25))), Math.sin(turn)))
    } else {
      // The way bends around it on the outside, so it comes no closer than here.
      const bend = level(sub(to!, from!))
      const left: Vec3 = [-from![1], from![0], 0]
      side = add(unit(length(bend) > 0.15 ? bend : scale(left, dot(left, to!) < 0 ? -1 : 1)), scale(NORTH, 0.35))
    }
    const radius = radiusOf(id)
    return { id, body: bodies[i], side: scale(unit(side), (radius * off) / (turn ? narrow : 1)), start: radius * start, wait, at: FIRST, until: Infinity }
  })
  const legs = stops.slice(1).map((next, i) => {
    const here = stops[i]
    const whole = sub(add(next.body, next.side), add(here.body, here.side))
    const half = length(whole) / 2
    here.until = here.at + here.wait + secondsTo(half / here.start)
    next.at = here.until + secondsTo(half / next.start)
    return unit(whole)
  })
  const there = stops.at(-1)!.at

  return {
    /** When it is at each of them, in seconds since it began. */
    times: Object.fromEntries(stops.map(({ id, at }) => [id, at])) as Record<(typeof WAY)[number]['id'], number>,
    seconds: there + LAST,
    at(seconds: number): Moment {
      const i = stops.findIndex(({ until }) => seconds < until)
      const { body, side, start, wait, at } = stops[i]
      const [from, to] = [legs[i - 1], legs[i]] as (Vec3 | undefined)[]
      const s = seconds - at
      // The way in shrinks as the way out grows. Together they are the path of something that falls past a planet.
      const [before, after] = [from ? start * Math.exp(powerAt(-s)) : 0, to ? start * Math.exp(powerAt(s - wait)) : 0]
      const beside = wait || !to ? drifted(side, DRIFT * s) : side
      const off = add(beside, add(scale(from ?? NORTH, -before), scale(to ?? NORTH, after)))
      const eye = add(body, off)
      const here = turnTo(unit(scale(off, -1)))
      const speed = length(add(scale(from ?? NORTH, before * growthAt(-s)), scale(to ?? NORTH, after * growthAt(s - wait))))
      const wide = 1 + WIDER * smooth(Math.log(Math.max(1, Math.max(before, after) / start)) / 6)
      const share = to ? smooth((s - wait) / TURN) : 0
      const waits = speed < 0.02 * NEAR * start
      if (!share) return { eye, ...here, wide, speed: waits ? 0 : speed }
      const next = turnTo(unit(sub(stops[i + 1].body, eye)))
      // Behind and ahead are half a turn apart, so the side has to be told: the one on which the body went by.
      const left = side[1] * to![0] - side[0] * to![1] > 0
      const angle = (((next.yaw - here.yaw) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      return { eye, yaw: here.yaw + (left ? angle : angle - 2 * Math.PI) * share, pitch: here.pitch + (next.pitch - here.pitch) * share, wide, speed: waits ? 0 : speed }
    },
  }
}
