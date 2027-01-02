/** Independent Horizons answers at arbitrary times, used only by the tests. `node scripts/build-fixtures.ts lutetia` asks only for these and keeps the others. */
import { readFile, writeFile } from 'node:fs/promises'
import { BODIES, SPOTS, type BodyId } from '../src/bodies.ts'
import manifest from '../src/data/ephemeris.json' with { type: 'json' }
import { J2000 } from '../src/ephemeris.ts'
import { physical } from '../src/system.ts'
import { download } from './download.ts'
import { VECTORS, answer, parseState } from './horizons.ts'
import { MOONS } from './moons.ts'
import { NEAR } from './near.ts'
import { outerMoons } from './outer-moons.ts'
import { FADED, FLYBYS, PASSES, TRACKS, daysOf } from './tracks.ts'

// Pseudo-random days, so that no test time falls on a sample the fit has seen. The same name always gets the same days.
function times(from: number, to: number, count: number, name: string) {
  let seed = 7
  for (const c of name) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647
  return Array.from({ length: count }, (_, i) => {
    seed = (seed * 48271) % 2147483647
    return Number((from + ((i + seed / 2147483647) * (to - from)) / count).toFixed(5))
  })
}
const FILE = 'tests/fixtures/horizons.json'
const only = process.argv.slice(2)
const wanted = (id: string) => !only.length || only.includes(id)
const day = (date: string) => Date.parse(`${date}T00:00Z`) / 86_400_000 + 2440587.5
const sun = '500@10'
/** What probes pass, as Horizons knows it: the planet itself, or the center of mass with its moons. */
const PLANET_OF: Record<string, string> = { 199: 'mercury', 299: 'venus', 399: 'earth', 4: 'mars', 5: 'jupiter', 6: 'saturn', 7: 'uranus', 8: 'neptune', 9: 'pluto' }

interface Case {
  id: string
  /** What to compare with: the stored curve, the finished position around the Sun, a planet around its center of mass, or a probe around a planet on the day it passes and in the months after, or an empty spot. */
  what: 'curve' | 'position' | 'wobble' | 'flyby' | 'departure' | 'spot'
  /** The planet of a flyby. */
  near?: string
  target: string
  center: string
  jds: number[]
}
const spans = new Map([...manifest.curves.first, ...manifest.curves.rest].map((c) => [c.id, [c.start + J2000, c.end + J2000]]))
const outer = await outerMoons()
// Arrokoth is led away from JPL's orbit on purpose. The tests have places from the navigators of New Horizons for it.
// Hera goes on with a path of ESA, and the tests have places from there.
const until = new Map<string, number>(TRACKS.flatMap((t) => (t.then ? [[t.id, daysOf(t.then.from) + J2000]] : [])))
const cases: Case[] = [...TRACKS.filter((t) => !t.met), ...MOONS, ...outer].map(({ id, target, center }, i) => {
  const [first, end] = spans.get(id)!
  const last = until.get(id) ?? end
  const [from, to] = Number(target) < 0 ? [first + Math.min(60, (last - first) / 10), last - 1] : [Math.max(2433283, first), Math.min(2488069, last)]
  // All of the many moons far out are calculated in the same way.
  const count = i < TRACKS.length + MOONS.length ? 12 : 4
  return { id, what: 'curve', target, center: center.startsWith('500@') ? center : `500@${center}`,
    jds: times(from, to, count, id).filter((jd) => !FLYBYS.some((f) => f.id === id && Math.abs(jd - J2000 - daysOf(f.date)) < FADED)) }
})
const full = times(2433283, 2488069, 12, 'planets')
cases.push(
  { id: 'earth', what: 'position', target: '399', center: sun, jds: full },
  { id: 'moon', what: 'position', target: '301', center: sun, jds: full },
  ...([['mars', '499', '4'], ['jupiter', '599', '5'], ['saturn', '699', '6'], ['uranus', '799', '7'], ['neptune', '899', '8'], ['pluto', '999', '9']]
    .map(([id, target, center]): Case => ({ id, what: 'wobble', target, center: `500@${center}`, jds: full }))),
  // The three days around every flyby, where paths bend the most.
  ...[...FLYBYS, ...PASSES].map(({ id, planet, date }): Case =>
    ({ id, what: 'flyby', near: PLANET_OF[planet], target: TRACKS.find((t) => t.id === id)!.target, center: `500@${planet}`, jds: times(day(date) - 1, day(date) + 2, 12, id + date) })),
  // The weeks after a flyby, up to where JPL's two answers begin to agree and beyond.
  ...FLYBYS.filter((f) => f.until).map(({ id, planet, date }): Case =>
    ({ id, what: 'departure', near: PLANET_OF[planet], target: TRACKS.find((t) => t.id === id)!.target, center: `500@${planet}`, jds: times(day(date) + 2, day(date) + 110, 24, `after ${id}`) })),
  // Around Earth, engines make jumps that only some of them meet.
  ...NEAR.map(({ id, target, from, to }): Case => ({ id: `${id}@earth`, what: 'curve', target, center: '500@399', jds: times(from + J2000 + 1, to + J2000 - 1, 80, id) })),
  // Hours after an engine burn, where long steps follow samples a minute apart. Reading between them once put these probes up to 195,000 km off.
  ...([['solarorbiter', '2021-08-22T18:00'], ['bepicolombo', '2019-11-24T15:15'], ['messenger', '2010-05-06T03:30'], ['voyager2', '1977-08-21T23:00'], ['ulysses', '1990-10-20T13:30'],
    ['clipper', '2024-10-19T09:45'], ['galileo', '1993-02-23T03:30'], ['newhorizons', '2015-11-05T21:20'], ['parker', '2025-11-25T21:45'], ['psychecraft', '2026-07-15T02:00'],
    // Days after one, in the middle of a piece that is weeks long. They were up to 4.5 km off where the fit did not look.
    ['lucy', '2025-04-13T11:00'], ['juice', '2026-06-02T13:00'], ['newhorizons', '2012-05-31T00:00']] as const)
    .map(([id, date]): Case => ({ id, what: 'curve', target: TRACKS.find((t) => t.id === id)!.target, center: sun, jds: [daysOf(date) + J2000] })),
  // JPL has no place for the third one of a pair: its 3013 and 33 are the center of mass.
  ...SPOTS.filter(({ number }) => number !== 3).map(({ id, of, number }): Case => ({ id, what: 'spot', target: `${of === 'moon' ? 301 : 3}${number}`, center: of === 'moon' ? '500@399' : sun, jds: times(2433283, 2488069, 12, id) })),
  { id: 'apophis', what: 'curve', target: '99942;', center: sun, jds: times(day('2029-04-13') - 1, day('2029-04-13') + 2, 12, 'apophis') },
)

const positions: { id: string; what: string; near?: string; t: number; p: number[] }[] = []
for (const c of cases.filter(({ id }) => wanted(id))) {
  const lines = await answer({ ...VECTORS, COMMAND: c.target, CENTER: c.center, TLIST: c.jds.join(' '), TLIST_TYPE: 'JD' })
  for (const l of lines) {
    const s = parseState(l)
    positions.push({ id: c.id, what: c.what, near: c.near, t: s.jd - J2000, p: s.p })
  }
}

// Longitude and latitude facing the Sun: an end-to-end check of the rotation model.
const facing: { id: string; t: number; lon: number; lat: number }[] = []
const PLANETS: Record<string, string> = { mercury: '199', venus: '299', earth: '399', mars: '499', jupiter: '599', saturn: '699', uranus: '799', neptune: '899', pluto: '999' }
for (const { id } of BODIES) {
  if (!physical(id)?.model || id === 'sun' || !wanted(id)) continue
  const target = PLANETS[id] ?? [...MOONS, ...TRACKS].find((t) => t.id === id)!.target
  try {
    const lines = await answer({
      EPHEM_TYPE: 'OBSERVER', COMMAND: target, CENTER: sun, TLIST: times(2433283, 2469807, 8, 'facing').join(' '), TLIST_TYPE: 'JD',
      QUANTITIES: '14', TIME_TYPE: 'TT', CSV_FORMAT: 'YES', ANG_FORMAT: 'DEG', CAL_FORMAT: 'JD',
    })
    for (const l of lines) {
      const n = l.split(',').map((s) => s.trim()).filter(Boolean).map(Number).filter((x) => !Number.isNaN(x))
      if (n.length >= 3) facing.push({ id, t: n[0] - J2000, lon: n[n.length - 2], lat: n[n.length - 1] })
    }
  } catch (e) {
    console.log(id, 'no orientation:', String(e).slice(0, 80))
  }
}
// How bright asteroids were while they turned, as telescopes on Earth measured it (DAMIT, CC BY 4.0): an end-to-end check of
// their shapes, rotations, and places. Of each fifth of the years, the longest night, as days since 2000 and brightness.
const LIGHT: Partial<Record<BodyId, number>> = { juno: 102, lutetia: 113, kleopatra: 1044 }
const light: { id: string; nights: [t: number, brightness: number][][] }[] = []
for (const [id, asteroid] of Object.entries(LIGHT).filter(([id]) => wanted(id))) {
  const lines = (await download(`https://damit.cuni.cz/projects/damit/light_curves/exportAllForAsteroid/${asteroid}/plaintext`)).toString().trim().split('\n').slice(1)
  const nights: [number, number][][] = []
  for (let i = 0; i < lines.length;) {
    const count = Number(lines[i++].trim().split(/\s+/)[0])
    // Days, which already leave out how long the light traveled, then brightness, and the way to the Sun and to the observer in au.
    const rows = lines.slice(i, i += count).map((l) => l.trim().split(/\s+/).map(Number))
    const [, , ...ways] = rows[0]
    // Lutetia was also watched by a spacecraft.
    const onEarth = Math.abs(Math.hypot(...[0, 1, 2].map((k) => ways[k] - ways[k + 3])) - 1) < 0.02
    const long = rows.at(-1)![0] - rows[0][0]
    if (onEarth && count >= 15 && long > 0.15 && long < 1.5) nights.push(rows.map(([jd, flux]) => [Number((jd - J2000).toFixed(5)), Number(flux.toPrecision(5))]))
  }
  const long = (night: [number, number][]) => night.at(-1)![0] - night[0][0]
  const [first, last] = [Math.min(...nights.map((n) => n[0][0])), Math.max(...nights.map((n) => n[0][0]))]
  const fifth = (night: [number, number][]) => Math.min(4, Math.floor(((night[0][0] - first) / (last - first)) * 5))
  light.push({ id, nights: [0, 1, 2, 3, 4].map((k) => nights.filter((n) => fifth(n) === k)).filter((all) => all.length).map((all) => all.reduce((a, b) => (long(b) > long(a) ? b : a)))
    .map((night) => night.filter((_, i) => i % Math.ceil(night.length / 25) === 0)) })
}
const before = only.length ? JSON.parse(await readFile(FILE, 'utf8')) as { positions: typeof positions; facing: typeof facing; light: typeof light } : { positions: [], facing: [], light: [] }
const others = <T extends { id: string }>(all: T[]) => all.filter(({ id }) => !wanted(id))
await writeFile(FILE, JSON.stringify({ positions: [...others(before.positions), ...positions], facing: [...others(before.facing), ...facing], light: [...others(before.light ?? []), ...light] }) + '\n')
console.log(positions.length, 'positions', facing.length, 'orientations of', new Set(facing.map((f) => f.id)).size, 'bodies')
