import { readFileSync } from 'node:fs'
import manifest from '../src/data/ephemeris.json'
import type { BodyId } from '../src/bodies.ts'
import { loadCurves, type Curve, type EphemerisManifest, type Vec3 } from '../src/ephemeris.ts'
import type { OrbitId } from '../src/orbits.ts'
import { readStars, starCurves } from '../src/stars.ts'
import { SolarSystem } from '../src/system.ts'

const read = (path: string) => new Uint8Array(readFileSync(path)).buffer
export const curves = loadCurves(manifest as unknown as EphemerisManifest, read('src/data/ephemeris.bin'))
export const stars = readStars(read('src/data/stars.bin'), read('src/data/distances.bin'))
export const system = new SolarSystem(new Map<string, Curve>([...curves, ...starCurves(stars)]))

/** Independent answers from JPL Horizons, see scripts/build-fixtures.ts. */
export const fixtures = JSON.parse(readFileSync('tests/fixtures/horizons.json', 'utf8')) as {
  positions: { id: BodyId | 'emb'; what: 'curve' | 'position' | 'wobble' | 'flyby' | 'departure'; near?: BodyId; t: number; p: Vec3 }[]
  orbits: { id: OrbitId; t: number; p: Vec3 }[]
  facing: { id: BodyId; t: number; lon: number; lat: number }[]
}
