/** All paths of the app, for scripts and tests. */
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import manifest from '../src/data/ephemeris.json' with { type: 'json' }
import near from '../src/data/near.json' with { type: 'json' }
import { loadCurves, type Curve, type EphemerisManifest, type Part, type SetsMeta } from '../src/ephemeris.ts'
import { loadSets } from '../src/sets.ts'

const read = (name: string, unpack = (file: Buffer) => file) => new Uint8Array(unpack(readFileSync(`src/data/${name}.bin`))).buffer
export const addPart = (part: Part, curves?: Map<string, Curve>) => loadCurves(manifest as unknown as EphemerisManifest, part, read(`ephemeris-${part}`), curves)
export const allCurves = () => loadSets(near as SetsMeta[], read('near', gunzipSync), addPart('rest', addPart('first')))
