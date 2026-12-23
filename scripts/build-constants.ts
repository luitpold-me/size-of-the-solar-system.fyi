/** Reads physical constants from NASA NAIF kernels and derives Neptune's color from its spectrum. */
import { writeFile } from 'node:fs/promises'

const NAIF = 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels'
const get = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.text()
}

const [pck, gm, lsk, spectrum, cie] = await Promise.all([
  get(`${NAIF}/pck/pck00011.tpc`),
  get(`${NAIF}/pck/gm_de440.tpc`),
  get(`${NAIF}/lsk/naif0012.tls`),
  get('https://atmos.nmsu.edu/planetary_datasets/infraredneptune.txt'),
  get('https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv'),
])

/** Only text between \begindata and \begintext is data; the rest is commentary. */
const dataOf = (kernel: string) =>
  [...kernel.matchAll(/^\s*\\begindata\s*$([\s\S]*?)(?=^\s*\\begintext\s*$|$(?![\s\S]))/gm)].map((m) => m[1]).join('\n')
const data = dataOf(pck) + dataOf(gm)

function numbers(key: string, optional = false): number[] {
  const m = data.match(new RegExp(`\\b${key}\\s*=\\s*\\(([^)]*)\\)`))
  if (!m) {
    if (optional) return []
    throw new Error(`Missing ${key}`)
  }
  return m[1].trim().split(/[\s,]+/).map((s) => Number(s.replace(/D/i, 'E')))
}

const bodies = Object.fromEntries(
  ([['sun', 10, 0], ['earth', 399, 3], ['moon', 301, 3], ['neptune', 899, 8]] as const).map(([id, naif, system]) => [
    id,
    {
      naif,
      radii: numbers(`BODY${naif}_RADII`),
      gm: numbers(`BODY${naif}_GM`)[0],
      poleRa: numbers(`BODY${naif}_POLE_RA`),
      poleDec: numbers(`BODY${naif}_POLE_DEC`),
      pm: numbers(`BODY${naif}_PM`),
      nutRa: numbers(`BODY${naif}_NUT_PREC_RA`, true),
      nutDec: numbers(`BODY${naif}_NUT_PREC_DEC`, true),
      nutPm: numbers(`BODY${naif}_NUT_PREC_PM`, true),
      nutAngles: system ? numbers(`BODY${system}_NUT_PREC_ANGLES`) : [],
    },
  ]),
)

const leapSeconds = [...dataOf(lsk).matchAll(/(\d+),\s*@(\d{4})-(JAN|JUL)-1/g)].map((m) => ({
  utc: `${m[2]}-${m[3] === 'JAN' ? '01' : '07'}-01`,
  taiMinusUtc: Number(m[1]),
}))

// Color: full-disk albedo x sunlight x CIE 1931 observer, with sunlight itself as white.
const albedo = spectrum.split('\n').map((l) => l.trim().split(/\s+/).map(Number))
  .filter((r) => r.length >= 4 && r.every((x) => !Number.isNaN(x)))
  .map((r) => ({ nm: r[1], a: r[3] }))
const cmf = cie.trim().split('\n').map((l) => l.split(',').map(Number)).filter((r) => r.length >= 4 && !Number.isNaN(r[0]))
const albedoAt = (nm: number) => {
  const i = albedo.findIndex((r) => r.nm >= nm)
  if (i <= 0) return null
  const [p, q] = [albedo[i - 1], albedo[i]]
  return p.a + ((q.a - p.a) * (nm - p.nm)) / (q.nm - p.nm)
}
const T_SUN = 5772 // IAU 2015 nominal solar effective temperature
const planck = (nm: number) => 1 / (nm ** 5 * (Math.exp(1.438777e7 / (nm * T_SUN)) - 1))
const sun = [0, 0, 0]
const neptune = [0, 0, 0]
for (const [nm, ...xyz] of cmf) {
  const a = albedoAt(nm)
  if (a === null) continue
  xyz.slice(0, 3).forEach((c, i) => {
    sun[i] += c * planck(nm)
    neptune[i] += c * planck(nm) * a
  })
}
const toLinearSrgb = ([x, y, z]: number[]) => [
  3.2406 * x - 1.5372 * y - 0.4986 * z,
  -0.9689 * x + 1.8758 * y + 0.0415 * z,
  0.0557 * x - 0.204 * y + 1.057 * z,
]
const white = toLinearSrgb(sun)
const neptuneColor = toLinearSrgb(neptune).map((c, i) => Number((c / white[i]).toFixed(4)))

await writeFile('src/data/constants.json', JSON.stringify({ bodies, leapSeconds, neptuneColor }, null, 2) + '\n')
console.log(bodies.moon.radii, bodies.earth.gm, leapSeconds.length, 'leap seconds; last', leapSeconds.at(-1))
console.log(albedo.length, 'albedo rows', albedo[0], albedo.at(-1), 'Neptune linear sRGB', neptuneColor)
