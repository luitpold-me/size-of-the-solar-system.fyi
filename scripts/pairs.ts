/**
 * Pairs of stars whose way around each other has been measured. Everything in here comes from the papers it names, and nothing
 * from HYG, whose places of close pairs can be 15 arcseconds off.
 */
import type { SourceId } from '../src/facts.ts'
import type { Pair } from '../src/pairs.ts'
import { PARSEC_LY, type SOURCES } from '../src/star-files.ts'

type Vec3 = [number, number, number]

/** Distance as parallax in thousandths of an arcsecond, motion in the same per year, speed in km/s. */
export interface Far { mas: number; error: number; east: number; north: number; away?: number; from: (typeof SOURCES)[number] }

export interface Entry {
  /** Where the center of mass is in the sky, in degrees at the given year. */
  at: [ra: number, dec: number, year: number]
  far: Far & { away: number }
  /** The place, or the motion across the sky, is that of the brighter star A or the fainter star B instead. */
  placeOf?: 'A' | 'B'
  motionOf?: 'A' | 'B'
  /**
   * Way of the fainter star around the brighter one: years, half its length in arcseconds, tilt, direction to where it crosses
   * the plane of the sky and recedes, year when they are closest, eccentricity, and angle from the crossing to there.
   */
  orbit: [years: number, size: number, tilt: number, node: number, closest: number, e: number, turn: number]
  /** Who measured how fast they come closer or move away. */
  speed: SourceId
  /** Mass of the fainter star, as a share of both. */
  share: number
  /** Pictures show two orbits at once, one the mirror image of the other in depth. Only the speeds toward us tell which one is true, and here nobody has measured them well enough. */
  either?: true
  from: SourceId[]
}

/**
 * By number in the catalog of Gliese. Papers disagree about which star the last angle and the crossing belong to. So each orbit was
 * compared with places from Gaia or Hipparcos and with the first observations of the pair, and the direction of the crossing with
 * measured speeds. Changes are noted.
 *
 * Left out: GJ 1245 and 36 Ophiuchi, whose published orbits would need five times and a tenth of the mass of their stars, Mu Draconis,
 * of which too little of the way has been seen, and pairs that nobody has seen moving around each other.
 */
export const PAIRS: Record<string, Entry> = {
  // Alpha Centauri. HARPS measured star A at -22.74 km/s in 2004, as this orbit has it.
  559: { at: [219.85892215, -60.83163195, 2019.5], far: { mas: 750.81, error: 0.38, east: -3639.95, north: 700.4, away: -22.38, from: 'akeson' }, orbit: [79.762, 17.493, 79.243, 205.073, 1955.564, 0.51947, 231.519], share: 0.9092 / 1.988, speed: 'akeson', from: ['akeson'] },
  // Sirius. Place and motion are Gaia's for star B, and lead back to where Hipparcos saw the pair in 1991. The speed is without the pull of star A on its own light.
  // Campbell saw star A come closer ever faster from 1897 to 1905, as this orbit has it: https://www.jstor.org/stable/40691214
  244: { at: [101.286414343, -16.721316491, 2017.5], placeOf: 'B', motionOf: 'B', far: { mas: 380.669, error: 0.028, east: -510.56, north: -928.62, away: -8.47, from: 'dr4' }, orbit: [50.1284, 7.4957, 136.336, 45.4, 1994.5715, 0.59142, 149.161], share: 1.018 / 3.081, speed: 'bond2017', from: ['bond2017'] },
  // Procyon. Both angles are turned by 180 degrees: the paper prints them for star A, as its own speeds show.
  280: { at: [114.82724202, 5.22750758, 1991.25], far: { mas: 284.56, error: 1.26, east: -714.59, north: -1036.8, away: -4.115, from: 'hipparcos' }, orbit: [40.84, 4.3075, 31.408, 280.683, 1968.076, 0.39785, 269.23], share: 0.592 / 2.07, speed: 'bond2015', from: ['bond2015'] },
  // Castor. The paper has the motion of the center, the place is that of star A in Hipparcos.
  278: { at: [113.65001898, 31.88863645, 1991.25], placeOf: 'A', far: { mas: 66.356, error: 0.041, east: -175.88, north: -99.28, away: 2.057, from: 'torres2022' }, orbit: [459.1, 6.722, 115.107, 41.304, 1959.59, 0.3382, 251.84], share: 2.176 / 4.933, speed: 'torres2022', from: ['torres2022'] },
  // Porrima. Place and motion of star A from Hipparcos.
  482: { at: [190.41667557, -1.44952231, 1991.25], placeOf: 'A', motionOf: 'A', far: { mas: 85.58, error: 0.6, east: -616.66, north: 60.66, away: -19.9, from: 'hipparcos' }, orbit: [169.4, 3.6142, 150.148, 214.76, 2005.5192, 0.88131, 74.5], share: 0.5, either: true, speed: 'gontcharov', from: ['mason2021'] },
  // Alula Australis. Gaia measured star B well and star A badly.
  423: { at: [169.543213493, 31.526163309, 2017.5], placeOf: 'B', motionOf: 'B', far: { mas: 116.285, error: 0.166, east: -342.2, north: -600.2, away: -15.35, from: 'dr4' }, orbit: [59.8903, 2.50442, 122.187, 100.939, 1935.17, 0.40432, 126.964], share: 0.506, speed: 'griffin1998', from: ['izmailov2019', 'griffin1998'] },
  // Gliese 65. The last angle is turned by 180 degrees.
  65: { at: [24.77305176, -17.9477628451, 2017.5], far: { mas: 370.771, error: 0.011, east: 3284.605, north: 564.073, away: 39.04, from: 'dr4' }, orbit: [26.366, 2.042, 128.535, 325.837, 1972.072, 0.6177, 103.201], share: 1 - 0.51117, speed: 'kervella2016', from: ['neighbors', 'kervella2016'] },
  // Ross 614. Gaia has seen a third of the way, and its orbit would be 40 degrees off in the 1950s and 1980s. The speeds in Benedict 2016 turn both angles by 180 degrees.
  234: { at: [97.3510546082, -2.8174329344, 2017.5], far: { mas: 241.47, error: 0.049, east: 705.094, north: -687.54, away: 16.18, from: 'dr4' }, orbit: [16.5777, 1.08604, 52.91, 210.385, 2000 + (57342.99 - 51544.5) / 365.25, 0.38229, 40.942], share: 1 - 0.67628, speed: 'neighbors', from: ['mann2019', 'benedict2016'] },
  // Wolf 424. Gaia has seen a third of the way, and gets 19.5 years. Decades of measurements say 15.8.
  473: { at: [188.313845831, 9.0220469631, 2017.5], far: { mas: 228.897, error: 0.036, east: -1752.49, north: 208.883, away: 0.5, from: 'dr4' }, orbit: [5772.3 / 365.25, 0.9167, 103.3, 143.5, 2008.2303, 0.301, 350.7], share: 0.477, either: true, speed: 'neighbors', from: ['benedict2016'] },
  // Kruger 60. The orbit from Gaia alone would be off by 4 degrees in 1991 and by 40 in 1890. The speeds next to it, -25 and -29 km/s, are from 1953. Keck measured -33.9 around 1998.
  860: { at: [336.9912018607, 57.6938923321, 2017.5], far: { mas: 247.136, error: 0.01, east: -811.662, north: -398.181, away: -34, from: 'dr4' }, orbit: [44.5814, 2.40113, 165.701, 150.665, 1970.2342, 0.40847, 207.481], share: 1 - 0.60237, either: true, speed: 'gontcharov', from: ['izmailov2019', 'neighbors'] },
  // Of the next three, the paper's centers and masses do not fit each other, so these are its places and motions of star A.
  // 61 Cygni. The crossing is turned by 180 degrees, which fits both the places and the speeds.
  820: { at: [316.750704678, 38.765216512, 2017.5], placeOf: 'A', motionOf: 'A', far: { mas: 286.156, error: 0.012, east: 4165.7, north: 3250.09, away: -65.95, from: 'dr4' }, orbit: [707.1, 24.838, 52.31, 175.928, 2396.854, 0.4358, 150.858], share: 1 - 0.5234, speed: 'neighbors', from: ['neighbors'] },
  // Struve 2398
  725: { at: [280.681989432, 59.639104722, 2017.5], placeOf: 'A', motionOf: 'A', far: { mas: 283.833, error: 0.006, east: -1311.74, north: 1792.07, away: -0.85, from: 'dr4' }, orbit: [1166, 26.537, 72.922, 145.357, 1837, 0.3983, 325.331], share: 1 - 0.54005, speed: 'neighbors', from: ['neighbors'] },
  // Groombridge 34
  15: { at: [4.614901927, 44.024958434, 2017.5], placeOf: 'A', motionOf: 'A', far: { mas: 280.766, error: 0.007, east: 2891.66, north: 411.94, away: 10.65, from: 'dr4' }, orbit: [1065, 24.582, 36.334, 255.314, 2279, 0.7335, 324.232], share: 1 - 0.71607, speed: 'neighbors', from: ['neighbors'] },
}

const RAD = Math.PI / 180
const OBLIQUITY = (84381.448 / 3600) * RAD
const AU_KM = 149597870.7
const YEAR = 365.25
const C_KM_S = 299792.458

const sum = (...parts: [number, Vec3][]) => [0, 1, 2].map((k) => parts.reduce((all, [x, v]) => all + x * v[k], 0)) as Vec3
/** From the axes of the sky of J2000 to the ecliptic. */
const turn = ([x, y, z]: Vec3): Vec3 => [x, y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), z * Math.cos(OBLIQUITY) - y * Math.sin(OBLIQUITY)]
const fixed = (v: Vec3, digits: number) => v.map((x) => Number(x.toFixed(digits))) as Vec3

/** Where the fainter star is, seen from the brighter one, in arcseconds: north, east, and away from us. */
export function apart([years, size, tilt, node, closest, e, angle]: Entry['orbit'], year: number): Vec3 {
  const mean = (2 * Math.PI * (year - closest)) / years
  let E = mean
  for (let i = 0; i < 50; i++) E -= (E - e * Math.sin(E) - mean) / (1 - e * Math.cos(E))
  const [close, ahead] = axes([years, size, tilt, node, closest, e, angle])
  return sum([Math.cos(E) - e, close], [Math.sin(E), ahead])
}
/** The two half axes of the ellipse: toward the closest point, and a right angle ahead. */
function axes([, size, tilt, node, , e, angle]: Entry['orbit']): [Vec3, Vec3] {
  const [co, so, ci, si] = [Math.cos(node * RAD), Math.sin(node * RAD), Math.cos(tilt * RAD), Math.sin(tilt * RAD)]
  const along = (degrees: number, half: number): Vec3 => {
    const [c, s] = [Math.cos(degrees * RAD) * half, Math.sin(degrees * RAD) * half]
    return [c * co - s * so * ci, c * so + s * co * ci, s * si]
  }
  return [along(angle, size), along(angle + 90, size * Math.sqrt(1 - e * e))]
}

/** Directions at a place in the sky, given in degrees: north, east, and away from us. */
export function skyAt(ra: number, dec: number) {
  const [sr, cr, sd, cd] = [Math.sin(ra * RAD), Math.cos(ra * RAD), Math.sin(dec * RAD), Math.cos(dec * RAD)]
  return ([[-sd * cr, -sd * sr, cd], [-sr, cr, 0], [cd * cr, cd * sr, sd]] as Vec3[]).map(turn) as [Vec3, Vec3, Vec3]
}
/** The half axes of an orbit in space, km, so many parsecs from here. */
export const ellipse = (orbit: Entry['orbit'], [north, east, there]: [Vec3, Vec3, Vec3], parsecs: number) =>
  axes(orbit).map(([x, y, z]) => fixed(sum([x, north], [y, east], [z, there]).map((v) => v * AU_KM * parsecs) as Vec3, 0))

/** What the app needs to know about a pair. */
export function pairOf(number: string, ids: string[]): Pair {
  const { at: [ra, dec, year], placeOf, motionOf, far, orbit, share, either, speed, from } = PAIRS[number]
  const [north, east, there] = skyAt(ra, dec)
  const across = (AU_KM / (far.mas / 1000)) / (YEAR * 86400)
  const ly = (1000 / far.mas) * PARSEC_LY
  /** From a star to the center, as a share of the way from A to B. */
  const back = (star?: 'A' | 'B') => (star === 'A' ? share : star === 'B' ? share - 1 : 0)
  const way = apart(orbit, year).map((x) => (x * back(placeOf) * ly * RAD) / 3600)
  const [later, earlier] = [apart(orbit, year + 0.05), apart(orbit, year - 0.05)]
  const pull = later.map((x, k) => ((x - earlier[k]) / 0.1) * back(motionOf))
  const pace = sum([(far.north / 1000 + pull[0]) * across, north], [(far.east / 1000 + pull[1]) * across, east], [far.away, there])
  const place = sum([ly + way[2], there], [way[0], north], [way[1], east], [(2000 - year) / C_KM_S, pace])
  const [close, ahead] = ellipse(orbit, [north, east, there], 1000 / far.mas)
  return {
    ids, place: fixed(place, 9), pace: fixed(pace, 3), close, ahead, e: orbit[5], days: Number((orbit[0] * YEAR).toFixed(2)), start: Number(((orbit[4] - 2000) * YEAR).toFixed(2)), share: Number(share.toFixed(5)), ...(either && { either }), speed, from,
  }
}
