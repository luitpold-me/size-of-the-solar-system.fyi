/**
 * The stars whose size has been measured. Telescopes far apart see together how wide a star is in the sky: a few thousandths
 * of an arcsecond. With its distance that is a size in km. Without such a measurement there may be an estimate, see build-catalog.ts.
 */
import type { SourceId } from '../src/facts.ts'
import type { Physical } from '../src/system.ts'
import { paper } from './download.ts'
import { edgeOf, lightOf } from './starlight.ts'

/** Distance as parallax in thousandths of an arcsecond, with its error. Direction in radians. */
export interface Placed { id: string; hd: string; mas: number; error: number; ra: number; dec: number }

/** Width in the sky in thousandths of an arcsecond, temperature of the surface in kelvin, both with their error, and gravity as log g. */
interface Measured { mas: number; off: number; kelvin: number; kelvinOff?: number; gravity: number; size: SourceId; heat: SourceId }

const SUN_KM = 695700
const PARSEC_KM = 3.0856775814913673e13
const RAD = Math.PI / 180

// ---- temperatures from spectra -----------------------------------------------------------
const middleOf = (values: number[]) => values.toSorted((a, b) => a - b).at(values.length / 2)!
/** PASTEL collects what many authors found from the spectra of stars. */
const spectra = (await paper('B/pastel/pastel', ['RAdeg', 'DEdeg', 'Teff', 'logg'], '&Teff=%3E0')).map((r) => ({ ra: +r[0] * RAD, dec: +r[1] * RAD, kelvin: +r[2], gravity: r[3] === '' ? null : +r[3] }))
/** In strips of the sky, because half a million stars ask. */
const rowOf = (dec: number) => Math.floor(dec * 1000)
const rows = new Map<number, typeof spectra>()
for (const x of spectra) {
  const row = rows.get(rowOf(x.dec))
  if (row) row.push(x)
  else rows.set(rowOf(x.dec), [x])
}
/** The middle of all of them, and how far they usually are from it. Nothing if nobody looked. */
export function heatOf({ ra, dec }: Pick<Placed, 'ra' | 'dec'>) {
  const row = rowOf(dec)
  const near = [row - 1, row, row + 1].flatMap((r) => rows.get(r) ?? []).filter((x) => Math.abs(x.dec - dec) < 6e-5 && Math.abs(x.ra - ra) * Math.cos(dec) < 6e-5)
  if (!near.length) return null
  const kelvin = middleOf(near.map((x) => x.kelvin))
  return {
    kelvin, gravity: middleOf(near.flatMap((x) => x.gravity ?? [])),
    ...(near.length > 2 && { kelvinOff: Math.round(1.4826 * middleOf(near.map((x) => Math.abs(x.kelvin - kelvin)))) }),
  }
}

// ---- papers with a table, by number in the catalog of Henry Draper -----------------------
/** Newest first. `kelvin` follows from the size and from all the light that arrives here, `spectrum` is what the paper found elsewhere. */
const byNumber = new Map<string, { mas: number; off: number; kelvin: number; kelvinOff: number; spectrum?: number; gravity?: number; source: SourceId }[]>()
const take = (hd: string, m: NonNullable<ReturnType<typeof byNumber.get>>[number]) => byNumber.set(hd, [...(byNumber.get(hd) ?? []), m])
for (const [source, sizes, heats, name] of [
  ['baines2025', 'J/AJ/169/293/table6', 'J/AJ/169/293/table7', ['HD', 'theta-ld-f', 'e_theta-ld-f']],
  ['baines2021', 'J/AJ/162/198/table4', 'J/AJ/162/198/table5', ['Target', 'theta-ld-f', 'e_theta-ld-f']],
  ['baines2018', 'J/AJ/155/30/table4', 'J/AJ/155/30/table5', ['HD', 'theta-LDf', 'e_theta-LDf']],
] as const) {
  const heat = new Map((await paper(heats, [name[0], 'Teff', 'e_Teff'])).map((r) => [r[0], r]))
  for (const [hd, mas, off, spectrum, gravity] of await paper(sizes, [...name, 'Teff', 'logg'])) {
    const [, kelvin, kelvinOff] = heat.get(hd)!
    take(hd, { mas: +mas, off: +off, kelvin: +kelvin, kelvinOff: +kelvinOff, spectrum: +spectrum, gravity: +gravity, source })
  }
}
for (const [hd, mas, off, kelvin, kelvinOff] of await paper('J/ApJ/746/101/targets', ['HD', 'D(LD)', 'e_D(LD)', 'Teff', 'e_Teff']))
  take(hd, { mas: +mas, off: +off, kelvin: +kelvin, kelvinOff: +kelvinOff, source: 'boyajian2012a' })
/**
 * Two telescopes can disagree about a small star by a third, far more than their stated errors. So a size only counts if the
 * temperature that follows from it is that of the spectra. Being off by 3% there means 6% in size.
 */
const AGREE = 0.03
/** Eta Aquilae has no steady size: it swells and shrinks within a week. */
const UNSTEADY = 'pagru'
export function fromTables(star: Pick<Placed, 'hd' | 'ra' | 'dec'>): Measured | undefined {
  const heat = heatOf(star)
  for (const { mas, off, kelvin, kelvinOff, spectrum, gravity = 4.4, source } of byNumber.get(star.hd) ?? []) {
    if (Math.abs(kelvin / (heat?.kelvin ?? spectrum ?? NaN) - 1) > AGREE || off / mas > 0.1) continue
    return heat ? { mas, off, size: source, heat: 'pastel', ...heat, gravity: heat.gravity ?? gravity } : { mas, off, kelvin, kelvinOff, gravity, size: source, heat: source }
  }
}

// ---- single stars ------------------------------------------------------------------------
type Row = [id: string, mas: number, off: number, kelvin: number, kelvinOff: number | undefined, gravity: number, size: SourceId, heat?: SourceId]
/** Read in the papers one by one. Gravity only picks the model for color and edge, so a rough one is enough. */
const SINGLE: Row[] = [
  ['alphacentauria', 8.502, 0.038, 5795, 19, 4.3, 'kervella2017'],
  ['alphacentaurib', 5.999, 0.025, 5231, 21, 4.5, 'kervella2017'],
  ['proximacentauri', 1.103, 0.007, 2901, 68, 5, 'rabus2019'],
  ['barnardsstar', 0.952, 0.005, 3224, 10, 5, 'boyajian2012b'],
  ['wolf359', 0.582, 0.02, 2657, 20, 5, 'rabus2019'],
  ['lalande21185', 1.432, 0.013, 3465, 17, 5, 'boyajian2012b'],
  ['sirius', 6.041, 0.017, 9845, 64, 4.3, 'davis2011'],
  ['gliese65a', 0.573, 0.021, 2784, 58, 5, 'kervella2016', 'macdonald2018'],
  ['gliese65b', 0.554, 0.022, 2728, 60, 5, 'kervella2016', 'macdonald2018'],
  ['ross154', 0.642, 0.02, 3162, 30, 5, 'rabus2019'],
  ['epsiloneridani', 2.144, 0.011, 5052, 33, 4.6, 'rains2020'],
  ['lacaille9352', 1.328, 0.005, 3692, 57, 5, 'rabus2019'],
  ['ross128', 0.54, 0.029, 3264, 24, 5, 'rabus2019'],
  // Boyajian used the diameters of Kervella for a better temperature.
  ['61cygnia', 1.775, 0.013, 4355, 17, 4.6, 'kervella2008', 'boyajian2012b'],
  ['61cygnib', 1.581, 0.022, 3954, 28, 4.6, 'kervella2008', 'boyajian2012b'],
  ['epsilonindi', 1.817, 0.013, 4649, 84, 4.6, 'rains2020'],
  ['tauceti', 2.054, 0.011, 5347, 18, 4.5, 'rains2020'],
  ['keid', 1.486, 0.012, 5126, 30, 4.5, 'rains2020'],
  ['rana', 2.411, 0.009, 5022, 34, 3.8, 'rains2020'],
  ['alphahydri', 1.46, 0.016, 7087, 47, 4, 'rains2020'],
  ['betatrianguliaustralis', 1.462, 0.013, 7171, 35, 4.2, 'rains2020'],
  ['kausborealis', 4.06, 0.015, 4768, 36, 2.7, 'rains2020'],
  ['etascorpii', 1.416, 0.017, 6533, 46, 3.9, 'rains2020'],
  ['deltapavonis', 1.828, 0.025, 5571, 48, 4.3, 'rains2020'],
  ['groombridge34', 1.005, 0.005, 3563, 11, 5, 'boyajian2012b'],
  ['struve2398a', 0.937, 0.008, 3407, 15, 5, 'boyajian2012b'],
  ['struve2398b', 0.851, 0.015, 3104, 28, 5, 'boyajian2012b'],
  ['kapteynsstar', 0.692, 0.06, 3570, 156, 5, 'segransan2003'],
  ['luytensstar', 0.783, 0.01, 3253, 39, 5, 'rabus2019'],
  ['gliese687', 0.859, 0.014, 3413, 28, 5, 'boyajian2012b'],
  ['gliese876', 0.705, 0.009, 3275, 18, 5, 'rabus2019'],
  ['helvetios', 0.685, 0.011, 5750, 46, 4.3, 'boyajian2013'],
  ['fomalhaut', 2.223, 0.022, 8459, 44, 4.2, 'mennesson2014', 'boyajian2013'],
  ['canopus', 7.184, 0.029, 7661, 81, 1.7, 'domiciano2021'],
  ['arcturus', 21.06, 0.17, 4286, 30, 1.7, 'ramirez2011'],
  ['aldebaran', 20.58, 0.03, 3934, 41, 1.2, 'richichi2005'],
  ['betelgeuse', 42.28, 0.43, 3641, 53, 0, 'montarges2014', 'perrin2004'],
  ['antares', 37.38, 0.06, 3660, 120, 0, 'ohnaka2013'],
  // The temperature that comes with its diameter is that of a star of another type, and its authors call the measured light very uncertain.
  ['deneb', 2.512, 0.029, 8525, 75, 1.1, 'baines2025', 'schiller2008'],
  ['castor', 1.289, 0.003, 9750, undefined, 4.2, 'torres2022'],
  ['castorb', 1.017, 0.007, 8250, undefined, 4.3, 'torres2022'],
  ['mimosa', 0.699, 0.018, 27600, 1110, 3.6, 'vogel2025', 'code1976'],
  ['adhara', 0.792, 0.03, 20990, 760, 3.6, 'magic2024', 'code1976'],
  ['bellatrix', 0.765, 0.02, 21580, 790, 3.7, 'magic2024', 'code1976'],
  // The paper took too little light into account, but other telescopes found the same size.
  ['rigel', 2.606, 0.009, 12115, undefined, 1.8, 'baines2018', 'pastel'],
  ['alkaid', 0.828, 0.021, 17535, undefined, 4, 'magic2024', 'pastel'],
]
const byId = new Map(SINGLE.map(([id, mas, off, kelvin, kelvinOff, gravity, size, heat]) => [id, { mas, off, kelvin, kelvinOff, gravity, size, heat: heat ?? size } as Measured]))

/** White dwarfs, too small for that. Their size follows from their light, temperature, and distance. Radius in Suns, at the distance in parsecs that the paper takes. */
const DWARFS: Record<string, { suns: number; off: number; parsecs: number; kelvin: number; kelvinOff: number; source: SourceId }> = {
  siriusb: { suns: 0.008098, off: 0.000046, parsecs: 1000 / 378.9, kelvin: 25369, kelvinOff: 46, source: 'bond2017' },
  procyonb: { suns: 0.01232, off: 0.00032, parsecs: 1000 / 285, kelvin: 7740, kelvinOff: 50, source: 'bond2015' },
}

/**
 * They turn so fast that they are flat, and where the poles are closer to the center, they are hotter. Radii at the equator
 * and at the poles in Suns, temperatures of poles and equator. `tilt` is the angle between the axis and our line of sight,
 * `turn` the direction of the visible pole in our sky, from north over east, both in degrees. `fade` says how closely the
 * temperature follows gravity.
 */
const FLAT: Record<string, { suns: [number, number]; off: number; parsecs: number; poles: number; belt: number; fade: number; tilt: number; turn: number; gravity: number; source: SourceId }> = {
  vega: { suns: [2.726, 2.418], off: 0.006, parsecs: 7.68, poles: 10070, belt: 8910, fade: 0.231, tilt: 6.2, turn: -58, gravity: 4, source: 'monnier2012' },
  altair: { suns: [2.029, 1.634], off: 0.007, parsecs: 5.14, poles: 8450, belt: 6860, fade: 0.19, tilt: 57.2, turn: -61.8, gravity: 4.2, source: 'monnier2007' },
  // Seen from the side: the authors set how closely heat follows gravity.
  rasalhague: { suns: [2.871, 2.39], off: 0.02, parsecs: 14.68, poles: 9300, belt: 7460, fade: 0.25, tilt: 87.7, turn: -53.88, gravity: 3.9, source: 'zhao2009' },
  alderamin: { suns: [2.74, 2.162], off: 0.044, parsecs: 14.96, poles: 8588, belt: 6574, fade: 0.216, tilt: 55.7, turn: -178.84, gravity: 3.9, source: 'zhao2009' },
  caph: { suns: [3.79, 3.06], off: 0.1, parsecs: 16.8, poles: 7208, belt: 6167, fade: 0.146, tilt: 19.9, turn: -7.09, gravity: 3.6, source: 'che2011' },
  regulus: { suns: [4.21, 3.22], off: 0.07, parsecs: 24.31, poles: 14520, belt: 11010, fade: 0.188, tilt: 86.3, turn: 258, gravity: 3.7, source: 'che2011' },
  achernar: { suns: [9.16, 6.78], off: 0.22, parsecs: 42.75, poles: 17124, belt: 12673, fade: 0.166, tilt: 60.6, turn: 216.9, gravity: 3.2, source: 'domiciano2014' },
}

// ------------------------------------------------------------------------------------------
const sunlight = await lightOf(5772, 4.44)
/** Color of the middle of the disk, where the Sun is white. The middle is brighter than the average: by 1 + p/2, if light fades with the power p. */
export const middle = (light: number[], edge: number[]) => light.map((v, k) => (v * (1 + edge[k] / 2)) / (sunlight[k] * (1 + SUN_EDGE[k] / 2)))
const SUN_EDGE = edgeOf(5772, 4.44)
export const round = (x: number, digits: number) => Number(x.toPrecision(digits))
export const bright = (color: number[], most = Math.max(...color)) => color.map((c) => round(c / most, 3))

/** How the light of a flat star changes between equator and poles: its shape and gravity follow from how fast it turns. */
async function belt({ suns: [wide, high], poles, belt, fade, gravity }: (typeof FLAT)[string], edge: number[]) {
  const flat = wide / high
  // Roche's model: all mass in the center. Along the surface, the pull and the swing add up to the same.
  const spin = (2 * (1 - 1 / flat)) / flat ** 2
  const rows: { up: number; kelvin: number; light: number[] }[] = []
  for (let i = 0; i < 10; i++) {
    const latitude = (i / 9) * (Math.PI / 2)
    const across = Math.cos(latitude) ** 2
    let r = 1
    for (let n = 0; n < 200; n++) r = 1 / (1 - (spin * r * r * across) / 2)
    const pull = Math.hypot(-1 / r ** 2 + spin * r * across, spin * r * Math.sqrt(across) * Math.sin(latitude))
    const kelvin = poles * pull ** fade
    rows.push({ up: Math.sin(latitude), kelvin, light: middle(await lightOf(kelvin, gravity), edge) })
  }
  const [low, top] = [rows[0], rows.at(-1)!]
  if (Math.abs(low.kelvin - belt) > 250) throw new Error(`The equator should have ${belt} K, not ${low.kelvin}`)
  const off = (p: number) => rows.reduce((sum, { up, light }) => sum + light.reduce((s, v, k) => s + ((low.light[k] + (top.light[k] - low.light[k]) * up ** p - v) / top.light[k]) ** 2, 0), 0)
  let best = 2
  for (let step = 1; step > 1e-3; step /= 2) best = [Math.max(0.1, best - step), best, best + step].sort((p, q) => off(p) - off(q))[0]
  const most = Math.max(...top.light)
  return { color: bright(top.light), belt: bright(low.light, most), rise: round(best, 3), miss: Math.sqrt(off(best) / rows.length / 3) }
}

/** The pole as right ascension and declination, from how it looks in our sky. */
function poleOf({ ra, dec }: Placed, tilt: number, turn: number) {
  const [sr, cr, sd, cd] = [Math.sin(ra), Math.cos(ra), Math.sin(dec), Math.cos(dec)]
  const [away, north, east] = [[cd * cr, cd * sr, sd], [-sd * cr, -sd * sr, cd], [-sr, cr, 0]]
  const [x, y, z] = away.map((a, k) => Math.sin(tilt * RAD) * (Math.cos(turn * RAD) * north[k] + Math.sin(turn * RAD) * east[k]) - Math.cos(tilt * RAD) * a)
  return { poleRa: [round(Math.atan2(y, x) / RAD, 6), 0], poleDec: [round(Math.asin(z) / RAD, 6), 0], pm: [0, 0], nutRa: [], nutDec: [], nutPm: [], nutAngles: [], nutDegree: [0] }
}

export async function sunsOf(stars: Placed[]) {
  const out: Record<string, Physical> = {}
  const known = new Set(stars.map((s) => s.id))
  for (const id of [...byId.keys(), ...Object.keys(DWARFS), ...Object.keys(FLAT)]) if (!known.has(id)) throw new Error(`No star is called ${id}`)
  for (const star of stars) {
    const parsecs = 1000 / star.mas
    const far = star.error / star.mas
    const [flat, dwarf] = [FLAT[star.id], DWARFS[star.id]]
    const kilometers = (radius: number) => round(radius, 5)
    const errors = (own: number) => ({ off: round(Math.hypot(own, far), 2) })
    if (flat) {
      const [wide, high] = flat.suns.map((r) => kilometers(((r * SUN_KM) / flat.parsecs) * parsecs))
      const edge = edgeOf((flat.poles + flat.belt) / 2, flat.gravity)
      const { miss, ...light } = await belt(flat, edge)
      console.log(star.id, 'light between equator and poles is off by', `${(miss * 100).toFixed(1)}%`)
      out[star.id] = { radii: [wide, wide, high], model: poleOf(star, flat.tilt, flat.turn), light: { ...light, edge: edge.map((x) => round(x, 3)), kelvin: [flat.belt, flat.poles], ...errors(flat.off / flat.suns[0]) }, from: { size: flat.source, heat: flat.source } }
      continue
    }
    const m = byId.get(star.id) ?? fromTables(star)
    if ((!dwarf && !m) || star.id === UNSTEADY) continue
    const radius = dwarf ? (dwarf.suns * SUN_KM * parsecs) / dwarf.parsecs : ((m!.mas / 2 / 3.6e6) * RAD) * parsecs * PARSEC_KM
    const { kelvin, kelvinOff } = dwarf ?? m!
    const gravity = dwarf ? 5 : m!.gravity
    const edge = edgeOf(kelvin, gravity)
    out[star.id] = {
      radii: [1, 1, 1].map(() => kilometers(radius)),
      light: { color: bright(middle(await lightOf(kelvin, gravity), edge)), edge: edge.map((x) => round(x, 3)), kelvin: [kelvin], ...(kelvinOff && { kelvinOff }), ...errors(dwarf ? dwarf.off / dwarf.suns : m!.off / m!.mas) },
      from: { size: dwarf?.source ?? m!.size, heat: dwarf?.source ?? m!.heat },
    }
  }
  return out
}
