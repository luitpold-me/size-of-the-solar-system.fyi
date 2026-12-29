/**
 * The stars that binoculars show, all neighbors within 100 light-years down to magnitude 13, and those that come close enough within five
 * million years. None of them is in stars.bin, whose stars the eye can see.
 *
 * Everything here is from Gaia, Hipparcos, and other catalogs that are free for non-commercial use, and nothing from HYG: stars.bin only says
 * which stars are there already. dots.bin has a dot for each star, the tiles everything else, and the blocks lead from the numbers of
 * Hipparcos and Henry Draper to a star.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import catalog from '../src/data/catalog.json' with { type: 'json' }
import estimates from '../src/data/estimates.json' with { type: 'json' }
import { OBLIQUITY } from '../src/elements.ts'
import type { SourceId } from '../src/facts.ts'
import { BLOCK, DETAILS, DOTS, FLAGS, KINDS, NOBODY, SIGNS, TILE, colorOf, distanceOf, radiusOf, stepOfColor, stepOfDistance, stepOfRadius, writeColumns, type Column, type Kind } from '../src/faint-files.ts'
import { signsOf } from '../src/sorts.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { NOWHERE, PACE, readStars } from '../src/stars.ts'
import { LY_KM } from '../src/system.ts'
import { paper, type Row } from './download.ts'
import { BRIGHT, NEAR_MAS, YEARS_M, describe, faintPlaces, trusted } from './faint-sources.ts'
import { calledThere, planetsOf } from './planets.ts'
import { LIMIT, RAD, SUN_KM, alike, belongs, constellationOf, fits, gravityOf, lookOf, looks, match, pairs, share, shineAt, type Entry, type Placed } from './sizes.ts'
import { heatOf } from './suns.ts'

/** The year for which Gaia's fourth release gives all places. */
const YEAR = 2017.5
/** km/s for a thousandth of an arcsecond per year at a distance of a thousand parsecs. */
const ACROSS = 4.740470463
/** Parsecs in a million years, for 1 km/s. */
const PARSECS = 1.022712
const FOLDER = 'src/data/faint/'
/** Too many for Math.max. */
const most = (values: number[]) => values.reduce((a, b) => Math.max(a, b), -Infinity)

// ---- which stars -------------------------------------------------------------------------
interface Star extends Placed { row: Row; ly: number; error: number; speed: number | null; bpRp: number | null; /** B-V, if Hipparcos has to say it. */ color?: number }
/** Distance, and how far off it may be. The archive knows how much too small its parallaxes are, a few hundredths of a thousandth of an arcsecond, once it has been asked. */
const farOf = (row: Row) => {
  const mas = +row.parallax - +(row.tentative_parallax_bias || 0)
  return { ly: (1000 / mas) * PARSEC_LY, error: +row.parallax_error / mas }
}
const all = [...(await faintPlaces()).values()].map((row, at): Star => {
  const [east, north, dec] = [+row.pmra, +row.pmdec, +row.dec * RAD]
  const back = ((2000 - YEAR) * RAD) / 3.6e6
  return {
    at, row, bpRp: row.bp && row.rp ? +row.bp - +row.rp : null, mag: +row.mag, east, north, ra: +row.ra * RAD + (east * back) / Math.cos(dec), dec: dec + north * back,
    ...farOf(row), speed: row.rv && +row.rv_error <= 2 && Math.abs(+row.rv) < 500 ? +row.rv : null,
  }
})
const hipparcos = (await paper('I/239/hip_main', ['HIP', 'HD', 'Vmag', 'B-V', '_RAJ2000', '_DEJ2000'])).filter((r) => r[4])
  .map(([hip, hd, mag, color, ra, dec]) => ({ hip: +hip, hd: +hd, ra: +ra * RAD, dec: +dec * RAD, mag: mag === '' ? undefined : +mag, color: color === '' ? null : +color }))
const closest = (_: Placed, __: Entry, away: number) => away
/** Numbers of the stars that are there already. The faint companion of one must not get its number. */
const [oldHip, oldHd] = [1, 3].map((k) => new Set([...catalog.stars, ...catalog.named].map((r) => +r[k])))

/** Medians of something by color, in steps of so much, where there are enough stars. In between it is a straight line, and beyond it stays the same. */
function middles(of: { x: number; y: number }[], step: number, least: number) {
  const bins = new Map<number, number[]>()
  for (const { x, y } of of) {
    const bin = Math.round(x / step)
    const list = bins.get(bin)
    if (list) list.push(y)
    else bins.set(bin, [y])
  }
  const known = [...bins].filter(([, list]) => list.length >= least).map(([bin, list]) => [bin * step, share(list, 0.5)]).sort((a, b) => a[0] - b[0])
  return { known, at(x: number) {
    const next = known.findIndex(([at]) => at >= x)
    if (next <= 0) return (next ? known.at(-1)! : known[0])[1]
    const [[a, low], [b, high]] = [known[next - 1], known[next]]
    return low + ((high - low) * (x - a)) / (b - a)
  } }
}

/** Magnitude for the eye minus Gaia's, by color, as in the documentation of its third release. */
const lessThanGaia = (x: number) => 0.02704 - 0.01424 * x + 0.2156 * x ** 2 - 0.01426 * x ** 3
/** Redder than this, the formula makes stars too faint, in the end by several magnitudes. What Hipparcos has for such stars counts there. */
const RED = 2.2
{
  const seen = hipparcos.filter((r) => r.mag !== undefined)
  const reds = all.filter((s) => s.bpRp! > RED)
  const found = match('Red stars in Hipparcos', reds, seen, 2000, 3, closest)
  const red = middles(reds.flatMap((s) => { const e = found.get(s.at); return e ? [{ x: s.bpRp!, y: e.mag! - +s.row.mag }] : [] }), 0.4, 40)
  console.log(`V minus G for red stars: ${red.known.map(([x, y]) => `${x.toFixed(1)} -> ${y.toFixed(2)}`).join(', ')}, and ${lessThanGaia(RED).toFixed(2)} where the formula ends`)
  for (const s of all) if (s.bpRp !== null) s.mag += s.bpRp > RED ? red.at(s.bpRp) : lessThanGaia(s.bpRp)
  // Gaia has no color for a few hundred. Where nobody else has one, they are left out. All others take part, or a companion would get that of the
  // brighter star.
  const other = match('Colors from Hipparcos', all, seen.filter((r) => r.color !== null), 2000, 3, alike)
  for (const s of all) {
    const e = s.bpRp === null && other.get(s.at)
    // With the entry of a star that is there already, it is that star.
    if (e && !oldHip.has(e.hip)) [s.mag, s.color] = [e.mag!, e.color!]
  }
}
/** Whether it comes so close that the eye can see it, or closer than five light-years to the Sun. */
function visits({ ly, mag, east, north, speed }: Star) {
  if (speed === null) return false
  const pc = ly / PARSEC_LY
  const across = (ACROSS * Math.hypot(east, north) * pc) / 1000
  const time = Math.max(-YEARS_M, Math.min(YEARS_M, (-pc * speed) / (speed ** 2 + across ** 2) / PARSECS)) * PARSECS
  const least = Math.hypot(pc + speed * time, across * time)
  return least * PARSEC_LY < 5 || mag + 5 * Math.log10(least / pc) < 6.5
}
const near = all.filter((s) => (s.bpRp !== null || s.color !== undefined) && s.error > 0 && s.error < 0.1 && (+s.row.mag < BRIGHT || +s.row.parallax >= NEAR_MAS || visits(s)))
const wanted = await trusted(near)
console.log(`${all.length} stars from Gaia, ${wanted.length} wanted: ${wanted.filter((s) => +s.row.mag >= BRIGHT && +s.row.parallax >= NEAR_MAS).length} of them as faint neighbors, ${wanted.filter((s) => +s.row.mag >= BRIGHT && +s.row.parallax < NEAR_MAS).length} because they come close`)

const read = async (name: string) => new Uint8Array(await readFile(`src/data/${name}`)).buffer
const table = readStars(await read('stars.bin'), await read('distances.bin'))
const upright = ([x, y, z]: ArrayLike<number> & Iterable<number>) => [x, y * Math.cos(OBLIQUITY) - z * Math.sin(OBLIQUITY), y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY)]
const flat = ([x, y, z]: number[]) => [x, y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), z * Math.cos(OBLIQUITY) - y * Math.sin(OBLIQUITY)]
/** The stars that are there already, also those that are only a direction. */
const bright = Array.from({ length: table.count }, (_, at): Placed & { ly: number } => {
  const [p, v] = [table.place, table.way].map((list) => upright(list.subarray(at * 3, at * 3 + 3)))
  const ly = Math.hypot(...p)
  const [ra, dec] = [(Math.atan2(p[1], p[0]) + 2 * Math.PI) % (2 * Math.PI), Math.asin(p[2] / ly)]
  const motion = (way: number[]) => (((v[0] * way[0] + v[1] * way[1] + v[2] * way[2]) * PACE) / ly / RAD) * 3.6e6
  return { at, ra, dec, ly, mag: table.magnitude[at] / 1000, east: motion([-Math.sin(ra), Math.cos(ra), 0]), north: motion([-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)]) }
})
const there = match('Seen with the eye', bright, wanted, 2000, 120, (star, entry, away) => {
  const off = Math.abs(entry.mag - star.mag)
  // HYG has the fast ones up to a minute of arc from where they were in 2000, but the distance gives them away.
  if (away > 10 && !(star.ly < 400 && Math.abs(entry.ly / star.ly - 1) < 0.03)) return null
  // The brightest stars are hard for Gaia, the light of two can be that of one in the older catalogs, and red giants like R Doradus change a lot.
  return off > (entry.bpRp! > 3 ? 4 : away < 1 ? 3 : star.mag < 4 ? 2 : 1.2) ? null : Math.min(away, 10) / 6 + off + (star.ly < NOWHERE / 2 ? Math.min(1, Math.abs(entry.ly / star.ly - 1)) : 0)
})
const taken = new Set(there.values())
const stars = wanted.filter((s) => !taken.has(s)).sort((a, b) => (BigInt(a.row.source_id) < BigInt(b.row.source_id) ? -1 : 1))
console.log(`${stars.length} stars that are not in stars.bin`)
await describe(stars.map((s) => s.row))
{
  // Those that are shown are counted from 0, and all others after them.
  const ours = new Set(stars)
  ;[...stars, ...all.filter((s) => !ours.has(s))].forEach((s, i) => { s.at = i })
  for (const s of stars) Object.assign(s, farOf(s.row))
}
/**
 * Everybody who can have a number, planets, or an entry in another catalog. Without the brighter star of a pair among them, its companion would
 * get what belongs to that one.
 */
const everybody: Placed[] = [...all, ...bright.filter((s) => !there.has(s.at)).map((s, i) => ({ ...s, at: all.length + i }))]

// ---- numbers and types -------------------------------------------------------------------
const hips = match('Hipparcos', everybody, hipparcos, 2000, 10, alike)
/** Two of its entries are swapped: Eta Carinae and its neighbor. */
const SWAPPED: Record<string, string> = { 93308: '303308', 303308: '93308' }
const draper = (await paper('IV/25/tyc2_hd', ['HD', 'SpType', 'n_HD', 'n_TYC', '_RA', '_DE'])).filter((r) => r[4])
const typesOf = new Map(draper.map(([hd, type]) => [hd, type.trim()]))
const drapers = match('Henry Draper', everybody, draper.map(([found, , , , ra, dec]) => { const hd = SWAPPED[found] ?? found; return { hd: +hd, type: typesOf.get(hd)!, ra: +ra * RAD, dec: +dec * RAD } }), 2000, 5, alike)
/** Where Hipparcos has the stars of Henry Draper. In the other list, some numbers stand for a neighbor. */
const drapersIn = new Map(hipparcos.filter(({ hd }) => hd).map((h) => [h.hd, h]))
const isElsewhere = (s: Star, hd: number) => { const h = drapersIn.get(hd); return h !== undefined && Math.hypot((h.ra - s.ra) * Math.cos(s.dec), h.dec - s.dec) > (30 / 3600) * RAD }
const hipOf = (s: Star) => { const hip = hips.get(s.at)?.hip ?? 0; return oldHip.has(hip) ? 0 : hip }
/** Two stars can share a number of Henry Draper. Then the brighter one has it. */
const hdOf = new Map<number, number>()
{
  const owners = new Map<number, Star>()
  for (const s of stars) {
    const hd = drapers.get(s.at)?.hd || hips.get(s.at)?.hd
    if (hd && isElsewhere(s, hd)) console.log(`HD ${hd} is not ${s.row.source_id}, magnitude ${s.mag.toFixed(1)}, but ${drapersIn.get(hd)!.hip} in Hipparcos, magnitude ${drapersIn.get(hd)!.mag}`)
    else if (hd && !oldHd.has(hd) && !(owners.get(hd)?.mag! <= s.mag)) owners.set(hd, s)
  }
  for (const [hd, s] of owners) hdOf.set(s.at, hd)
}
/** That of its own number: a companion without one would only have the type of the brighter star. */
const typeOf = (s: Star) => { const entry = drapers.get(s.at); return entry && hdOf.get(s.at) === entry.hd ? entry.type : '' }

/** B-V, by which stars are colored here, from Gaia's color: the middle of what Hipparcos has for the stars of that color. */
const blueness = middles(stars.flatMap((s) => { const color = hips.get(s.at)?.color; return s.bpRp !== null && typeof color === 'number' ? [{ x: s.bpRp, y: color }] : [] }), 0.05, 20)
const blue = (s: Star) => (s.bpRp === null ? s.color! : blueness.at(s.bpRp))
console.log(`B-V from Gaia's color: ${blueness.known.filter((_, i) => i % 8 === 0).map(([x, y]) => `${x.toFixed(2)} -> ${y}`).join(', ')}, up to ${blueness.known.at(-1)}`)

// ---- sizes, by the rules of build-catalog.ts ---------------------------------------------
const [DOUBLE, DOUBTFUL] = [2, 4]
const jmmc = match('JMMC', everybody, (await paper('II/346/jsdc_v2', ['Vmag', 'LDD', 'e_LDD', 'CalFlag', '_RAJ2000', '_DEJ2000'])).filter((r) => +r[1])
  .map(([mag, mas, off, flag, ra, dec]) => ({ mag: +mag, mas: +mas, off: +off / +mas, flag: +flag, ra: +ra * RAD, dec: +dec * RAD })), 2000, 5, (star, entry, away) => (Math.abs(entry.mag - star.mag) > 0.5 ? null : alike(star, entry, away)))
const doubles = match('Close doubles', everybody, [...pairs.values()], 2000, 10, alike)
/** What changes its light, from the General Catalogue of Variable Stars: two stars that hide or pull each other, or one that swells and shrinks. "EP" is a planet. */
const variables = match('Variable stars', everybody, (await paper('B/gcvs/gcvs_cat', ['VarType', '_RAJ2000', '_DEJ2000'])).filter((r) => r[1]).map(([type, ra, dec]) => ({ type, ra: +ra * RAD, dec: +dec * RAD })), 2000, 3, closest)
const eclipses = (s: Star): SourceId | null => (s.row.in_vari_eclipsing_binary === 'true' ? 'dr4' : /(^|\+)(E[ABW]?|ELL)(?![A-Z:])/.test(variables.get(s.at)?.type ?? '') ? 'gcvs' : null)
const pulsates = (s: Star) => s.row.in_vari_long_period_variable === 'true' || s.row.in_vari_cepheid === 'true' ||
  /(^|\+)(E[ABW]?:|ELL:|M|SR[ABCDS]?|L[BC]?|CEP|CW[AB]?|DCEPS?|RR[ABC]*|RV[AB]?)(?![A-Z])/.test(variables.get(s.at)?.type ?? '')
/** White dwarfs are far fainter than all others of their color. Gaia's temperatures and sizes are made for the others. */
const isWhiteDwarf = (s: Star) => s.mag - 5 * Math.log10(s.ly / PARSEC_LY / 10) > 10 && (s.bpRp ?? 0) < 1
/** Above 1.4, something disturbs the measurement, mostly a companion. */
const unclear = (s: Star) => +s.row.ruwe >= 1.4
/** Its distance and motion come from a simple method, and their errors are larger than stated. */
const rough = (s: Star) => Boolean(s.row.rough)
/** Gaia has fitted the pull of a companion, too. */
const pulled = (s: Star) => Boolean(s.row.companion)
const isDouble = (s: Star) => (doubles.get(s.at)?.real ?? Boolean((jmmc.get(s.at)?.flag ?? 0) & DOUBLE))

const colors = new Map((await paper('J/MNRAS/427/343/table2', ['HIP', 'Teff'])).map(([number, kelvin]) => [+number, +kelvin]))
const gaiaHeat = ({ row }: Star) => +(row.teff_esphs || 0) || +(row.teff_gspspec || 0) || +(row.teff_gspphot || 0)
type HeatFrom = 'pastel' | 'dr4' | 'mcdonald2012'
interface Heat { kelvin: number; off?: number; from: HeatFrom }
/** How far temperatures usually are from what spectra say, as a share, on the stars here that have both. */
const usual = (from: 'dr4' | 'mcdonald2012', of: (s: Star) => number | undefined) => {
  const both = stars.flatMap((s) => {
    const [spectra, kelvin] = [heatOf(s)?.kelvin, of(s)]
    return spectra && kelvin ? [{ spectra, off: Math.abs(kelvin / spectra - 1) }] : []
  })
  const steps = [0, 4500, 7500, 11000, 1e6]
  const parts = steps.slice(1).map((high, i) => {
    const some = both.filter((x) => x.spectra >= steps[i] && x.spectra < high).map((x) => x.off)
    console.log(`${from} against spectra, ${steps[i]} to ${high} K: ${some.length} stars, half within ${share(some, 0.5)?.toFixed(3)}, nine in ten ${share(some, 0.9)?.toFixed(3)}`)
    return { high, off: share(some, 0.68) ?? 0.1 }
  })
  return (kelvin: number) => parts.find(({ high }) => kelvin < high)!.off
}
const [offGaia, offColors] = [usual('dr4', gaiaHeat), usual('mcdonald2012', (s) => colors.get(hipOf(s)))]
function heatIn(s: Star): Heat | null {
  const [spectra, gaia, color] = [heatOf(s), gaiaHeat(s), colors.get(hipOf(s))]
  const every: (Heat | null)[] = [
    spectra && { kelvin: spectra.kelvin, off: spectra.kelvinOff, from: 'pastel' }, gaia ? { kelvin: gaia, off: gaia * offGaia(gaia), from: 'dr4' } : null,
    color ? { kelvin: color, off: color * offColors(color), from: 'mcdonald2012' } : null,
  ]
  return every.find((h) => h && belongs(typeOf(s), h.kelvin)) ?? null
}
const sunsOf = (mas: number, ly: number) => ((mas / 2 / 3.6e6) * RAD * ly * LY_KM) / SUN_KM
interface Guess { suns: number; off: number; from: 'jmmc' | 'dr4' }
function guessesOf(s: Star): Guess[] {
  const { row } = s
  const [j, out] = [jmmc.get(s.at), [] as Guess[]]
  if (j) out.push({ suns: sunsOf(j.mas, s.ly), off: j.off, from: 'jmmc' })
  const [suns, low, high] = row.radius_flame ? [+row.radius_flame, +row.radius_flame_lower, +row.radius_flame_upper] : [+(row.radius_flame_spec || 0), +row.radius_flame_spec_lower, +row.radius_flame_spec_upper]
  const kelvin = gaiaHeat(s)
  // Gaia takes the coolest giants for about half as wide as they are measured.
  if (suns && !/^[CSNR]|^M[5-9]/.test(typeOf(s)) && !(kelvin < 3400 && suns > 10)) out.push({ suns, off: (high - low) / 2 / suns, from: 'dr4' })
  return out
}

const heats = new Map(stars.map((s) => [s.at, heatIn(s)]))
await shineAt([...heats.values()].flatMap((h) => h?.kelvin ?? []))
const count: Record<string, number> = {}
const tally = <T>(what: string, result: T) => { count[what] = (count[what] ?? 0) + 1; return result }
interface Sized { kind: Kind; km: number; off: number; kelvin: number; kelvinOff: number; gravity: number; size: SourceId; heat: SourceId }
function sizeOf(s: Star): Sized | Kind {
  const guesses = guessesOf(s)
  const [best] = guesses
  if (!best) return tally('no size', 'none')
  if (isWhiteDwarf(s)) return tally('white dwarf', 'none')
  if (eclipses(s)) return tally(`eclipses, ${eclipses(s)}`, 'eclipses')
  if (isDouble(s)) return tally('double', 'double')
  if (guesses.some((g) => Math.max(g.suns, best.suns) / Math.min(g.suns, best.suns) > 1 + LIMIT)) return tally('disagree', 'disagree')
  const test = estimates.tests[best.from]
  const off = Math.hypot(Math.max(best.off, test.usual), s.error)
  if (off > LIMIT) return tally('too uncertain', 'none')
  const h = heats.get(s.at)
  if (!h) return tally('no temperature', 'none')
  if (h.kelvin < test.kelvin[0] || h.kelvin > test.kelvin[1]) return tally(`beyond the test, ${best.from}`, 'none')
  // Much farther away than what the eye can see, so there can be much more dust in between.
  if (!fits(s.ly, s.mag, best.suns, h.kelvin, Math.min(3, (1.8 * s.ly) / 3260))) return tally(`does not fit, ${best.from}`, 'disagree')
  const kind = unclear(s) || pulled(s) || pulsates(s) || (jmmc.get(s.at)?.flag ?? 0) & DOUBTFUL ? 'doubtful' : 'plain'
  return tally(`${best.from}, ${kind}`, { kind, km: best.suns * SUN_KM, off, kelvin: h.kelvin, kelvinOff: h.off ?? 0, gravity: gravityOf(best.suns, h.kelvin), size: best.from, heat: h.from })
}
const sizes = stars.map(sizeOf)
console.log(count)

// ---- planets -----------------------------------------------------------------------------
// Each host is compared with every star, so only with those that can be one: the rest of the sky is far away.
const planets = await planetsOf(everybody.map((s) => ({ id: String(s.at), hip: String(hips.get(s.at)?.hip ?? ''), hd: String(drapers.get(s.at)?.hd ?? ''), ra: s.ra, dec: s.dec, east: s.east, north: s.north, ...('row' in s ? { mag: +(s as Star).row.mag, light: 'gaia' as const } : { mag: s.mag, light: 'eye' as const }) })), false)

/** What the archive calls a host. This is how people know it: "WASP-33", or "HD 209458" and not "HIP 108859". */
const hosts = Object.fromEntries(stars.flatMap((s, i) => {
  const name = calledThere(planets[s.at]?.name ?? '')
  if (!name || name === `HIP ${hipOf(s)}` || (!hipOf(s) && name === `HD ${hdOf.get(s.at)}`)) return []
  return [[i, [name, hipOf(s) ? `hip-${hipOf(s)}` : hdOf.has(s.at) ? `hd-${hdOf.get(s.at)}` : `gaia-${s.row.source_id}`]]]
}))

// ---- the files ---------------------------------------------------------------------------
const listOf = <T>() => {
  const list: T[] = []
  return { list, placeOf: (x: T) => { const at = list.indexOf(x); return at < 0 ? list.push(x) - 1 : at } }
}
const [types, cons, sources, keys] = [listOf<string>(), listOf<string>(), listOf<SourceId>(), listOf<string>()]
types.placeOf('')
const columns = <C extends Record<string, Column>>(form: C) => Object.fromEntries(Object.keys(form).map((k) => [k, [] as number[]])) as Record<keyof C, number[]>
const [dots, details] = [columns(DOTS), columns(DETAILS)]
for (const s of stars) {
  dots.ra.push(Math.round((((s.ra / RAD + 360) % 360) / 360) * 2 ** 24) % 2 ** 24)
  dots.dec.push(Math.min(2 ** 24 - 1, Math.round(((s.dec / RAD + 90) / 180) * 2 ** 24)))
  dots.far.push(stepOfDistance(s.ly))
  dots.mag.push(Math.round((s.mag + 2) * 1000))
  dots.color.push(stepOfColor(blue(s)))
  const id = BigInt(s.row.source_id)
  details.high.push(Number(id >> 32n))
  details.low.push(Number(id & 0xffffffffn))
  details.hip.push(hipOf(s))
  details.hd.push(hdOf.get(s.at) ?? 0)
  details.type.push(types.placeOf(typeOf(s)))
  details.con.push(cons.placeOf(constellationOf(s)))
  // Speed to the east, to the north, and away, on the axes of the site.
  const [sr, cr, sd, cd] = [Math.sin(s.ra), Math.cos(s.ra), Math.sin(s.dec), Math.cos(s.dec)]
  const [east, north, away] = [...[s.east, s.north].map((x) => (ACROSS * x * s.ly) / PARSEC_LY / 1000), s.speed ?? 0]
  const speed = flat([-sr * east - sd * cr * north + cd * cr * away, cr * east - sd * sr * north + cd * sr * away, cd * north + sd * away])
  ;(['x', 'y', 'z'] as const).forEach((axis, i) => details[axis].push(Math.round(speed[i] * 50) + 32768))
  details.error.push(Math.round(s.error * 1e4))
  details.flags.push((s.speed === null ? FLAGS.across : 0) + (unclear(s) ? FLAGS.unclear : 0) + (pulled(s) ? FLAGS.pulled : 0) + (rough(s) ? FLAGS.rough : 0))
  details.planets.push(planets[s.at]?.count ?? 0)
  const size = sizes[s.at]
  const sized = typeof size === 'object'
  details.kind.push(KINDS.indexOf(sized ? size.kind : size))
  details.radius.push(sized ? stepOfRadius(size.km) : 0)
  details.off.push(sized ? Math.round(size.off * 100) : 0)
  details.kelvin.push(sized ? Math.round(size.kelvin) : 0)
  details.kelvinOff.push(sized ? Math.min(255, Math.round(size.kelvinOff / 10)) : 0)
  details.look.push(sized ? keys.placeOf(await lookOf(size.kelvin, size.gravity)) : 0)
  details.size.push(sized ? sources.placeOf(size.size) : size === 'eclipses' ? sources.placeOf(eclipses(s)!) : 0)
  details.heat.push(sized ? sources.placeOf(size.heat) : 0)
}

await rm(FOLDER, { recursive: true, force: true })
await mkdir(FOLDER, { recursive: true })
let bytes = 0
const write = async (name: string, file: Uint8Array) => {
  // Without the time and the system in its head, the same stars make the same file.
  const packed = gzipSync(file, { level: 9 })
  bytes += packed.length
  await writeFile(`${FOLDER}${name}.bin`, packed)
  return packed.length
}
console.log('Dots:', await write('dots', writeColumns(DOTS, stars.length, dots)), 'bytes')
const signs = signsOf({ ...details, ...dots }, types.list)
console.log('What stands on their labels:', await write('signs', writeColumns(SIGNS, stars.length, { sign: signs })), 'bytes')
const cut = <K extends string>(all: Record<K, number[]>, from: number, to: number) => Object.fromEntries(Object.entries(all).map(([k, list]) => [k, (list as number[]).slice(from, to)])) as Record<K, number[]>
const first: string[] = []
bytes = 0
for (let from = 0; from < stars.length; from += TILE) {
  const to = Math.min(stars.length, from + TILE)
  await write(`tile-${first.length}`, writeColumns(DETAILS, to - from, cut({ ...details, ...dots }, from, to)))
  first.push(stars[from].row.source_id)
}
console.log(`${first.length} tiles, ${bytes} bytes`)
bytes = 0
for (const [name, numbers] of [['hip', stars.map(hipOf)], ['hd', stars.map((s) => hdOf.get(s.at) ?? 0)]] as const) {
  const owners = new Map(numbers.map((x, at) => [x, at]).filter(([x]) => x) as [number, number][])
  const last = Math.floor(most(numbers) / BLOCK)
  for (let block = 0; block <= last; block++) {
    const at = Array.from({ length: BLOCK }, (_, i) => owners.get(block * BLOCK + i) ?? NOBODY)
    await write(`${name}-${block}`, writeColumns({ at: { bytes: 3 } }, BLOCK, { at }))
  }
  console.log(`${owners.size} numbers of ${name}, ${last + 1} blocks`)
}
console.log(bytes, 'bytes of blocks')
const index = {
  count: stars.length, first, looks: keys.list.map((key) => [...looks.get(key)!.color, ...looks.get(key)!.edge]), types: types.list, cons: cons.list, sources: sources.list, hosts,
}
await writeFile('src/data/faint.json', `${JSON.stringify(index)}\n`)
/** For the texts, which have to say how many there are before the files arrive. */
const sized = (kind: Kind[]) => sizes.filter((x) => typeof x === 'object' && kind.includes(x.kind)).length
await writeFile('src/data/faint-stars.json', `${JSON.stringify({
  count: stars.length, neighbors: stars.filter((s) => +s.row.mag >= BRIGHT && +s.row.parallax >= NEAR_MAS).length, visitors: stars.filter((s) => +s.row.mag >= BRIGHT && +s.row.parallax < NEAR_MAS).length,
  estimated: sized(['plain', 'doubtful']), unclear: stars.filter(unclear).length, pulled: stars.filter(pulled).length, rough: stars.filter(rough).length, half: Math.round(share(stars.map((s) => s.ly), 0.5)),
  /** Usual error of a parallax, thousandths of an arcsecond. */
  off: Number(share(stars.map((s) => +s.row.parallax_error), 0.5).toPrecision(2)),
})}\n`)

// ---- how good that is --------------------------------------------------------------------
const lost = (values: number[]) => most(values).toExponential(1)
console.log('Lost by rounding at most: distance', lost(stars.map((s) => Math.abs(distanceOf(stepOfDistance(s.ly)) / s.ly - 1))), 'size', lost(sizes.flatMap((x) => (typeof x === 'object' ? [Math.abs(radiusOf(stepOfRadius(x.km)) / x.km - 1)] : []))), 'color', lost(stars.map((s) => Math.abs(colorOf(stepOfColor(blue(s))) - blue(s)))))
const some = (name: string, list: Star[]) => console.log(name, list.length, `(${((100 * list.length) / stars.length).toFixed(1)}%)`)
some('Without a speed toward us or away:', stars.filter((s) => s.speed === null))
some('Unclear:', stars.filter(unclear))
some('Rough:', stars.filter(rough))
some('With a companion that Gaia has fitted:', stars.filter(pulled))
some('With a size:', stars.filter((s) => typeof sizes[s.at] === 'object'))
some('With a number of Hipparcos or Henry Draper:', stars.filter((s) => hipOf(s) || hdOf.has(s.at)))
console.log('Closest:', stars.toSorted((a, b) => a.ly - b.ly).slice(0, 12).map((s) => `${s.ly.toFixed(2)} ly V${s.mag.toFixed(1)} ${hipOf(s) || s.row.source_id}`).join(', '))
const entries = [...hips.values()] as Entry[]
const nextTo = (s: Star) => bright.map((b) => ({ b, away: (Math.hypot((b.ra - s.ra) * Math.cos(s.dec), b.dec - s.dec) / RAD) * 3600 })).reduce((x, y) => (y.away < x.away ? y : x))
console.log('Brightest, and the star for the eye next to each:', stars.toSorted((a, b) => a.mag - b.mag).slice(0, 25).map((s) => { const { b, away } = nextTo(s); return `V${s.mag.toFixed(2)} ${s.ly.toFixed(0)} ly, ${away.toFixed(1)}″ from V${b.mag.toFixed(2)} ${b.ly.toFixed(0)} ly` }).join('; '))
console.log('Brightest:', stars.toSorted((a, b) => a.mag - b.mag).slice(0, 12).map((s) => `V${s.mag.toFixed(2)} HIP ${hipOf(s)} HD ${hdOf.get(s.at)} ${s.ly.toFixed(0)} ly`).join(', '), entries.length)
console.log('Distances:', [0.1, 0.5, 0.9, 0.99].map((x) => Math.round(share(stars.map((s) => s.ly), x))).join(', '))
