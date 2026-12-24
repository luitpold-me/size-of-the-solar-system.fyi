/**
 * The Milky Way as measured: young stars that show their distance by how they pulsate (Cepheids), star clusters, and
 * places where stars are born, each in a direction and at a distance from the Sun.
 */
import { writeFile } from 'node:fs/promises'
import type { Vec3 } from '../src/ephemeris.ts'
import { CENTER, outward } from '../src/galactic.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { length, sub } from '../src/system.ts'
import { download, paper } from './download.ts'

/** Baumgardt & Vasiliev 2021, https://arxiv.org/abs/2105.09526. */
const GLOBULARS = 'https://people.smp.uq.edu.au/HolgerBaumgardt/globular/orbits_table.txt'

/** Nobody knows Cepheids farther out than this many light-years from the center. The few in the table are probably other stars. */
const EDGE = 100_000

type Place = [longitude: number, latitude: number, parsecs: number]
const inside = ([l, b, pc]: Place) => length(sub(outward(l, b, pc * PARSEC_LY), CENTER)) < EDGE

/** Skowron et al. 2025, https://arxiv.org/abs/2406.09113. */
const cepheids = (await paper('J/ApJS/278/57/table1', ['GLON', 'GLAT', 'Dist', 'Q']))
  // The authors' own limit: beyond it, how bright a star looks and Gaia's distance do not fit together. Four have no distance from Gaia.
  .filter(([, , , q]) => !q || +q < 5).map(([l, b, pc]): Place => [+l, +b, +pc])
const groups = {
  cepheids: cepheids.filter(inside),
  // Hunt & Reffert 2024, https://arxiv.org/abs/2403.05143. Again the authors' own choice of the certain ones, 3,530 of 7,167.
  clusters: (await paper('J/A+A/686/A42/clusters', ['GLON', 'GLAT', 'dist50', 'Type', 'CST', 'CMDCl50']))
    .filter(([, , , type, sure, looks]) => type === 'o' && +sure > 5 && +looks > 0.5).map(([l, b, pc]): Place => [+l, +b, +pc]),
  // Reid et al. 2019, https://arxiv.org/abs/1910.03357. A parallax gives a distance only where its error is small, by the authors' rule a fifth.
  nurseries: (await paper('J/ApJ/885/131/table1', ['_Glon', '_Glat', 'plx', 'e_plx'])).filter(([, , plx, off]) => +off < 0.2 * +plx).map(([l, b, plx]): Place => [+l, +b, 1000 / +plx]),
  globulars: (await download(GLOBULARS)).toString().split('\n').filter((line) => line && !line.startsWith('#')).map((line): Place => {
    const [, , , l, b, kpc] = line.trim().split(/\s+/)
    return [+l, +b, +kpc * 1000]
  }),
}
const places: Vec3[] = Object.values(groups).flat().map(([l, b, pc]) => outward(l, b, pc * PARSEC_LY))
if (!places.flat().every(Number.isFinite)) throw new Error('A place is missing a number')
await writeFile('src/data/galaxy.bin', Float32Array.from(places.flat()))
await writeFile('src/data/galaxy.json', `${JSON.stringify(Object.fromEntries(Object.entries(groups).map(([id, list]) => [id, list.length])))}\n`)
console.log(Object.entries(groups).map(([id, list]) => `${list.length} ${id}`).join(', '), `, ${cepheids.length - groups.cepheids.length} too far out`)
