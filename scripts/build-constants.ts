/** Collects size, mass, rotation and brightness of every body, each with its source, and calculates colors from spectra. */
import { writeFile } from 'node:fs/promises'
import manifest from '../src/data/ephemeris.json' with { type: 'json' }
import { BODIES, isDeep, isProbe, isStar, type BodyId } from '../src/bodies.ts'
import type { EphemerisManifest } from '../src/ephemeris.ts'
import type { SourceId } from '../src/facts.ts'
import type { Physical } from '../src/system.ts'
import { colorOf } from './color.ts'
import { COLORS } from './colors.ts'
import { download } from './download.ts'
import { sheet } from './horizons.ts'
import { MOONS } from './moons.ts'
import { outerMoons } from './outer-moons.ts'
import { satellites } from './satellites.ts'
import { TRACKS } from './tracks.ts'

const NAIF = 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels'
const get = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.text()
}

const [pck, gm, lsk, planetPage] = await Promise.all([
  get(`${NAIF}/pck/pck00011.tpc`),
  get(`${NAIF}/pck/gm_de440.tpc`),
  get(`${NAIF}/lsk/naif0012.tls`),
  get('https://ssd.jpl.nasa.gov/planets/phys_par.html'),
])

/** Only text between \begindata and \begintext is data; the rest is commentary. */
const dataOf = (kernel: string) =>
  [...kernel.matchAll(/^\s*\\begindata\s*$([\s\S]*?)(?=^\s*\\begintext\s*$|$(?![\s\S]))/gm)].map((m) => m[1]).join('\n')
/**
 * Missions measured better than the general file how the bodies they went to turn. The first match counts. A measured
 * shape also needs the rotation that it was made with: the general file has 0 for where Itokawa's longitudes begin, and
 * nothing about Bennu and Ryugu. Tiny wobbles of Vesta's axis, less than 0.001 degrees, are left out.
 */
const missions = await Promise.all((Object.entries({
  dawn: ['DAWN/kernels/pck/dawn_ceres_grv171219_v1.tpc', 'DAWN/kernels/pck/dawn_vesta_grv221108_v1.tpc'],
  itokawaSpin: ['pds/data/hay-a-spice-6-v1.0/haysp_1000/data/pck/itokawa_gaskell_n3.tpc'],
  ryuguSpin: ['pds/pds4/hyb2/hyb2_spice/spice_kernels/pck/ryugu_v10.tpc'],
  bennuSpin: ['ORX/kernels/pck/bennu_v17.tpc'],
}) as [SourceId, string[]][]).map(async ([source, files]) => {
  const found = await Promise.all(files.map(async (file) => dataOf(await get(`https://naif.jpl.nasa.gov/pub/naif/${file}`)).match(/BODY\d+_(POLE_RA|POLE_DEC|PM)\s*=\s*\([^)]*\)/g)!))
  return { source, data: found.flat().join('\n') }
}))
/** Where the north pole points on J2000, where longitudes began then, and how far it turns in a day, all in degrees. */
const steady = (naif: number, ra: number, dec: number, start: number, perDay: number) => `BODY${naif}_POLE_RA = (${ra} 0 0)\nBODY${naif}_POLE_DEC = (${dec} 0 0)\nBODY${naif}_PM = (${start} ${perDay} 0)`
// The database with the shapes of Pallas, Juno, Hygiea, and Kleopatra has the rotations that belong to them: the pole, degrees per day, then a date and the angle on it.
missions.push(...await Promise.all((Object.entries({
  pallasSpin: [2000002, '51209/IAUspin'],
  junoSpin: [2000003, '23/IAUspin.txt'],
  hygieaSpin: [2000010, '50787/IAUspin'],
  kleopatraSpin: [2000216, '6118/IAUspin.txt'],
}) as [SourceId, [number, string]][]).map(async ([source, [naif, file]]) => {
  const [ra, dec, perDay, jd, angle] = (await download(`https://damit.cuni.cz/projects/damit/stored_files/open/${file}`)).toString().trim().split(/\s+/).map(Number)
  return { source, data: steady(naif, ra, dec, angle - perDay * (jd - 2451545), perDay) }
})))
missions.push(
  // ROS_LUTETIA_RSOC_V03.TPC has 94.2 degrees. The longitudes of the shape begin 164.7 degrees west of there, says ROS_LUTETIA_RSOC_V03.TF.
  { source: 'lutetiaSpin', data: steady(2000021, 51.8, 10.83, 94.2 - 164.7 + 360, 1057.751519) },
  // The pole is that of Proudfoot et al. 2026 (on its moons). On January 21, 2017, 3:09 UTC, its light was 75.6 degrees past
  // the middle of its bright side (Proudfoot et al. 2026, from the star that it covered), and 32.1 degrees on March 16, 2025, 12:04
  // (the paper on its moons, from its light). On May 4, 2026, 20:17, it was 25 degrees from there (Ortiz et al. 2026, from its light
  // in 2022). That paper does not say on which side, and only before it goes with the other two. With the period of Ortiz et al.
  // 2017, longitudes then began at 72.9, 60.1, and 69.2 degrees on J2000. This is the mean. Half a turn more would look the same.
  { source: 'haumeaDay', data: steady(2136108, 284.8, -9.7, 67.4, 360 / (3.915341 / 24)) },
  // nh_arrokoth_002.tpc, which goes with the shape. A turn takes 15.45 hours in there. Buie et al. 2020 have 15.938, from the same
  // flyby and two stars that it covered. With either, its side is right only around January 1, 2019. Its card says so first.
  { source: 'arrokothSpin', data: steady(2486958, 319.368582, -25.5875063, 71.9541475, 559.393617318826) },
  // The general file agrees on the day that Cassini was there, but its period is 1.2 seconds too long. By 2017, when the
  // outline of Phoebe in front of a star gave it away, that was almost half a turn, and by 2026 it is three quarters.
  { source: 'phoebeSpin', data: steady(609, 356.9, 77.8, 125.56, 931.6717) },
  // Its axis and the turning of its longitudes in daphnis_mst2018.bpc, from 2004 to 2018. A line through them is at most 0.6 degrees off.
  { source: 'cassiniSpin', data: steady(635, 40.584, 83.537, 334.626, 605.978772) },
  // The same for Methone, Pallene, and Aegaeon, in methone_mst2013.bpc and so on. They swing by up to 6.4, 1.7, and 5.1 degrees, see SWINGS.
  { source: 'cassiniSpin', data: steady(632, 40.577, 83.537, 5.919, 356.585522) },
  { source: 'cassiniSpin', data: steady(633, 40.553, 83.531, 321.103, 312.027158) },
  { source: 'cassiniSpin', data: steady(653, 40.578, 83.537, 286.406, 445.481549) },
  // Shepard et al. 2021, table 5. NASA's kernel psyche_v01.tpc takes the pole from there, too, but still has the start of
  // longitudes of the shape of 2017. That is 4 degrees off from where the paper says that Earth and radar stood above it.
  { source: 'psycheShape', data: steady(2000016, 36.3, 6.1, 270.4, 360 / (4.195948 / 24)) },
)
const data = [...missions.map((m) => m.data), dataOf(pck), dataOf(gm)].join('\n')

function numbers(key: string, optional = false): number[] {
  const m = data.match(new RegExp(`\\b${key}\\s*=\\s*(?:\\(([^)]*)\\)|(\\S+))`))
  if (!m) {
    if (optional) return []
    throw new Error(`Missing ${key}`)
  }
  return (m[1] ?? m[2]).trim().split(/[\s,]+/).map((s) => Number(s.replace(/D/i, 'E')))
}

/** NAIF number of a body, and the planetary system whose precession angles its rotation uses. Those of moons are the same as in Horizons. */
const NAIF_ID: Partial<Record<BodyId, number>> = {
  ...Object.fromEntries([...MOONS, ...TRACKS, ...await outerMoons()].map(({ id, target }) => [id, Number(target)]).filter(([, n]) => Number(n) > 400 && !(Number(n) < 1000 && Number(n) % 100 === 99))),
  sun: 10, mercury: 199, venus: 299, earth: 399, moon: 301, mars: 499, jupiter: 599, saturn: 699, uranus: 799, neptune: 899, pluto: 999,
  ceres: 2000001, pallas: 2000002, juno: 2000003, vesta: 2000004, hygiea: 2000010, psyche: 2000016, lutetia: 2000021, kleopatra: 2000216, haumea: 2136108, arrokoth: 2486958,
  ida: 2431010, eros: 2000433, itokawa: 2025143, ryugu: 2162173, bennu: 2101955,
}
/** Numbers in the JPL Small-Body Database. */
const SBDB: Partial<Record<BodyId, number>> = {
  ceres: 1, eris: 136199, haumea: 136108, makemake: 136472, quaoar: 50000, gonggong: 225088, orcus: 90482, sedna: 90377, arrokoth: 486958, vesta: 4, pallas: 2, juno: 3, hygiea: 10, psyche: 16, lutetia: 21, kleopatra: 216,
  ida: 243, eros: 433, itokawa: 25143, ryugu: 162173, bennu: 101955, didymos: 65803, apophis: 99942,
}

const G = 6.6743e-20 // km^3 kg^-1 s^-2, CODATA 2022

/** Three semi-axes from three full lengths, for bodies whose orientation is known. */
const half = (...lengths: number[]) => lengths.map((x) => x / 2)
const ball = (radius: number) => [radius, radius, radius]
/** The same for bodies whose orientation is unknown: a ball of the same volume, with the lengths beside it. */
const lump = (...lengths: number[]) => ({ radii: ball(Number((Math.cbrt(lengths[0] * lengths[1] * lengths[2]) / 2).toPrecision(4))), lengths })
/** Nobody knows whether they keep turning like that, so what New Horizons saw holds for its visit. */
const IN_2015 = 'One rotation, in 2015'
/** Nobody has seen these turn. The general file says that they are taken to face their planet, as all moons this close do. */
const ASSUMED = { spinLabel: 'One rotation, assumed' }
/** Degrees that a rotation model may turn away from the planet in a century, beyond the slow swings it holds itself. With more, only its axis is used. */
const DRIFT = 10
/** Telesto swings back and forth along its orbit, which its model leaves out. Saturn would be up to 5 degrees off. In telesto_mst2013.bpc, NASA's file from Cassini's years, it stays within 0.04 degrees. */
const SWINGS = new Set<BodyId>(['telesto', 'methone', 'pallene', 'aegaeon'])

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
 * Fuentes-Munoz 2025 (Juno, Hygiea), Shepard 2021 (Psyche), Marchis 2021 and Vernazza 2021 (Kleopatra), Sierks 2011 (Lutetia), Hofgartner 2021 (Arrokoth), Belton 1996 (Ida), Fujiwara 2006 and
 * Mueller 2011 (Itokawa, one of four values from 0.23 to 0.53), Watanabe 2019 (Ryugu), Cheng 2023
 * and Naidu 2020 (Didymos).
 *
 * Small moons: Thomas 1998, Simonelli 2000 and Anderson 2005 (inside Io's orbit), Grav 2015 (outside those of
 * Callisto and Phoebe: from their warmth), Thomas & Helfenstein 2020, Lainey 2023 and Verbiscer 2007 and 2018 (near
 * the rings of Saturn), Denk & Mottola 2019 (Albiorix, Siarnaq), Karkoschka 2001, Showalter & Lissauer 2006 and
 * French 2024 (near Uranus), Lellouch 2013 and Farkas-Takacs 2017 (Sycorax, Caliban), Karkoschka 2003 and Brozovic
 * 2020 (near Neptune), Weaver 2016 and Porter 2023 (around Pluto).
 *
 * A mass counts only if somebody measured how the body pulls on others. Left out are those whose uncertainty is larger
 * than the value (Adrastea, Despina, Larissa), those calculated from an assumed density (Metis, Thebe, and between
 * Bianca and Puck all but Cressida) or from the idea that the shape follows gravity (Methone, Pallene, Aegaeon, Arrokoth), and
 * those that a newer study could not confirm (Styx, Kerberos).
 */
const ARTICLE: Partial<Record<BodyId, Partial<Omit<Physical, 'from'>> & { /** Where the size is from, if not from the article. */ sizeBy?: SourceId; /** The same for other values. */ from?: Physical['from'] }>> = {
  mercury: { albedo: 0.142 },
  venus: { albedo: 0.689 },
  mars: { albedo: 0.17 },
  saturn: { spinDays: (10 + 33 / 60 + 38 / 3600) / 24 },
  pluto: { kg: 1.3025e22, albedo: 0.52 },
  ceres: { radii: half(966.42, 962, 891.86), albedo: 0.097 },
  // Its article has a height of 1036 km. The paper that it names has 1028.
  haumea: { radii: [1061, 844, 514], sizeBy: 'haumeaSpin', kg: 3.952e21, massLabel: 'Mass with its moons', albedos: [0.51, 0.66], albedosBy: 'study' },
  makemake: { kg: 2.69e21, albedo: 0.82 },
  eris: { radii: ball(1163), kg: 1.638e22, spinDays: 15.786, albedo: 0.96 },
  // Margoti et al. 2026, "Ellipsoidal modeling framework". A paper by the same authors, three months older, has a flattened ball, 1,132 km wide and 1,022 km high, that turns in 8.84 hours.
  quaoar: { ...lump(1241.4, 1093, 1023), sizeBy: 'quaoarShape', kg: 1.212e21, spinDays: 17.6792 / 24, albedo: 0.111, from: { mass: 'quaoarMass', spin: 'quaoarShape', albedo: 'quaoarShape' } },
  // Kiss et al. 2019, solutions 3b and 3d, which they call the most plausible ones and which differ only in the pole, with the size that their summary gives.
  gonggong: { radii: ball(615), sizeBy: 'gonggong', kg: 1.75e21, massLabel: 'Mass with its moon', spinDays: 22.4 / 24, albedo: 0.14, from: { mass: 'gonggong', spin: 'gonggong', albedo: 'gonggong' } },
  // Its article has the mass by Grundy et al. 2019. Brown and Butler 2023 calculate with an older one, 6.32e20 kg.
  orcus: { radii: ball(455), sizeBy: 'orcusSize', kg: 6.348e20, massLabel: 'Mass with its moon', albedo: 0.23, from: { albedo: 'orcusSize' } },
  // Pál et al. 2012 say that nobody can know the mass, because it has no known moon. That is still so.
  sedna: { radii: ball(497.5), sizeBy: 'sednaSize', kg: null, spinDays: 10.273 / 24, albedo: 0.32, from: { mass: 'sednaSize', spin: 'sednaSpin', albedo: 'sednaSize' } },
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
  metis: { radii: half(60, 40, 34), kg: null, albedo: 0.061 },
  adrastea: { ...ASSUMED, radii: half(20, 16, 14), kg: null, albedo: 0.1 },
  amalthea: { radii: half(252, 146, 126), kg: 2.08e18, albedo: 0.09 },
  thebe: { radii: half(116, 98, 84), kg: null, albedo: 0.047 },
  himalia: { radii: ball(69.8), spinDays: 7.7819 / 24, albedo: 0.057 },
  elara: { radii: ball(39.95), spinDays: 9.596 / 24, albedo: 0.046 },
  pasiphae: { radii: ball(28.9), albedo: 0.044 },
  sinope: { radii: ball(17.5), albedo: 0.042 },
  lysithea: { radii: ball(21.1), spinDays: 12.78 / 24, albedo: 0.036 },
  carme: { radii: ball(23.35), albedo: 0.035 },
  ananke: { radii: ball(14.55), albedo: 0.038 },
  leda: { radii: ball(10.75), albedo: 0.034 },
  callirrhoe: { radii: ball(4.8), albedo: 0.052 },
  kalyke: { radii: ball(3.45), albedo: 0.029 },
  praxidike: { radii: ball(3.5), albedo: 0.029 },
  janus: { radii: half(203.4, 185.8, 149), kg: 1.89388e18, albedo: 0.71 },
  epimetheus: { radii: half(129.6, 116.2, 107), kg: 5.25607e17, albedo: 0.73 },
  helene: { radii: half(45.2, 39.2, 26.6), kg: 7.1e15, albedo: 1.67 },
  telesto: { radii: half(33.2, 23.4, 19.2), albedo: 0.97 },
  calypso: { radii: half(29.4, 18.6, 12.8), albedo: 1.34 },
  atlas: { radii: half(40.8, 35.4, 18.6), kg: 5.49e15, albedo: 0.82 },
  prometheus: { radii: half(137, 81, 56.2), kg: 1.5972e17, albedo: 1.05 },
  pandora: { radii: half(103, 79, 63), kg: 1.357e17, albedo: 0.99 },
  pan: { radii: half(34.6, 28.2, 21), kg: 4.3e15, albedo: 0.86 },
  daphnis: { radii: half(9.8, 8.4, 5.6), kg: 6.8e13, albedo: 0.91 },
  methone: { radii: half(3.88, 2.58, 2.42), kg: null, albedo: 0.57 },
  pallene: { radii: half(5.76, 4.16, 3.68), kg: null, albedo: 0.47 },
  polydeuces: { ...lump(3.5, 3.1, 2.62), albedo: 1.24 },
  aegaeon: { radii: half(1.4, 0.5, 0.4), kg: null, albedoBelow: 0.15 },
  albiorix: { radii: ball(14.3), spinDays: 13.33 / 24, albedo: 0.062 },
  siarnaq: { radii: ball(19.65), spinDays: 10.18785 / 24, albedo: 0.05 },
  cordelia: { ...ASSUMED, radii: half(50, 36, 36), kg: 6.08e16, albedo: 0.056 },
  ophelia: { ...ASSUMED, radii: half(54, 38, 38), kg: 3.57e16, albedo: 0.062 },
  bianca: { ...ASSUMED, radii: half(64, 46, 46), kg: null, albedo: 0.065 },
  cressida: { ...ASSUMED, radii: half(92, 74, 74), kg: 1.839e17, albedo: 0.069 },
  desdemona: { ...ASSUMED, radii: half(90, 54, 54), kg: null, albedo: 0.084 },
  juliet: { ...ASSUMED, radii: half(150, 74, 74), kg: null, albedo: 0.075 },
  portia: { ...ASSUMED, radii: half(156, 126, 126), kg: null, albedo: 0.069 },
  rosalind: { ...ASSUMED, radii: ball(36), kg: null, albedo: 0.072 },
  belinda: { ...ASSUMED, radii: half(128, 64, 64), kg: null, albedo: 0.067 },
  puck: { ...ASSUMED, radii: ball(81), kg: null, albedos: [0.099, 0.108], albedosBy: 'side' },
  sycorax: { radii: ball(78.5), spinDays: 6.9162 / 24, albedo: 0.065 },
  caliban: { radii: ball(21), spinDays: 9.948 / 24, albedo: 0.22 },
  naiad: { ...ASSUMED, radii: half(96, 60, 52), kg: 1.2e17, albedo: 0.072 },
  thalassa: { ...ASSUMED, radii: half(108, 100, 52), kg: 3.54e17, albedo: 0.091 },
  despina: { ...ASSUMED, radii: half(180, 148, 128), kg: null, albedo: 0.09 },
  galatea: { ...ASSUMED, radii: half(204, 184, 144), kg: 2.12e18, albedo: 0.079 },
  larissa: { ...ASSUMED, radii: half(216, 204, 168), kg: null, albedo: 0.091 },
  styx: { ...lump(16, 9, 8), kg: null, spinDays: 3.24, spinLabel: IN_2015, albedo: 0.65 },
  // As large as a ball of its volume, which Porter & Canup 2023 give (https://arxiv.org/abs/2306.08602). An egg of these lengths has 6% more.
  nix: { radii: ball(18.25), lengths: [48.4, 33.8, 31.4], sizeBy: 'nixShape', kg: 2.6e16, spinDays: 1.829, spinLabel: IN_2015, albedo: 0.56 },
  kerberos: { ...lump(19, 10, 9), kg: null, spinDays: 5.31, spinLabel: IN_2015, albedo: 0.56 },
  hydra: { ...lump(50.9, 36.1, 30.9), kg: 3.01e16, spinDays: 0.4295, spinLabel: IN_2015, albedo: 0.83 },
  vesta: { radii: half(569.24, 554.48, 452.46), albedo: 0.38 },
  juno: { radii: half(288, 250, 225), kg: 2.719e19, albedo: 0.202 },
  hygiea: { radii: half(450, 430, 424), kg: 8.237e19, albedo: 0.063 },
  psyche: { radii: half(278, 238, 171), kg: 2.395e19, albedo: 0.16 },
  kleopatra: { kg: 2.97e18, albedo: 0.152 },
  lutetia: { radii: half(121, 101, 75) },
  arrokoth: { radii: half(34.5, 19.8, 13.8), sizeBy: 'arrokothShape', kg: null, albedo: 0.21 },
  ida: { radii: half(59.8, 25.4, 18.6) },
  itokawa: { kg: 3.51e10, albedo: 0.283 },
  ryugu: { radii: half(1.004, 1.004, 0.876), kg: 4.5e11 },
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

/**
 * Sunlight pushes unevenly on small bodies. Bennu's file includes how that speeds up its rotation, Itokawa's does not.
 * Lowry et al. 2014 measured it from 2001 to 2013. Their period for the first night agrees with that of the file within
 * twice its error, 0.02 seconds. Degrees per day squared, that night, and the middle of the time Hayabusa was there, for which the file has the right side: nothing
 * changes then. Days are counted from the year 2000.
 */
const SPED_UP: Partial<Record<BodyId, { by: number; from: number; right: number }>> = {
  itokawa: { by: (3.54e-8 * 180) / Math.PI, from: 2452143.4815 - 2451545, right: Date.UTC(2005, 9, 12) / 864e5 - 10957.5 },
}

const curves = new Map(Object.values((manifest as unknown as EphemerisManifest).curves).flat().map((c) => [c.id, c]))
const moons = new Map((await satellites()).map((m) => [Number(m.target), m]))
/** The general table has a radius for it, but newer estimates from its brightness reach from half of that to five times as much. */
const UNSURE = new Set<BodyId>(['anthe'])
/** JPL's database has 13.2 hours for Orcus, from a light curve with gaps. Others found about 7, 10, and 17 hours, or no change at all. */
const NO_SPIN = new Set<BodyId>(['orcus'])

async function physical(id: BodyId, parent?: BodyId): Promise<Physical> {
  const naif = NAIF_ID[id]
  const out: Physical & { radii: number[] } = { radii: [], from: {} }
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
    if (!NO_SPIN.has(id)) put('spin', 'sbdb', { spinDays: s.hours / 24 })
    put('orbit', 'sbdb', { orbitDays: s.orbitDays })
    const curve = curves.get(id)
    if (curve?.kind === 'track' && curve.beyond) put('orbit', 'horizons', { orbitDays: curve.beyond.days })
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
    const [radii, mass, pm] = [UNSURE.has(id) ? [] : numbers(`BODY${naif}_RADII`, true), numbers(`BODY${naif}_GM`, true)[0], numbers(`BODY${naif}_PM`, true)]
    if (mass) put('mass', naif === 2000433 ? 'pck' : 'gm', { gm: mass })
    if (pm.length) {
      put('spin', missions.find((m) => m.data.includes(`BODY${naif}_PM`))?.source ?? 'pck', { spinDays: 360 / pm[1] })
      const system = naif < 1000 && naif > 100 ? Math.floor(naif / 100) : 0
      const degree = numbers(`BODY${system}_MAX_PHASE_DEGREE`, true)[0] ?? 1
      out.model = {
        poleRa: numbers(`BODY${naif}_POLE_RA`), poleDec: numbers(`BODY${naif}_POLE_DEC`), pm,
        nutRa: numbers(`BODY${naif}_NUT_PREC_RA`, true), nutDec: numbers(`BODY${naif}_NUT_PREC_DEC`, true), nutPm: numbers(`BODY${naif}_NUT_PREC_PM`, true),
        // Each angle is a polynomial in time; most systems use two terms, Mars three.
        nutAngles: system ? numbers(`BODY${system}_NUT_PREC_ANGLES`, true) : [], nutDegree: [degree],
      }
      const sped = SPED_UP[id]
      if (sped) {
        const { by, from, right } = sped
        out.model.pm = [pm[0] + (by / 2) * (from ** 2 - (right - from) ** 2), pm[1] - by * from, by / 2].map((x) => Number(x.toPrecision(13)))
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
    const { days, year, by } = moons.get(naif!)!
    if (curve.kind === 'waves') put('orbit', 'horizons', { orbitDays: (2 * Math.PI) / curve.rate })
    else put('orbit', 'satellites', { orbitDays: days })
    if (curve.kind === 'fall') out.falls = true
    if (year) out.found = { year, by }
    const [spin, orbit] = [Math.abs(out.spinDays ?? 0), out.orbitDays!]
    const drift = 360 * 36525 * Math.abs(1 / spin - 1 / orbit)
    if (out.model && curve.kind === 'waves' && Math.abs(spin / orbit - 1) < 1e-3 && (SWINGS.has(id) || drift > DRIFT + Math.max(0, ...out.model.nutPm.map(Math.abs)))) {
      out.faces = true
      out.spinDays = Math.sign(out.spinDays!) * orbit
    }
    const known = ARTICLE[id]?.albedo ?? ARTICLE[id]?.albedos ?? ARTICLE[id]?.albedoBelow
    // JPL's sheets hold brightnesses of moons without a measured size, too, but those are only assumed.
    if (!known && out.radii.length) put('albedo', 'horizons', { albedo: Number((await sheet(String(naif))).match(/Geometric Albedo\s*=\s*([\d.]+)/i)?.[1]) })
  }
  const a = ARTICLE[id]
  if (a) {
    if (a.radii) {
      delete out.lengths
      put('size', a.sizeBy ?? 'wikipedia', { radii: a.radii })
    }
    if (a.lengths) out.lengths = a.lengths
    if (a.kg !== undefined) put('mass', a.from?.mass ?? 'wikipedia', { kg: a.kg })
    if (a.kg && !parent) out.gm = a.kg * G
    if (a.massLabel) out.massLabel = a.massLabel
    if (a.spinLabel) out.spinLabel = a.spinLabel
    put('spin', a.from?.spin ?? 'wikipedia', { spinDays: a.spinDays })
    put('albedo', a.from?.albedo ?? 'wikipedia', { albedo: a.albedo })
    if (a.albedoBelow) put('albedo', 'wikipedia', { albedo: a.albedoBelow / 2, albedoBelow: a.albedoBelow })
    if (a.albedos) put('albedo', 'wikipedia', { albedo: Number(((a.albedos[0] + a.albedos[1]) / 2).toFixed(3)), albedos: a.albedos, albedosBy: a.albedosBy })
  }
  if (s) out.sbdb = SBDB[id]
  // It turns about two axes at once. This is the period of its light, see the note in the database.
  if (id === 'apophis') out.spinLabel = 'Its brightness repeats every'
  const { radii, ...rest } = out
  return radii.length ? out : rest
}

const bodies: Record<string, Physical> = {}
for (const b of BODIES) if (!isProbe(b.id) && !isStar(b.id) && !isDeep(b.id)) bodies[b.id] = await physical(b.id, b.parent)
/**
 * Seen under an angle whose cosine is mu, the Sun shines as mu to the power of -0.023 + 0.292 / wavelength in micrometers
 * (see sources: limbDarkening). These are the wavelengths that stand for the red, green and blue of a screen.
 */
bodies.sun.light = { color: [1, 1, 1], edge: [0.6114, 0.5491, 0.4642].map((um) => Number((-0.023 + 0.292 / um).toFixed(4))), kelvin: [5772] }
bodies.sun.from.heat = 'sunHeat'

const leapSeconds = [...dataOf(lsk).matchAll(/(\d+),\s*@(\d{4})-(JAN|JUL)-1/g)].map((m) => ({
  utc: `${m[2]}-${m[3] === 'JAN' ? '01' : '07'}-01`,
  taiMinusUtc: Number(m[1]),
}))

for (const [id, { source, points }] of Object.entries(COLORS)) {
  const b = bodies[id]
  const color = colorOf(typeof points === 'function' ? await points() : points)
  const brightness = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2]
  // Spectra of the giant planets and Titan hold the brightness, too. The others are only a tint for the albedo.
  const measured = source === 'spectra'
  const scale = measured ? 1 : b.albedo! / brightness
  if (measured) {
    b.albedo = Number(brightness.toFixed(3))
    b.from.albedo = source
  }
  b.color = color.map((c) => Number((c * scale).toFixed(4)))
  b.from.color = source
}

await writeFile('src/data/constants.json', JSON.stringify({ bodies }, null, 1) + '\n')
// Apart, because threads that need the time do not need the bodies.
await writeFile('src/data/leap-seconds.json', JSON.stringify(leapSeconds, null, 1) + '\n')
for (const [id, b] of Object.entries(bodies)) {
  if (!b.radii) {
    console.log(id.padEnd(18), `orbit ${b.orbitDays?.toPrecision(7)}`.padEnd(18), b.found?.year, b.found?.by)
    continue
  }
  console.log(id.padEnd(10), b.radii.map((x) => Number(x.toPrecision(6))).join(' × ').padEnd(28), (b.lengths ? `real ${b.lengths.join(' × ')}` : '').padEnd(26),
    `kg ${(b.kg ?? (b.gm ?? 0) / G).toPrecision(5)}`.padEnd(15), `spin ${b.spinDays?.toPrecision(6)}`.padEnd(15), `orbit ${b.orbitDays?.toPrecision(7)}`.padEnd(18), `albedo ${b.albedo}`.padEnd(14), String(b.color).padEnd(22), b.model ? 'model' : '-----', Object.values(b.from).join(' '))
}
