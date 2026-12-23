import { MARKED, type BodyId } from './bodies.ts'
import type { Vec3 } from './ephemeris.ts'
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
