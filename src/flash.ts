import { MARKED, type BodyId } from './bodies.ts'
import type { Vec3 } from './ephemeris.ts'
import type { Path } from './paths.ts'
import { C_KM_S, radiusOf, type SolarSystem } from './system.ts'

const DAY = 86400

export interface Arrival {
  id: BodyId
  /** After the flash. */
  seconds: number
}

/** Light that left the surface of a body in all directions at one moment. */
export interface Flash {
  from: BodyId
  t0: number
  /** Where the body was at that moment. The light does not travel along with it. */
  center: Vec3
  /** Radius of the body, km: there the light starts. */
  startKm: number
  /** Everything with a marker that it will meet, in order. */
  arrivals: Arrival[]
  /** Whether it leaves out something that is there now, because the data ends before the light arrives. */
  partial: boolean
}

/** Null if the body has no place at that moment. */
export function flashFrom(from: BodyId, t0: number, system: SolarSystem): Flash | null {
  if (!system.exists(from, t0)) return null
  const center = system.position(from, t0)
  const startKm = radiusOf(from)
  const others = MARKED.filter(({ id }) => id !== from && system.exists(id, t0))
  const arrivals = others.flatMap(({ id }) => {
    const seconds = system.lightTo(id, t0, center, startKm + radiusOf(id))?.seconds
    return seconds === undefined ? [] : [{ id, seconds }]
  }).sort((a, b) => a.seconds - b.seconds)
  return { from, t0, center, startKm, arrivals, partial: arrivals.length < others.length }
}

export const radiusAt = (f: Flash, t: number) => f.startKm + (t - f.t0) * DAY * C_KM_S

const HALF = 420
const points = new Float64Array((2 * HALF + 1) * 3)
const days = new Float64Array(2 * HALF + 1)

/**
 * Where the light crosses the plane through its origin that is parallel to Earth's orbit.
 * The steps are shortest beside the focus and grow with the distance from it, so that the
 * circle stays round there, however large it is.
 */
export function circle(center: Vec3, radius: number, focus: Vec3, height: number): Path {
  const toward = Math.atan2(focus[1] - center[1], focus[0] - center[0])
  const stretch = Math.max(1, Math.asinh((Math.PI * radius) / height))
  for (let i = -HALF; i <= HALF; i++) {
    const angle = toward + (Math.PI * Math.sinh((stretch * i) / HALF)) / Math.sinh(stretch)
    const at = (i + HALF) * 3
    points[at] = radius * Math.cos(angle)
    points[at + 1] = radius * Math.sin(angle)
    points[at + 2] = 0
  }
  return { count: 2 * HALF + 1, points, days, center, back: 0, ahead: 0 }
}
