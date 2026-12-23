/** Collects size, mass, rotation and brightness of every body, each with its source, and calculates colors from spectra. */
import { writeFile } from 'node:fs/promises'
import manifest from '../src/data/ephemeris.json' with { type: 'json' }
import { BODIES, isProbe, type BodyId } from '../src/bodies.ts'
import type { EphemerisManifest } from '../src/ephemeris.ts'
import type { SourceId } from '../src/facts.ts'
import type { Physical } from '../src/system.ts'
import { sheet } from './horizons.ts'

const NAIF = 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels'
const get = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.text()
}

const [pck, gm, lsk, planetPage, cie] = await Promise.all([
  get(`${NAIF}/pck/pck00011.tpc`),
  get(`${NAIF}/pck/gm_de440.tpc`),
  get(`${NAIF}/lsk/naif0012.tls`),
  get('https://ssd.jpl.nasa.gov/planets/phys_par.html'),
  get('https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv'),
])

/** Only text between \begindata and \begintext is data; the rest is commentary. */
const dataOf = (kernel: string) =>
  [...kernel.matchAll(/^\s*\\begindata\s*$([\s\S]*?)(?=^\s*\\begintext\s*$|$(?![\s\S]))/gm)].map((m) => m[1]).join('\n')
const data = dataOf(pck) + dataOf(gm)

function numbers(key: string, optional = false): number[] {
  const m = data.match(new RegExp(`\\b${key}\\s*=\\s*(?:\\(([^)]*)\\)|(\\S+))`))
  if (!m) {
    if (optional) return []
    throw new Error(`Missing ${key}`)
  }
  return (m[1] ?? m[2]).trim().split(/[\s,]+/).map((s) => Number(s.replace(/D/i, 'E')))
}

/** NAIF number of a body, and the planetary system whose precession angles its rotation uses. */
const NAIF_ID: Partial<Record<BodyId, number>> = {
  sun: 10, mercury: 199, venus: 299, earth: 399, moon: 301, mars: 499, phobos: 401, deimos: 402,
  jupiter: 599, io: 501, europa: 502, ganymede: 503, callisto: 504,
  saturn: 699, mimas: 601, enceladus: 602, tethys: 603, dione: 604, rhea: 605, titan: 606, hyperion: 607, iapetus: 608, phoebe: 609,
  uranus: 799, ariel: 701, umbriel: 702, titania: 703, oberon: 704, miranda: 705,
  neptune: 899, triton: 801, nereid: 802, proteus: 808, pluto: 999, charon: 901,
  ceres: 2000001, pallas: 2000002, juno: 2000003, vesta: 2000004, hygiea: 2000010, psyche: 2000016,
  ida: 2431010, eros: 2000433, itokawa: 2025143,
}
/** Numbers in the JPL Small-Body Database. */
const SBDB: Partial<Record<BodyId, number>> = {
  ceres: 1, eris: 136199, haumea: 136108, makemake: 136472, vesta: 4, pallas: 2, juno: 3, hygiea: 10, psyche: 16,
  ida: 243, eros: 433, itokawa: 25143, ryugu: 162173, bennu: 101955, didymos: 65803, apophis: 99942,
}

const G = 6.6743e-20 // km^3 kg^-1 s^-2, CODATA 2022

/** Three semi-axes from three full lengths, for bodies whose orientation is known. */
const half = (...lengths: number[]) => lengths.map((x) => x / 2)
const ball = (radius: number) => [radius, radius, radius]

/**
 * Newer measurements than the JPL tables have, read from the Wikipedia article of each body, which
 * names the papers: Mallama 2017 (Mercury, Venus, Mars), Mankovich 2019 (Saturn's rotation),
 * Brozovic 2024 (Pluto, Charon), Park 2019 and Ciarniello 2020 (Ceres), Ortiz 2017, Proudfoot 2024
 * and 2026 (Haumea), Hromakina 2019 and Bamberger 2025 (Makemake), Sicardy 2011, Holler 2021 and
 * Szakats 2023 (Eris), Ernst 2023, Simonelli 1998 and Thomas 1996 (Phobos, Deimos), Oberst &
 * Schuster 2004 and Lopes 2023 (Io), Dhingra (Europa), Nadezhdina 2024 and Buratti 1991 (Ganymede,
 * Callisto), Verbiscer 2007 and 2018 (moons of Saturn), Tajeddine 2014 (Mimas), Park 2024
 * (Enceladus), Tortora 2016 (Rhea), Corlies 2017 (Titan), Zubarev 2025 (Hyperion), Rambaux 2020 and
 * Miller 2011 (Phoebe), Jacobson & Park 2025, Showalter 2006, Karkoschka 2001, Assafin 2023 and
 * DeColibus 2026 (moons of Uranus), Karkoschka 2003 (Proteus), Li 2013 (Vesta), Vernazza 2021 and
 * Fuentes-Munoz 2025 (Juno, Hygiea), Shepard 2021 (Psyche), Belton 1996 (Ida), Fujiwara 2006 and
 * Mueller 2011 (Itokawa, one of four values from 0.23 to 0.53), Watanabe 2019 (Ryugu), Cheng 2023
 * and Naidu 2020 (Didymos).
 */
const ARTICLE: Partial<Record<BodyId, Partial<Physical>>> = {
  mercury: { albedo: 0.142 },
  venus: { albedo: 0.689 },
  mars: { albedo: 0.17 },
  saturn: { spinDays: (10 + 33 / 60 + 38 / 3600) / 24 },
  pluto: { kg: 1.3025e22, albedo: 0.52 },
  ceres: { radii: half(966.42, 962, 891.86), albedo: 0.097 },
  haumea: { radii: ball(772), lengths: [2122, 1688, 1036], kg: 3.952e21, massLabel: 'Mass with its moons', spinDays: 3.915341 / 24, albedos: [0.51, 0.66], albedosBy: 'study' },
  makemake: { kg: 2.69e21, albedo: 0.82 },
  eris: { radii: ball(1163), kg: 1.638e22, spinDays: 15.786, albedo: 0.96 },
  phobos: { radii: half(25.9, 22.6, 18.32), albedo: 0.071 },
  deimos: { radii: half(16.08, 11.78, 10.22), albedo: 0.068 },
  io: { radii: half(3662.2, 3640.8, 3633.2), albedo: 0.62 },
  europa: { albedos: [0.62, 0.72], albedosBy: 'side' },
  ganymede: { radii: half(5271.48, 5264.76, 5258.56), albedos: [0.43, 0.46], albedosBy: 'side' },
  callisto: { albedos: [0.2, 0.23], albedosBy: 'side' },
  mimas: { radii: half(413.2, 391.46, 380.94), albedo: 0.962 },
  enceladus: { radii: half(512.42, 502.78, 497.26), albedo: 1.375 },
  tethys: { albedo: 1.229 },
  dione: { albedo: 0.998 },
  rhea: { radii: half(1531.36, 1527.2, 1525.72), albedo: 0.949 },
  titan: { radii: half(5150.248, 5149.492, 5148.828) },
  hyperion: { radii: ball(133.6), lengths: [361.8, 258, 204], albedo: 0.44 },
  iapetus: { albedos: [0.04, 0.45], albedosBy: 'side' },
  phoebe: { radii: half(219.4, 219.4, 202.4), albedo: 0.0856 },
  miranda: { kg: 6.16e19, albedo: 0.462 },
  ariel: { kg: 1.25e21, albedo: 0.533 },
  umbriel: { radii: ball(582.4), kg: 1.28e21, albedo: 0.26 },
  titania: { kg: 3.338e21, albedo: 0.346 },
  oberon: { kg: 3.209e21, albedo: 0.295 },
  triton: { albedo: 0.76 },
  proteus: { kg: null, albedo: 0.096 },
  nereid: { spinDays: 11.594 / 24, albedos: [0.25, 0.27], albedosBy: 'study' },
  charon: { kg: 1.5897e21, albedo: 0.38 },
  vesta: { radii: half(569.24, 554.48, 452.46), albedo: 0.38 },
  juno: { radii: ball(127), lengths: [288, 250, 225], kg: 2.719e19, spinDays: 7.209531 / 24, albedo: 0.202 },
  hygiea: { radii: ball(216.5), lengths: [450, 430, 424], kg: 8.237e19, spinDays: 13.82559 / 24, albedo: 0.063 },
  psyche: { kg: 2.395e19, spinDays: 4.195948 / 24, albedo: 0.16 },
  ida: { radii: half(59.8, 25.4, 18.6) },
  itokawa: { kg: 3.51e10, albedo: 0.283 },
  ryugu: { radii: ball(0.448), lengths: [1.004, 1.004, 0.876], kg: 4.5e11 },
  didymos: { radii: ball(0.3825), lengths: [0.851, 0.849, 0.62], kg: 5.4e11, massLabel: 'Mass with its moon', spinDays: 2.26 / 24, albedo: 0.15 },
}

/** JPL's planet page: radius, albedo, rotation and orbit by name. */
const planetRows = new Map([...planetPage.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) => {
  const cells = [...row.matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map(([c]) => c.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim())
  return [cells[0]?.toLowerCase(), cells.slice(1).map((c) => Number.parseFloat(c))] as const
}))
const YEAR = 365.25

async function small(id: BodyId) {
  const res = JSON.parse(await get(`https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=${SBDB[id]}&phys-par=1&full-prec=1`)) as {
    phys_par: { name: string; value: string }[]
    orbit: { elements: { name: string; value: string }[] }
  }
  const value = (name: string) => res.phys_par.find((p) => p.name === name)?.value
  return {
    diameter: Number(value('diameter')), gm: Number(value('GM')), hours: Number(value('rot_per')), albedo: Number(value('albedo')),
    lengths: value('extent')?.split('x').map(Number),
    orbitDays: Number(res.orbit.elements.find((e) => e.name === 'per')!.value),
  }
}

const curves = new Map((manifest as unknown as EphemerisManifest).curves.map((c) => [c.id, c]))

async function physical(id: BodyId, parent?: BodyId): Promise<Physical> {
  const naif = NAIF_ID[id]
  const out: Physical = { radii: [], from: {} }
  const put = (part: keyof Physical['from'], source: SourceId, values: Partial<Physical>) => {
    if (Object.values(values).some((v) => v === undefined || [v].flat().some((x) => typeof x === 'number' && !(Math.abs(x) > 0)))) return
    Object.assign(out, values)
    out.from[part] = source
  }

  // Later lines win: general tables first, then better sources.
  const s = SBDB[id] ? await small(id) : null
  if (s) {
    put('size', 'sbdb', { radii: Array(3).fill(s.diameter / 2) })
    if (out.from.size && s.lengths && s.lengths.length > 2 && s.lengths.every(Boolean)) out.lengths = s.lengths
    put('mass', 'sbdb', { gm: s.gm })
    put('spin', 'sbdb', { spinDays: s.hours / 24 })
    put('orbit', 'sbdb', { orbitDays: s.orbitDays })
    put('albedo', 'sbdb', { albedo: s.albedo })
  }
  const row = planetRows.get(id)
  if (row) {
    if (!out.radii.length || !out.radii[0]) put('size', 'planets', { radii: [row[0], row[0], row[1] ** 3 / row[0] ** 2] })
    if (!out.gm) put('mass', 'planets', { gm: row[2] * (id in SBDB ? 1e18 : 1e24) * G })
    if (!s) put('orbit', 'planets', { orbitDays: row[5] * YEAR })
    if (!out.albedo) put('albedo', 'planets', { albedo: row[7] })
  }
  if (naif) {
    const [radii, mass, pm] = [numbers(`BODY${naif}_RADII`, true), numbers(`BODY${naif}_GM`, true)[0], numbers(`BODY${naif}_PM`, true)]
    if (mass) put('mass', naif === 2000433 ? 'pck' : 'gm', { gm: mass })
    if (pm.length) {
      put('spin', 'pck', { spinDays: 360 / pm[1] })
      const system = naif < 1000 && naif > 100 ? Math.floor(naif / 100) : 0
      const degree = numbers(`BODY${system}_MAX_PHASE_DEGREE`, true)[0] ?? 1
      out.model = {
        poleRa: numbers(`BODY${naif}_POLE_RA`), poleDec: numbers(`BODY${naif}_POLE_DEC`), pm,
        nutRa: numbers(`BODY${naif}_NUT_PREC_RA`, true), nutDec: numbers(`BODY${naif}_NUT_PREC_DEC`, true), nutPm: numbers(`BODY${naif}_NUT_PREC_PM`, true),
        // Each angle is a polynomial in time; most systems use two terms, Mars three.
        nutAngles: system ? numbers(`BODY${system}_NUT_PREC_ANGLES`, true) : [], nutDegree: [degree],
      }
      if (radii.length) {
        delete out.lengths
        put('size', 'pck', { radii })
      } else if (out.lengths) {
        out.radii = out.lengths.map((x) => x / 2)
        delete out.lengths
      }
    } else if (radii.length && !s) {
      const mean = Math.cbrt(radii[0] * radii[1] * radii[2])
      put('size', 'pck', { radii: [mean, mean, mean] })
      if (radii[0] !== radii[2]) out.lengths = radii.map((x) => 2 * x)
    }
  }
  if (parent) {
    const curve = curves.get(id)!
    if (curve.kind === 'waves') put('orbit', 'horizons', { orbitDays: (2 * Math.PI) / curve.rate })
    else if (id !== 'moon') put('orbit', 'satellites', { orbitDays: { phoebe: 550.30391, nereid: 360.133039 }[id as string] })
    else put('orbit', 'satellites', { orbitDays: 27.322 })
    const text = await sheet(String(naif))
    put('albedo', 'horizons', { albedo: Number(text.match(/Geometric Albedo\s*=\s*([\d.]+)/i)?.[1]) })
  }
  const a = ARTICLE[id]
  if (a) {
    if (a.radii) {
      delete out.lengths
      put('size', 'wikipedia', { radii: a.radii })
    }
    if (a.lengths) out.lengths = a.lengths
    if (a.kg !== undefined) put('mass', 'wikipedia', { kg: a.kg })
    if (a.kg && !parent) out.gm = a.kg * G
    if (a.massLabel) out.massLabel = a.massLabel
    put('spin', 'wikipedia', { spinDays: a.spinDays })
    put('albedo', 'wikipedia', { albedo: a.albedo })
    if (a.albedos) put('albedo', 'wikipedia', { albedo: Number(((a.albedos[0] + a.albedos[1]) / 2).toFixed(3)), albedos: a.albedos, albedosBy: a.albedosBy })
  }
  if (s) out.sbdb = SBDB[id]
  // It turns about two axes at once. This is the period of its light, see the note in the database.
  if (id === 'apophis') out.spinLabel = 'Its brightness repeats every'
  return out
}

const bodies: Record<string, Physical> = {}
for (const b of BODIES) if (!isProbe(b.id)) bodies[b.id] = await physical(b.id, b.parent)

const leapSeconds = [...dataOf(lsk).matchAll(/(\d+),\s*@(\d{4})-(JAN|JUL)-1/g)].map((m) => ({
  utc: `${m[2]}-${m[3] === 'JAN' ? '01' : '07'}-01`,
  taiMinusUtc: Number(m[1]),
}))

// Color: full-disk albedo x sunlight x CIE 1931 observer, with sunlight itself as white.
const cmf = cie.trim().split('\n').map((l) => l.split(',').map(Number)).filter((r) => r.length >= 4 && !Number.isNaN(r[0]))
const T_SUN = 5772 // IAU 2015 nominal solar effective temperature
const planck = (nm: number) => 1 / (nm ** 5 * (Math.exp(1.438777e7 / (nm * T_SUN)) - 1))
const toLinearSrgb = ([x, y, z]: number[]) => [
  3.2406 * x - 1.5372 * y - 0.4986 * z,
  -0.9689 * x + 1.8758 * y + 0.0415 * z,
  0.0557 * x - 0.204 * y + 1.057 * z,
]
async function colorOf(planet: string) {
  const albedo = (await get(`https://atmos.nmsu.edu/planetary_datasets/infrared${planet}.txt`)).split('\n')
    .map((l) => l.trim().split(/\s+/).map(Number)).filter((r) => r.length >= 4 && r.every((x) => !Number.isNaN(x)))
    .map((r) => ({ nm: r[1], a: r[3] }))
  const at = (nm: number) => {
    const i = albedo.findIndex((r) => r.nm >= nm)
    if (i <= 0) return null
    const [p, q] = [albedo[i - 1], albedo[i]]
    return p.a + ((q.a - p.a) * (nm - p.nm)) / (q.nm - p.nm)
  }
  const sun = [0, 0, 0]
  const body = [0, 0, 0]
  for (const [nm, ...xyz] of cmf) {
    const a = at(nm)
    if (a === null) continue
    xyz.slice(0, 3).forEach((c, i) => {
      sun[i] += c * planck(nm)
      body[i] += c * planck(nm) * a
    })
  }
  const white = toLinearSrgb(sun)
  return toLinearSrgb(body).map((c, i) => Number((c / white[i]).toFixed(4)))
}
const colors: Record<string, number[]> = {}
for (const p of ['jupiter', 'saturn', 'uranus', 'neptune', 'titan']) colors[p] = await colorOf(p)

await writeFile('src/data/constants.json', JSON.stringify({ bodies, leapSeconds, colors }, null, 1) + '\n')
for (const [id, b] of Object.entries(bodies)) {
  console.log(id.padEnd(10), b.radii.map((x) => Number(x.toPrecision(6))).join(' × ').padEnd(28), (b.lengths ? `real ${b.lengths.join(' × ')}` : '').padEnd(26),
    `kg ${(b.kg ?? (b.gm ?? 0) / G).toPrecision(5)}`.padEnd(15), `spin ${b.spinDays?.toPrecision(6)}`.padEnd(15), `orbit ${b.orbitDays?.toPrecision(7)}`.padEnd(18), `albedo ${b.albedo}`.padEnd(14), b.model ? 'model' : '-----', Object.values(b.from).join(' '))
}
console.log(colors)
