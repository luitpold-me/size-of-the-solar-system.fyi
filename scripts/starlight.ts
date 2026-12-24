/** What stars look like from close by, as models of their atmospheres have it: the color of the light, and how much darker the edge is. */
import { observer, toLinearSrgb } from './color.ts'
import { download } from './download.ts'
import { readFits } from './fits.ts'

/** The table in a FITS file, by column. `rows` picks some of them, because the finest spectra are huge. */
async function tableOf(url: string, rows?: [first: number, end: number]) {
  const [, { header, start }] = readFits(await download(url, [0, 28799]))
  const [first, end] = rows ?? [0, Number(header.NAXIS2)]
  const width = Number(header.NAXIS1)
  const bytes = await download(url, [start + first * width, start + end * width - 1])
  const columns = new Map<string, number[]>()
  let at = 0
  for (let i = 1; i <= Number(header.TFIELDS); i++) {
    const double = String(header[`TFORM${i}`]).endsWith('D')
    const from = at
    columns.set(String(header[`TTYPE${i}`]), Array.from({ length: end - first }, (_, r) => (double ? bytes.readDoubleBE(r * width + from) : bytes.readFloatBE(r * width + from))))
    at += double ? 8 : 4
  }
  if (at !== width) throw new Error(`Unexpected columns: ${url}`)
  return columns
}

const GRIDS = 'https://archive.stsci.edu/hlsps/reference-atlases/cdbs/grid'
/**
 * Spectra of stars with the composition of the Sun. From 3,500 K on, those of Castelli & Kurucz 2004. Below that there are
 * only the PHOENIX models, which are fine for dwarfs but jump from one gravity to the next for giants. The rows are what the eye sees.
 */
const spectraOf = (kelvin: number) => (kelvin >= 3500 ? tableOf(`${GRIDS}/ck04models/ckp00/ckp00_${kelvin}.fits`) : tableOf(`${GRIDS}/phoenix/phoenixm00/phoenixm00_${kelvin}.fits`, [25500, 36950]))
const stepAt = (kelvin: number) => (kelvin < 3500 ? 100 : kelvin < 13000 ? 250 : 1000)

/** Light of a piece of surface as linear sRGB. */
async function model(kelvin: number, gravity: number) {
  const table = await spectraOf(kelvin)
  const angstrom = table.get('WAVELENGTH')!
  const [first, last] = [observer[0][0], observer.at(-1)![0]]
  if (angstrom[0] > first * 10 || angstrom.at(-1)! < last * 10) throw new Error(`Unexpected wavelengths at ${kelvin} K`)
  // Not every gravity exists: a hot star with a weak one would blow itself apart.
  const [, flux] = [...table].filter(([name, values]) => /^g\d\d$/.test(name) && values.some((v) => v > 0)).sort(([a], [b]) => Math.abs(+a.slice(1) - gravity * 10) - Math.abs(+b.slice(1) - gravity * 10))[0]
  const sum = [0, 0, 0]
  for (let i = 1; i < angstrom.length - 1; i++) {
    const nm = angstrom[i] / 10
    if (nm < first || nm >= last) continue
    const at = Math.floor(nm - first)
    const share = nm - first - at
    const light = (flux[i] * (angstrom[i + 1] - angstrom[i - 1])) / 2
    for (let k = 0; k < 3; k++) sum[k] += light * (observer[at][k + 1] * (1 - share) + observer[at + 1][k + 1] * share)
  }
  return toLinearSrgb(sum)
}

/** The same between two models, where brightness grows like a power of the temperature. */
export async function lightOf(kelvin: number, gravity: number) {
  const step = stepAt(kelvin)
  const low = Math.floor(kelvin / step) * step
  const share = Math.log(kelvin / low) / Math.log((low + step) / low)
  const [a, b] = [await model(low, gravity), await model(low + step, gravity)]
  return a.map((v, k) => v ** (1 - share) * b[k] ** share)
}

// ---- edges -------------------------------------------------------------------------------
/** The bands B, V, and R of astronomers, in nm. */
const BANDS = { B: 436, V: 545, R: 641 }
/** Red, green, and blue of a screen, as for the Sun in src/scene.ts. */
const SCREEN = [611.4, 549.1, 464.2]

/** Four numbers describe how light fades toward the edge. One comes close enough: how bright it is, as a power of the cosine of the angle. */
function powerOf(a: number[]) {
  const steps = Array.from({ length: 40 }, (_, i) => (i + 0.5) / 40)
  const law = (mu: number) => 1 - a.reduce((sum, v, k) => sum + v * (1 - mu ** ((k + 1) / 2)), 0)
  const off = (p: number) => steps.reduce((sum, mu) => sum + mu * (law(mu) - mu ** p) ** 2, 0)
  let best = 0.5
  for (let step = 0.25; step > 1e-4; step /= 2) best = [best - step, best, best + step].sort((p, q) => off(p) - off(q))[0]
  return best
}
const VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-out.max=unlimited&-source='
/** One table of a paper as the archive in Strasbourg keeps it. */
export async function paper(table: string, columns: string[], more = '') {
  const file = (await download(`${VIZIER}${table.replace('+', '%2B')}${columns.map((c) => `&-out=${encodeURIComponent(c)}`).join('')}${more}`)).toString()
  const [head, , , ...rows] = file.split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t').map((v) => v.trim()))
  if (head?.join() !== columns.join() || !rows.length) throw new Error(`${table} has changed its form`)
  return rows
}
/** Claret & Bloemen 2011, for the same two sets of models. */
const edges = await Promise.all(Object.keys(BANDS).map(async (band) => (await paper('J/A+A/529/A75/tableeq5', ['logg', 'Teff', 'a1', 'a2', 'a3', 'a4', 'Mod', 'Filt'], `&Z=0&xi=2&Met=L&Filt=${band}`))
  // The archive takes V and v for the same, but they are two bands.
  .filter((r) => r[7] === band).map((r) => ({ gravity: +r[0], kelvin: +r[1], a: r.slice(2, 6).map(Number), hot: r[6] === 'A' }))))

/** For red, green, and blue: the power of the cosine by which light fades toward the edge. */
export function edgeOf(kelvin: number, gravity: number) {
  const at = Object.values(BANDS).map((nm, i) => {
    const sides = [false, true].map((above) => edges[i].filter((r) => r.hot === kelvin >= 3500 && (above ? r.kelvin > kelvin : r.kelvin <= kelvin))
      .sort((a, b) => Math.abs(a.kelvin - kelvin) - Math.abs(b.kelvin - kelvin) || Math.abs(a.gravity - gravity) - Math.abs(b.gravity - gravity))[0])
    const [a, b] = sides
    const share = (kelvin - a.kelvin) / (b.kelvin - a.kelvin)
    return { x: 1 / nm, power: powerOf(a.a) * (1 - share) + powerOf(b.a) * share }
  })
  return SCREEN.map((nm) => {
    const [a, b] = nm > BANDS.V ? [at[1], at[2]] : [at[0], at[1]]
    return a.power + ((b.power - a.power) * (1 / nm - a.x)) / (b.x - a.x)
  })
}
