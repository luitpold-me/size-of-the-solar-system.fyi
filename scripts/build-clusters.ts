/**
 * Star clusters with a name that people know. Distance, size, age, and number of stars are from Hunt & Reffert 2024,
 * https://arxiv.org/abs/2403.05143, who searched for them among the stars that Gaia measured.
 */
import { writeFile } from 'node:fs/promises'
import { outward } from '../src/galactic.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { paper } from './download.ts'

/**
 * Name, name in the catalog, article, and other names for the search. Farther ones like the Double Cluster in Perseus cannot be shown: the
 * errors of their distances pull their stars hundreds of light-years apart, and where the cluster is, there would be nothing to see.
 */
const FAMOUS: [key: string, catalog: string, article: string, also: string][] = [
  ['Hyades', 'Melotte_25', 'Hyades_(star_cluster)', 'Caldwell 41'],
  ['Coma Star Cluster', 'Melotte_111', 'Coma_Star_Cluster', 'Coma Berenices'],
  ['Pleiades', 'Melotte_22', 'Pleiades', 'Seven Sisters Messier 45 M45'],
  ['Omicron Velorum Cluster', 'IC_2391', 'IC_2391', 'Caldwell 85'],
  ['Southern Pleiades', 'IC_2602', 'IC_2602', 'Theta Carinae Cluster Caldwell 102'],
  ['Alpha Persei Cluster', 'Melotte_20', 'Alpha_Persei_Cluster', 'Collinder 39'],
  ['Beehive Cluster', 'NGC_2632', 'Beehive_Cluster', 'Praesepe Messier 44 M44'],
  ['Ptolemy Cluster', 'NGC_6475', 'Messier_7', 'Messier 7 M7'],
  ['Southern Beehive', 'NGC_2516', 'NGC_2516', 'Caldwell 96'],
  ['Butterfly Cluster', 'NGC_6405', 'Butterfly_Cluster', 'Messier 6 M6'],
  ['Wishing Well Cluster', 'NGC_3532', 'NGC_3532', 'Caldwell 91'],
  ['Messier 39', 'Theia_517', 'Messier_39', 'M39 NGC 7092'],
  ['IC 4665', 'IC_4665', 'IC_4665', 'Summer Beehive Cluster Black Swan Cluster'],
  ['Messier 47', 'NGC_2422', 'Messier_47', 'M47'],
  ['Messier 34', 'NGC_1039', 'Messier_34', 'M34'],
]

const rows = await paper('J/A+A/686/A42/clusters', ['Name', 'GLON', 'GLAT', 'dist50', 'Type', 'N', 'r50pc', 'logAge16', 'logAge84'])
const round = (x: number, digits: number) => Number(x.toPrecision(digits))
const clusters = FAMOUS.map(([key, catalog, article, also]) => {
  // Other names can belong to several entries, so only this column tells which one is meant.
  const found = rows.filter(([name]) => name === catalog)
  if (found.length !== 1 || found[0][4] !== 'o') throw new Error(`${key}: ${found.length} entries, or no open cluster`)
  const [, l, b, parsecs, , stars, half, youngest, oldest] = found[0]
  const ly = +parsecs * PARSEC_LY
  const more = [catalog.replace('_', ' '), also].join(' ')
  return {
    key, article, also: more, at: outward(+l, +b, ly).map((x) => round(x, 6)), ly: round(ly, 5), half: round(+half * PARSEC_LY, 3), stars: +stars,
    /** Two chances in three that the age lies between these, years. */
    age: [youngest, oldest].map((x) => round(10 ** +x, 3)),
  }
})
if (!clusters.every(({ at, ly, half, stars, age }) => [...at, ly, half, stars, ...age].every((x) => Number.isFinite(x) && x !== 0))) throw new Error('A cluster is missing a number')
await writeFile('src/data/clusters.json', `${JSON.stringify(clusters)}\n`)
console.log(clusters.map(({ key, ly, half, stars, age }) => `${key}: ${ly} ly, half within ${half}, ${stars} stars, ${age.map((x) => x / 1e6).join(' to ')} million years`).join('\n'))
