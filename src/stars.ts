/** The stars: where they are, how they move, and which of them have a name here. Made by scripts/build-stars.ts. */

import { STARS } from './bodies.ts'
import { cross } from './elements.ts'
import { Curve, type Vec3 } from './ephemeris.ts'
import { apart, pairOf, partOf, type Pair } from './pairs.ts'
import { OBLIQUITY } from './rotation.ts'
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
  /** 1 where the speed toward us or away is the older one from HYG. */
  older: Uint8Array
}

/** For one whole number in `way`: light-years per year, which is the share of the speed of light. */
export const PACE = 0.02 / C_KM_S
/** Stars whose distance nobody knows well enough stand this many light-years away: a direction and no place. */
export const NOWHERE = 1e6

/** The direction to the pole of the sky, on ecliptic J2000 axes. */
const POLE: Vec3 = [0, Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)]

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
    older[i] = +(speed[i] === UNMEASURED)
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
  return { count: n, place, way, look, error, source: new Uint8Array(away, n * 12, n), older }
}

/** Distances of all stars that have one, light-years, nearest first. */
export const distances = ({ count, place }: StarTable) =>
  Array.from({ length: count }, (_, i) => Math.hypot(place[i * 3], place[i * 3 + 1], place[i * 3 + 2])).filter((ly) => ly < NOWHERE / 2).sort((a, b) => a - b)

/** How many are only here because they are close: their distance is known, but no eye sees them. */
export const faintOnes = ({ count, place, look }: StarTable) =>
  Array.from({ length: count }, (_, i) => [look[i * 2] / 1000, Math.hypot(place[i * 3], place[i * 3 + 1], place[i * 3 + 2])]).filter(([absolute, ly]) => ly < NOWHERE / 2 && absolute + 5 * Math.log10(ly / PARSEC_LY / 10) > 6.501).length

/** All of them together, for the search and for a card. */
export const STAR_MAP = { id: 'stars' as const, name: 'Stars we can see', kind: 'With the naked eye, from Earth', also: 'Stars', rank: 2.35, viewKm: 2500 * LY_KM }

/** Over 150 years, the way of a star around the center of the Milky Way is a straight line. */
export class Straight extends Curve {
  private readonly from: Vec3
  /** km per day. */
  private readonly pace: Vec3
  /** Relative to the Sun. */
  readonly kmPerSecond: number
  /** How far off its distance may be, as a share of it. */
  readonly error: number
  /** Who measured the distance and the motion. */
  readonly measured: (typeof SOURCES)[number]
  /** Whether the speed toward us or away is from HYG instead. */
  readonly older: boolean

  constructor(id: string, { place, way, error, source, older }: StarTable, at: number) {
    super({ id, target: id, center: '500@10', start: RANGE.start, end: RANGE.end, kind: 'straight' })
    const [i, j, k] = [at * 3, at * 3 + 1, at * 3 + 2]
    this.from = [place[i] * LY_KM, place[j] * LY_KM, place[k] * LY_KM]
    const step = 0.02 * 86400
    this.pace = [way[i] * step, way[j] * step, way[k] * step]
    this.kmPerSecond = Math.hypot(way[i], way[j], way[k]) * 0.02
    this.error = error[at]
    this.measured = SOURCES[source[at]]
    this.older = older[at] === 1
  }

  protected read(t: number): Vec3 {
    return [this.from[0] + this.pace[0] * t, this.from[1] + this.pace[1] * t, this.from[2] + this.pace[2] * t]
  }
}

/** A star of a pair, on its way around the center of mass. That repeats, so it is known for more than the years between 1950 and 2100. */
class Swing extends Curve {
  private readonly pair: Pair
  private readonly part: number

  constructor(id: string, pair: Pair, base: Straight) {
    const part = partOf(id, pair)
    const half = pair.days / 2
    super({ id, target: id, center: pair.ids.join(' and '), start: RANGE.start - half, end: RANGE.end + half, kind: 'swing', base, reachKm: Math.abs(part) * length(pair.close as Vec3) })
    this.pair = pair
    this.part = part
  }

  protected read(t: number): Vec3 {
    return scale(apart(this.pair, t), this.part)
  }
}

export const starCurves = (table: StarTable) => new Map(STARS.map(({ id, at }): [string, Curve] => {
  const straight = new Straight(id, table, at)
  const pair = pairOf(id)
  return [id, pair ? new Swing(id, pair, straight) : straight]
}))
