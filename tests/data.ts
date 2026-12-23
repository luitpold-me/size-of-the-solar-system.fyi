import { readFileSync } from 'node:fs'
import manifest from '../src/data/ephemeris.json'
import type { BodyId } from '../src/bodies.ts'
import { loadCurves, type EphemerisManifest, type Vec3 } from '../src/ephemeris.ts'
import type { OrbitId } from '../src/orbits.ts'
import { SolarSystem } from '../src/system.ts'

const buf = readFileSync('src/data/ephemeris.bin')
const file = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
export const curves = loadCurves(manifest as unknown as EphemerisManifest, file)
export const system = new SolarSystem(curves)

/** Independent answers from JPL Horizons, see scripts/build-fixtures.ts. */
export const fixtures = JSON.parse(readFileSync('tests/fixtures/horizons.json', 'utf8')) as {
  positions: { id: BodyId | 'emb'; what: 'curve' | 'position' | 'wobble' | 'flyby' | 'departure'; near?: BodyId; t: number; p: Vec3 }[]
  orbits: { id: OrbitId; t: number; p: Vec3 }[]
  facing: { id: BodyId; t: number; lon: number; lat: number }[]
}
