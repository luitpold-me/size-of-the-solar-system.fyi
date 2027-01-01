import { info } from './bodies.ts'
import { OBLIQUITY, cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import type { Bend } from './hull.ts'
import type { Sets } from './sets.ts'
import { AU_KM, add, dot, length, physical, scale, sub, unit, type BodyId, type SolarSystem } from './system.ts'
import { RANGE, fromUnix } from './time.ts'

const RAD = Math.PI / 180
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
 * drawn as plain spheres, so that nothing on screen claims to know which way they face. Hyperion and Nix have their
 * shape without one. They stand still, and their cards say first that this direction means nothing.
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

/**
 * Whether it is known which way its poles point, and which of them is north. Hyperion tumbles, Nix was only seen for a few
 * days, and what nobody has measured has no model here. Of some stars it is known how they lean, but nobody has agreed on a north.
 */
export const hasPoles = (id: BodyId) => Boolean(physical(id)?.model && physical(id)!.spinDays)

/**
 * How far its axis leans from that of its way around the Sun, in degrees. Above 90, it turns against the direction in
 * which it circles. Null where there is no model of its rotation here.
 */
export function tiltOf(id: BodyId, t: number, system: SolarSystem) {
  const { model, spinDays } = physical(id) ?? {}
  if (id === 'sun' || !model || !spinDays) return null
  // Of the center of mass, or Pluto would swing it by a third of a degree. On the last day, a step back.
  const step = t + 1 > RANGE.end ? -1 : 1
  const center = (when: number) => system.curve(id).position(when)
  const orbit = scale(unit(cross(center(t), center(t + step))), step * Math.sign(spinDays))
  return Math.acos(dot(bodyAxes(id, t)[2], orbit)) / RAD
}

/** Earth's equator at a moment: toward the spring point, 90 degrees further east, and toward the north pole. */
export function equatorOf(t: number): Axes {
  const pole = bodyAxes('earth', t)[2]
  const x = unit(sub([1, 0, 0], scale(pole, pole[0])))
  return [x, cross(pole, x), pole]
}

const since = (date: string) => fromUnix(Date.parse(date) / 1000)
/** Its axis points to the Sun, but leans in between: from, until, and by how many degrees. Below 0, it is half a turn around, and leans to the other side. */
const leaning = (times: [from: string, until: string, lean: number][]) =>
  [{ at: 'sun' as BodyId }, ...times.flatMap(([from, until, lean], i) => [{ from: since(from), at: 'sun' as BodyId, lean: Math.abs(lean), half: lean < 0 }, ...(times[i + 1]?.[0] === until ? [] : [{ from: since(until), at: 'sun' as BodyId }])])]

/**
 * What a spacecraft keeps its z axis turned to, and from when on, in days since J2000. How far it is turned around that
 * is not used here for most, and neither is what it did for a few hours. Its card says so. `lean` turns it that many
 * degrees from there toward where it flies, for the one probe that did that for months. With `side`, the y axis
 * points there, and `half` is half a turn around the line. With `flat`, the Sun stays between the x axis and the z axis, so
 * that nothing about its direction is left open. `front` is the same with the back of the x axis pointing there.
 */
const AIMS: Partial<Record<BodyId, { from?: number; at: BodyId; away?: true; lean?: number; side?: true; half?: boolean; flat?: true; front?: true }[]>> = {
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
  // the first turn came on October 10, 2011, and the last one took from October 13 to November 3, 2013. From October 28 on, it was closer to Earth than to the Sun.
  junocraft: [{ at: 'sun' }, { from: since('2011-10-10T10:00Z'), at: 'earth' }, { from: since('2013-06-12T12:00Z'), at: 'sun' }, { from: since('2013-10-28T04:00Z'), at: 'earth' }],
  // JPL's files again, https://naif.jpl.nasa.gov/pub/naif/EUROPACLIPPER/kernels/ck/: flown until December 5, 2026, and planned until April 26, 2030.
  // Closer to the Sun than 2 au, the antenna is a sunshade.
  clipper: [{ at: 'sun' }, { from: since('2025-05-05T18:04Z'), at: 'earth' }, { from: since('2026-04-04T01:01Z'), at: 'sun' }, { from: since('2027-03-30T03:41Z'), at: 'earth' }],
  // Its shield, as flown until November 17, 2026: https://spdf.gsfc.nasa.gov/pub/data/psp/ephemeris/spice/PSP_Yearly_attitude/. While it leaned, it went over to
  // the other side and back about once a day. This is the side on which it was longer.
  parker: leaning([
    ['2018-08-12T00:00Z', '2018-09-28T22:00Z', -45], ['2018-12-07T16:00Z', '2018-12-16T04:00Z', -23], ['2018-12-16T04:00Z', '2019-02-27T10:00Z', 45], ['2019-02-27T10:00Z', '2019-03-03T23:00Z', -37],
    ['2019-05-15T02:00Z', '2019-07-23T22:00Z', 45], ['2019-10-11T23:00Z', '2019-12-20T10:00Z', 45], ['2020-02-29T14:00Z', '2020-03-10T11:00Z', 28], ['2020-03-10T11:00Z', '2020-04-27T17:00Z', 45],
    ['2020-04-27T17:00Z', '2020-05-07T07:00Z', 18], ['2020-07-20T23:00Z', '2020-08-14T10:00Z', 45], ['2020-11-10T08:00Z', '2020-12-04T22:00Z', 45], ['2021-02-17T23:00Z', '2021-02-25T09:00Z', 34],
    ['2021-02-25T09:00Z', '2021-03-29T01:00Z', 30], ['2021-12-23T14:00Z', '2022-01-24T22:00Z', -25], ['2022-03-29T14:00Z', '2022-05-01T04:00Z', 15], ['2023-01-12T08:00Z', '2023-01-22T04:00Z', -33],
    ['2023-01-22T04:00Z', '2023-02-12T01:00Z', -37], ['2024-01-30T17:00Z', '2024-02-05T01:00Z', -40], ['2024-02-05T01:00Z', '2024-02-26T19:00Z', 15], ['2025-01-26T23:00Z', '2025-02-04T10:00Z', -40],
    ['2025-02-04T10:00Z', '2025-02-08T22:00Z', 15], ['2025-02-08T22:00Z', '2025-02-17T22:00Z', 43], ['2026-01-15T20:00Z', '2026-02-02T10:00Z', 34], ['2026-02-02T10:00Z', '2026-02-06T16:00Z', 15],
    ['2026-04-13T23:00Z', '2026-04-25T04:00Z', 15],
  ]),
  // Its sunshade. Three times it flew with its back to the Sun, far out, to stay warm: https://ntrs.nasa.gov/citations/20080012711.
  // The hours are from the news of the day, and noon where there were none.
  messenger: [
    { at: 'sun', away: true }, { from: since('2005-03-08T16:47Z'), at: 'sun' }, { from: since('2005-06-14T12:00Z'), at: 'sun', away: true }, { from: since('2005-09-07T12:00Z'), at: 'sun' },
    { from: since('2006-03-08T12:00Z'), at: 'sun', away: true }, { from: since('2006-06-21T13:34Z'), at: 'sun' },
  ],
  // The end with its engine, and its camera at the other end. Known for the days on which it took pictures: https://pdssbn.astro.umd.edu/holdings/pds4-dart:data_dracoraw-v3.0/.
  dart: [{ at: 'sun' }, { from: since('2022-08-11T00:00Z'), at: 'didymos', away: true }],
  // Its antenna. Flown until December 2026, by the files in https://spiftp.esac.esa.int/data/SPICE/JUICE/kernels/ck/, and planned after that. The plans for
  // February 2027 differ by ten days, and this is the later one. Facing Earth in 2026, it had the Sun on the side to which its panels lean.
  juice: [
    { at: 'sun' }, { from: since('2026-01-15T00:45Z'), at: 'earth', half: true }, { from: since('2026-07-27T05:30Z'), at: 'sun' }, { from: since('2027-02-19T00:00Z'), at: 'earth', half: true },
    { from: since('2028-09-10T00:00Z'), at: 'sun' }, { from: since('2029-03-07T00:00Z'), at: 'earth', half: true },
  ],
  // The side with the radiator looks away from the Sun, and without the transfer module another one looks there: https://spiftp.esac.esa.int/data/SPICE/BEPICOLOMBO/kernels/ck/
  bepicolombo: [{ at: 'sun' }, { from: since('2026-09-03T12:00Z'), at: 'sun', side: true }],
  // Its heat shield, always: https://spiftp.esac.esa.int/data/SPICE/SOLAR-ORBITER/kernels/ck/
  solarorbiter: [{ at: 'sun' }],
  // Its cameras in the first week, and its antenna after that, in between with its other side to the Sun. From the first days near Didymos on, its cameras
  // looked there about half of the time. All as measured in https://spiftp.esac.esa.int/data/SPICE/HERA/kernels/ck/.
  hera: [
    { at: 'earth', front: true }, { from: since('2024-10-14T09:00Z'), at: 'earth', flat: true }, { from: since('2025-02-13T09:00Z'), at: 'earth', flat: true, half: true },
    { from: since('2025-03-21T06:30Z'), at: 'earth', flat: true }, { from: since('2026-10-05T12:00Z'), at: 'didymos', front: true },
  ],
  // This axis stands on the sunshield. The telescope looks along the x axis, at a right angle to it.
  webb: [{ at: 'sun', away: true }],
  // The side that has to face the Sun. The telescopes look along the x axis. At what is not in our data, so that is any direction that they could have:
  // https://hst-docs.stsci.edu/hsp/past-hst-proposal-opportunities/the-hubble-space-telescope-primer-for-cycle-27/hst-cycle-27-primer-pointing-orientation-and-roll-constraints
  // and https://cxc.harvard.edu/proposer/POG/html/chap3.html.
  hubble: [{ at: 'sun' }],
  chandra: [{ at: 'sun' }],
}
function aimed(id: BodyId, t: number, system: SolarSystem) {
  const { at, away, side, half, lean, flat, front } = AIMS[id]!.findLast(({ from = -Infinity }) => t >= from)!
  const way = unit(sub(system.position(at, t), system.position(id, t)))
  if (flat || front) {
    const sun = scale(system.position(id, t), -1)
    /** The Sun, but for what of it lies along the other axis. */
    const beside = (axis: Vec3) => unit(sub(sun, scale(axis, dot(sun, axis))))
    const [x, z] = front ? [scale(way, -1), beside(way)] : [scale(beside(way), half ? -1 : 1), way]
    return [x, cross(z, x), z] as Axes
  }
  let [x, y, z] = around(scale(way, away ? -1 : 1))
  if (side) return [y, z, x] as Axes
  if (half) [x, y] = [scale(x, -1), scale(y, -1)]
  if (!lean) return [x, y, z] as Axes
  const [sin, cos] = [Math.sin(lean * RAD), Math.cos(lean * RAD)]
  return [sub(scale(x, cos), scale(z, sin)), y, add(scale(z, cos), scale(x, sin))] as Axes
}

/** One end ahead, starboard, and one side to Earth. */
const level = (down: Vec3, flight: Vec3): Axes => {
  const y = unit(cross(down, flight))
  return [cross(y, down), y, down]
}
/** What keeps one side to Earth: its axes by the way down to the center of Earth, the way it flies, and north. */
const LEVEL: Partial<Record<BodyId, (down: Vec3, flight: Vec3, north: Vec3) => Axes>> = {
  // In these axes, the Shuttle came from below: https://www.nasa.gov/wp-content/uploads/2023/05/sts-074-press-kit.pdf.
  mir: (down, flight) => {
    const z = scale(down, -1)
    const y = unit(cross(z, flight))
    return [cross(y, z), y, z]
  },
  // The modules in front lead, and the window looks down: https://www.nasa.gov/wp-content/uploads/2017/09/np-2015-05-022-jsc-iss-guide-2015-update-111015-508c.pdf.
  iss: level,
  // The end where the modules meet, with a port that looks down: https://doi.org/10.34133/space.0035.
  tiangong: level,
  // "The +Z axis is Earth facing and the solar array is pointed south", says section 14 of https://www.ospo.noaa.gov/resources/documents/GOES-RSeriesDataBook.pdf.
  goes: (down, _, north) => {
    const y = unit(cross(down, cross(down, north)))
    return [cross(y, down), y, down]
  },
}
function levelled(id: BodyId, t: number, system: SolarSystem) {
  const curve = system.curve(id) as Sets
  const p = curve.position(t)
  return LEVEL[id]!(scale(p, -1 / length(p)), curve.flight(t), bodyAxes('earth', t)[2])
}

type Table = [au: number, degrees: number][]
const between = (table: Table, au: number) => {
  const next = table.findIndex(([r]) => au <= r)
  if (next < 1) return table.at(next)![1]
  const [[r, a], [q, b]] = [table[next - 1], table[next]]
  return a + ((b - a) * (au - r)) / (q - r)
}
/** How far Parker folds its wings back at a distance from the Sun in au, in degrees. In flight, their temperature decides. These are from the plan, spp_2018_224_2025_243_RO5_00_nocontact.alp.bc. */
const FOLDED: Table = [[0.05, 79], [0.1, 74.5], [0.2, 71], [0.3, 67.5], [0.4, 62.5], [0.5, 56.5], [0.6, 49], [0.7, 40], [0.7001, 1]]
/** Clipper turned its panels away from the Sun while it was close to it. */
const TURNED_AWAY = [since('2026-09-18T07:19Z'), since('2026-11-23T00:01Z')]
/** The large panels of BepiColombo, as measured, in bc_mtm_sa_scm_*.bc. While its engines ran, they looked at the Sun instead. These are the times of five days and more, with the angle in the middle of each. */
const SPARED: Table = [[0.33, 80], [0.45, 76], [0.6, 74], [0.7, 70], [0.8, 65], [0.9, 58], [1, 53], [1.08, 45], [1.18, 35]]
const AT_WORK = ([
  ['2018-10-20T02:00Z', '2018-10-27T08:00Z', 0], ['2018-12-17T08:00Z', '2018-12-28T14:00Z', 0], ['2019-01-01T08:00Z', '2019-02-19T20:00Z', 3], ['2019-02-26T14:00Z', '2019-03-05T20:00Z', 7],
  ['2019-09-12T08:00Z', '2019-11-13T14:00Z', -7], ['2020-04-04T08:00Z', '2020-04-12T02:00Z', 0], ['2021-05-11T08:00Z', '2021-05-17T08:00Z', 8], ['2021-12-02T20:00Z', '2021-12-11T14:00Z', 7],
  ['2022-08-18T20:00Z', '2022-08-27T08:00Z', 6], ['2022-12-15T08:00Z', '2023-01-11T14:00Z', 7], ['2023-03-18T08:00Z', '2023-04-02T20:00Z', 35], ['2023-04-11T14:00Z', '2023-05-03T20:00Z', -6],
  ['2023-08-04T02:00Z', '2023-09-16T14:00Z', 33], ['2024-01-06T02:00Z', '2024-01-12T14:00Z', 52], ['2024-06-07T20:00Z', '2024-06-27T14:00Z', 44], ['2024-07-16T02:00Z', '2024-07-22T02:00Z', 36],
  ['2024-10-09T20:00Z', '2024-10-27T02:00Z', 50], ['2026-04-11T20:00Z', '2026-04-22T08:00Z', 56],
] as const).map(([from, until, degrees]) => [since(from), since(until), degrees])
/** From which distance on Solar Orbiter turns its panels less far away from the Sun, in au and degrees, as measured in solo_ANC_soc-sa_*.bc */
const DIMMED: Table = [[0, 79], [0.33, 77], [0.4, 73], [0.45, 70], [0.55, 60], [0.7, 56], [0.75, 30], [0.9, 0]]
/** Until here, Juice's panels are known not to move. In the plan from March 2029 on they look at the Sun, and in between, nothing is known. */
const JUICE_TURNS = since('2027-02-19T00:00Z')
const facing = ([x, , z]: Vec3) => Math.atan2(x, z) / RAD
/** How far the moving parts of a spacecraft are turned, in degrees, by the way to the Sun along its own axes, in km. `toward` gives the direction of something else. */
const BENDS: Partial<Record<BodyId, (sun: Vec3, t: number, toward: (id: BodyId) => Vec3) => Bend>> = {
  // While it leans, they turn back to the Sun.
  parker: (sun) => (facing(sun) < -1 ? facing(sun) : between(FOLDED, length(sun) / AU_KM)),
  // It turned them around while it flew with its back to the Sun.
  messenger: ([, , z]) => (z < 0 ? 180 : 0),
  clipper: (sun, t) => (t >= TURNED_AWAY[0] && t < TURNED_AWAY[1] ? -72 : facing(sun)),
  dart: facing,
  juice: (sun, t) => (t < JUICE_TURNS ? -70 : facing(sun)),
  bepicolombo: (sun, t) => (AT_WORK.find(([from, until]) => t >= from && t < until)?.[2] ?? between(SPARED, length(sun) / AU_KM)),
  // The panels, and the two joints of the dish, which follows Earth.
  solarorbiter: (sun, _, toward) => {
    const [x, y, z] = toward('earth')
    return [DIMMED.findLast(([au]) => length(sun) / AU_KM >= au)![1], -Math.acos(y) / RAD, Math.atan2(-x, -z) / RAD]
  },
  hera: facing,
  hubble: facing,
  chandra: facing,
  // The panel, the platform with the two telescopes for the Sun, which also turns up and down, and what the file has turned askew.
  goes: (sun) => [facing(sun), Math.atan2(sun[1], Math.hypot(sun[0], sun[2])) / RAD, 0],
  // The two ends of the truss, each array around its own length, and the white radiators, which are mostly parked: https://ntrs.nasa.gov/citations/20260002946.
  iss: ([x, y, z]) => [Math.atan2(x, -z) / RAD, Math.asin(y / Math.hypot(x, y, z)) / RAD, 0],
  // The wings of both labs with two joints, those of the core module with one, and the same for a lab while it was at the port in front.
  tiangong: ([x, y, z]) => {
    const far = Math.hypot(x, y, z)
    const around = Math.atan2(x, -z) / RAD
    return [around, Math.asin(y / far) / RAD, around, Math.atan2(y, -z) / RAD, Math.asin(x / far) / RAD]
  },
}
export function bendOf(id: BodyId, t: number, axes: Axes, system: SolarSystem): Bend {
  const bend = BENDS[id]
  if (!bend) return 0
  const place = system.position(id, t)
  const along = (way: Vec3): Vec3 => [dot(way, axes[0]), dot(way, axes[1]), dot(way, axes[2])]
  return bend(along(scale(place, -1)), t, (other) => along(unit(sub(system.position(other, t), place))))
}

/**
 * Which way a body faces. The published models of many small moons turn a little too fast or too slowly, and after
 * some decades they look away from the planet they are locked to. Those take only the axis from the model.
 */
export function axesOf(id: BodyId, t: number, system: SolarSystem): Axes {
  if (AIMS[id]) return aimed(id, t, system)
  if (LEVEL[id]) return levelled(id, t, system)
  const axes = bodyAxes(id, t)
  if (!physical(id)?.faces) return axes
  const [, , z] = axes
  const way = sub(system.position(info(id).parent!, t), system.position(id, t))
  const flat = sub(way, scale(z, dot(way, z)))
  const x = scale(flat, 1 / length(flat))
  return [x, cross(z, x), z]
}
