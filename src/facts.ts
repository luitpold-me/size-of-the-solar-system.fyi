import constants from './data/constants.json'
import type { BodyId, SolarSystem } from './system.ts'
import { AU_KM, C_KM_S } from './system.ts'

/** Every value on screen names its source. The type makes `source` mandatory. */
export const SOURCES = {
  horizons: { label: 'JPL Horizons', url: 'https://ssd.jpl.nasa.gov/horizons/' },
  pck: { label: 'NASA NAIF pck00011', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc' },
  gm: { label: 'JPL DE440 masses', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc' },
  gravity: { label: 'NIST CODATA', url: 'https://physics.nist.gov/cgi-bin/cuu/Value?bg' },
  planets: { label: 'JPL planetary parameters', url: 'https://ssd.jpl.nasa.gov/planets/phys_par.html' },
  satellites: { label: 'JPL satellite elements', url: 'https://ssd.jpl.nasa.gov/sats/elem/sep.html' },
  voyager: { label: 'NASA Voyager fact sheet', url: 'https://science.nasa.gov/mission/voyager/fact-sheet/' },
  light: { label: 'BIPM, definition of the meter', url: 'https://www.bipm.org/en/si-base-units/metre' },
  au: { label: 'Astronomical unit', url: 'https://en.wikipedia.org/wiki/Astronomical_unit' },
  blueMarble: { label: 'NASA Blue Marble, December 2004', url: 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/' },
  moonKit: { label: 'NASA CGI Moon Kit (LRO)', url: 'https://svs.gsfc.nasa.gov/4720' },
  neptuneSpectrum: { label: 'Karkoschka 1994, via NMSU', url: 'https://atmos.nmsu.edu/planetary_datasets/neptune_infrared.html' },
  cie: { label: 'CIE 1931 observer', url: 'https://cie.co.at/datatable/cie-1931-colour-matching-functions-2-degree-observer' },
  limbDarkening: { label: 'Limb darkening by color, Hestroffer & Magnan 1998 (eq. 8 here)', url: 'https://arxiv.org/abs/2407.21583' },
  corona: { label: 'Corona brightness, Baumbach 1937 (eq. 5.5 here)', url: 'https://science.gsfc.nasa.gov/671/staff/bios/cs/Nelson_Reginald/Chapter5.pdf' },
  chromosphere: { label: 'Chromosphere', url: 'https://en.wikipedia.org/wiki/Chromosphere' },
  air: { label: 'Air and haze, Bruneton 2017', url: 'https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/demo/demo.cc.html' },
  ozone: { label: 'Ozone, Hillaire 2020 (table 1)', url: 'https://diglib.eg.org/handle/10.1111/cgf14050' },
  hyg: { label: 'HYG star catalog (CC BY-SA 4.0)', url: 'https://github.com/astronexus/HYG-Database' },
  leapSeconds: { label: 'NASA NAIF leap seconds', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/lsk/naif0012.tls' },
} as const

export type SourceId = keyof typeof SOURCES

export interface Fact {
  label: string
  value: string
  source: SourceId[]
}

/** Line colors on the canvas. The same values are in style.css. */
export const LOOKS = { star: '#ffe83d', planet: '#5eeaf2', moon: '#a9bfc4', probe: '#ff6159' }
export type Look = keyof typeof LOOKS

export interface BodyInfo {
  id: BodyId
  name: string
  kind: string
  /** Decides the color: one per kind of object, not one per object. */
  look: Look
  wikipedia: string
  /** Higher wins when labels collide. */
  rank: number
  /** View height after flying there, km. */
  viewKm: number
  /** What the picture shows, and what it leaves out. The brightened night side is added where it applies. */
  note: { text: string; source: SourceId[] }
}

export const BODIES: BodyInfo[] = [
  {
    id: 'sun', name: 'Sun', kind: 'Star', look: 'star', rank: 5, viewKm: 2.6e6,
    wikipedia: 'https://en.wikipedia.org/wiki/Sun',
    note: { text: 'Shown as through a strong filter. The edge is darker and warmer, as measured. The red rim is the chromosphere, up to 5,000 km high. Around it glows the corona at its measured average shape. Both are brightened: even at the edge, the corona is about 250,000 times fainter than the disk. Sunspots and streamers are not shown.', source: ['limbDarkening', 'chromosphere', 'corona'] },
  },
  {
    id: 'earth', name: 'Earth', kind: 'Planet', look: 'planet', rank: 4, viewKm: 2.4e4,
    wikipedia: 'https://en.wikipedia.org/wiki/Earth',
    note: { text: 'Cloud-free satellite composite for December. The blue haze is sunlight scattered in the air, calculated from measured values, at its true height. Exposed like a photo. Clouds, seasons and city lights are not shown.', source: ['blueMarble', 'air', 'ozone'] },
  },
  {
    id: 'moon', name: 'Moon', kind: 'Moon of Earth', look: 'moon', rank: 2, viewKm: 6.5e3,
    wikipedia: 'https://en.wikipedia.org/wiki/Moon',
    note: { text: 'Color map from Lunar Reconnaissance Orbiter images.', source: ['moonKit'] },
  },
  {
    id: 'neptune', name: 'Neptune', kind: 'Planet', look: 'planet', rank: 3, viewKm: 9e4,
    wikipedia: 'https://en.wikipedia.org/wiki/Neptune',
    note: { text: 'Plain on purpose: its clouds change and no complete map exists. The color is calculated from its measured spectrum.', source: ['neptuneSpectrum', 'cie'] },
  },
  {
    id: 'voyager1', name: 'Voyager 1', kind: 'Space probe', look: 'probe', rank: 3, viewKm: 4e7,
    wikipedia: 'https://en.wikipedia.org/wiki/Voyager_1',
    note: { text: 'Only its position is shown. At true scale the probe is far too small to see.', source: ['horizons'] },
  },
]

export const info = (id: BodyId) => BODIES.find((b) => b.id === id)!

const n0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const sig = (x: number, digits = 4) => new Intl.NumberFormat('en-US', { maximumSignificantDigits: digits }).format(x)

export function formatKm(km: number) {
  if (km >= 1e9) return `${sig(km / 1e9)} billion km`
  if (km >= 1e6) return `${sig(km / 1e6)} million km`
  if (km >= 100) return `${n0.format(km)} km`
  if (km >= 1) return `${sig(km, 3)} km`
  return `${sig(km * 1000, 3)} m`
}

export const formatAu = (km: number) => `${sig(km / AU_KM)} au`

export function formatDuration(seconds: number) {
  if (seconds < 1) return `${sig(seconds * 1000, 3)} ms`
  if (seconds < 60) return `${sig(seconds, 3)} s`
  const s = Math.round(seconds)
  const [d, h, m] = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60]
  if (d > 9) return `${sig(seconds / 86400, 5)} days`
  if (d) return `${d} d ${h} h ${m} min`
  if (h) return `${h} h ${m} min`
  return `${m} min ${s % 60} s`
}

export const lightTime = (km: number) => formatDuration(km / C_KM_S)

const G = 6.6743e-20 // km^3 kg^-1 s^-2, CODATA 2022
const superscript = (x: number) => String(x).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])
function formatMass(gm: number) {
  const kg = gm / G
  const e = Math.floor(Math.log10(kg))
  return `${(kg / 10 ** e).toFixed(3)} × 10${superscript(e)} kg`
}

export function facts(id: BodyId, t: number, system: SolarSystem): Fact[] {
  const out: Fact[] = []
  if (id !== 'sun') {
    const d = system.distance(id, 'sun', t)
    out.push({ label: 'From the Sun', value: `${formatKm(d)} (${formatAu(d)})`, source: ['horizons', 'au'] })
  }
  if (id !== 'earth') {
    const d = system.distance(id, 'earth', t)
    out.push({ label: 'From Earth', value: `${formatKm(d)}${d > 1e7 ? ` (${formatAu(d)})` : ''}`, source: ['horizons', 'au'] })
    out.push({ label: 'Light to Earth takes', value: lightTime(d), source: ['horizons', 'light'] })
  } else {
    out.push({ label: 'Sunlight takes', value: lightTime(system.distance(id, 'sun', t)), source: ['horizons', 'light'] })
  }
  const speed = id === 'sun' ? null : system.speed(id, t)
  if (speed !== null) out.push({ label: 'Speed around the Sun', value: `${sig(speed)} km/s`, source: ['horizons'] })
  if (id === 'voyager1') {
    out[out.length - 1].label = 'Speed relative to the Sun'
    out.push({ label: 'Launched', value: 'September 5, 1977', source: ['voyager'] })
    return out
  }
  const b = constants.bodies[id]
  const [equator, , pole] = b.radii
  out.push({ label: equator === pole ? 'Diameter' : 'Diameter at the equator', value: `${sig(equator * 2, 6)} km`, source: ['pck'] })
  out.push({ label: 'Mass', value: formatMass(b.gm), source: ['gm', 'gravity'] })
  out.push({ label: 'One rotation', value: formatDuration((360 / b.pm[1]) * 86400), source: ['pck'] })
  if (id === 'earth') out.push({ label: 'One orbit', value: '365.256 days', source: ['planets'] })
  if (id === 'neptune') out.push({ label: 'One orbit', value: '164.8 years', source: ['planets'] })
  if (id === 'moon') out.push({ label: 'One orbit of Earth', value: '27.322 days', source: ['satellites'] })
  return out
}
