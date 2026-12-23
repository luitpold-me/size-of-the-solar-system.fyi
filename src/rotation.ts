import constants from './data/constants.json'
import type { Vec3 } from './ephemeris.ts'

/** IAU rotation model, exactly as published in NASA's pck00011 kernel. */
interface RotationModel {
  poleRa: number[]
  poleDec: number[]
  pm: number[]
  nutRa: number[]
  nutDec: number[]
  nutPm: number[]
  nutAngles: number[]
}

const RAD = Math.PI / 180
/** Obliquity Horizons uses for its ecliptic J2000 axes: 84381.448 arcseconds. */
const OBLIQUITY = (84381.448 / 3600) * RAD
const CE = Math.cos(OBLIQUITY)
const SE = Math.sin(OBLIQUITY)

/** Columns are the body's x (prime meridian), y (90 degrees east) and z (north pole) axes. */
export type Axes = [Vec3, Vec3, Vec3]

const toEcliptic = (x: number, y: number, z: number): Vec3 => [x, y * CE + z * SE, -y * SE + z * CE]

export function bodyAxes(id: keyof typeof constants.bodies, t: number): Axes {
  const m: RotationModel = constants.bodies[id]
  const T = t / 36525
  let ra = m.poleRa[0] + m.poleRa[1] * T + m.poleRa[2] * T * T
  let dec = m.poleDec[0] + m.poleDec[1] * T + m.poleDec[2] * T * T
  let w = m.pm[0] + m.pm[1] * t + m.pm[2] * t * t
  const n = Math.max(m.nutRa.length, m.nutDec.length, m.nutPm.length)
  for (let i = 0; i < n; i++) {
    const angle = (m.nutAngles[2 * i] + m.nutAngles[2 * i + 1] * T) * RAD
    ra += (m.nutRa[i] ?? 0) * Math.sin(angle)
    dec += (m.nutDec[i] ?? 0) * Math.cos(angle)
    w += (m.nutPm[i] ?? 0) * Math.sin(angle)
  }
  const [sa, ca] = [Math.sin(ra * RAD), Math.cos(ra * RAD)]
  const [sd, cd] = [Math.sin(dec * RAD), Math.cos(dec * RAD)]
  const [sw, cw] = [Math.sin(w * RAD), Math.cos(w * RAD)]
  // Node of the body's equator on the ICRF equator, and the direction 90 degrees further east.
  const nx = -sa, ny = ca
  const qx = -sd * ca, qy = -sd * sa, qz = cd
  return [
    toEcliptic(cw * nx + sw * qx, cw * ny + sw * qy, sw * qz),
    toEcliptic(-sw * nx + cw * qx, -sw * ny + cw * qy, cw * qz),
    toEcliptic(cd * ca, cd * sa, sd),
  ]
}
