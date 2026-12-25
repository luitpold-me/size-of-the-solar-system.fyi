/**
 * What circles Earth in an hour and a half. Nobody can say for long where it will be on its orbit: thin air slows it down
 * and engines push it up again. The orbit itself changes slowly, so that is what is shown, without a place on it.
 */
import data from './data/orbits.json' with { type: 'json' } // also read by the build scripts
import type { Vec3 } from './ephemeris.ts'
import { equatorOf } from './rotation.ts'
import { add, physical, scale } from './system.ts'
import { tr } from './words.ts'

const TABLE = {
  iss: { name: 'ISS', label: 'ISS orbit', called: 'the ISS', kind: 'International Space Station', rank: 1.6, launched: 'November 20, 1998', article: 'International_Space_Station' },
  hubble: { name: 'Hubble', label: 'Hubble orbit', called: 'Hubble', kind: 'Space telescope', rank: 1.5, launched: 'April 24, 1990', article: 'Hubble_Space_Telescope' },
}
export type OrbitId = keyof typeof TABLE

export interface Orbit {
  id: OrbitId
  name: string
  /** The name in English. */
  key: string
  /** On the screen, where the name alone would claim to mark a place. */
  label: string
  /** The name inside a sentence. */
  called: string
  kind: string
  /** Another word for this kind, for the search. */
  also: string
  rank: number
  /** In UTC. */
  launched: string
  wikipedia: string
  /** Until when it follows JPL's data. After that it goes on turning as before, until the last of `knots`. */
  last: number
  /** How far that would have been off at the end in the past, in degrees: in half of all cases, and at most. */
  usualMiss: number
  mostMiss: number
  /** Moment, place of the node in degrees along the equator, tilt in degrees, distance from the center of Earth in km. */
  knots: number[][]
}

export const ORBITS: Orbit[] = data.map((d) => {
  const { article, ...more } = TABLE[d.id as OrbitId]
  return { ...d, ...more, key: more.name, label: tr(more.label), called: tr(more.called), also: 'Spacecraft', id: d.id as OrbitId, wikipedia: `https://en.wikipedia.org/wiki/${article}` }
})
const BY_ID = new Map(ORBITS.map((o) => [o.id as string, o]))
export const orbitOf = (id: string) => BY_ID.get(id)

export const spanOf = ({ knots }: Orbit) => ({ start: knots[0][0], end: knots.at(-1)![0] })

const RAD = Math.PI / 180

/** The orbit at a moment, or null without data. */
export function ringOf({ knots }: Orbit, t: number) {
  if (t < knots[0][0] || t > knots.at(-1)![0]) return null
  let [low, high] = [0, knots.length - 1]
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (knots[middle][0] <= t) low = middle
    else high = middle
  }
  const [a, b] = [knots[low], knots[high]]
  const s = (t - a[0]) / (b[0] - a[0])
  const [node, tilt, km] = [1, 2, 3].map((i) => a[i] + (b[i] - a[i]) * s)
  const [x, y, pole] = equatorOf(t)
  const [cn, sn] = [Math.cos(node * RAD), Math.sin(node * RAD)]
  const [ct, st] = [Math.cos(tilt * RAD), Math.sin(tilt * RAD)]
  const side = add(scale(x, cn), scale(y, sn))
  const ahead = add(scale(x, -sn), scale(y, cn))
  return {
    /** Two directions that span its plane: to where it crosses the equator northward, and 90 degrees further. */
    axes: [side, add(scale(ahead, ct), scale(pole, st))] as [Vec3, Vec3],
    /** Distance from the center of Earth, average of an orbit. */
    km,
    tilt,
    /** How fast the plane turns, degrees per day. */
    turn: (b[1] - a[1]) / (b[0] - a[0]),
  }
}

/** Height above the ground, average of an orbit. The ground is lower the further from the equator it is. */
export function heightOf({ km, tilt }: { km: number; tilt: number }) {
  const [wide, , flat] = physical('earth')!.radii!
  return km - wide + ((wide - flat) * Math.sin(tilt * RAD) ** 2) / 2
}
