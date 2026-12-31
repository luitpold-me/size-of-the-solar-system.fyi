/** The stars: where they are, how they move, and which of them have a name here. Made by scripts/build-stars.ts. */

import { AGES, flowAt, flown, isAges } from './ages.ts'
import { STARS } from './bodies.ts'
import { CLOSE_STARS, HOLE } from './center.ts'
import { OBLIQUITY, cross } from './elements.ts'
import { Curve, type Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import { apart, pairOf, partOf, type Ellipse } from './pairs.ts'
import { AWAY_BYTES, PARSEC_LY, SKY_BYTES, SOURCES, STEP_ERROR, STEP_MOTION, UNMEASURED } from './star-files.ts'
import { C_KM_S, LY_KM, length, scale, unit } from './system.ts'
import { RANGE } from './time.ts'

/** A file did not arrive, or not whole. Everything else that stops the start is a matter of the browser. */
export class LoadError extends Error {}

export interface StarTable {
  count: number
  /** Light-years from the Sun on ecliptic J2000 axes. For both stars of a pair, this and `way` are those of their center of mass. */
  place: Float32Array
  /** Speed in fiftieths of a km/s. */
  way: Int16Array
  /** Brightness from 10 parsecs away and color index B-V, both in thousandths of a magnitude. */
  look: Int16Array
  /** How far off the distance may be, as a share of it. */
  error: Float32Array
  /** Who measured the distance: a place in SOURCES. */
  source: Uint8Array
  /** 1 where the speed toward us or away is the older one from HYG, 2 where nobody has measured it. */
  older: Uint8Array
  /** Brightness from Earth, in thousandths of a magnitude. */
  magnitude: Int16Array
  /** For the travel through time: like `way`, but finer, and rough where nothing better is known. */
  pace?: Float32Array
  /** How far off that may be, as a step of doubtOf. */
  doubt?: Uint8Array
}

/** For one whole number in `way`: light-years per year, which is the share of the speed of light. */
export const PACE = 0.02 / C_KM_S
/** Stars whose distance nobody knows well enough stand this many light-years away: a direction and no place. */
export const NOWHERE = 1e6

/** The direction to the pole of the sky, on ecliptic J2000 axes. */
export const POLE: Vec3 = [0, Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)]

/** One file says where in the sky each star is and how it looks, the other how far away it is and how it moves. */
export function readStars(sky: ArrayBuffer, away: ArrayBuffer): StarTable {
  const n = sky.byteLength / SKY_BYTES
  if (!Number.isInteger(n) || away.byteLength !== n * AWAY_BYTES || STARS.some(({ at }) => at >= n)) throw new LoadError('The files of the stars are damaged.')
  const toward = new Float32Array(sky, 0, n * 3)
  const [known, magnitude, color] = [12, 14, 16].map((at) => new Int16Array(sky, n * at, n))
  const [far, off] = [new Float32Array(away, 0, n), new Uint16Array(away, n * 10, n)]
  const [east, north, speed] = [4, 6, 8].map((at) => new Int16Array(away, n * at, n))
  const [place, way, look, error, older] = [new Float32Array(n * 3), new Int16Array(n * 3), new Int16Array(n * 2), new Float32Array(n), new Uint8Array(n)]
  /** Fiftieths of a km/s for one step of motion at a distance of one light-year. */
  const across = ((STEP_MOTION / 1000 / 3600) * (Math.PI / 180)) / PACE
  for (let i = 0; i < n; i++) {
    const ly = far[i] || NOWHERE
    const there: Vec3 = [toward[i * 3], toward[i * 3 + 1], toward[i * 3 + 2]]
    const toEast = unit(cross(POLE, there))
    const toNorth = cross(there, toEast)
    older[i] = speed[i] !== UNMEASURED ? 0 : known[i] ? 1 : 2
    const receding = older[i] ? known[i] : speed[i]
    for (let k = 0; k < 3; k++) {
      place[i * 3 + k] = there[k] * ly
      if (far[i]) way[i * 3 + k] = Math.round((toEast[k] * east[i] + toNorth[k] * north[i]) * across * ly + there[k] * receding)
    }
    look[i * 2] = Math.round(magnitude[i] - 5000 * Math.log10(ly / PARSEC_LY / 10))
    look[i * 2 + 1] = color[i]
    error[i] = off[i] * STEP_ERROR
  }
  for (const { id, at } of STARS) {
    const pair = pairOf(id)
    if (!pair) continue
    place.set(pair.place, at * 3)
    way.set(pair.pace.map((x) => Math.round(x / 0.02)), at * 3)
  }
  return { count: n, place, way, look, error, source: new Uint8Array(away, n * 12, n), older, magnitude }
}

/** Distances of all stars that have one, light-years, nearest first. */
export const distances = ({ count, place }: StarTable) =>
  Array.from({ length: count }, (_, i) => Math.hypot(place[i * 3], place[i * 3 + 1], place[i * 3 + 2])).filter((ly) => ly < NOWHERE / 2).sort((a, b) => a - b)

/** The same for those that the eye sees from Earth. The others are only here because they are close. */
export const distancesSeen = ({ count, place, look }: StarTable) =>
  Array.from({ length: count }, (_, i) => [look[i * 2] / 1000, Math.hypot(place[i * 3], place[i * 3 + 1], place[i * 3 + 2])])
    .filter(([absolute, ly]) => ly < NOWHERE / 2 && absolute + 5 * Math.log10(ly / PARSEC_LY / 10) <= 6.501).map(([, ly]) => ly).sort((a, b) => a - b)

/** Where something is at J2000, light-years from the Sun, and how fast it moves, km/s. */
interface Way {
  place: ArrayLike<number>
  pace: ArrayLike<number>
  error: number
  measured: SourceId
  older?: boolean
}

/** Over 150 years, the way of a star around the center of the Milky Way is a straight line. After that, `flown` knows where it goes. */
export class Straight extends Curve {
  private readonly from: Vec3
  /** km per day. */
  private readonly pace: Vec3
  /** The same for the travel through time. A rough speed is better than none there, but it stays off the card. */
  private far: Vec3 | null = null
  /** Relative to the Sun. */
  readonly kmPerSecond: number
  /** How far off its distance may be, as a share of it. */
  readonly error: number
  /** Who measured the distance and the motion. */
  readonly measured: SourceId
  /** Whether the speed toward us or away is from HYG instead. */
  readonly older: boolean

  constructor(id: string, { place, pace, error, measured, older = false }: Way, { start, end } = AGES) {
    super({ id, target: id, center: '500@10', start, end, kind: 'straight' })
    this.from = scale([place[0], place[1], place[2]], LY_KM)
    this.pace = scale([pace[0], pace[1], pace[2]], 86400)
    this.kmPerSecond = Math.hypot(pace[0], pace[1], pace[2])
    this.error = error
    this.measured = measured
    this.older = older
  }

  /** For millions of years. From 1950 to 2100, it goes on as its card says. */
  goes(kmPerSecond: Vec3) {
    this.far = scale(kmPerSecond, 86400)
  }

  protected read(t: number): Vec3 {
    if (isAges(t)) return flown(flowAt(t), this.from, scale(this.far ?? this.pace, 365.25))
    return [this.from[0] + this.pace[0] * t, this.from[1] + this.pace[1] * t, this.from[2] + this.pace[2] * t]
  }
}

/** A star on its way around something that moves straight ahead. That repeats, so it is known for more than the years between 1950 and 2100. */
class Swing extends Curve {
  private readonly orbit: Ellipse
  private readonly part: number

  /** `part` of the orbit is its own: for a star of a pair, the way around the center of mass. */
  constructor(id: string, orbit: Ellipse, base: Straight, part = 1) {
    const half = orbit.days / 2
    super({ id, target: id, center: base.meta.id, start: base.meta.start - half, end: base.meta.end + half, kind: 'swing', base, e: orbit.e, reachKm: Math.abs(part) * length(orbit.close as Vec3) })
    this.orbit = orbit
    this.part = part
  }

  protected read(t: number): Vec3 {
    // How often it has gone around after a million years, nobody can say.
    return isAges(t) ? [0, 0, 0] : this.drawn(t)
  }

  override drawn(t: number): Vec3 {
    return scale(apart(this.orbit, t), this.part)
  }
}

/** The way of the star at a place in the table. */
export function wayOf(id: string, at: number, { place, way, pace, error, source, older }: StarTable) {
  const three = [at * 3, at * 3 + 1, at * 3 + 2]
  const straight = new Straight(id, { place: three.map((i) => place[i]), pace: three.map((i) => way[i] * 0.02), error: error[at], measured: SOURCES[source[at]], older: older[at] > 0 })
  if (pace) straight.goes(three.map((i) => pace[i] * 0.02) as Vec3)
  return straight
}

export function starCurves(table: StarTable) {
  const curves = new Map<string, Curve>()
  for (const { id, at } of STARS) {
    const straight = wayOf(id, at, table)
    const pair = pairOf(id)
    curves.set(id, pair ? new Swing(id, pair, straight, partOf(id, pair)) : straight)
  }
  const hole = new Straight('sgra', { ...HOLE, measured: 'centerOrbits' }, RANGE)
  curves.set('sgra', hole)
  for (const star of CLOSE_STARS) curves.set(star.id, new Swing(star.id, star, hole))
  return curves
}
