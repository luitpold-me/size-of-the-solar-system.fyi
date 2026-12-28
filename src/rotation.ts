import { info, type ModelId } from './bodies.ts'
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import { dot, length, physical, scale, sub, unit, type BodyId, type SolarSystem } from './system.ts'

const RAD = Math.PI / 180
/** Obliquity Horizons uses for its ecliptic J2000 axes: 84381.448 arcseconds. */
export const OBLIQUITY = (84381.448 / 3600) * RAD
const CE = Math.cos(OBLIQUITY)
const SE = Math.sin(OBLIQUITY)

/** Columns are the body's x (prime meridian), y (90 degrees east) and z (north pole) axes. */
export type Axes = [Vec3, Vec3, Vec3]

const toEcliptic = (x: number, y: number, z: number): Vec3 => [x, y * CE + z * SE, -y * SE + z * CE]

/** Toward the celestial north pole of the year 2000. */
export const EARTH_NORTH = toEcliptic(0, 0, 1)

const PLAIN: Axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

/** Any two axes with this one as the north pole. */
function around(z: Vec3): Axes {
  const x = unit(cross(z, [0, 0, 1]))
  return [x, cross(z, x), z]
}

/**
 * IAU rotation model, as published in NASA's pck00011 kernel or by the mission that was there. Bodies without one are
 * drawn as plain spheres, so that nothing on screen claims to know which way they face. Hyperion has its shape without
 * one. It stands still, and its card says first that its direction means nothing.
 */
export function bodyAxes(id: BodyId, t: number): Axes {
  const { model: m, glow } = physical(id) ?? {}
  if (glow) return around(glow.axis)
  if (!m) return PLAIN
  const T = t / 36525
  let ra = m.poleRa[0] + m.poleRa[1] * T + (m.poleRa[2] ?? 0) * T * T
  let dec = m.poleDec[0] + m.poleDec[1] * T + (m.poleDec[2] ?? 0) * T * T
  let w = m.pm[0] + m.pm[1] * t + (m.pm[2] ?? 0) * t * t
  const terms = m.nutDegree[0] + 1
  const n = Math.max(m.nutRa.length, m.nutDec.length, m.nutPm.length)
  for (let i = 0; i < n; i++) {
    let angle = 0
    for (let j = terms - 1; j >= 0; j--) angle = angle * T + m.nutAngles[terms * i + j]
    angle *= RAD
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

/** Earth's equator at a moment: toward the spring point, 90 degrees further east, and toward the north pole. */
export function equatorOf(t: number): Axes {
  const pole = bodyAxes('earth', t)[2]
  const x = unit(sub([1, 0, 0], scale(pole, pole[0])))
  return [x, cross(pole, x), pole]
}

/**
 * What a spacecraft keeps its z axis turned to, and from when on, in days since J2000. How far it is turned around that is
 * not known here, and neither is what it did for a few hours. Its card says so.
 */
const AIMS: Record<ModelId, { from?: number; at: BodyId; away?: true }[]> = {
  voyager: [{ at: 'earth' }],
  // Closer to the Sun, its antenna was its sunshade. The turn to Earth: February 1, 2000, 12:00 UTC.
  cassini: [{ at: 'sun' }, { from: 31, at: 'earth' }],
  // This axis stands on the sunshield. The telescope looks along the x axis, at a right angle to it.
  webb: [{ at: 'sun', away: true }],
}
function aimed(id: BodyId, model: ModelId, t: number, system: SolarSystem) {
  const { at, away } = AIMS[model].findLast(({ from = -Infinity }) => t >= from)!
  return around(scale(unit(sub(system.position(at, t), system.position(id, t))), away ? -1 : 1))
}

/**
 * Which way a body faces. The published models of many small moons turn a little too fast or too slowly, and after
 * some decades they look away from the planet they are locked to. Those take only the axis from the model.
 */
export function axesOf(id: BodyId, t: number, system: SolarSystem): Axes {
  const { model } = info(id)
  if (model) return aimed(id, model, t, system)
  const axes = bodyAxes(id, t)
  if (!physical(id)?.faces) return axes
  const [, , z] = axes
  const way = sub(system.position(info(id).parent!, t), system.position(id, t))
  const flat = sub(way, scale(z, dot(way, z)))
  const x = scale(flat, 1 / length(flat))
  return [x, cross(z, x), z]
}
