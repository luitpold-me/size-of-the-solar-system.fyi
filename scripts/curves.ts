/** All paths of the app, for scripts and tests. */
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import manifest from '../src/data/ephemeris.json' with { type: 'json' }
import { loadCurves, type Curve, type EphemerisManifest, type Part } from '../src/ephemeris.ts'

export const addPart = (part: Part, curves?: Map<string, Curve>) =>
  loadCurves(manifest as unknown as EphemerisManifest, part, new Uint8Array(gunzipSync(readFileSync(`src/data/ephemeris-${part}.bin`))).buffer, curves)
export const allCurves = () => addPart('rest', addPart('first'))
