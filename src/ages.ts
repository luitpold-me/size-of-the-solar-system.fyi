/**
 * Where the stars were and will be, millions of years away from today. Over that time the Milky Way bends their ways, and that of the Sun
 * with them. What counts here is only how a star moves relative to the Sun, and that depends on how differently both are pulled. Within a
 * few thousand light-years, this difference grows evenly with the distance. Then the place after some time is one matrix times today's place
 * plus another one times today's speed, the same two for all stars.
 */
import type { Vec3 } from './ephemeris.ts'
import { GALACTIC } from './galactic.ts'
import type { Axes } from './rotation.ts'
import { RANGE } from './time.ts'

/** So many years into the past and into the future. */
export const MOST_YEARS = 5e6
export const AGES = { start: -MOST_YEARS * 365.25, end: MOST_YEARS * 365.25 }
/** Whether a moment is so far away that only the Sun and the stars can be shown. */
export const isAges = (t: number) => t < RANGE.start || t > RANGE.end

/** Per year, for 1 km/s in a distance of a thousand parsecs. */
const PER_YEAR = (365.25 * 86400) / (149597870.7 * (648000 / Math.PI) * 1000)
/** How the Milky Way turns around us, Bovy 2017: Oort's constants, km/s per thousand parsecs. */
const [OORT_A, OORT_B] = [15.3, -11.9]
/** All matter around us, McKee 2015, in masses of the Sun per cubic parsec, and the pull of one on that scale. */
const [DENSITY, PULL] = [0.097, 4.30091e-3]
/** The Sun's way around the center, in radians per year. Stars swing around their mean way that often toward the center and back, and up and down through the disk. */
const TURN = (OORT_A - OORT_B) * PER_YEAR
const SWING = Math.sqrt(-4 * OORT_B * (OORT_A - OORT_B)) * PER_YEAR
const BOB = Math.sqrt(4 * Math.PI * PULL * DENSITY * 1e6 + 2 * (OORT_A ** 2 - OORT_B ** 2)) * PER_YEAR

/** Away from the center, to where the Sun is heading, and south: in this order they are right-handed, and the Milky Way turns from the first to the second. */
const AXES: Vec3[] = [GALACTIC[0].map((x) => -x) as Vec3, GALACTIC[1] as Vec3, GALACTIC[2].map((x) => -x) as Vec3]

/** On these axes, where something is after `years`: from its place, or from its speed in the same length per year. */
function drift([x, y, z]: number[], [u, v, w]: number[], years: number): Vec3 {
  // Seen by somebody who turns along with the Milky Way (Hill's equations). Relative to the mean way of the star, it goes around an ellipse.
  const [toward, along] = [u + TURN * y, v - TURN * x]
  const kept = along + 2 * TURN * x
  const middle = (2 * TURN * kept) / SWING ** 2
  const [c, s] = [Math.cos(SWING * years), Math.sin(SWING * years) / SWING]
  const out = middle + (x - middle) * c + toward * s
  const ahead = y + kept * years - 2 * TURN * (middle * years + (x - middle) * s + (toward * (1 - c)) / SWING ** 2)
  // And back to axes that stand still.
  const [cos, sin] = [Math.cos(TURN * years), Math.sin(TURN * years)]
  return [out * cos - ahead * sin, out * sin + ahead * cos, z * Math.cos(BOB * years) + (w * Math.sin(BOB * years)) / BOB]
}

/** Row by row, on ecliptic axes: what to multiply today's place with, and today's speed. That gives years. */
export interface Flow { years: number; place: number[]; pace: number[] }
/** Within the dates of the planets, stars go straight ahead. The difference would be less than a millionth. */
const straight = (years: number): Flow => ({ years, place: [1, 0, 0, 0, 1, 0, 0, 0, 1], pace: [years, 0, 0, 0, years, 0, 0, 0, years] })
let last = straight(0)
/** At a moment, in days since 2000. */
export function flowAt(t: number): Flow {
  const years = t / 365.25
  if (last.years === years) return last
  if (!isAges(t)) return last = straight(years)
  const none = [0, 0, 0]
  const on = (moves: (axis: number[]) => Vec3) => {
    const parts = AXES.map((_, i) => moves([0, 1, 2].map((k) => Number(k === i))))
    // From ecliptic axes to these, along with the motion, and back.
    return [0, 1, 2].flatMap((row) => [0, 1, 2].map((column) => {
      let sum = 0
      for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) sum += AXES[k][row] * parts[i][k] * AXES[i][column]
      return sum
    }))
  }
  return last = { years, place: on((axis) => drift(axis, none, years)), pace: on((axis) => drift(none, axis, years)) }
}
/** Where something is by then, from its place and its speed in the same length per year. */
export const flown = ({ place: a, pace: b }: Flow, [x, y, z]: ArrayLike<number> & Iterable<number>, [u, v, w]: ArrayLike<number> & Iterable<number>): Vec3 => [
  a[0] * x + a[1] * y + a[2] * z + b[0] * u + b[1] * v + b[2] * w,
  a[3] * x + a[4] * y + a[5] * z + b[3] * u + b[4] * v + b[5] * w,
  a[6] * x + a[7] * y + a[8] * z + b[6] * u + b[7] * v + b[8] * w,
]

/**
 * How far off the place of a star may be before it goes, as a share of its distance from the Sun: the same as for the stars of today.
 * `off` is by how much its speed may be off, in the same length per year as the distance.
 */
export const LOST = 0.3
/** From 1 to 0, how much of a star is left. */
export function trust(off: number, years: number, away: number) {
  const x = Math.max(0, Math.min(1, ((off * Math.abs(years)) / away / LOST - 0.8) / 0.4))
  return 1 - x * x * (3 - 2 * x)
}

/** Directions that galactic longitude and latitude are counted from, as the Sun sees them so many years from now. */
export function sunward(years: number): Axes {
  const [cos, sin] = [Math.cos(TURN * years), Math.sin(TURN * years)]
  const [center, ahead, north] = GALACTIC
  return [center.map((x, i) => x * cos - ahead[i] * sin), ahead.map((x, i) => x * cos + center[i] * sin), north] as Axes
}
