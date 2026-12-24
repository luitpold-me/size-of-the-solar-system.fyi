/** Pairs of stars on their measured way around each other. Made by scripts/build-stars.ts, see scripts/pairs.ts. */
import data from './data/pairs.json' with { type: 'json' } // also read by the build scripts
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'

/** An orbit. Distances are in km on ecliptic J2000 axes, times in days since J2000. */
export interface Ellipse {
  /** Half axes toward the closest point and a right angle ahead. */
  close: number[]
  ahead: number[]
  e: number
  days: number
  /** A moment when they are closest. */
  start: number
  /** The ellipse itself turns by so much each day, radians, and `close` holds at `since`. */
  turn?: number
  since?: number
}
/** The way of the fainter star around the brighter one. */
export interface Pair extends Ellipse {
  /** The brighter star and the fainter one, as they are called in bodies.ts. */
  ids: string[]
  /** Center of mass: light-years from the Sun at J2000, and km/s. */
  place: number[]
  pace: number[]
  /** Mass of the fainter star, as a share of both. */
  share: number
  /** Which of them is nearer to us is not known, so the orbit could also be the mirror image. */
  either?: boolean
  /** Who measured the speed toward us or away, and who the orbit. */
  speed: SourceId
  from: SourceId[]
}

export const PAIRS = data as Pair[]
const BY_ID = new Map(PAIRS.flatMap((pair) => pair.ids.map((id) => [id, pair] as const)))
export const pairOf = (id: string) => BY_ID.get(id)
/** The other star of a pair. */
export const partnerOf = (id: string) => pairOf(id)?.ids.find((other) => other !== id)

/** How much of the way from one star to the other this one covers, seen from the center of mass. */
export const partOf = (id: string, { ids, share }: Pair) => (id === ids[0] ? -share : 1 - share)

/** Way from what is circled to what circles it: for a pair, from the brighter star to the fainter one. */
export function apart({ close, ahead, e, days, start, turn, since }: Ellipse, t: number): Vec3 {
  const mean = 2 * Math.PI * (((t - start) / days) % 1)
  // From here, the steps never run away, however long the ellipse is.
  let E = mean + e * Math.sin(mean)
  for (let i = 0; i < 30; i++) {
    const step = (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E))
    E -= step
    if (Math.abs(step) < 1e-13) break
  }
  const [x, y] = [Math.cos(E) - e, Math.sin(E)]
  const p: Vec3 = [close[0] * x + ahead[0] * y, close[1] * x + ahead[1] * y, close[2] * x + ahead[2] * y]
  if (!turn) return p
  const angle = turn * (t - since!)
  const pole = cross(close as Vec3, ahead as Vec3)
  const aside = cross(pole, p)
  const [c, s] = [Math.cos(angle), Math.sin(angle) / Math.hypot(...pole)]
  return [p[0] * c + aside[0] * s, p[1] * c + aside[1] * s, p[2] * c + aside[2] * s]
}
