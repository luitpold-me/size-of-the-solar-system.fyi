import { info } from './bodies.ts'
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import { AU_KM, add, dot, length, physical, scale, sub, unit, type BodyId, type SolarSystem } from './system.ts'
import { fromUnix } from './time.ts'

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

const since = (date: string) => fromUnix(Date.parse(date) / 1000)
/** Its axis points to the Sun, but leans in between: from, until, and by how many degrees. */
const leaning = (times: [from: string, until: string, lean: number][]) =>
  [{ at: 'sun' as BodyId }, ...times.flatMap(([from, until, lean], i) => [{ from: since(from), at: 'sun' as BodyId, lean }, ...(times[i + 1]?.[0] === until ? [] : [{ from: since(until), at: 'sun' as BodyId }])])]

/**
 * What a spacecraft keeps its z axis turned to, and from when on, in days since J2000. How far it is turned around that
 * is not used here for most, and neither is what it did for a few hours. Its card says so. `lean` turns it that many
 * degrees from there toward where it flies, for the one probe that did that for months.
 */
const AIMS: Partial<Record<BodyId, { from?: number; at: BodyId; away?: true; lean?: number }[]>> = {
  // In their first weeks, the Voyagers kept their antenna about 15° beside the Sun. The moments of the turns are from JPL's files
  // of how the probes were turned: https://naif.jpl.nasa.gov/pub/naif/VOYAGER/kernels/ck/ and .../CASSINI/kernels/ck/.
  voyager1: [{ at: 'sun' }, { from: since('1977-11-09T20:30Z'), at: 'earth' }],
  voyager2: [{ at: 'sun' }, { from: since('1977-10-31T23:00Z'), at: 'earth' }],
  // Close to the Sun, its antenna was its sunshade. Only while Earth stood nearly in the same direction, it could point there.
  cassini: [{ at: 'sun' }, { from: since('1998-12-28T05:00Z'), at: 'earth' }, { from: since('1999-01-21T19:30Z'), at: 'sun' }, { from: since('2000-02-01T21:45Z'), at: 'earth' }],
  // They spin around this line, so nothing else would hold still.
  pioneer10: [{ at: 'earth' }],
  pioneer11: [{ at: 'earth' }],
  newhorizons: [{ at: 'earth' }],
  ulysses: [{ at: 'earth' }],
  // Its folded antenna had to stay in the shade. JPL's files, https://naif.jpl.nasa.gov/pub/naif/GLL/kernels/ck/, have both turns to
  // Earth to a few hours. In between, it drifted away from Earth in June 1992.
  galileo: [{ at: 'sun' }, { from: since('1991-09-06T18:00Z'), at: 'earth' }, { from: since('1992-06-15T00:00Z'), at: 'sun' }, { from: since('1993-02-08T22:00Z'), at: 'earth' }],
  // Close to the Sun, heat and power did not allow it to point to Earth. From JPL's files, too, https://naif.jpl.nasa.gov/pub/naif/pds/data/jno-j_e_ss-spice-6-v1.0/jnosp_1000/data/ck/:
  // the first turn came between October 3 and 17, 2011, and the last is the planned one.
  junocraft: [{ at: 'sun' }, { from: since('2011-10-10T00:00Z'), at: 'earth' }, { from: since('2013-06-12T12:00Z'), at: 'sun' }, { from: since('2013-11-13T12:00Z'), at: 'earth' }],
  // JPL's files again, https://naif.jpl.nasa.gov/pub/naif/EUROPACLIPPER/kernels/ck/: flown until December 5, 2026, and planned until April 26, 2030.
  // Closer to the Sun than 2 au, the antenna is a sunshade.
  clipper: [{ at: 'sun' }, { from: since('2025-05-05T18:04Z'), at: 'earth' }, { from: since('2026-04-04T01:01Z'), at: 'sun' }, { from: since('2027-03-30T03:41Z'), at: 'earth' }],
  // Its shield. The files are at https://spdf.gsfc.nasa.gov/pub/data/psp/ephemeris/spice/: flown for 2018, 2019, 2022, and 2025, and planned for the rest.
  parker: leaning([
    ['2018-08-12T00:00Z', '2018-09-28T23:00Z', 45], ['2018-12-07T00:00Z', '2018-12-16T00:00Z', 22], ['2018-12-16T00:00Z', '2019-02-27T00:00Z', 45], ['2019-02-27T00:00Z', '2019-03-04T00:00Z', 37],
    ['2019-05-15T00:00Z', '2019-07-23T00:00Z', 45], ['2019-10-11T00:00Z', '2019-12-20T00:00Z', 45], ['2020-02-29T00:00Z', '2020-03-10T00:00Z', 28], ['2020-03-10T00:00Z', '2020-04-27T00:00Z', 45],
    ['2020-04-27T00:00Z', '2020-05-07T00:00Z', 18], ['2020-07-21T00:00Z', '2020-08-14T00:00Z', 45], ['2020-11-10T00:00Z', '2020-12-04T00:00Z', 45], ['2021-02-17T00:00Z', '2021-03-29T00:00Z', 31],
    ['2021-12-23T00:00Z', '2022-01-25T00:00Z', 24], ['2022-03-29T00:00Z', '2022-05-01T00:00Z', 15], ['2023-01-12T00:00Z', '2023-02-14T00:00Z', 35], ['2024-01-30T00:00Z', '2024-02-26T00:00Z', 42],
    ['2025-01-26T00:00Z', '2025-02-17T00:00Z', 41],
  ]),
  // Its sunshade. Three times it flew with its back to the Sun, far out, to stay warm: https://ntrs.nasa.gov/citations/20080012711.
  // The hours are from the news of the day, and noon where there were none.
  messenger: [
    { at: 'sun', away: true }, { from: since('2005-03-08T16:47Z'), at: 'sun' }, { from: since('2005-06-14T12:00Z'), at: 'sun', away: true }, { from: since('2005-09-07T12:00Z'), at: 'sun' },
    { from: since('2006-03-08T12:00Z'), at: 'sun', away: true }, { from: since('2006-06-21T13:34Z'), at: 'sun' },
  ],
  // This axis stands on the sunshield. The telescope looks along the x axis, at a right angle to it.
  webb: [{ at: 'sun', away: true }],
}
function aimed(id: BodyId, t: number, system: SolarSystem) {
  const { at, away, lean = 0 } = AIMS[id]!.findLast(({ from = -Infinity }) => t >= from)!
  const [x, y, z] = around(scale(unit(sub(system.position(at, t), system.position(id, t))), away ? -1 : 1))
  if (!lean) return [x, y, z] as Axes
  // With this axis to the Sun, x is where it flies along Earth's orbit.
  const [sin, cos] = [Math.sin(lean * RAD), Math.cos(lean * RAD)]
  return [sub(scale(x, cos), scale(z, sin)), y, add(scale(z, cos), scale(x, sin))] as Axes
}

/** How far Parker folds its wings back at a distance from the Sun in au, in degrees. In flight, their temperature decides. These are from the plan, spp_2018_224_2025_243_RO5_00_nocontact.alp.bc. */
const FOLDED = [[0.05, 79], [0.1, 74.5], [0.2, 71], [0.3, 67.5], [0.4, 62.5], [0.5, 56.5], [0.6, 49], [0.7, 40]]
/** Clipper turned its panels away from the Sun while it was close to it. */
const TURNED_AWAY = [since('2026-09-18T07:19Z'), since('2026-11-23T00:01Z')]
/** How far the moving parts of a spacecraft are turned, in degrees, by the way to the Sun along its own axes, in km. */
const BENDS: Partial<Record<BodyId, (sun: Vec3, t: number) => number>> = {
  parker(sun) {
    const au = length(sun) / AU_KM
    const next = FOLDED.findIndex(([r]) => au <= r)
    if (next < 1) return next ? 1 : FOLDED[0][1]
    const [[r, a], [q, b]] = [FOLDED[next - 1], FOLDED[next]]
    return a + ((b - a) * (au - r)) / (q - r)
  },
  // The cells look toward the Sun.
  clipper: ([x, , z], t) => (t >= TURNED_AWAY[0] && t < TURNED_AWAY[1] ? -72 : Math.atan2(x, z) / RAD),
}
export function bendOf(id: BodyId, t: number, axes: Axes, system: SolarSystem) {
  const bend = BENDS[id]
  if (!bend) return 0
  const place = system.position(id, t)
  return bend([-dot(place, axes[0]), -dot(place, axes[1]), -dot(place, axes[2])], t)
}

/**
 * Which way a body faces. The published models of many small moons turn a little too fast or too slowly, and after
 * some decades they look away from the planet they are locked to. Those take only the axis from the model.
 */
export function axesOf(id: BodyId, t: number, system: SolarSystem): Axes {
  if (AIMS[id]) return aimed(id, t, system)
  const axes = bodyAxes(id, t)
  if (!physical(id)?.faces) return axes
  const [, , z] = axes
  const way = sub(system.position(info(id).parent!, t), system.position(id, t))
  const flat = sub(way, scale(z, dot(way, z)))
  const x = scale(flat, 1 / length(flat))
  return [x, cross(z, x), z]
}
