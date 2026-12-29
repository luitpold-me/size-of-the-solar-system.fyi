/**
 * The lists of stars in the search that go beyond those with a name: hosts of planets, and the nearest. Everything in them comes from the
 * files that the site has anyway, but nobody should have to load all of those for a list. Run it after data:catalog and data:faint. A speed
 * from HYG stays out, or the licenses would not allow it.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { STARS, info, starOf, type BodyId } from '../src/bodies.ts'
import { Catalog, type CatalogFile } from '../src/catalog.ts'
import catalogFile from '../src/data/catalog.json' with { type: 'json' }
import index from '../src/data/faint.json' with { type: 'json' }
import { OBLIQUITY } from '../src/elements.ts'
import { namesOf, unpackTile } from '../src/faint.ts'
import type { Listed } from '../src/lists.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { NOWHERE, PACE, readStars, type StarTable } from '../src/stars.ts'
import { SolarSystem, physical } from '../src/system.ts'
import { gaia } from './download.ts'
import { RAD, match, type Placed } from './sizes.ts'

/** So many are on the list of the nearest. A few more are in the file, because within 150 years the last ones change places. */
const [NEAREST, SPARE] = [100, 10]

const read = async (name: string) => new Uint8Array(await readFile(`src/data/${name}`))
const table = readStars((await read('stars.bin')).buffer, (await read('distances.bin')).buffer)
const catalog = new Catalog(catalogFile as unknown as CatalogFile, table, new SolarSystem(new Map()))
const named = new Map(STARS.map((s) => [s.at, s.id]))

interface Star { ly: number; planets: number; listed: Listed; placed: Placed }
const short = (x: number, digits: number) => Number(x.toPrecision(digits))
function starAt({ place, way, error, magnitude, older }: StarTable, i: number, planets: number, listed: (values: [ly: number, away: number, error: number]) => Listed): Star {
  const [p, v] = [place, way].map((list) => list.subarray(i * 3, i * 3 + 3))
  const ly = Math.hypot(...p)
  const upright = (x: ArrayLike<number>) => [x[0], x[1] * Math.cos(OBLIQUITY) - x[2] * Math.sin(OBLIQUITY), x[1] * Math.sin(OBLIQUITY) + x[2] * Math.cos(OBLIQUITY)]
  const [[x, y, z], speed] = [upright(p), upright(v)]
  const [ra, dec] = [(Math.atan2(y, x) + 2 * Math.PI) % (2 * Math.PI), Math.asin(z / ly)]
  const motion = (to: number[]) => (((speed[0] * to[0] + speed[1] * to[1] + speed[2] * to[2]) * PACE) / ly / RAD) * 3.6e6
  return {
    ly, planets, listed: listed([short(ly, 7), older[i] === 1 ? 0 : short(((p[0] * v[0] + p[1] * v[1] + p[2] * v[2]) / ly) * PACE, 3), short(error[i], 3)]),
    placed: { at: 0, ra, dec, mag: magnitude[i] / 1000, east: motion([-Math.sin(ra), Math.cos(ra), 0]), north: motion([-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)]) },
  }
}

const stars: Star[] = []
/** Of some companions nobody knows a number. They have no card, so they cannot be on a list. */
const silent: Star[] = []
for (let at = 0; at < table.count; at++) {
  if (Math.hypot(...table.place.subarray(at * 3, at * 3 + 3)) > NOWHERE / 2) continue
  const id = named.get(at) ?? catalog.at(at)
  if (!id) silent.push(starAt(table, at, 0, () => ['']))
  else {
    const planets = physical(id)?.planets ?? 0
    stars.push(starAt(table, at, planets, (values) => (named.has(at) ? [id] : [id, info(id).name, starOf(id)!.con, ...values, planets])))
  }
}
const naked = stars.length
for (const key of index.first.keys()) {
  const tile = unpackTile(new Uint8Array(gunzipSync(await read(`faint/tile-${key}.bin`))).buffer)
  for (let i = 0; i < tile.table.count; i++) {
    const host = (index.hosts as unknown as Record<string, string[]>)[stars.length - naked]?.[0]
    stars.push(starAt(tile.table, i, tile.planets[i], (values) => { const { id, name } = namesOf(tile, i, host); return [id, name, index.cons[tile.con[i]], ...values, tile.planets[i]] }))
  }
}
stars.forEach((s, i) => { s.placed.at = i })
silent.forEach((s, i) => { s.placed.at = stars.length + i })

const near = stars.toSorted((a, b) => a.ly - b.ly).slice(0, NEAREST + SPARE)
const edge = near[NEAREST - 1].ly
// ---- what is not on it -------------------------------------------------------------------
/** ESA's table of what is within 10 parsecs, also what is no star but almost one. It follows some of them in several ways. */
const known = new Map((await gaia('SELECT gliese, common_name, objtype, sptype, ra, dec, parallax, g_mag, bp_rp, radius, radius_error, teff, teff_error FROM gaiadr4.nearest_stars_dynamics'))
  .filter((r) => r.ra && r.parallax && r.common_name !== 'Sun').map((r) => [`${r.gliese} ${r.common_name}`, { name: r.gliese || r.common_name, type: r.objtype, ly: (1000 / +r.parallax) * PARSEC_LY, mag: r.g_mag ? +r.g_mag : undefined, ra: +r.ra * RAD, dec: +r.dec * RAD }]))
const close = [...stars, ...silent].filter((s) => s.ly < edge * 1.1)
const here = new Set(match('Nearest stars', close.map((s) => s.placed), [...known.values()], 2017.5, 120, (star, entry, away) => {
  const ly = [...stars, ...silent][star.at].ly
  return Math.abs(entry.ly / ly - 1) > 0.03 ? null : away / 60 + (entry.mag === undefined ? 2 : Math.abs(entry.mag - star.mag))
}).values())
const missing = [...known.values()].filter((x) => x.ly <= edge && !here.has(x))
console.log(`The last one is ${edge.toFixed(2)} light-years away. Not here, but as near: ${missing.length}, ${missing.map(({ name, type, ly, mag }) => `${name} (${type}, ${ly.toFixed(1)}, ${mag?.toFixed(1) ?? '-'})`).join(', ')}`)
console.log('Without a number:', silent.filter((s) => s.ly <= edge).length)

const hosts = stars.filter((s) => s.planets).sort((a, b) => b.planets - a.planets || a.ly - b.ly)
const lines = (rows: Star[]) => `[\n${rows.map(({ listed }) => JSON.stringify(listed)).join(',\n')}\n]`
await writeFile('src/data/lists.json', `{"planets":${lines(hosts)},\n"near":${lines(near)}}\n`)
/** What has to be said before the lists are there. */
await writeFile('src/data/lists-count.json', `${JSON.stringify({ planets: hosts.length, near: NEAREST, missing: missing.length, nameless: stars.filter((s) => s.listed.length > 1).length })}\n`)
console.log(`${hosts.length} hosts of ${hosts.reduce((sum, s) => sum + s.planets, 0)} planets`)
const mix = (rows: Star[]) => rows.map(({ listed: [id, name] }) => (id && info(id as BodyId)?.name) || name).join(', ')
console.log(mix(near), '\n', mix(hosts.slice(0, 30)))
