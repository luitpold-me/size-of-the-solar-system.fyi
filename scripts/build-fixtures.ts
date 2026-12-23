/** Independent Horizons answers at arbitrary times, used only by the tests. */
import { writeFile } from 'node:fs/promises'
import { J2000 } from '../src/ephemeris.ts'
import { VECTORS, horizons, parseState } from './horizons.ts'

// Fixed pseudo-random days, so that no test time falls on a sample the fit has seen.
function times(from: number, to: number, count: number, seed: number) {
  return Array.from({ length: count }, (_, i) => {
    seed = (seed * 48271) % 2147483647
    return Number((from + ((i + seed / 2147483647) * (to - from)) / count).toFixed(5))
  })
}

const full = times(2433283, 2488069, 30, 7)
const cases = [
  { id: 'earth', target: '399', center: '500@10', jds: full },
  { id: 'moon', target: '301', center: '500@399', jds: full },
  { id: 'neptune', target: '8', center: '500@10', jds: full }, // DE441 system barycenter, what we draw
  { id: 'neptune-nep098', target: '899', center: '500@10', jds: full }, // JPL's separate satellite solution
  { id: 'voyager1', target: '-31', center: '500@10', jds: times(2443395, 2488060, 25, 11) },
  { id: 'voyager1', target: '-31', center: '500@10', jds: times(2443937, 2443940, 10, 13) }, // Jupiter
  { id: 'voyager1', target: '-31', center: '500@10', jds: times(2444555, 2444557, 10, 17) }, // Titan, Saturn
]

const positions: { id: string; t: number; p: number[] }[] = []
for (const c of cases) {
  const lines = await horizons({ ...VECTORS, COMMAND: c.target, CENTER: c.center, TLIST: c.jds.join(' '), TLIST_TYPE: 'JD' })
  lines.forEach((l) => {
    const s = parseState(l)
    positions.push({ id: c.id, t: s.jd - J2000, p: s.p })
  })
}

// Longitude and latitude facing the Sun: an end-to-end check of the rotation model.
const facing: { id: string; t: number; lon: number; lat: number }[] = []
for (const [id, target] of [['earth', '399'], ['moon', '301'], ['neptune', '899']]) {
  const jds = times(2433283, 2469807, 12, 23)
  const lines = await horizons({
    EPHEM_TYPE: 'OBSERVER', COMMAND: target, CENTER: '500@10', TLIST: jds.join(' '), TLIST_TYPE: 'JD',
    QUANTITIES: '14', TIME_TYPE: 'TT', CSV_FORMAT: 'YES', ANG_FORMAT: 'DEG', CAL_FORMAT: 'JD',
  })
  lines.forEach((l, i) => {
    const n = l.split(',').map((s) => s.trim()).filter(Boolean).map(Number).filter((x) => !Number.isNaN(x))
    if (i === 0) console.log(id, l)
    facing.push({ id, t: n[0] - J2000, lon: n[n.length - 2], lat: n[n.length - 1] })
  })
}
await writeFile('tests/fixtures/horizons.json', JSON.stringify({ positions, facing }, null, 1) + '\n')
console.log(positions.length, 'positions', facing.length, 'orientations')
