/**
 * Asteroids and Kuiper belt objects as dots: where JPL says each was on one day, and the places of the planets that pull
 * them, so that the browser can calculate the rest. Every orbit is first compared with a finer calculation over all
 * 150 years. The orbits that the fast way cannot follow are left out.
 * `node scripts/build-swarm.ts --drop lutetia` only takes out the dot of an asteroid that has become an object of its own.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { moonsOf, type BodyId } from '../src/bodies.ts'
import data from '../src/data/constants.json' with { type: 'json' }
import { J2000, type Vec3 } from '../src/ephemeris.ts'
import { EPOCH, advance, drift, stepAt, type Tugs } from '../src/swarm.ts'
import { AU_KM, SolarSystem, physical } from '../src/system.ts'
import { RANGE } from '../src/time.ts'
import { allCurves } from './curves.ts'
import { download, downloaded } from './download.ts'
import { CACHE, VECTORS, answer, horizons, parseState } from './horizons.ts'

const STEP = 60
const FINE = 5
/** The largest difference between the fast and the fine way that is accepted, km. */
const LIMIT = 1e6
/** The same for how uncertain JPL's orbit is between 1950 and 2100: a tenth of the distance from Earth to the Sun. */
const KNOWN = 1.5e7
/** In the belt and among the trojans, an orbit is taken without asking Horizons if the guess at that is below this, km. It is below 10,000 for all but 17. */
const SURE = KNOWN / 100
const DEG = Math.PI / 180

/** JPL's classes, see https://ssd.jpl.nasa.gov/tools/sbdb_query.html, and the faintest brightness (magnitude H) asked for. */
const GROUPS = [
  { id: 'belt', classes: 'IMB,MBA,OMB', brighter: 14 },
  { id: 'trojans', classes: 'TJN', brighter: 14 },
  { id: 'kuiper', classes: 'TNO' },
  { id: 'centaurs', classes: 'CEN' },
]

const system = new SolarSystem(allCurves())
const perDay = (gm: number) => (gm * 86400 ** 2) / AU_KM ** 3
const SUN = perDay(physical('sun')!.gm!)
const PLANETS = (['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as BodyId[]).map((id) => ({
  id, gm: perDay([id, ...moonsOf(id)].reduce((sum, b) => sum + (physical(b)!.gm ?? 0), 0)),
}))
/** Center of mass of a planet and its moons. */
const place = (id: BodyId, t: number) => system.curve(id).position(Math.max(RANGE.start, Math.min(RANGE.end, t))).map((x) => x / AU_KM)

function tugs(step: number, planets: typeof PLANETS, sun: number): Tugs {
  // The step nearest to the first or last day can begin outside our dates.
  const first = Math.floor((RANGE.start - EPOCH - STEP) / step)
  const count = Math.ceil((RANGE.end - EPOCH + STEP) / step) - first
  const pulls: number[] = []
  for (let k = first; k < first + count; k++) {
    const places = planets.map(({ id }) => place(id, EPOCH + (k + 0.5) * step))
    const all = [0, 1, 2].map((i) => places.reduce((sum, p, j) => sum + (planets[j].gm * p[i]) / Math.hypot(...p) ** 3, 0))
    pulls.push(...all, ...places.flat())
  }
  return { step, first, sun, gm: planets.map((p) => p.gm), pulls: Float64Array.from(pulls) }
}
// Mercury, Venus and Earth circle too fast for long steps. For whatever is far outside, they and the Sun act as one mass.
const [inner, outer] = [PLANETS.slice(0, 3), PLANETS.slice(3)]
const coarse = tugs(STEP, outer, SUN + inner.reduce((sum, p) => sum + p.gm, 0))
const fine = tugs(FINE, PLANETS, SUN)
/** The center of that mass, seen from the Sun, and its speed. */
const middle = (t: number) => [0, 1, 2].map((i) => inner.reduce((sum, p) => sum + (p.gm / coarse.sun) * place(p.id, t)[i], 0))
const shift = [...middle(EPOCH), ...middle(EPOCH + 0.5).map((x, i) => x - middle(EPOCH - 0.5)[i])]

if (process.argv[2] === '--drop') {
  const [bin, list, answers] = ['src/data/swarm.bin', 'src/data/swarm.json', 'tests/fixtures/swarm.json']
  const manifest = JSON.parse(await readFile(list, 'utf8')) as { steps: number; groups: { id: string; shown: number }[] }
  let truth = JSON.parse(await readFile(answers, 'utf8')) as { index: number }[]
  let file = await readFile(bin)
  const head = manifest.steps * (3 + 3 * outer.length) * 4
  for (const id of process.argv.slice(3) as BodyId[]) {
    const there = place(id, EPOCH)
    const far = (i: number) => Math.hypot(...there.map((x, k) => x - shift[k] - file.readFloatLE(head + i * 24 + k * 4))) * AU_KM
    const index = Array.from({ length: (file.length - head) / 24 }, (_, i) => i).filter((i) => far(i) < 1e4)
    if (index.length !== 1 || truth.some((t) => t.index === index[0])) throw new Error(`${id}: dots ${index}`)
    let end = 0
    const group = manifest.groups.find((g) => index[0] < (end += g.shown))!
    group.shown--
    console.log(`${id} was dot ${index[0]}, off by ${far(index[0]).toFixed(0)} km. ${group.id} has ${group.shown} left`)
    file = Buffer.concat([file.subarray(0, head + index[0] * 24), file.subarray(head + (index[0] + 1) * 24)])
    truth = truth.map((t) => (t.index > index[0] ? { ...t, index: t.index - 1 } : t))
  }
  await writeFile(bin, file)
  await writeFile(list, `${JSON.stringify(manifest, null, 1)}\n`)
  await writeFile(answers, `${JSON.stringify(truth)}\n`)
  process.exit()
}

type Row = { spk: string; name: string; epoch: number; e: number; a: number; i: number; om: number; w: number; ma: number; H: number; unsure: number }
async function rows(classes: string, brighter?: number): Promise<Row[]> {
  const fields = ['spkid', 'pdes', 'epoch', 'e', 'a', 'i', 'om', 'w', 'ma', 'H', 'sigma_ma', 'sigma_n']
  const q = new URLSearchParams({ fields: fields.join(), 'full-prec': 'true', 'sb-class': classes, ...(brighter && { 'sb-cdata': JSON.stringify({ AND: [`H|LT|${brighter}`] }) }) })
  const { data } = JSON.parse(String(await download(`https://ssd-api.jpl.nasa.gov/sbdb_query.api?${q}`))) as { data: (string | null)[][] }
  return data.map(([spk, name, ...n]) => {
    const [epoch, e, a, i, om, w, ma, H, sigmaMa, sigmaN] = n.map((x) => (x === null ? NaN : Number(x)))
    // A rough guess at one standard deviation, as if the errors of the place and of the speed along the orbit had nothing to do
    // with each other and the body was always where it is fastest. JPL's list has no more than that.
    const days = Math.max(epoch - J2000 - RANGE.start, RANGE.end - epoch + J2000)
    const unsure = a * AU_KM * DEG * Math.hypot(sigmaMa, sigmaN * days) * Math.sqrt((1 + e) / (1 - e))
    return { spk: String(spk), name: name!, epoch: epoch - J2000, e, a, i: i * DEG, om: om * DEG, w: w * DEG, ma: ma * DEG, H, unsure }
  })
}
/** Largest standard deviation of the place between 1950 and 2100 that Horizons gives, km. Kept for as long as JPL's orbit stays the same. */
const kept = `${CACHE}unsure.json`
const asked = new Map<string, number>(JSON.parse(await readFile(kept, 'utf8').catch(() => '[]')))
async function uncertainty({ spk, epoch, unsure }: Row) {
  const key = `${spk} ${epoch} ${unsure}`
  if (!asked.has(key)) {
    // Steps of half a year: close to the Sun, or after a planet has passed, it can rise and fall within a few years.
    const lines = await horizons({ ...VECTORS, VEC_TABLE: '1X', COMMAND: `DES=${spk};`, CENTER: '500@10', START_TIME: '1950-01-01', STOP_TIME: '2100-01-01', STEP_SIZE: '300' })
    const most = Math.max(...lines.map((l) => Math.hypot(...l.split(',').slice(5, 8).map(Number))))
    if (!(most > 0 && most < Infinity)) throw new Error(`Horizons does not say how certain ${spk} is: ${lines[0]}`)
    asked.set(key, most)
    await mkdir(CACHE, { recursive: true })
    // In two steps, so that a build that is stopped here does not lose the answers of an hour.
    await writeFile(`${kept}.part`, JSON.stringify([...asked]))
    await rename(`${kept}.part`, kept)
    if (asked.size % 100 === 0) console.log(`Horizons has said how certain ${asked.size} orbits are`)
  }
  return asked.get(key)!
}
/**
 * The orbits that are known well enough. For small bodies far away, the guess is mostly several times too high, because the errors of an orbit
 * cancel each other where the body was seen, but a planet that passes can also make it more than 100 times too low. So Horizons decides about
 * each of them, one after the other. That takes more than an hour, and again whenever JPL has moved all orbits to another day.
 */
async function certain(all: Row[], sure: number) {
  const good: Row[] = []
  for (const row of all) if (row.unsure < sure || (await uncertainty(row)) < KNOWN) good.push(row)
  return good
}
/** How many JPL knows, and when it was asked. */
async function known(classes: string) {
  const url = `https://ssd-api.jpl.nasa.gov/sbdb_query.api?${new URLSearchParams({ fields: 'spkid', limit: '1', 'sb-class': classes })}`
  const { count } = JSON.parse(String(await download(url))) as { count: number }
  return { known: count, asOf: (await downloaded(url)).toISOString().slice(0, 10) }
}

/** Place and speed on the day of the orbit. */
function stateOf({ e, a, i, om, w, ma }: Row) {
  let E = ma
  for (let k = 0; k < 60; k++) E -= (E - e * Math.sin(E) - ma) / (1 - e * Math.cos(E))
  const [n, r, f] = [Math.sqrt(SUN / a ** 3), 1 - e * Math.cos(E), Math.sqrt(1 - e * e)]
  const [x, y, u, v] = [a * (Math.cos(E) - e), a * f * Math.sin(E), (-a * n * Math.sin(E)) / r, (a * n * f * Math.cos(E)) / r]
  const p = [Math.cos(om) * Math.cos(w) - Math.sin(om) * Math.sin(w) * Math.cos(i), Math.sin(om) * Math.cos(w) + Math.cos(om) * Math.sin(w) * Math.cos(i), Math.sin(w) * Math.sin(i)]
  const q = [-Math.cos(om) * Math.sin(w) - Math.sin(om) * Math.cos(w) * Math.cos(i), -Math.sin(om) * Math.sin(w) + Math.cos(om) * Math.cos(w) * Math.cos(i), Math.cos(w) * Math.sin(i)]
  return Float64Array.from([...p.map((c, k) => c * x + q[k] * y), ...p.map((c, k) => c * u + q[k] * v)])
}

/** All bodies on the common day. The few orbits given for other days are calculated up to it. */
function start(all: Row[]) {
  const s = new Float64Array(all.length * 6)
  all.forEach((row, i) => {
    const one = stateOf(row)
    const k = stepAt(row.epoch, FINE)
    drift(one, 0, EPOCH + k * FINE - row.epoch, SUN)
    advance(one, k, 0, fine)
    s.set(one, i * 6)
  })
  return s
}

/** Two digits, never less than the value. */
const atMost = (x: number) => {
  const unit = 10 ** (Math.floor(Math.log10(x)) - 1)
  return Math.ceil(x / unit) * unit
}
const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
/** Whatever has a name in the app. Pluto's values come from elsewhere, but it has a number among the asteroids too. */
const named = new Set(['134340', ...Object.values(data.bodies).flatMap((b) => ('sbdb' in b ? [String(b.sbdb)] : []))])
const parts: Float32Array[] = []
const groups: object[] = []
const sample: { spk: string; index: number }[] = []
/** 2017 OF201 and 2010 WD81, always in the sample: known well, but with a guess above the limit. If one gets a card, take another one here and in the test. */
const MISJUDGED = ['54533005', '54689012']
let total = 0
for (const { id, classes, brighter } of GROUPS) {
  const all = await certain((await rows(classes, brighter)).filter((r) => r.unsure >= 0 && r.H < 99 && r.e < 1 && !named.has(r.name)
    && r.epoch > RANGE.start && r.epoch < RANGE.end).sort((a, b) => a.H - b.H), brighter ? SURE : 0)
  const s = start(all)
  const quick = s.map((x, i) => x - shift[i % 6])
  const worst = new Float64Array(all.length)
  for (const way of [-1, 1]) {
    const [slow, fast] = [s.slice(), quick.slice()]
    const last = stepAt(way < 0 ? RANGE.start : RANGE.end, STEP)
    for (let k = 0; k !== last;) {
      const next = k + way
      advance(slow, (k * STEP) / FINE, (next * STEP) / FINE, fine)
      advance(fast, k, next, coarse)
      k = next
      for (let i = 0; i < all.length; i++) {
        const miss = Math.hypot(slow[i * 6] - fast[i * 6], slow[i * 6 + 1] - fast[i * 6 + 1], slow[i * 6 + 2] - fast[i * 6 + 2]) * AU_KM
        worst[i] = Math.max(worst[i], Number.isNaN(miss) ? Infinity : miss)
      }
    }
  }
  const good = all.map((_, i) => i).filter((i) => worst[i] < LIMIT)
  const out = Float32Array.from(good.flatMap((i) => [...quick.subarray(i * 6, i * 6 + 6)]))
  parts.push(out)

  const place = (i: number): Vec3 => [out[i * 6], out[i * 6 + 1], out[i * 6 + 2]]
  const places = good.map((_, i) => place(i))
  const far = places.map((p) => Math.hypot(...p)).sort((a, b) => a - b)
  const years = good.map((i) => all[i].a ** 1.5).sort((a, b) => a - b)
  // Distance from each to the nearest other dot, for up to a thousand of them.
  const gap = (height: 0 | 1) => {
    const all = places.filter((_, i) => i % Math.ceil(places.length / 1000) === 0).map((p) =>
      places.reduce((least, q) => (q === p ? least : Math.min(least, Math.hypot(q[0] - p[0], q[1] - p[1], height * (q[2] - p[2])))), Infinity))
    return Number((quantile(all.sort((a, b) => a - b), 0.5) * AU_KM).toPrecision(2))
  }
  const misses = good.map((i) => worst[i]).sort((a, b) => a - b)
  const group = {
    id, shown: good.length, ...(await known(classes)),
    au: [quantile(far, 0.05), quantile(far, 0.95)].map((x) => Number(x.toPrecision(3))),
    years: [quantile(years, 0.05), quantile(years, 0.95)].map((x) => Number(x.toPrecision(3))),
    gapKm: gap(1), flatGapKm: gap(0), missKm: atMost(misses.at(-1)!),
  }
  groups.push(group)
  console.log(JSON.stringify(group), `left out: ${all.length - good.length}`, `faintest ${all[good.at(-1)!].H}`,
    `off by, km: half under ${quantile(misses, 0.5).toFixed(0)}, 95% under ${quantile(misses, 0.95).toFixed(0)}`)
  const every = Math.ceil(good.length / 9)
  good.forEach((k, i) => (i % every === 4 || MISJUDGED.includes(all[k].spk)) && sample.push({ spk: all[k].spk, index: total + i }))
  total += good.length
}

const pulls = Float32Array.from(coarse.pulls)
await writeFile('src/data/swarm.bin', Buffer.concat([pulls, ...parts].map((p) => Buffer.from(p.buffer, p.byteOffset, p.byteLength))))
await writeFile('src/data/swarm.json', `${JSON.stringify({ step: STEP, first: coarse.first, steps: pulls.length / (3 + 3 * outer.length), sun: coarse.sun, gm: coarse.gm, groups }, null, 1)}\n`)

// Independent answers for a few of them, for the tests, with JPL's own uncertainty (one standard deviation).
const days = [-18000, -9000.25, 5000.5, 9700, 22000.75, 36000]
const truth = []
for (const { spk, index } of sample) {
  const lines = await answer({ ...VECTORS, VEC_TABLE: '2XA', COMMAND: `DES=${spk};`, CENTER: '500@10', TLIST: days.map((d) => d + J2000).join(' '), TLIST_TYPE: 'JD' })
  for (const l of lines) {
    const { jd, p } = parseState(l)
    truth.push({ index, spk, t: jd - J2000, p, unsure: Math.round(Math.hypot(...l.split(',').slice(8, 11).map(Number))) })
  }
}
await writeFile('tests/fixtures/swarm.json', `${JSON.stringify(truth)}\n`)
console.log(`${total} bodies, ${truth.length} answers from Horizons to compare with`)
