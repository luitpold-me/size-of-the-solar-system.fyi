/**
 * Builds src/data/ephemeris.bin from JPL Horizons data. The first run downloads about 300 MB,
 * one request at a time; later runs use .cache. Fitting runs on several processor cores.
 * With ids behind the command, only those curves are fitted again: `node scripts/build-ephemeris.ts webb@earth lucy`.
 */
import { execFile } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import type { CurveMeta, EphemerisManifest, WavesMeta } from '../src/ephemeris.ts'
import { CACHE } from './horizons.ts'
import { MOONS, grids } from './moons.ts'
import { PLANETS, outerMoons, pathOf, pullsOf } from './outer-moons.ts'
import { TRACKS, load } from './tracks.ts'

const OUTER = await outerMoons()
for (const t of TRACKS) await load(t)
for (const m of MOONS) await grids(m)
for (const m of OUTER) await pathOf(m)

const run = promisify(execFile)
const only = process.argv.slice(2)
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

const ids = [...TRACKS, ...MOONS, ...OUTER].map((x) => x.id)
const parts: Buffer[] = []
const curves: CurveMeta[] = []
let at = 0
for (const id of ids) {
  const meta = JSON.parse(await readFile(`${CACHE}fit/${id}.json`, 'utf8')) as CurveMeta
  if (meta.kind === 'track') {
    meta.halvings += at
    for (const g of meta.groups) g.offset += at
  } else meta.offset += at
  const data = await readFile(`${CACHE}fit/${id}.bin`)
  parts.push(data)
  at += data.byteLength
  curves.push({ ...meta, worstKm: Number(meta.worstKm.toPrecision(3)), typicalKm: Number(meta.typicalKm.toPrecision(3)) })
}
const manifest: EphemerisManifest = {
  source: 'https://ssd.jpl.nasa.gov/horizons/',
  retrieved: new Date().toISOString().slice(0, 10),
  frame: 'ICRF, ecliptic J2000 axes, geometric, TDB',
  pulls: Object.fromEntries(Object.entries(PLANETS).map(([center, { equator }]) =>
    [`500@${center}`, pullsOf(center, curves.find((c) => c.id === equator) as WavesMeta)])),
  curves,
}
await writeFile('src/data/ephemeris.bin', Buffer.concat(parts))
await writeFile('src/data/ephemeris.json', JSON.stringify(manifest) + '\n')
console.log(`${ids.length} curves, ${(at / 1024).toFixed(0)} KB`)
