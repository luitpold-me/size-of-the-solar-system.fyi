/**
 * Builds src/data/ephemeris-*.bin from JPL Horizons data. The first run downloads about 300 MB,
 * one request at a time; later runs use .cache. Fitting runs on several processor cores.
 * With ids behind the command, only those curves are fitted again: `node scripts/build-ephemeris.ts webb@earth lucy`.
 * `--add lutetia` puts new asteroids or probes behind what is in the files already, and asks JPL for nothing else.
 * `--again hera` does the same with a path that is in there and has changed, and takes the old one out.
 */
import { execFile } from 'node:child_process'
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { gunzipSync, gzipSync } from 'node:zlib'
import { info, type BodyId } from '../src/bodies.ts'
import type { CurveMeta, EphemerisManifest, TrackMeta, WavesMeta } from '../src/ephemeris.ts'
import { sways } from '../src/system.ts'
import { CACHE } from './horizons.ts'
import { MOONS, grids } from './moons.ts'
import { PLANETS, outerMoons, pathOf, pullsOf } from './outer-moons.ts'
import { TRACKS, load } from './tracks.ts'

const again = process.argv[2] === '--again'
const adding = again || process.argv[2] === '--add'
const only = process.argv.slice(adding ? 3 : 2)
if (adding && !only.length) throw new Error('Which ones?')
const OUTER = adding ? [] : await outerMoons()
for (const t of TRACKS) if (!adding || only.includes(t.id)) await load(t)
if (!adding) for (const m of MOONS) await grids(m)
for (const m of OUTER) await pathOf(m)

const run = promisify(execFile)
async function fit(ids: string[]) {
  const waiting = ids.filter((id) => !only.length || only.includes(id))
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() >> 1) }, async () => {
    for (let id = waiting.shift(); id; id = waiting.shift()) {
      process.stdout.write((await run(process.execPath, [fileURLToPath(new URL('fit.ts', import.meta.url)), id])).stdout)
    }
  }))
}
await fit([...MOONS, ...TRACKS].map((x) => x.id))
// What pulls the outer moons has to be there first.
await fit(OUTER.map((x) => x.id))

/** Sorts the coefficients of a track so that compression finds more to do. The app undoes it, see `unfold` in src/ephemeris.ts. */
function fold({ pieces, groups }: TrackMeta, data: Buffer) {
  const count = pieces * 3
  for (const { offset, bytes } of groups) {
    const plain = Buffer.from(data.subarray(offset, offset + count * bytes))
    for (let i = 0; i < count; i++) {
      const from = ((i % pieces) * 3 + Math.floor(i / pieces)) * bytes
      const value = bytes === 8 ? 0 : plain.readIntLE(from, bytes)
      const small = (value << 1) ^ (value >> 31)
      for (let k = 0; k < bytes; k++) data[offset + k * count + i] = bytes === 8 ? plain[from + k] : small >>> (8 * k)
    }
  }
}

/** What the view of the whole system shows, apart from the likely dwarf planets, which may come a moment later, and the moons without which its planets would stand a bit beside their places. */
const isFirst = ({ id, center }: CurveMeta) => id === 'emb' || ['Planet', 'Dwarf planet'].includes(info(id as BodyId)?.kind) || (info(id as BodyId)?.parent !== undefined && sways(id as BodyId, { center }))

const manifestFile = 'src/data/ephemeris.json'
const startOf = (c: CurveMeta) => (c.kind === 'track' ? c.halvings : c.offset)
function shift(meta: CurveMeta, by: number) {
  if (meta.kind === 'track') {
    meta.halvings += by
    for (const g of meta.groups) g.offset += by
  } else meta.offset += by
}
/** Takes a curve out of a file. They lie in it one behind the other, in the order of the list. */
function without(list: CurveMeta[], file: Buffer, id: string) {
  const i = list.findIndex((c) => c.id === id)
  if (i < 0) throw new Error(`${id} is not in the files yet`)
  const start = startOf(list[i])
  const end = i + 1 < list.length ? startOf(list[i + 1]) : file.byteLength
  if (!(end > start)) throw new Error(`${id} does not lie in the order of the list`)
  list.splice(i, 1)
  for (const c of list.slice(i)) shift(c, start - end)
  return Buffer.concat([file.subarray(0, start), file.subarray(end)])
}
const before = adding ? (JSON.parse(await readFile(manifestFile, 'utf8')) as EphemerisManifest) : null
const old = async (part: string) => (adding ? [gunzipSync(await readFile(`src/data/ephemeris-${part}.bin`))] : [])
const ids = adding ? only : [...TRACKS, ...MOONS, ...OUTER].map((x) => x.id)
const curves: EphemerisManifest['curves'] = before?.curves ?? { first: [], rest: [] }
const parts: Record<keyof typeof curves, Buffer[]> = { first: await old('first'), rest: await old('rest') }
if (again) for (const id of ids) {
  const part = curves.first.some((c) => c.id === id) ? 'first' : 'rest'
  parts[part] = [without(curves[part], parts[part][0], id)]
}
if ([...curves.first, ...curves.rest].some(({ id }) => ids.includes(id))) throw new Error('Already in the files')
const sizes = { first: parts.first[0]?.byteLength ?? 0, rest: parts.rest[0]?.byteLength ?? 0 }
for (const id of ids) {
  const meta = JSON.parse(await readFile(`${CACHE}fit/${id}.json`, 'utf8')) as CurveMeta
  const data = await readFile(`${CACHE}fit/${id}.bin`)
  const part = isFirst(meta) ? 'first' : 'rest'
  const at = sizes[part]
  if (meta.kind === 'track') fold(meta, data)
  shift(meta, at)
  parts[part].push(data)
  sizes[part] += data.byteLength
  curves[part].push({ ...meta, worstKm: Number(meta.worstKm.toPrecision(3)), typicalKm: Number(meta.typicalKm.toPrecision(3)) })
}
/** The day of the oldest answer from JPL that went into this. */
const answers = await Promise.all((await readdir(`${CACHE}horizons`)).map((name) => stat(`${CACHE}horizons/${name}`)))
const manifest: EphemerisManifest = before ?? {
  source: 'https://ssd.jpl.nasa.gov/horizons/',
  retrieved: new Date(Math.min(...answers.map((a) => a.mtimeMs))).toISOString().slice(0, 10),
  frame: 'ICRF, ecliptic J2000 axes, geometric, TDB',
  pulls: Object.fromEntries(Object.entries(PLANETS).map(([center, { equator }]) =>
    [`500@${center}`, pullsOf(center, curves.first.find((c) => c.id === equator) as WavesMeta)])),
  curves,
}
// Compressed here, because servers leave files alone that they do not know.
for (const part of ['first', 'rest'] as const) {
  if (adding && parts[part].length === 1) continue
  const file = gzipSync(Buffer.concat(parts[part]), { level: 9 })
  await writeFile(`src/data/ephemeris-${part}.bin`, file)
  console.log(`${part}: ${curves[part].length} curves, ${(file.length / 1024).toFixed(0)} KB`)
}
await writeFile(manifestFile, JSON.stringify(manifest) + '\n')
