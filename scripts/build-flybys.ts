/**
 * Stars that pass close to the Sun, as others have calculated it, to compare with. From tables 3 and 4 of Dybczyński et al. 2022,
 * https://arxiv.org/abs/2206.11047, who follow the stars and the Sun through a model of the Milky Way. They start from Gaia's third release,
 * so this comparison has to do the same, but with their speed toward us or away, which is not always Gaia's.
 * The paper calls the unit of that km/s. But only as parsecs in a million years do its speeds fit its distances and times.
 */
import { writeFile } from 'node:fs/promises'
import { OBLIQUITY, cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { NOWHERE, POLE } from '../src/stars.ts'
import { add, AU_KM, C_KM_S, scale, unit } from '../src/system.ts'
import { gaiaOf } from './download.ts'

/** Number in the third release, distance at the closest point and its error, parsecs, when, millions of years, and how fast it is then, parsecs in a million years. */
const PUBLISHED: [id: string, parsecs: number, error: number, when: number, speed: number][] = [
  ['5571232118090082816', 0.199, 0.008, -1.084, 90.16], ['3118526069444386944', 0.504, 0.155, -3.179, 41.24], ['1281410781322153216', 0.514, 0.018, -1.471, 32.7338],
  ['6608946489396474752', 0.572, 0.034, -2.751, 46.0], ['1949388868571283200', 0.621, 0.028, -0.672, 355.2], ['5261593808165974784', 0.624, 0.009, -0.896, 72.71],
  ['4270814637616488064', 0.052, 0.003, 1.29, 14.8], ['911145876981562496', 0.405, 0.266, 3.736, 31.27], ['1952802469918554368', 0.482, 0.037, 0.07, 100.88],
  ['1722612190157591680', 0.757, 0.157, 4.485, 37.84], ['4536673181955253504', 0.763, 0.226, 1.335, 73.7], ['510911618569239040', 0.014, 0.04, -2.471, 30.65],
]
const rows = new Map((await gaiaOf('gaiadr3.gaia_source', ['ra', 'dec', 'parallax', 'pmra', 'pmdec'], PUBLISHED.map(([id]) => id))).map((r) => [r.source_id, r]))
const RAD = Math.PI / 180
/** Parsecs in a million years for 1 km/s. */
const PER_MILLION_YEARS = (365.25 * 86400 * 1e6 * RAD) / 3600 / AU_KM
const stars = PUBLISHED.map(([id, parsecs, error, when, speed]) => {
  const r = rows.get(id)!
  const [ra, dec, ly] = [+r.ra * RAD, +r.dec * RAD, (1000 / +r.parallax) * PARSEC_LY]
  const [x, y, z] = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
  const there: Vec3 = [x, y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), z * Math.cos(OBLIQUITY) - y * Math.sin(OBLIQUITY)]
  const toEast = unit(cross(POLE, there))
  // Almost all of the speed is straight toward us or away from us.
  const way = add(scale(there, (-Math.sign(when) * speed) / PER_MILLION_YEARS), scale(add(scale(toEast, +r.pmra), scale(cross(there, toEast), +r.pmdec)), 4.740470463 / +r.parallax))
  return { id, place: scale(there, ly), pace: scale(way, 1 / C_KM_S), ly: parsecs * PARSEC_LY, error: error * PARSEC_LY, years: when * 1e6 }
})
if (stars.some((s) => !(s.ly < NOWHERE))) throw new Error('One of the stars has no place')
await writeFile('tests/fixtures/flybys.json', `${JSON.stringify(stars)}\n`)
