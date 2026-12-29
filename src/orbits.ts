/**
 * The orbits of what still circles Earth, for the time after the last measurement in which nobody can say where on them it is.
 * Thin air slows it down and engines push it up again, so within weeks its place gets lost. The orbit itself changes slowly.
 */
import type { BodyId } from './bodies.ts'
import type { Vec3 } from './ephemeris.ts'
import { equatorOf } from './rotation.ts'
import { RING, Sets, halfOf, toEcliptic, turnOf } from './sets.ts'
import { physical, type SolarSystem } from './system.ts'
import { tr } from './words.ts'

export interface Orbit {
  id: `${string}-orbit`
  /** Whose it is. */
  of: BodyId
  /** On the screen, where the name alone would claim to mark a place. */
  name: string
  rank: number
}
/** A satellite above one spot is left out: how that is kept there says nothing about when it is not. */
export const ORBITS: Orbit[] = [
  { id: 'iss-orbit', of: 'iss', name: tr('ISS orbit'), rank: 1.6 },
  { id: 'hubble-orbit', of: 'hubble', name: tr('Hubble orbit'), rank: 1.5 },
  { id: 'tiangong-orbit', of: 'tiangong', name: tr('Tiangong orbit'), rank: 1.4 },
]
const BY_ID = new Map(ORBITS.flatMap((o) => [[o.id as string, o], [o.of as string, o]]))
/** By its own name, or that of what flies on it. */
export const orbitOf = (id: string) => BY_ID.get(id)

const RAD = Math.PI / 180

/** The row of orbits that something around Earth is known by. Null while it has not arrived. */
export function setsOf(id: BodyId, system: SolarSystem) {
  const curve = id !== 'sun' && system.has(id) ? system.curve(id) : null
  return curve instanceof Sets ? curve : null
}

/** The orbit at a moment for which there is no place, or null if that is too long after the last measurement. */
export function ringOf({ of }: Orbit, t: number, system: SolarSystem) {
  const sets = setsOf(of, system)
  if (!sets || sets.covers(t) || t < sets.meta.start || t > sets.measured + RING) return null
  const set = sets.at(t)
  const turn = turnOf(set)
  const node = (set.node + turn * (t - set.epoch)) * RAD
  const [c, s] = [Math.cos(node), Math.sin(node)]
  const [ct, st] = [Math.cos(set.tilt * RAD), Math.sin(set.tilt * RAD)]
  return {
    /** Two directions that span its plane: to where it crosses the equator northward, and 90 degrees further. */
    axes: [toEcliptic([c, s, 0], t), toEcliptic([-s * ct, c * ct, st], t)] as [Vec3, Vec3],
    /** Distance from the center of Earth, average of an orbit. */
    km: halfOf(set.turns),
    tilt: set.tilt,
    /** How fast the plane turns, degrees per day. */
    turn,
  }
}
export type Ring = NonNullable<ReturnType<typeof ringOf>>

/** Height above the ground, average of an orbit. The ground is lower the further from the equator it is. */
export function heightOf({ km, tilt }: { km: number; tilt: number }) {
  const [wide, , flat] = physical('earth')!.radii!
  return km - wide + ((wide - flat) * Math.sin(tilt * RAD) ** 2) / 2
}

/** Height of something above the ground right below it, km. That is as wide as an ellipse, which is good to a few hundred meters. */
export function altitude(id: BodyId, t: number, system: SolarSystem) {
  const [wide, , flat] = physical('earth')!.radii!
  const p = system.curve(id).position(t)
  const north = equatorOf(t)[2]
  const up = p[0] * north[0] + p[1] * north[1] + p[2] * north[2]
  const far = Math.hypot(...p)
  const sin = up / far
  return far - wide / Math.sqrt(1 + ((wide / flat) ** 2 - 1) * sin * sin)
}
