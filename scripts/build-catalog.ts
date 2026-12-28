/**
 * What is known about the stars beyond their place and brightness: numbers and names in catalogs for those without a name of
 * their own, and for all whose size nobody has measured, the size that a catalog estimates.
 *
 * estimates.json is for the stars with a name and belongs to the first picture. catalog.json is for all others and follows later.
 * Nothing in them comes from HYG, or the licenses would not allow it: stars.bin only says where to look, and for how bright a star.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { STARS } from '../src/bodies.ts'
import type { SourceId } from '../src/facts.ts'
import suns from '../src/data/suns.json' with { type: 'json' }
import { OBLIQUITY } from '../src/rotation.ts'
import { PARSEC_LY, SOURCES } from '../src/star-files.ts'
import { NOWHERE, PACE, readStars } from '../src/stars.ts'
import { LY_KM, type Physical } from '../src/system.ts'
import { gaia, paper } from './download.ts'
import { GREEK, OF } from './letters.ts'
import { planetsOf } from './planets.ts'
import { edgeOf, lightOf } from './starlight.ts'
import { bright, fromTables, heatOf, middle, round } from './suns.ts'

const RAD = Math.PI / 180
const SUN_KM = 695700
const SUN_KELVIN = 5772

// ---- our stars ---------------------------------------------------------------------------
const read = async (name: string) => new Uint8Array(await readFile(`src/data/${name}`)).buffer
const table = readStars(await read('stars.bin'), await read('distances.bin'))
const names = new Map(STARS.map((s) => [s.at, s]))

interface Ours { at: number; id?: string; ra: number; dec: number; ly: number; mag: number; error: number; from: string; east: number; north: number }
const ours: Ours[] = []
for (let at = 0; at < table.count; at++) {
  const [x, y, z] = table.place.subarray(at * 3, at * 3 + 3)
  const ly = Math.hypot(x, y, z)
  if (ly > NOWHERE / 2) continue
  const upright = (a: number, b: number, c: number) => [a, b * Math.cos(OBLIQUITY) - c * Math.sin(OBLIQUITY), b * Math.sin(OBLIQUITY) + c * Math.cos(OBLIQUITY)]
  const [p, v] = [upright(x, y, z), upright(...(Array.from(table.way.subarray(at * 3, at * 3 + 3)) as [number, number, number]))]
  const [ra, dec] = [(Math.atan2(p[1], p[0]) + 2 * Math.PI) % (2 * Math.PI), Math.asin(p[2] / ly)]
  // Thousandths of an arcsecond per year.
  const motion = (way: number[]) => (((v[0] * way[0] + v[1] * way[1] + v[2] * way[2]) * PACE) / ly / RAD) * 3.6e6
  ours.push({
    at, id: names.get(at)?.id, ra, dec, ly, mag: table.magnitude[at] / 1000, error: table.error[at], from: SOURCES[table.source[at]],
    east: motion([-Math.sin(ra), Math.cos(ra), 0]), north: motion([-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)]),
  })
}

/** An entry of a catalog. Direction in radians, and the year for which it holds. */
interface Entry { ra: number; dec: number; mag?: number }
/** For each of our stars, the entry at its place. An entry belongs to one star only, the one that fits best. `off` says how badly two fit, and nothing if they cannot be the same. */
function match<T extends Entry>(name: string, entries: T[], year: number, arcseconds: number, off: (star: Ours, entry: T, arcseconds: number) => number | null) {
  const reach = (arcseconds / 3600) * RAD
  const rows = new Map<number, T[]>()
  const rowOf = (dec: number) => Math.floor(dec / RAD)
  for (const e of entries) {
    const row = rows.get(rowOf(e.dec))
    if (row) row.push(e)
    else rows.set(rowOf(e.dec), [e])
  }
  const hits: { star: Ours; entry: T; off: number }[] = []
  for (const star of ours) {
    const years = year - 2000
    const dec = star.dec + (star.north * years * RAD) / 3.6e6
    const ra = star.ra + (star.east * years * RAD) / 3.6e6 / Math.cos(star.dec)
    for (const row of [-1, 0, 1]) for (const entry of rows.get(rowOf(dec) + row) ?? []) {
      if (Math.abs(entry.dec - dec) > reach) continue
      const turn = Math.abs(entry.ra - ra) % (2 * Math.PI)
      const away = Math.hypot(Math.min(turn, 2 * Math.PI - turn) * Math.cos(dec), entry.dec - dec)
      const fit = away < reach ? off(star, entry, (away / RAD) * 3600) : null
      if (fit !== null) hits.push({ star, entry, off: fit })
    }
  }
  const [found, taken] = [new Map<number, T>(), new Set<T>()]
  for (const { star, entry } of hits.sort((a, b) => a.off - b.off)) if (!found.has(star.at) && !taken.has(entry)) {
    found.set(star.at, entry)
    taken.add(entry)
  }
  console.log(`${name}: ${found.size} of ${ours.length} stars`)
  return found
}
/** The two stars of a pair stand next to each other, so brightness has to tell them apart: a magnitude counts as much as six arcseconds. The catalogs of single stars and of pairs differ by up to 0.75, for two that are alike. */
const alike = ({ mag }: Ours, entry: Entry, away: number) => {
  const off = entry.mag === undefined ? 0.5 : Math.abs(entry.mag - mag)
  return off > 1 ? null : away / 6 + off
}

// ---- numbers and names -------------------------------------------------------------------
const hip = match('Hipparcos', (await paper('I/239/hip_main', ['HIP', 'HD', 'Vmag', '_RAJ2000', '_DEJ2000'], '&Vmag=%3C16')).filter((r) => r[3])
  .map(([number, hd, mag, ra, dec]) => ({ hip: +number, hd: +hd, ra: +ra * RAD, dec: +dec * RAD, mag: mag === '' ? undefined : +mag })), 2000, 40, alike)
const brightStars = match('Bright Star Catalogue', (await paper('V/50/catalog', ['HR', 'Name', 'HD', 'Vmag', 'SpType', '_RAJ2000', '_DEJ2000'])).filter((r) => r[5])
  .map(([hr, name, hd, mag, type, ra, dec]) => ({ hr: +hr, name, hd: +hd, type, ra: +ra * RAD, dec: +dec * RAD, mag: mag === '' ? undefined : +mag })), 2000, 40, (star, entry, away) => {
  // Where both catalogs give a number of Henry Draper, it says for sure who is who.
  const hd = hip.get(star.at)?.hd
  return hd && entry.hd && hd !== entry.hd ? null : alike(star, entry, away)
})
const hdOf = (star: Ours) => hip.get(star.at)?.hd || brightStars.get(star.at)?.hd || 0
/** "33 Piscium" from "33    Psc", "Kappa-1 Sculptoris" from "Kap1Scl", and the letter alone where there is a number, too. */
function designation(name: string) {
  const [, number, letter, nth, con] = /^\s*(\d+)?\s*([A-Z][a-z]{1,2})?\s*(\d)?\s*([A-Z][A-Za-z]{2})$/.exec(name) ?? []
  if (!con || !OF[con]) return ''
  return letter && GREEK[letter] ? `${GREEK[letter]}${nth ? `-${nth}` : ''} ${OF[con]}` : number ? `${number} ${OF[con]}` : ''
}

/** Neighbors within 10 parsecs. The table follows each of them in up to three ways, with the same size and heat. */
interface Near extends Entry { gliese: string; type: string; kind: string; ly: number[]; suns: number; off: number; kelvin: number; kelvinOff: number }
const neighbors = new Map<string, Near>()
for (const r of await gaia('SELECT gliese, common_name, objtype, sptype, ra, dec, parallax, g_mag, bp_rp, radius, radius_error, teff, teff_error FROM gaiadr4.nearest_stars_dynamics')) {
  if (!r.ra || !r.parallax) continue
  const [key, ly] = [`${r.gliese} ${r.common_name}`, (1000 / +r.parallax) * PARSEC_LY]
  const known = neighbors.get(key)
  if (known) known.ly.push(ly)
  else {
    // From Gaia's magnitude to that of the eye, by color, as in the documentation of its third data release. Without a color, that of a red dwarf.
    const x = r.bp_rp ? +r.bp_rp : r.objtype === 'WD' ? 0.3 : 2.6
    const mag = r.g_mag ? +r.g_mag + 0.02704 - 0.01424 * x + 0.2156 * x ** 2 - 0.01426 * x ** 3 : undefined
    neighbors.set(key, { gliese: r.gliese, type: r.sptype, kind: r.objtype, ly: [ly], suns: +r.radius, off: +r.radius_error / +r.radius, kelvin: +r.teff, kelvinOff: +r.teff_error, ra: +r.ra * RAD, dec: +r.dec * RAD, mag })
  }
}
const letterOf = (name = '') => / ([A-D])$/.exec(name)?.[1]
/** Old places of faint stars can be off by a minute of arc, but the distance gives them away. Of two that belong together, the letter tells which is which, or else the brightness. */
const nearest = match('Nearest stars', [...neighbors.values()], 2017.5, 120, (star, near, away) => {
  const [ours, theirs] = [letterOf(names.get(star.at)?.name), letterOf(near.gliese)]
  if (Math.min(...near.ly.map((ly) => Math.abs(ly / star.ly - 1))) > 0.02 || (ours && theirs && ours !== theirs)) return null
  return away / 60 + (near.mag === undefined ? 2 : Math.abs(near.mag - star.mag))
})
const systemOf = ({ gliese }: Near) => gliese.replace(/\s*[A-D]+$/, '')
/** Neighbors that stand for two stars here, because the second one, less than an arcsecond away, is not in our list. */
const [listed, blended] = [new Set(nearest.values()), new Set<number>()]
for (const [at, near] of nearest) for (const other of neighbors.values()) {
  if (other === near || listed.has(other) || !other.gliese || systemOf(other) !== systemOf(near)) continue
  if (Math.hypot((other.ra - near.ra) * Math.cos(near.dec), other.dec - near.dec) < (1 / 3600) * RAD) blended.add(at)
}

// Roman 1987: which constellation a place belongs to, for the sky as it was in 1875.
const borders = (await paper('VI/42/data', ['RA_low', 'RA_up', 'DE_low', 'const'])).map(([from, to, low, con]) => ({ from: +from, to: +to, low: +low, con }))
function constellationOf({ ra, dec }: Entry) {
  const T = -1.25
  const [zeta, z, theta] = [2306.2181 * T + 0.30188 * T * T, 2306.2181 * T + 1.09468 * T * T, 2004.3109 * T - 0.42665 * T * T].map((x) => (x / 3600) * RAD)
  const a = Math.cos(dec) * Math.sin(ra + zeta)
  const b = Math.cos(theta) * Math.cos(dec) * Math.cos(ra + zeta) - Math.sin(theta) * Math.sin(dec)
  const c = Math.sin(theta) * Math.cos(dec) * Math.cos(ra + zeta) + Math.cos(theta) * Math.sin(dec)
  const hours = (((Math.atan2(a, b) + z) / RAD / 15) % 24 + 24) % 24
  const { con } = borders.find((o) => Math.asin(c) / RAD >= o.low && hours >= o.from && hours < o.to)!
  // Both halves of the Serpent are one.
  return con.startsWith('Ser') ? 'Ser' : con
}

// ---- sizes -------------------------------------------------------------------------------
/** JMMC Stellar Diameters Catalogue, Chelli 2016 and Bourges 2014, from brightness in visible and infrared light. Two of its flags: a double closer than an arcsecond, and a kind of star that may be a double or pulsate. */
const [DOUBLE, DOUBTFUL] = [2, 4]
const jmmc = match('JMMC', (await paper('II/346/jsdc_v2', ['Vmag', 'LDD', 'e_LDD', 'CalFlag', '_RAJ2000', '_DEJ2000'], '&Vmag=%3C7')).filter((r) => +r[1])
  .map(([mag, mas, off, flag, ra, dec]) => ({ mag: +mag, mas: +mas, off: +off / +mas, flag: +flag, ra: +ra * RAD, dec: +dec * RAD })), 2000, 10, (star, entry, away) => (Math.abs(entry.mag - star.mag) > 0.5 ? null : alike(star, entry, away)))
/** Doubles closer than an arcsecond, from the Washington Double Star Catalog. It calls those with the note X dubious, and what is 7 magnitudes fainter adds no light. That includes a planet, the one of Beta Pictoris. */
const pairs = new Map<string, Entry & { mag: number; real: boolean }>()
for (const [system, comp, sep, mag1, mag2, notes, ra, dec] of await paper('B/wds/wds', ['WDS', 'Comp', 'sep2', 'mag1', 'mag2', 'Notes', '_RAJ2000', '_DEJ2000'], '&sep2=%3C1')) {
  if (!ra || !mag1 || !sep) continue
  // "BC" and "Ba,Bb" are about B.
  const key = `${system} ${comp[0] ?? 'A'}`
  const real = !notes.includes('X') && !(+mag2 - +mag1 > 7)
  const known = pairs.get(key)
  pairs.set(key, { ra: +ra * RAD, dec: +dec * RAD, mag: Math.min(+mag1, known?.mag ?? Infinity), real: real || (known?.real ?? false) })
}
const doubles = match('Close doubles', [...pairs.values()], 2000, 20, alike)
/** Whether it is two stars or more. JMMC took this from the same catalog in 2017, so that counts only for what is not in it now. */
const isDouble = (star: Ours) => blended.has(star.at) || (doubles.get(star.at)?.real ?? Boolean((jmmc.get(star.at)?.flag ?? 0) & DOUBLE))

interface Seen { kelvin: number; suns?: number; off?: number }
/** Gaia's own estimates, from the colors of its light and, if there is no such size, from its spectra. */
const seen = new Map((await gaia(`SELECT h.original_ext_source_id AS hip, g.ruwe, x.radius_flame, x.radius_flame_lower, x.radius_flame_upper, s.radius_flame_spec, s.radius_flame_spec_lower, s.radius_flame_spec_upper, s.teff_gspspec, x.teff_gspphot, o.teff_esphs FROM gaiadr3.hipparcos2_best_neighbour AS h JOIN public.hipparcos_newreduction AS p ON p.hip = h.original_ext_source_id JOIN gaiadr4.dr3_neighbourhood AS n ON n.dr3_source_id = h.source_id JOIN gaiadr4.gaia_source AS g ON g.source_id = n.source_id LEFT JOIN gaiadr4.ap_xp AS x ON x.source_id = g.source_id LEFT JOIN gaiadr4.ap_rvs AS s ON s.source_id = g.source_id LEFT JOIN gaiadr4.ap_hot AS o ON o.source_id = g.source_id WHERE n.probable_match = 'true' AND (p.hp_mag < 7.5 OR p.plx > 90)`))
  .map((r): [number, Seen] => {
    const [suns, low, high] = r.radius_flame ? [+r.radius_flame, +r.radius_flame_lower, +r.radius_flame_upper] : [+r.radius_flame_spec, +r.radius_flame_spec_lower, +r.radius_flame_spec_upper]
    return [+r.hip, { kelvin: +r.teff_esphs || +r.teff_gspspec || +r.teff_gspphot, ...(suns && { suns, off: (high - low) / 2 / suns }) }]
  }))

/** Radius in Suns from the width in the sky, in thousandths of an arcsecond. */
const sunsOf = (mas: number, { ly }: Ours) => ((mas / 2 / 3.6e6) * RAD * ly * LY_KM) / SUN_KM
/** Radii in Suns of what telescopes have measured, under the same conditions with a name and without. Null for the flat ones, whose size depends on the side. */
interface Known { suns: number | null; off: number; gravity: number; from: SourceId; heat: Heat }
const measured = new Map<number, Known>()
for (const star of ours) {
  if (star.id) {
    const s = (suns as unknown as Record<string, Physical>)[star.id]
    if (s?.radii) measured.set(star.at, { suns: s.radii[0] === s.radii[2] ? s.radii[0] / SUN_KM : null, off: s.light!.off!, gravity: 4, from: s.from.size!, heat: { kelvin: s.light!.kelvin[0], from: s.from.heat! } })
    continue
  }
  const hd = hdOf(star)
  const m = hd ? fromTables({ hd: String(hd), ra: star.ra, dec: star.dec }) : undefined
  if (m) measured.set(star.at, { suns: sunsOf(m.mas, star), off: Math.hypot(m.off / m.mas, star.error), gravity: m.gravity, from: m.size, heat: { kelvin: m.kelvin, off: m.kelvinOff, from: m.heat } })
}
/** Swells and shrinks by so much that one size would be wrong: Mira, and Eta Aquilae within a week. */
const UNSTEADY = new Set(['star-mira', 'star-pagru'])
/** Two estimates may differ by as much as a distance may be off. */
const LIMIT = 0.3
/** Steps of 1%. */
const WARMER = 5
/** The models end a little above, in kelvin. */
const HOTTEST = 46000

type From = 'jmmc' | 'dr4' | 'neighborSizes'
interface Guess { suns: number; off: number; from: From }
/** Spectral type, as far as a catalog gives one. */
const typeOf = (star: Ours) => brightStars.get(star.at)?.type || nearest.get(star.at)?.type || ''
/** What each catalog says, as radius in Suns at the distance shown here. Gaia takes the coolest giants and carbon stars for about half as wide as they are measured. */
function guessesOf(star: Ours): Guess[] {
  const out: Guess[] = []
  const near = nearest.get(star.at)
  // For larger stars, this table uses a formula beyond what it was made for.
  if (near?.suns && near.kind !== '*') out.push({ suns: near.suns, off: near.off, from: 'neighborSizes' })
  const j = jmmc.get(star.at)
  if (j) out.push({ suns: sunsOf(j.mas, star), off: j.off, from: 'jmmc' })
  // Where its distance is not good enough to be used here, neither is the size that follows from it.
  const g = star.from === 'dr4' ? seen.get(hip.get(star.at)?.hip ?? -1) : undefined
  if (g?.suns && !/^[CSNR]|M[5-9]/.test(typeOf(star))) out.push({ suns: g.suns, off: g.off!, from: 'dr4' })
  return out
}

const share = (values: number[], part: number) => values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.ceil(part * values.length) - 1)]
/** From where to where each catalog could be tested, in kelvin. */
const tried = new Map<From, [number, number]>()
/** How close each catalog comes to what was measured. */
const tests = Object.fromEntries((['jmmc', 'dr4', 'neighborSizes'] as const).map((from) => {
  const off = ours.flatMap((star) => {
    const real = measured.get(star.at)?.suns
    const guess = real && guessesOf(star).find((g) => g.from === from)
    return guess ? [{ id: star.id ?? `HR ${brightStars.get(star.at)?.hr}`, off: guess.suns / real - 1, kelvin: measured.get(star.at)!.heat.kelvin }] : []
  })
  const sizes = off.map((x) => Math.abs(x.off))
  console.log(from, off.length, 'tested, half within', share(sizes, 0.5).toFixed(3), 'two thirds', share(sizes, 0.68).toFixed(3), 'nine in ten', share(sizes, 0.9).toFixed(3),
    off.toSorted((a, b) => Math.abs(b.off) - Math.abs(a.off)).slice(0, 6).map((x) => `${x.id} ${x.off.toFixed(2)}`).join(', '))
  const heats = off.map((x) => x.kelvin)
  console.log(`${from} was tested from ${Math.min(...heats)} to ${Math.max(...heats)} K`)
  // Up to a tenth beyond that, or nobody knows how good it is.
  tried.set(from, [Math.min(...heats) / 1.1, Math.max(...heats) * 1.1])
  return [from, { stars: off.length, usual: round(share(sizes, 0.68), 2), most: round(share(sizes, 0.9), 2) }]
})) as Record<From, { stars: number; usual: number; most: number }>

// ---- temperatures ------------------------------------------------------------------------
/** McDonald 2012: temperatures that fit how bright a star is in all colors, from ultraviolet to infrared. */
const colors = new Map((await paper('J/MNRAS/427/343/table2', ['HIP', 'Teff'])).map(([number, kelvin]) => [+number, +kelvin]))
/**
 * Temperatures of the types from O5 to M8. For dwarfs, from the table that Mamajek keeps up to date
 * (https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt), for giants the middle of what PASTEL has for those in
 * the Bright Star Catalogue, and the same as for dwarfs where it has too few. Only to sort out what cannot be: colors alone take a
 * hot star behind dust for a cool one.
 */
const TYPES: [type: number, dwarf: number, giant: number][] = [
  [5, 41400, 41400], [10, 31400, 28000], [13, 17000, 17270], [15, 15700, 14890], [20, 9700, 10200], [25, 8100, 8300], [30, 7220, 7147],
  [35, 6550, 6577], [40, 5930, 5596], [45, 5660, 5048], [50, 5270, 4809], [55, 4440, 3984], [60, 3850, 3877], [65, 3060, 3389], [68, 2570, 3389],
]
function belongs(type: string, kelvin: number) {
  const [, letter, step] = /([OBAFGKM])(\d(?:\.\d)?)?/.exec(type) ?? []
  // The letters of white dwarfs, as in "DA3", mean something else.
  if (!letter || type.startsWith('D')) return true
  const at = 'OBAFGKM'.indexOf(letter) * 10 + (step ? +step : 5)
  const next = Math.max(1, TYPES.findIndex(([x]) => x >= at))
  const [low, high] = [TYPES[next - 1], TYPES[next] ?? TYPES.at(-1)!]
  const share = Math.max(0, Math.min(1, (at - low[0]) / (high[0] - low[0])))
  const usual = [1, 2].map((k) => low[k] ** (1 - share) * high[k] ** share)
  // Of peculiar stars, the lines in the spectrum say less about the heat.
  const room = step && !type.includes('p') ? 1.2 : 1.5
  return kelvin > Math.min(...usual) / room && kelvin < Math.max(...usual) * room
}
interface Heat { kelvin: number; off?: number; from: SourceId }
/** What the best source says that goes with the type. */
function heatIn(star: Ours): Heat | null {
  const [spectra, near, number] = [heatOf(star), nearest.get(star.at), hip.get(star.at)?.hip ?? -1]
  const all = [
    spectra && { kelvin: spectra.kelvin, off: spectra.kelvinOff, from: 'pastel' }, near?.kelvin && { kelvin: near.kelvin, off: near.kelvinOff, from: 'neighborSizes' },
    ...([['dr4', seen.get(number)?.kelvin], ['mcdonald2012', colors.get(number)]] as const).map(([from, kelvin]) => kelvin && { kelvin, off: kelvin * usual(from, kelvin), from }),
  ] as (Heat | 0 | null | undefined)[]
  return all.find((h): h is Heat => Boolean(h) && belongs(typeOf(star), (h as Heat).kelvin)) || null
}
/** How far they usually are from what spectra say, as a share of the temperature. */
const scatter: { from: string; low: number; high: number; usual: number }[] = []
const usual = (from: string, kelvin: number) => scatter.find((x) => x.from === from && kelvin >= x.low && kelvin < x.high)!.usual
for (const [name, of] of [['dr4', (n: number) => seen.get(n)?.kelvin], ['mcdonald2012', (n: number) => colors.get(n)]] as const) {
  const off = ours.flatMap((star) => {
    const [spectra, kelvin] = [heatOf(star)?.kelvin, of(hip.get(star.at)?.hip ?? -1)]
    return spectra && kelvin ? [{ spectra, off: Math.abs(kelvin / spectra - 1) }] : []
  })
  for (const [low, high] of [[0, 4500], [4500, 7500], [7500, 11000], [11000, 1e6]]) {
    const some = off.filter((x) => x.spectra >= low && x.spectra < high).map((x) => x.off)
    scatter.push({ from: name, low, high, usual: share(some, 0.68) })
    console.log(`${name} against spectra, ${low} to ${high} K: ${some.length} stars, half within ${share(some, 0.5).toFixed(3)}, nine in ten ${share(some, 0.9).toFixed(3)}`)
  }
}

// ---- all together ------------------------------------------------------------------------
/** Gravity only picks the model for color and edge, so a rough one is enough: the more light, the more mass. */
function gravityOf(size: number, kelvin: number) {
  if (size < 0.05) return 5
  const mass = Math.max(0.1, Math.min(25, (size ** 2 * (kelvin / SUN_KELVIN) ** 4) ** 0.25))
  return Math.max(0, Math.min(5, 4.44 + Math.log10(mass / size ** 2)))
}
const heats = new Map(ours.map((star) => [star.at, heatIn(star)]))
/** How much light the eye gets from each piece of a surface, next to the Sun, in steps of 1% of the temperature. */
const shine = new Map<number, number>()
const stepOf = (kelvin: number) => Math.round(Math.log(Math.min(HOTTEST, kelvin)) * 100)
{
  const visible = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
  const sun = visible(await lightOf(SUN_KELVIN, 4.44))
  for (const step of new Set([...heats.values()].flatMap((h) => h ? [stepOf(h.kelvin), stepOf(h.kelvin) + WARMER] : []))) shine.set(step, visible(await lightOf(Math.exp(step / 100), 3.5)) / sun)
}
const magnitudes = (light: number) => 2.5 * Math.log10(light)
/**
 * Size, heat, and distance together say how bright a star has to look. Dust can only take away from that: about 1.8 magnitudes in
 * 3,260 light-years, but hardly ever more than one for stars that the eye can see. Where more is missing than an error of 30% in size
 * and 5% in heat explains, one of the values is wrong. This finds hot stars that Gaia takes for several times as wide as they are.
 */
function fits(star: Ours, size: number, kelvin: number) {
  // Gaia sees red dwarfs in other light than the eye, so the faintest neighbors cannot be compared.
  const magnitude = brightStars.get(star.at)?.mag ?? hip.get(star.at)?.mag
  if (magnitude === undefined) return true
  const [light, warmer] = [shine.get(stepOf(kelvin))!, shine.get(stepOf(kelvin) + WARMER)!]
  const expected = 4.81 - 5 * Math.log10(size) - magnitudes(light) + 5 * Math.log10(star.ly / PARSEC_LY / 10)
  const [dimmer, room] = [magnitude - expected, 5 * Math.log10(1 + LIMIT) + magnitudes(warmer / light)]
  return dimmer > -room && dimmer < room + Math.min(1, (1.8 * star.ly) / 3260)
}

type Why = 'double' | 'disagree'
const count: Record<string, number> = {}
const tally = (what: string) => { count[what] = (count[what] ?? 0) + 1 }
/** White dwarfs have a physics of their own, and a formula that is only for them. */
const small = (g: Guess) => g.suns < 0.05
interface Dot { why: Why; from: SourceId[] }
interface Sized { suns: number; off: number; from: SourceId; heat: Heat; gravity: number; kind: Kind }
/** As in src/catalog.ts. */
type Kind = 0 | 1 | 2
const [PLAIN, DOUBTFUL_SIZE, MEASURED] = [0, 1, 2] as const
function sizeOf(star: Ours): Sized | Dot | null {
  const real = measured.get(star.at)
  if (star.id && (real || UNSTEADY.has(star.id))) return null
  if (real) return tally(`measured, ${real.from}`), { ...real, suns: real.suns!, kind: MEASURED }
  const guesses = guessesOf(star)
  const [best] = guesses
  if (!best) return tally('no size'), null
  // The table of neighbors has the two stars of a pair one by one. All others take their light for that of one star.
  const flag = jmmc.get(star.at)?.flag
  if (best.from === 'neighborSizes' ? blended.has(star.at) : isDouble(star)) return tally('double'), { why: 'double', from: [best.from === 'neighborSizes' ? best.from : 'wds'] }
  if (guesses.some((g) => Math.max(g.suns, best.suns) / Math.min(g.suns, best.suns) > 1 + LIMIT)) return tally('disagree'), { why: 'disagree', from: guesses.map((g) => g.from) }
  const off = Math.hypot(Math.max(best.off, tests[best.from].usual), star.error)
  if (off > LIMIT) return tally('too uncertain'), null
  const h = heats.get(star.at)
  if (!h) return tally('no temperature'), null
  const [low, high] = tried.get(best.from)!
  if (!small(best) && (h.kelvin < low || h.kelvin > high)) return tally(`beyond the test, ${best.from}`), null
  if (!fits(star, best.suns, h.kelvin)) return tally(`does not fit, ${best.from}`), { why: 'disagree', from: guesses.map((g) => g.from) }
  tally(best.from)
  return { suns: best.suns, off, from: best.from, heat: h, gravity: gravityOf(best.suns, h.kelvin), kind: (flag ?? 0) & DOUBTFUL ? DOUBTFUL_SIZE : PLAIN }
}

/** Color and edge for a temperature and a gravity. */
const looks = new Map<string, { color: number[]; edge: number[] }>()
async function lookOf(kelvin: number, gravity: number) {
  // Steps of 1% and half a power of ten are finer than the eye can tell.
  const [k, g] = [Math.round(Math.exp(Math.round(Math.log(kelvin) * 100) / 100)), Math.round(gravity * 2) / 2]
  const key = `${k} ${g}`
  if (!looks.has(key)) {
    const edge = edgeOf(k, g)
    looks.set(key, { color: bright(middle(await lightOf(k, g), edge)), edge: edge.map((x) => round(x, 3)) })
  }
  return key
}

const found = new Map(ours.map((star) => [star.at, sizeOf(star)]))
const hosts = ours.filter((s) => !s.id).map((s) => ({ id: String(s.at), hip: String(hip.get(s.at)?.hip ?? ''), hd: String(hdOf(s) || ''), ra: s.ra, dec: s.dec, east: s.east, north: s.north }))
const planets = await planetsOf(hosts)

const estimates: Record<string, object> = {}
for (const star of ours) {
  const s = found.get(star.at)
  if (!star.id || !s) continue
  if ('why' in s) {
    estimates[star.id] = { dot: s }
    continue
  }
  const { color, edge } = looks.get(await lookOf(s.heat.kelvin, s.gravity))!
  estimates[star.id] = {
    radii: [1, 1, 1].map(() => round(s.suns * SUN_KM, 4)),
    light: { color, edge, kelvin: [Math.round(s.heat.kelvin)], ...(s.heat.off && { kelvinOff: Math.round(s.heat.off) }), off: round(s.off, 2), guess: s.kind === DOUBTFUL_SIZE ? 'doubtful' : 'plain' },
    from: { size: s.from, heat: s.heat.from },
  }
}

const used = new Set(STARS.flatMap((s) => [s.name, ...(s.also ?? '').split(', ')]))
const byName = new Map<string, number>()
for (const { at } of ours) {
  const name = designation(brightStars.get(at)?.name ?? '')
  if (name) byName.set(name, (byName.get(name) ?? 0) + 1)
}
const glieseOf = (star: Ours) => nearest.get(star.at)?.gliese.replace(/\.0$/, '').replace(/^(GJ|Gl)\s*/, 'Gliese ').replace(/\s+/g, ' ') ?? ''
/** Every source that a size or a temperature comes from. */
const sources: SourceId[] = []
const placeOf = (source: SourceId) => (sources.includes(source) || sources.push(source), sources.indexOf(source))
const keys: string[] = []
/** How long a row is that has a size. */
const WHOLE = 17
const nameless: number[] = []
const list: (string | number)[][] = []
for (const star of ours) {
  if (star.id) continue
  const [h, b, n] = [hip.get(star.at)?.hip ?? 0, brightStars.get(star.at), nearest.get(star.at)]
  const letter = designation(b?.name ?? '')
  // Two stars of one system can share a letter. Then only their numbers tell them apart.
  const own = letter && byName.get(letter) === 1 && !used.has(letter) ? letter : ''
  const gliese = glieseOf(star)
  if (!h && !b && !gliese) {
    nameless.push(star.at)
    continue
  }
  const s = found.get(star.at)
  const row: (string | number)[] = [star.at, h, b?.hr ?? 0, hdOf(star), own || (letter && `~${letter}`), gliese, constellationOf(star), ((b ? b.type : n?.type) ?? '').replace(/\s+/g, ' ').trim(), planets[star.at] ?? 0]
  if (s && 'why' in s) row.push(s.why, ...s.from.map(placeOf))
  else if (s) {
    const key = await lookOf(s.heat.kelvin, s.gravity)
    if (!keys.includes(key)) keys.push(key)
    row.push(round(s.suns * SUN_KM, 4), round(s.off, 2), Math.round(s.heat.kelvin), Math.round(s.heat.off ?? 0), keys.indexOf(key), placeOf(s.from), placeOf(s.heat.from), s.kind)
  }
  list.push(row)
}

/** For the search, the numbers of those with a name. */
const named = ours.filter((s) => s.id).map((s) => [s.at, hip.get(s.at)?.hip ?? 0, brightStars.get(s.at)?.hr ?? 0, hdOf(s), glieseOf(s)]).filter((r) => r.slice(1).some((x) => x))
const kinds = list.filter((r) => r.length === WHOLE).map((r) => r.at(-1))
const others = { measured: kinds.filter((k) => k === MEASURED).length, estimated: kinds.filter((k) => k !== MEASURED).length }
const lines = (items: unknown[]) => `[\n${items.map((x) => JSON.stringify(x)).join(',\n')}\n]`
await Promise.all([
  writeFile('src/data/estimates.json', `{"tests":${JSON.stringify(tests)},"others":${JSON.stringify(others)},\n"stars":{\n${Object.entries(estimates).map(([id, x]) => `${JSON.stringify(id)}:${JSON.stringify(x)}`).join(',\n')}\n}}\n`),
  writeFile('src/data/catalog.json', `{"sources":${JSON.stringify(sources)},\n"looks":${lines(keys.map((key) => [...looks.get(key)!.color, ...looks.get(key)!.edge]))},\n"named":${JSON.stringify(named)},\n"stars":${lines(list)}}\n`),
])
console.log(`${Object.values(estimates).filter((x) => 'radii' in x).length} stars with a name have an estimated size, of ${list.length} others ${others.measured} have a measured one and ${others.estimated} an estimated one`, count)
console.log('Without any number:', nameless.length, nameless.slice(0, 20).map((at) => `${at} V${table.magnitude[at] / 1000}`).join(', '))
const wrong = STARS.filter((s) => ours.some((o) => o.at === s.at && constellationOf(o) !== s.con))
console.log('In another constellation than HYG says:', wrong.map((s) => `${s.name} ${s.con}`).join(', ') || 'none')
const known = ours.filter((s) => measured.get(s.at)?.suns && heats.get(s.at))
const odd = known.filter((s) => !fits(s, measured.get(s.at)!.suns!, heats.get(s.at)!.kelvin))
console.log(`Of ${known.length} measured stars, ${odd.length} do not fit their brightness: ${odd.map((s) => s.id ?? brightStars.get(s.at)?.name).join(', ')}`)
console.log('Neighbors that do not fit:', ours.filter((s) => s.ly < 33 && nearest.has(s.at) && 'why' in (found.get(s.at) ?? {})).map((s) => `${nearest.get(s.at)!.gliese} ${(found.get(s.at) as Dot).why}`).join(', '))
