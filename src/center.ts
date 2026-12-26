/** The center of the Milky Way. Made by scripts/build-center.ts. */
import data from './data/center.json' with { type: 'json' }
import type { Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import type { Ellipse } from './pairs.ts'

/**
 * Pictures of the light around the black hole, made by scripts/build-hole.ts: `size` pixels wide and high, and reaching so
 * many radii of the horizon to each side. The first is seen along the axis of the gas, the last from its edge.
 */
export const GLOW = { size: 120, tilts: 10, reach: 9 }

/** The black hole. Its place at J2000 and its pace are counted from the Sun, in light-years and km/s. */
export const HOLE = {
  place: data.place, pace: data.pace,
  /** How far off its distance may be, as a share of it. */
  error: data.error,
  /** Its mass in Suns, and times the gravitational constant, km^3/s^2. */
  suns: data.suns, gm: data.gm,
  /** Radius that nothing comes back from, if it does not spin. */
  horizonKm: data.horizonKm,
  /** Radius of the dark spot that it leaves in whatever is behind it. Light that would pass closer than this falls in. */
  shadowKm: (Math.sqrt(27) / 2) * data.horizonKm,
  /** Radius of the ring of light that telescopes see around it. */
  ringKm: data.ringKm,
  /** What the gas around it turns around: whoever looks from there sees it turn to the left. */
  axis: data.axis as Vec3,
}

/** A star that circles it. */
export interface CloseStar extends Ellipse {
  id: string
  name: string
  /** Its name at the Keck telescope. */
  also?: string
  /** The farthest that both studies put it apart between 1950 and 2100, km. */
  off: number
  /** Who measured the orbit that is shown, and who the one that it was compared with. */
  from: SourceId[]
}
const LIST = data.stars as CloseStar[]
export const CLOSE_STARS = LIST.map((s) => ({ ...s, id: `sgra-${s.id}` as const }))
const BY_ID = new Map<string, CloseStar>(CLOSE_STARS.map((s) => [s.id, s]))
export const closeStarOf = (id: string) => BY_ID.get(id)
