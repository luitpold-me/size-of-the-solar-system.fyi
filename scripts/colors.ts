/** Reflectance of whole bodies at a few wavelengths, from which build-constants.ts calculates their colors. */
import type { NamedId } from '../src/bodies.ts'
import type { SourceId } from '../src/facts.ts'
import type { Point } from './color.ts'
import { download } from './download.ts'

const at = (wavelengths: number[]) => (values: number[]): Point[] => values.map((a, i) => ({ nm: wavelengths[i], a }))

/** Color indices of the Sun: Ramírez et al. 2012, ApJ 752, 5. Wavelengths: Mallama et al. 2017, table 1. */
const SUN = { BV: 0.653, VR: 0.352, VI: 0.702 }
const [B, V, R, I] = [436, 549, 641, 798]
/** From the astronomers' color indices: how much more light than from sunlight itself, in magnitudes. */
function indices(BV: number, VR?: number, VI?: number): Point[] {
  const points = [{ nm: B, a: 10 ** (0.4 * (SUN.BV - BV)) }, { nm: V, a: 1 }]
  if (VR !== undefined) points.push({ nm: R, a: 10 ** (0.4 * (VR - SUN.VR)) })
  if (VI !== undefined) points.push({ nm: I, a: 10 ** (0.4 * (VI - SUN.VI)) })
  return points
}

/** The near side of the Moon at 7 degrees from full: ROLO model (equation 10), adjusted to samples from Apollo. */
async function moon(): Promise<Point[]> {
  const data = 'https://raw.githubusercontent.com/goa-uva/rimopy/HEAD/rimopy/data/coefficients.csv'
  const code = 'https://raw.githubusercontent.com/goa-uva/rimopy/HEAD/rimopy/coefficients.py'
  const rows = (await download(data)).toString().trim().split('\n').slice(1).map((l) => l.split(',').map(Number))
  const adjust = (await download(code)).toString().split('def get_apollo_coefficients')[1].split('np.array(')[1].split(']')[0].match(/\d+\.\d+/g)!.map(Number)
  if (adjust.length !== rows.length) throw new Error('ROLO: the two tables do not match')
  const deg = 7
  const g = (deg * Math.PI) / 180
  return rows.map(([nm, a0, a1, a2, a3, , , , d1, d2, d3], i) => ({
    nm,
    a: adjust[i] * Math.exp(a0 + a1 * g + a2 * g ** 2 + a3 * g ** 3 + d1 * Math.exp(-deg / 4.06054) + d2 * Math.exp(-deg / 12.8802) + d3 * Math.cos((deg + 30.5858) / 16.7498)),
  })).filter(({ nm }) => nm < 870)
}

/** Planets and Titan: the measured spectrum of the whole disk. */
const karkoschka = (name: string) => async () => (await download(`https://atmos.nmsu.edu/planetary_datasets/infrared${name}.txt`)).toString().split('\n')
  .map((l) => l.trim().split(/\s+/).map(Number)).filter((r) => r.length >= 4 && r.every((x) => !Number.isNaN(x)))
  .map((r) => ({ nm: r[1], a: r[3] }))

/** Asteroids: spectra from Gaia. Their blue end is too dark, corrected after Tinaut-Ruano et al. 2023. */
const BLUE: Record<number, number> = { 374: 1.07, 418: 1.05, 462: 1.02, 506: 1.01 }
const gaia = (number: number) => async () => {
  const query = `SELECT wavelength,reflectance_spectrum,reflectance_spectrum_flag FROM gaiadr3.sso_reflectance_spectrum WHERE number_mp=${number} ORDER BY wavelength`
  const rows = (await download(`https://gea.esac.esa.int/tap-server/tap/sync?REQUEST=doQuery&LANG=ADQL&FORMAT=csv&QUERY=${encodeURIComponent(query)}`)).toString()
  // A flag of 2 marks bands the authors call unreliable.
  return rows.trim().split('\n').slice(1).map((l) => l.split(',').map(Number)).filter(([nm, , flag]) => flag < 2 && nm < 860).map(([nm, a]) => ({ nm, a: a * (BLUE[nm] ?? 1) }))
}

const mallama = at([B, V, R, I])
const cassini = at([420, 569, 647, 752])
const vims = at([402, 453, 506, 549, 599, 651, 702])
/** From red to green and green to blue. */
const uranian = (rv: number, vb: number) => at([450, 550, 650])([1 / vb, 1, rv])

/** Tables 7, 5, 2, 5 and 1 of the papers behind `mallama`, `mayorga`, `filacchione`, `decolibus` and `fornasier`. */
export const COLORS: Partial<Record<NamedId, { source: SourceId; points: Point[] | (() => Promise<Point[]>) }>> = {
  mercury: { source: 'mallama', points: mallama([0.105, 0.142, 0.158, 0.18]) },
  venus: { source: 'mallama', points: mallama([0.658, 0.689, 0.658, 0.64]) },
  // With its air and clouds. The map holds its own colors, so this one only shows until the map is there.
  earth: { source: 'mallama', points: mallama([0.512, 0.434, 0.392, 0.396]) },
  mars: { source: 'mallama', points: mallama([0.088, 0.17, 0.25, 0.285]) },
  moon: { source: 'rolo', points: moon },
  phobos: { source: 'fornasier', points: at([444, 538, 748])([0.0714, 0.0816, 0.0835]) },
  jupiter: { source: 'spectra', points: karkoschka('jupiter') },
  io: { source: 'mayorga', points: cassini([0.34137, 0.621452, 0.670283, 0.756797]) },
  europa: { source: 'mayorga', points: cassini([0.553986, 0.660793, 0.671382, 0.741602]) },
  ganymede: { source: 'mayorga', points: cassini([0.369516, 0.428328, 0.43345, 0.451342]) },
  callisto: { source: 'mayorga', points: cassini([0.149008, 0.182535, 0.182846]) },
  saturn: { source: 'spectra', points: karkoschka('saturn') },
  mimas: { source: 'filacchione', points: vims([0.632356, 0.659615, 0.658717, 0.649537, 0.634896, 0.658532, 0.636657]) },
  enceladus: { source: 'filacchione', points: vims([0.86841, 0.899159, 0.909894, 0.887595, 0.88607, 0.875807, 0.847247]) },
  tethys: { source: 'filacchione', points: vims([0.690351, 0.747063, 0.735376, 0.736281, 0.766672, 0.751931, 0.715489]) },
  dione: { source: 'filacchione', points: vims([0.600564, 0.637653, 0.650044, 0.649476, 0.641847, 0.64566, 0.618009]) },
  rhea: { source: 'filacchione', points: vims([0.540246, 0.598151, 0.594842, 0.596226, 0.610461, 0.60604, 0.611581]) },
  titan: { source: 'spectra', points: karkoschka('titan') },
  // Magnitudes in the filters g, r and i, minus those of the Sun (Willmer 2018).
  hyperion: { source: 'decam', points: at([481, 617, 752])([10 ** (0.4 * (0.39 - 0.487)), 1, 10 ** (0.4 * (0.182 - 0.12))]) },
  phoebe: { source: 'grav2003', points: indices(0.63, 0.35, 0.64) },
  lysithea: { source: 'grav2003', points: indices(0.72, 0.36, 0.74) },
  ananke: { source: 'grav2003', points: indices(0.9, 0.38, 0.86) },
  carme: { source: 'grav2003', points: indices(0.76, 0.47, 0.97) },
  pasiphae: { source: 'grav2003', points: indices(0.74, 0.38, 0.74) },
  sinope: { source: 'grav2003', points: indices(0.84, 0.46, 0.93) },
  callirrhoe: { source: 'grav2003', points: indices(0.72, 0.5, 1.02) },
  praxidike: { source: 'grav2003', points: indices(0.77, 0.34, 0.74) },
  // The mean of two nights.
  albiorix: { source: 'grav2003', points: indices(0.935, 0.485, 0.915) },
  siarnaq: { source: 'grav2003', points: indices(0.8, 0.52, 0.96) },
  uranus: { source: 'spectra', points: karkoschka('uranus') },
  ariel: { source: 'decolibus', points: uranian(1.024, 1.025) },
  umbriel: { source: 'decolibus', points: uranian(1.012, 1.028) },
  titania: { source: 'decolibus', points: uranian(1.03, 1.044) },
  oberon: { source: 'decolibus', points: uranian(1.036, 1.052) },
  neptune: { source: 'spectra', points: karkoschka('neptune') },
  triton: { source: 'hicks', points: indices(0.701, 0.408) },
  nereid: { source: 'grav2004', points: indices(0.66, 0.39) },
  sycorax: { source: 'grav2004', points: indices(0.78, 0.62) },
  caliban: { source: 'grav2004', points: indices(0.84, 0.57) },
  pluto: { source: 'mboss', points: indices(0.867, 0.515, 0.88) },
  charon: { source: 'mboss', points: indices(0.71) },
  // Where the contours in figure 4 have their peaks: blue to red, and red to near infrared, next to sunlight.
  nix: { source: 'weaver', points: at([475, 620, 878])([0.96, 1, 1 / 1.015]) },
  hydra: { source: 'weaver', points: at([475, 620, 878])([1, 1, 1 / 1.11]) },
  haumea: { source: 'mboss', points: indices(0.631, 0.37, 0.687) },
  makemake: { source: 'mboss', points: indices(0.828, undefined, 0.812) },
  eris: { source: 'mboss', points: indices(0.805, 0.389, 0.792) },
  quaoar: { source: 'mboss', points: indices(0.958, 0.65, 0.65 + 0.61) },
  orcus: { source: 'mboss', points: indices(0.664, 0.37, 0.37 + 0.39) },
  sedna: { source: 'mboss', points: indices(1.131, 0.686, 0.686 + 0.657) },
  // The light of something behind it was mixed in, say its authors.
  gonggong: { source: 'boehnhardt', points: indices(1.38, 0.86, 0.86 + 0.79) },
  // 27% more light for every 100 nm, seen from 400 to 975 nm in three filters, and the same almost everywhere on it.
  arrokoth: { source: 'grundy', points: at([450, 550, 700])([0.73, 1, 1.405]) },
  ceres: { source: 'gaia', points: gaia(1) },
  pallas: { source: 'gaia', points: gaia(2) },
  juno: { source: 'gaia', points: gaia(3) },
  vesta: { source: 'gaia', points: gaia(4) },
  hygiea: { source: 'gaia', points: gaia(10) },
  psyche: { source: 'gaia', points: gaia(16) },
  lutetia: { source: 'gaia', points: gaia(21) },
  kleopatra: { source: 'gaia', points: gaia(216) },
  ida: { source: 'gaia', points: gaia(243) },
  eros: { source: 'gaia', points: gaia(433) },
  ryugu: { source: 'gaia', points: gaia(162173) },
  bennu: { source: 'hergenrother', points: indices(0.64, 0.36) },
  didymos: { source: 'moskovitz', points: indices(0.795, 0.458) },
  apophis: { source: 'reddy', points: indices(0.818, 0.521) },
}
