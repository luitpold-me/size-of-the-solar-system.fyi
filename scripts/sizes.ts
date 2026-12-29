/** Rules for the sizes of stars that nobody has measured, for the few that the eye can see and the many that it cannot. */
import { PARSEC_LY } from '../src/star-files.ts'
import { paper } from './download.ts'
import { edgeOf, lightOf } from './starlight.ts'
import { bright, middle, round } from './suns.ts'

export const RAD = Math.PI / 180
export const SUN_KM = 695700
export const SUN_KELVIN = 5772

// ---- the same star in two catalogs -------------------------------------------------------
/** An entry of a catalog. Direction in radians, and the year for which it holds. */
export interface Entry { ra: number; dec: number; mag?: number }
/** What is needed of a star to find it in a catalog: direction in radians for the year 2000, motion in thousandths of an arcsecond per year. */
export interface Placed { at: number; ra: number; dec: number; mag: number; east: number; north: number }
/** For each of our stars, the entry at its place. An entry belongs to one star only, the one that fits best. `off` says how badly two fit, and nothing if they cannot be the same. */
export function match<S extends Placed, T extends Entry>(name: string, ours: S[], entries: T[], year: number, arcseconds: number, off: (star: S, entry: T, arcseconds: number) => number | null) {
  const reach = (arcseconds / 3600) * RAD
  const rows = new Map<number, T[]>()
  // In strips of the sky, a little wider than anything here reaches.
  const rowOf = (dec: number) => Math.floor((dec / RAD) * 20)
  for (const e of entries) {
    const row = rows.get(rowOf(e.dec))
    if (row) row.push(e)
    else rows.set(rowOf(e.dec), [e])
  }
  const hits: { star: S; entry: T; off: number }[] = []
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
export const alike = ({ mag }: Placed, entry: Entry, away: number) => {
  const off = entry.mag === undefined ? 0.5 : Math.abs(entry.mag - mag)
  return off > 1 ? null : away / 6 + off
}

// Roman 1987: which constellation a place belongs to, for the sky as it was in 1875.
const borders = (await paper('VI/42/data', ['RA_low', 'RA_up', 'DE_low', 'const'])).map(([from, to, low, con]) => ({ from: +from, to: +to, low: +low, con }))
export function constellationOf({ ra, dec }: Pick<Entry, 'ra' | 'dec'>) {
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

// ---- doubles -----------------------------------------------------------------------------
/** Doubles closer than an arcsecond, from the Washington Double Star Catalog. It calls those with the note X dubious, and what is 7 magnitudes fainter adds no light. That includes a planet, the one of Beta Pictoris. */
export const pairs = new Map<string, Entry & { mag: number; real: boolean }>()
for (const [system, comp, sep, mag1, mag2, notes, ra, dec] of await paper('B/wds/wds', ['WDS', 'Comp', 'sep2', 'mag1', 'mag2', 'Notes', '_RAJ2000', '_DEJ2000'], '&sep2=%3C1')) {
  if (!ra || !mag1 || !sep) continue
  // "BC" and "Ba,Bb" are about B.
  const key = `${system} ${comp[0] ?? 'A'}`
  const real = !notes.includes('X') && !(+mag2 - +mag1 > 7)
  const known = pairs.get(key)
  pairs.set(key, { ra: +ra * RAD, dec: +dec * RAD, mag: Math.min(+mag1, known?.mag ?? Infinity), real: real || (known?.real ?? false) })
}

// ---- size, heat, and light ---------------------------------------------------------------
/** The value that so large a part of them does not exceed. */
export const share = (values: number[], part: number) => values.toSorted((a, b) => a - b)[Math.min(values.length - 1, Math.ceil(part * values.length) - 1)]

/** Two estimates may differ by as much as a distance may be off. */
export const LIMIT = 0.3
/** Steps of 1%. */
const WARMER = 5
/** The models end a little above, in kelvin. */
const HOTTEST = 46000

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
export function belongs(type: string, kelvin: number) {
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

/** Gravity only picks the model for color and edge, so a rough one is enough: the more light, the more mass. */
export function gravityOf(size: number, kelvin: number) {
  if (size < 0.05) return 5
  const mass = Math.max(0.1, Math.min(25, (size ** 2 * (kelvin / SUN_KELVIN) ** 4) ** 0.25))
  return Math.max(0, Math.min(5, 4.44 + Math.log10(mass / size ** 2)))
}

/** How much light the eye gets from each piece of a surface, next to the Sun, in steps of 1% of the temperature. */
const shine = new Map<number, number>()
const stepOf = (kelvin: number) => Math.round(Math.log(Math.min(HOTTEST, kelvin)) * 100)
const visible = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
/** Has to be asked for all temperatures before `fits`. */
export async function shineAt(kelvins: Iterable<number>) {
  const sun = visible(await lightOf(SUN_KELVIN, 4.44))
  for (const step of new Set([...kelvins].flatMap((k) => [stepOf(k), stepOf(k) + WARMER]))) if (!shine.has(step)) shine.set(step, visible(await lightOf(Math.exp(step / 100), 3.5)) / sun)
}

const magnitudes = (light: number) => 2.5 * Math.log10(light)
/**
 * Size, heat, and distance together say how bright a star has to look. Dust can only take away from that: about 1.8 magnitudes in
 * 3,260 light-years, but hardly ever more than one for stars that the eye can see. Where more is missing than an error of 30% in size
 * and 5% in heat explains, one of the values is wrong. This finds hot stars that Gaia takes for several times as wide as they are.
 */
export function fits(ly: number, magnitude: number, size: number, kelvin: number, dust = Math.min(1, (1.8 * ly) / 3260)) {
  const [light, warmer] = [shine.get(stepOf(kelvin))!, shine.get(stepOf(kelvin) + WARMER)!]
  const expected = 4.81 - 5 * Math.log10(size) - magnitudes(light) + 5 * Math.log10(ly / PARSEC_LY / 10)
  const [dimmer, room] = [magnitude - expected, 5 * Math.log10(1 + LIMIT) + magnitudes(warmer / light)]
  return dimmer > -room && dimmer < room + dust
}

/** Color and edge for a temperature and a gravity. */
export const looks = new Map<string, { color: number[]; edge: number[] }>()
export async function lookOf(kelvin: number, gravity: number) {
  // Steps of 1% and half a power of ten are finer than the eye can tell.
  const [k, g] = [Math.round(Math.exp(Math.round(Math.log(kelvin) * 100) / 100)), Math.round(gravity * 2) / 2]
  const key = `${k} ${g}`
  if (!looks.has(key)) {
    const edge = edgeOf(k, g)
    looks.set(key, { color: bright(middle(await lightOf(k, g), edge)), edge: edge.map((x) => round(x, 3)) })
  }
  return key
}
