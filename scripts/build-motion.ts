/**
 * How the stars move, for the travel through time: the speed of all those that binoculars show in one file, because then all of them move at
 * once, and for every star how far off its speed may be. From these, the moments that are marked on the way: who passes the Sun, and who is
 * the brightest star of the sky. Run it after data:faint.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync, gzipSync } from 'node:zlib'
import { LOST, MOST_YEARS, flowAt, flown, trust } from '../src/ages.ts'
import { STARS } from '../src/bodies.ts'
import catalog from '../src/data/catalog.json' with { type: 'json' }
import index from '../src/data/faint.json' with { type: 'json' }
import { cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { FLAGS, MIDDLE, MOTION, TILE, doubtOf, paceStep, stepOfDoubt, writeColumns } from '../src/faint-files.ts'
import { namesOf, unpackTile } from '../src/faint.ts'
import { PARSEC_LY, SOURCES } from '../src/star-files.ts'
import { NOWHERE, PACE, POLE, readStars } from '../src/stars.ts'
import { add, dot, length, scale, sub, unit } from '../src/system.ts'
import { brightPlaces } from './bright-sources.ts'
import { gaiaJob, paper, type Row } from './download.ts'
import { faintPlaces } from './faint-sources.ts'

/** km/s for one thousandth of an arcsecond per year at a distance of a thousand parsecs. */
const ACROSS = 4.740470463
/** The largest error that is accepted for the speed on a card. */
const GOOD_KMS = 2
/** Speeds in HYG come without an error. Where Gontcharov 2006 has the same star, nine in ten are within 4.7 km/s of that, and half are within 0.5. */
const OLD_KMS = 3
/**
 * If the error of the speed only makes a star come a little early or late, by less than this share of the time, its way is still known.
 * Without this, nobody could be sure of a star that passes close to the Sun.
 */
const EARLY = 0.05
/** Where something disturbs the measurement, the errors are several times larger than they say. Only for those that Gaia's third release does not have. */
const DISTURBED = 3

const read = async (name: string) => new Uint8Array(await readFile(`src/data/${name}`))
const table = readStars((await read('stars.bin')).buffer, (await read('distances.bin')).buffer)
const tiles = await Promise.all(index.first.map(async (_, key) => unpackTile(new Uint8Array(gunzipSync(await read(`faint/tile-${key}.bin`))).buffer)))

interface Star { /** Its number, counted like in sky.ts. */ at: number; id: string; name: string; place: Vec3; way: Vec3; /** From 10 parsecs away. */ magnitude: number; /** Of its speed toward us or away, km/s. */ off: number; error: number; disturbed: boolean; /** By how much two measurements of its motion across the sky disagree, thousandths of an arcsecond per year. */ jump: number; /** Of all of its speed, as a step. */ doubt: number }
const three = (list: ArrayLike<number>, i: number): Vec3 => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]]
const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]

// ---- speeds toward us or away ------------------------------------------------------------
const rows: Map<string, Row> = await faintPlaces()
const idOf = (tile: (typeof tiles)[number], i: number) => String((BigInt(tile.high[i]) << 32n) | BigInt(tile.low[i]))
const isGood = (r: Row) => Boolean(r.rv) && +r.rv_error <= GOOD_KMS && Math.abs(+r.rv) < 500
/** What is not good enough for a card can still say where a star roughly was. */
const silent = tiles.flatMap((tile) => Array.from(tile.hip, (_, i) => idOf(tile, i))).filter((id) => !rows.get(id)!.rv).sort()
const older = new Map<string, Row>()
for (let i = 0; i < silent.length; i += 1500) {
  for (const r of await gaiaJob(`SELECT n.source_id, n.angular_distance, g.radial_velocity, g.radial_velocity_error, g.phot_g_mean_mag AS mag FROM gaiadr4.dr3_neighbourhood AS n JOIN gaiadr3.gaia_source AS g ON g.source_id = n.dr3_source_id WHERE n.source_id IN (${silent.slice(i, i + 1500).join(', ')}) AND g.radial_velocity IS NOT NULL`)) {
    // Of two that are close to each other, the one that is as bright.
    if (Math.abs(+r.mag - +rows.get(r.source_id)!.mag) < 0.5) older.set(r.source_id, r)
  }
}
/** How the third release has the motion of those that something disturbs, mostly a companion. For HD 7977, the two are 25 times farther apart than their errors say. */
const third = new Map<string, Row>()
const disturbed = tiles.flatMap((tile) => Array.from(tile.hip, (_, i) => i).filter((i) => tile.flags[i] & (FLAGS.unclear | FLAGS.rough)).map((i) => idOf(tile, i))).sort()
for (let i = 0; i < disturbed.length; i += 1500) {
  for (const r of await gaiaJob(`SELECT n.source_id, n.angular_distance, g.pmra, g.pmdec, g.phot_g_mean_mag AS mag FROM gaiadr4.dr3_neighbourhood AS n JOIN gaiadr3.gaia_source AS g ON g.source_id = n.dr3_source_id WHERE n.source_id IN (${disturbed.slice(i, i + 1500).join(', ')}) AND g.pmra IS NOT NULL`)) {
    if (Math.abs(+r.mag - +rows.get(r.source_id)!.mag) < 0.5) third.set(r.source_id, r)
  }
}
/** Hipparcos saw the bright stars for three years, in which a companion can mislead it. Tycho-2 has compared places a century apart. */
const century = new Map((await gaiaJob('SELECT hip, pm_ra, pm_de, e_pm_ra, e_pm_de FROM public.tycho2 WHERE hip IS NOT NULL AND vt_mag < 8 AND pm_ra IS NOT NULL')).map((r) => [+r.hip, r]))
const good = [...rows.values()].filter(isGood)
/** How fast stars usually come closer or move away. Without a measurement, nobody can say more. */
const SPREAD = Math.sqrt(good.reduce((sum, r) => sum + (+r.rv) ** 2, 0) / good.length)
console.log(`${older.size} of ${silent.length} speeds that the fourth release lacks are in the third. Usual speed toward us or away: ${SPREAD.toFixed(1)} km/s`)

/** What telescopes on the ground have measured, put together by Gontcharov 2006: above all for the brightest stars, for which Gaia is too sensitive. By their number in Hipparcos. */
const ground = new Map((await paper('III/252/table8', ['HIP', 'RV', 'e_RV'])).filter((r) => /^\d+$/.test(r[0]) && r[1] && r[2]).map(([hip, away, off]) => [+hip, { away: +away, off: Math.max(0.1, +off) }]))

const stars: Star[] = []
/** For the stars that the eye sees. */
const errors = new Map((await brightPlaces()).filter((r) => r.radial_velocity && +r.radial_velocity_error <= GOOD_KMS).map((r) => [+r.hip, +r.radial_velocity_error]))
const hips = new Map<number, number>([...catalog.stars, ...catalog.named].map((r) => [+r[0], +r[1]]))
const named = new Map(STARS.map((s) => [s.at, s]))
const letters = new Map(catalog.stars.map((r) => [+r[0], r]))
/** For a star with its motion from Hipparcos, by how much Tycho-2 disagrees beyond its own error. */
function apart(at: number, hip = 0) {
  const old = century.get(hip)
  if (!old || SOURCES[table.source[at]] !== 'hipparcos') return 0
  const [place, way] = [three(table.place, at), three(table.way, at)]
  const [there, ly] = [unit(place), length(place)]
  const toEast = unit(cross(POLE, there))
  const [east, north] = [toEast, cross(there, toEast)].map((axis) => ((dot(way, axis) / 50) * 1000 * PARSEC_LY) / ACROSS / ly)
  return Math.sqrt(Math.max(0, (east - +old.pm_ra) ** 2 + (north - +old.pm_de) ** 2 - (+old.e_pm_ra) ** 2 - (+old.e_pm_de) ** 2))
}
for (let at = 0; at < table.count; at++) {
  const [s, row] = [named.get(at), letters.get(at)]
  const number = hips.get(at)
  const place = three(table.place, at)
  // Their own gravity stretches the light of white dwarfs, so that they seem to race away. Van Maanen's Star has 263 km/s in every old catalog.
  const dwarf = table.older[at] > 0 && table.look[at * 2] > 10_000 && table.look[at * 2 + 1] < 900
  const [measured, there] = [dwarf ? { away: 0, off: SPREAD } : table.older[at] ? ground.get(number ?? 0) : undefined, unit(place)]
  const way = three(table.way, at).map((x) => x / 50) as Vec3
  stars.push({
    at, id: s?.id ?? (number ? `hip-${number}` : row ? `${row[2] ? `hr-${row[2]}` : ''}` : ''), name: s?.name ?? '', place, magnitude: table.look[at * 2] / 1000,
    way: measured ? add(way, scale(there, measured.away - dot(way, there))) : way,
    off: measured ? measured.off : table.older[at] === 2 ? SPREAD : table.older[at] ? OLD_KMS : errors.get(number ?? 0) ?? GOOD_KMS, error: table.error[at], disturbed: false, jump: apart(at, number), doubt: 0,
  })
}
console.log(`Of ${table.count} stars for the eye, ${stars.filter((_, i) => table.older[i] && ground.has(hips.get(i) ?? 0)).length} have their speed from the ground`)
const count = { good: 0, rough: 0, older: 0, ground: 0, none: 0 }
for (const [key, tile] of tiles.entries()) for (let i = 0; i < tile.table.count; i++) {
  const place = three(tile.table.place, i)
  const [r, id] = [rows.get(idOf(tile, i))!, idOf(tile, i)]
  let off = +r.rv_error
  let away = isGood(r) ? +r.rv : 0
  if (isGood(r)) count.good++
  else {
    const [speed, error, from] = r.rv ? [+r.rv, +r.rv_error, 'rough' as const] : older.has(id) ? [+older.get(id)!.radial_velocity, +older.get(id)!.radial_velocity_error, 'older' as const]
      : ground.has(tile.hip[i]) ? [ground.get(tile.hip[i])!.away, ground.get(tile.hip[i])!.off, 'ground' as const] : [0, Infinity, 'none' as const]
    if (error < SPREAD && Math.abs(speed) < 500) {
      away = speed
      off = error
      count[from]++
    } else {
      off = SPREAD
      count.none++
    }
  }
  const [there, ly] = [unit(place), length(place)]
  const toEast = unit(cross(POLE, there))
  // The tiles have the same speeds, rounded.
  const way = add(scale(there, away), scale(add(scale(toEast, +r.pmra), scale(cross(there, toEast), +r.pmdec)), (ACROSS * ly) / PARSEC_LY / 1000))
  const wrong = length(sub(way, three(tile.table.way, i).map((x) => x / 50) as Vec3))
  if (isGood(r) && wrong > 0.02 + length(way) / 1000) throw new Error(`The speed of ${id} is not that of its tile, by ${wrong} km/s`)
  const host = (index.hosts as unknown as Record<string, string[]>)[key * TILE + i]?.[0]
  const { id: link, name } = namesOf(tile, i, host)
  stars.push({ at: table.count + key * TILE + i, id: link, name, place, way, magnitude: tile.table.look[i * 2] / 1000, off, error: tile.table.error[i], disturbed: Boolean(tile.flags[i] & (FLAGS.unclear | FLAGS.rough)), jump: third.has(id) ? Math.hypot(+r.pmra - +third.get(id)!.pmra, +r.pmdec - +third.get(id)!.pmdec) : 0, doubt: 0 })
}
console.log('Speeds of the stars for binoculars:', count)

// ---- how far off each may be -------------------------------------------------------------
for (const [n, s] of stars.entries()) {
  const [ly, v] = [Math.hypot(...s.place), Math.hypot(...s.way)]
  const toward = v ? Math.abs(s.place.reduce((sum, x, k) => sum + x * s.way[k], 0)) / ly / v : 1
  const aside = Math.sqrt(Math.max(0, 1 - toward * toward))
  const worse = s.disturbed ? DISTURBED : 1
  // The motion across the sky has about the same error as the parallax, once per year, and the distance has one, too.
  const across = Math.hypot(worse * s.error * v * aside, worse * s.error * ACROSS, (s.jump * ACROSS * ly) / PARSEC_LY / 1000)
  const [along, beside] = [Math.hypot(worse * s.off * toward, across * aside), Math.hypot(worse * s.off * aside, across * toward)]
  const doubt = along < EARLY * v ? beside : Math.hypot(along, beside)
  // Those of the stars that the eye sees were whole numbers of fiftieths of a km/s.
  s.doubt = stepOfDoubt(n < table.count ? Math.hypot(doubt, 0.01) : doubt)
  // A fast star needs steps that reach that far.
  while (Math.max(...s.way.map(Math.abs)) / paceStep(s.doubt) >= MIDDLE - 1) s.doubt++
  s.way = s.way.map((x) => Math.round(x / paceStep(s.doubt)) * paceStep(s.doubt)) as Vec3
}
const half = doubtOf(middle(stars.map((s) => s.doubt)))
console.log(`Half of the speeds are right to within ${half.toFixed(2)} km/s`)

// ---- the files ---------------------------------------------------------------------------
for (const [name, some] of [['naked', stars.slice(0, table.count)], ['motion', stars.slice(table.count)]] as const) {
  const [x, y, z] = [0, 1, 2].map((k) => some.map((s) => Math.round(s.way[k] / paceStep(s.doubt)) + MIDDLE))
  const packed = gzipSync(writeColumns(MOTION, some.length, { x, y, z, doubt: some.map((s) => s.doubt) }), { level: 9 })
  await writeFile(`src/data/faint/${name}.bin`, packed)
  console.log(name, packed.length, 'bytes')
}

// ---- moments -----------------------------------------------------------------------------
const known = stars.filter((s) => Math.hypot(...s.place) < NOWHERE / 2).map((s) => ({ ...s, pace: s.way.map((x) => x * 50 * PACE) as Vec3 }))
type Known = (typeof known)[number]
const at = (s: Known, years: number) => Math.hypot(...flown(flowAt(years * 365.25), s.place, s.pace))
const shown = (s: Known, years: number, ly: number) => trust(doubtOf(s.doubt) * 50 * PACE, years, ly)
const brightness = (s: Known, ly: number) => s.magnitude + 5 * Math.log10(ly / PARSEC_LY / 10)

const STEP = 10_000
/** Those that pass within a parsec are marked. The closest star of today is a third farther away. */
const CLOSE_LY = PARSEC_LY
interface Pass { s: Known; years: number; ly: number }
const passes: Pass[] = []
/** The brightest star at each step. Null where one that is not known well enough could be brighter. */
const first: ({ s: Known; magnitude: number } | null)[] = []
const steps = Array.from({ length: 2 * MOST_YEARS / STEP + 1 }, (_, i) => i * STEP - MOST_YEARS)
const seen = steps.map(() => ({ eye: 0, near: 0, all: 0 }))
const flat = new Float64Array(known.length * 8)
known.forEach((s, i) => flat.set([...s.place, ...s.pace, s.magnitude, doubtOf(s.doubt) * 50 * PACE], i * 8))
const before = new Float64Array(known.length).fill(Infinity), earlier = new Float64Array(known.length).fill(Infinity)
for (const [n, years] of steps.entries()) {
  const { place: a, pace: b } = flowAt(years * 365.25)
  let [best, brightest, rival] = [-1, Infinity, Infinity]
  for (let i = 0, k = 0; i < known.length; i++, k += 8) {
    let sum = 0
    for (let row = 0; row < 9; row += 3) sum += (a[row] * flat[k] + a[row + 1] * flat[k + 1] + a[row + 2] * flat[k + 2] + b[row] * flat[k + 3] + b[row + 1] * flat[k + 4] + b[row + 2] * flat[k + 5]) ** 2
    const ly = Math.sqrt(sum)
    if (before[i] < earlier[i] && before[i] <= ly && before[i] < 12) passes.push({ s: known[i], years: years - STEP, ly: before[i] })
    earlier[i] = before[i]
    before[i] = ly
    const magnitude = flat[k + 6] + 5 * Math.log10(ly / PARSEC_LY / 10)
    if (trust(flat[k + 7], years, ly) < 0.5) {
      rival = Math.min(rival, magnitude)
      continue
    }
    seen[n].all++
    if (ly < 100) seen[n].near++
    if (magnitude < 6.5) seen[n].eye++
    if (magnitude < brightest) [best, brightest] = [i, magnitude]
  }
  first.push(rival < brightest ? null : { s: known[best], magnitude: brightest })
}
/** Down to a hundred years. */
const closest = ({ s, years }: Pass): Pass => {
  let [a, b] = [years - STEP, years + STEP]
  while (b - a > 100) { const [c, d] = [a + (b - a) / 3, b - (b - a) / 3]; if (at(s, c) < at(s, d)) b = d; else a = c }
  return { s, years: (a + b) / 2, ly: at(s, (a + b) / 2) }
}
const close = passes.map(closest).filter(({ s, years, ly }) => Math.abs(years) > 1000 && Math.abs(years) < MOST_YEARS - STEP && shown(s, years, ly) > 0.5).sort((a, b) => a.ly - b.ly)
console.log(`Closer than 5 light-years: ${close.filter((c) => c.ly < 5).length}`)
console.log(close.slice(0, 16).map(({ s, years, ly }) => `${s.name || s.id} ${ly.toFixed(2)} ly, ${(years / 1e6).toFixed(3)} My, ${doubtOf(s.doubt).toFixed(4)} km/s, now ${Math.hypot(...s.place).toFixed(0)} ly, ${Math.hypot(...s.way).toFixed(0)} km/s, m ${brightness(s, ly).toFixed(1)}`).join('\n'))
const reigns: { s: Known | null; from: number; to: number; peak: number; magnitude: number }[] = []
for (const [n, one] of first.entries()) {
  const { s, magnitude } = one ?? { s: null, magnitude: 0 }
  const now = reigns.at(-1)
  if (now?.s !== s) reigns.push({ s, from: steps[n], to: steps[n], peak: steps[n], magnitude })
  else { now.to = steps[n]; if (magnitude < now.magnitude) Object.assign(now, { peak: steps[n], magnitude }) }
}
console.log(reigns.map((r) => `${(r.from / 1e6).toFixed(2)} to ${(r.to / 1e6).toFixed(2)}: ${r.s ? `${r.s.name || r.s.id} up to ${r.magnitude.toFixed(1)} at ${(r.peak / 1e6).toFixed(2)}, ${doubtOf(r.s.doubt).toFixed(3)} km/s` : 'not known'}`).join('\n'))
const show = [0, 1, 2, 3, 4, 5].flatMap((x) => (x ? [x, -x] : [0])).map((my) => { const s = seen[Math.round((my * 1e6 + MOST_YEARS) / STEP)]; return `${my}: ${s.eye} for the eye, ${s.near} within 100 ly, ${s.all} in all` })
console.log(`Shown, by millions of years, at most ${LOST * 100}% off:\n${show.join('\n')}`)


/** Only a real peak counts, and not where the next star takes over or the time ends. One for each star: when it is at its best. */
const peaks = reigns.filter((r): r is typeof r & { s: Known } => r.s !== null).filter((r) => r.from < r.peak && r.peak < r.to).sort((a, b) => a.magnitude - b.magnitude).filter((r, i, all) => all.findIndex((o) => o.s === r.s) === i)
const numbers = new Map(known.map((s) => [s, s.at]))
const moments = {
  /** Who passes the Sun, with only the closest of those that travel together: its number, the year from now, and how close, light-years. */
  passes: close.filter((c) => c.ly < CLOSE_LY && !close.some((o) => o.ly < c.ly && Math.abs(o.years - c.years) < 5000 && Math.abs(o.ly - c.ly) < 0.3)).map(({ s, years, ly }) => [numbers.get(s)!, Math.round(years / 1000) * 1000, +ly.toFixed(2)]).sort((a, b) => a[1] - b[1]),
  /** Who is the brightest star of the sky at its best: its number, the year from now, and its magnitude. */
  peaks: peaks.map((r) => [numbers.get(r.s)!, r.peak, +r.magnitude.toFixed(1)]).sort((a, b) => a[1] - b[1]),
  /** Who is the brightest star from which year on, or -1 where that is not known well enough. */
  brightest: reigns.map((r) => [r.from, r.s ? numbers.get(r.s)! : -1]),
  /** How many the eye sees from here five million years ago, today, and in five million years, as far as they are known. */
  eye: [seen[0].eye, seen[seen.length >> 1].eye, seen.at(-1)!.eye],
  /** How many are within 100 light-years today, and how many of those still are in five million years, also of those whose way is not known well. */
  near: [seen[seen.length >> 1].near, known.filter((s) => Math.hypot(...s.place) < 100 && at(s, MOST_YEARS) < 100).length],
  /** Of those among them that only binoculars show today, if they have more than a long number. */
  names: {} as Record<number, string>,
}
for (const n of [...moments.passes.map(([n]) => n), ...moments.peaks.map(([n]) => n), ...moments.brightest.map(([, n]) => n).filter((n) => n >= 0)]) {
  const { name } = stars[n]
  if (n >= table.count && !name.startsWith('Gaia')) moments.names[n] = name
}
await writeFile('src/data/moments.json', `${JSON.stringify(moments)}\n`)
console.log(`${moments.passes.length} passes, ${moments.peaks.length} peaks, ${moments.brightest.length} times with another brightest star`)
