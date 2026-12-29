/**
 * How far the stars shown here reach: in every direction, nine in ten of them are closer than the edge. A smooth surface through
 * distances counted around a few directions. Needs the files of build-stars.ts and build-faint.ts. Writes src/data/edge.json.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import type { Vec3 } from '../src/ephemeris.ts'
import { unpack } from '../src/faint-worker.ts'
import { surface, toward } from '../src/sphere.ts'
import { NOWHERE, readStars } from '../src/stars.ts'
import { dot, length } from '../src/system.ts'
import { share } from './sizes.ts'
import { through } from './solve.ts'

const SHARE = 0.9
/** Directions, spread evenly by the golden angle, and how far around each of them stars are counted, degrees. */
const [COUNT, AROUND] = [60, 22]

const read = async (name: string) => new Uint8Array(await readFile(`src/data/${name}`)).buffer
const faint = unpack(new Uint8Array(gunzipSync(await readFile('src/data/faint/dots.bin'))).buffer)
const near = readStars(await read('stars.bin'), await read('distances.bin'))
const listOf = (place: Float32Array) => Array.from({ length: place.length / 3 }, (_, i) => [place[i * 3], place[i * 3 + 1], place[i * 3 + 2]] as Vec3)
  .map((p) => ({ p, ly: length(p) })).filter(({ ly }) => ly < NOWHERE / 2)
// The directions in stars.bin may not be mixed with numbers from Gaia. They are 3 in 100 of all stars, and only checked here.
const [stars, others] = [listOf(faint.place), listOf(near.place)]

const points = Array.from({ length: COUNT }, (_, i) => {
  const [lon, lat] = [((i * 137.508) % 360) - 180, (Math.asin(1 - (2 * i + 1) / COUNT) * 180) / Math.PI].map((x) => Number(x.toFixed(2)))
  const u = toward(lon, lat)
  const least = Math.cos((AROUND * Math.PI) / 180)
  return [lon, lat, Math.round(share(stars.filter(({ p, ly }) => dot(p, u) > least * ly).map(({ ly }) => ly), SHARE))]
})
const places = points.map(([lon, lat]) => toward(lon, lat))
const weights = through(places, points.map((p) => p[2]))
const edge = surface(places, weights)
const all = [...stars, ...others]
const inside = all.filter(({ p, ly }) => ly < edge(p.map((x) => x / ly) as Vec3)).length / all.length
if (Math.abs(inside - SHARE) > 0.01) throw new Error(`${inside} of the stars are inside`)
await writeFile('src/data/edge.json', `${JSON.stringify({ points, weights })}\n`)
console.log(`${all.length} stars, ${(100 * inside).toFixed(1)}% of them inside, edge from ${Math.min(...points.map((p) => p[2]))} to ${Math.max(...points.map((p) => p[2]))} light-years`)
