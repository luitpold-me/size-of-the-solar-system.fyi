import constants from './data/constants.json'
import { info, isProbe, type BodyId } from './bodies.ts'
import { AU_KM, C_KM_S, physical, radiusOf, type SolarSystem } from './system.ts'

/** Every value on screen names its source. The type makes `source` mandatory. */
export const SOURCES = {
  horizons: { label: 'JPL Horizons. Distances, speeds, light times and orbits are calculated from its positions', url: 'https://ssd.jpl.nasa.gov/horizons/' },
  pck: { label: 'NASA NAIF pck00011', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc' },
  gm: { label: 'JPL DE440 masses', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/gm_de440.tpc' },
  gravity: { label: 'NIST CODATA', url: 'https://physics.nist.gov/cgi-bin/cuu/Value?bg' },
  planets: { label: 'JPL planetary parameters', url: 'https://ssd.jpl.nasa.gov/planets/phys_par.html' },
  satellites: { label: 'JPL satellite elements', url: 'https://ssd.jpl.nasa.gov/sats/elem/sep.html' },
  sbdb: { label: 'JPL Small-Body Database', url: 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html' },
  wikipedia: { label: 'Wikipedia, the article of each object, which names the papers', url: 'https://en.wikipedia.org/wiki/List_of_Solar_System_objects_by_size' },
  pioneer10: { label: 'NASA, Pioneer 10', url: 'https://science.nasa.gov/mission/pioneer-10/' },
  pioneer11: { label: 'NASA, Pioneer 11', url: 'https://science.nasa.gov/mission/pioneer-11/' },
  newhorizons: { label: 'NASA, New Horizons', url: 'https://science.nasa.gov/mission/new-horizons/' },
  voyager: { label: 'NASA Voyager fact sheet', url: 'https://science.nasa.gov/mission/voyager/fact-sheet/' },
  light: { label: 'BIPM, definition of the meter', url: 'https://www.bipm.org/en/si-base-units/metre' },
  au: { label: 'Astronomical unit', url: 'https://en.wikipedia.org/wiki/Astronomical_unit' },
  blueMarble: { label: 'NASA Earth Observatory, Blue Marble, December 2004', url: 'https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/' },
  moonKit: { label: 'NASA CGI Moon Kit (LRO)', url: 'https://svs.gsfc.nasa.gov/4720' },
  spectra: { label: 'Spectra of the giant planets, Karkoschka 1994, via NMSU', url: 'https://atmos.nmsu.edu/planetary_datasets/indexinfrared.html' },
  cie: { label: 'CIE 1931 observer', url: 'https://cie.co.at/datatable/cie-1931-colour-matching-functions-2-degree-observer' },
  limbDarkening: { label: 'Limb darkening by color, Hestroffer & Magnan 1998 (eq. 8 here)', url: 'https://arxiv.org/abs/2407.21583' },
  corona: { label: 'Corona brightness, Baumbach 1937 (eq. 5.5 here)', url: 'https://science.gsfc.nasa.gov/671/staff/bios/cs/Nelson_Reginald/Chapter5.pdf' },
  chromosphere: { label: 'Chromosphere', url: 'https://en.wikipedia.org/wiki/Chromosphere' },
  air: { label: 'Air and haze, Bruneton 2017', url: 'https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/demo/demo.cc.html' },
  ozone: { label: 'Ozone, Hillaire 2020 (table 1)', url: 'https://diglib.eg.org/handle/10.1111/cgf14050' },
  hyg: { label: 'HYG star catalog (CC BY-SA 4.0)', url: 'https://codeberg.org/astronexus/hyg' },
  leapSeconds: { label: 'NASA NAIF leap seconds', url: 'https://naif.jpl.nasa.gov/pub/naif/generic_kernels/lsk/naif0012.tls' },
} as const

export type SourceId = keyof typeof SOURCES

export interface Fact {
  label: string
  value: string
  source: SourceId[]
}

interface Note {
  text: string
  source: SourceId[]
}

/** What the picture shows, and what it leaves out. The brightened night side is added where it applies. */
const NOTES: Partial<Record<BodyId, Note>> = {
  sun: { text: 'Shown as through a strong filter. The edge is darker and warmer, as measured. The red rim is the chromosphere, up to 5,000 km high. Around it glows the corona, after the average of ten eclipses. Both are far too faint to see beside the disk, so they are brightened and their contrast is reduced: even at the edge, the corona is about 250,000 times fainter than the disk. Sunspots and streamers are not shown.', source: ['limbDarkening', 'chromosphere', 'corona'] },
  earth: { text: 'Cloud-free satellite composite for December. The blue haze is sunlight scattered in the air, calculated from measured values, at its true height. Exposed like a photo. Clouds, seasons and city lights are not shown.', source: ['blueMarble', 'air', 'ozone'] },
  moon: { text: 'Color map from Lunar Reconnaissance Orbiter images.', source: ['moonKit'] },
  saturn: { text: 'The rings are not shown yet. The color is the average of the whole disk, calculated from its measured spectrum.', source: ['spectra', 'cie'] },
  pluto: { text: 'Pluto and Charon both circle a point outside Pluto. The dashed line is the path of that point.', source: ['horizons'] },
  apophis: { text: 'On April 13, 2029, it passes about 31,600 km above the ground, closer than some satellites. Radar shows a long shape, about 450 by 170 m. It is shown as a ball.', source: ['wikipedia'] },
  hyperion: { text: 'It tumbles so chaotically that nobody can say which side it shows on a given day.', source: ['pck'] },
  pioneer10: { text: 'Its last signal arrived on January 23, 2003. Since then its path is calculated.', source: ['pioneer10'] },
  pioneer11: { text: 'The last contact was on September 30, 1995. Since then its path is calculated.', source: ['pioneer11'] },
}

/** The largest step in JPL's path of each probe, found by comparing every sample with the speed around it. */
const JUMPS: Partial<Record<BodyId, string>> = {
  voyager1: '64,000 km, on January 1, 1981', voyager2: '610 km, on August 29, 1989', newhorizons: '4,700 km, on October 1, 2021',
  pioneer10: '127,000 km, on June 12, 1983', pioneer11: '459,000 km, on May 26, 1976',
}

export function noteOf(id: BodyId): Note[] {
  const notes = NOTES[id] ? [NOTES[id]] : []
  if (isProbe(id)) {
    notes.push({ text: 'Only its position is shown. At true scale the probe is far too small to see.', source: ['horizons'] })
    // New Horizons is the one probe for which both paths agree, see scripts/tracks.ts.
    if (id !== 'newhorizons') notes.push({ text: 'JPL has two slightly different paths for its flybys, one around the Sun and one around the planet. Close to a planet the second is used, with a slow change between them over the months before and after.', source: ['horizons'] })
    notes.push({ text: `JPL’s path was put together from several solutions and jumps where they meet, by up to ${JUMPS[id]}.`, source: ['horizons'] })
    return notes
  }
  const b = physical(id)!
  if (id in constants.colors && !NOTES[id]) {
    notes.push({ text: 'Its clouds are not shown yet. The color is the average of the whole disk, calculated from its measured spectrum.', source: ['spectra', 'cie'] })
  }
  if (!MAPPED.has(id) && !(id in constants.colors)) {
    const percent = (x: number) => sig(x * 100, x < 1 ? 2 : 3)
    const share = b.albedos ? `${percent(b.albedos[0])} to ${percent(b.albedos[1])}%` : `${percent(b.albedo!)}%`
    const why = b.albedosBy && { side: ', depending on the side. The gray is the middle.', study: ', depending on the study. The gray is the middle.' }[b.albedosBy]
    notes.push({ text: `Plain gray, because surface and color are not included yet. The brightness is measured: fully lit, it looks ${share} as bright as a white disk of its size${why ?? '.'}`, source: [b.from.albedo!] })
    if (b.albedo! > 2 / 3) notes.push({ text: 'It throws more light straight back than a matte white ball could, so it is drawn pure white.', source: [b.from.albedo!] })
  }
  if (b.lengths) notes.push({ text: 'Its real shape is not round. Which way it points at a given time is not known here, so it is shown as a ball of the same volume.', source: [b.from.size!] })
  else if (b.model && b.radii[1] < b.radii[0] * 0.95) notes.push({ text: 'Its real shape is irregular. It is shown as a smooth body with the same length, width and height.', source: [b.from.size!] })
  return notes
}
/** Bodies with a picture of their surface. */
export const MAPPED = new Set<BodyId>(['sun', 'earth', 'moon'])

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
function formatMass(kg: number) {
  const e = Math.floor(Math.log10(kg))
  return `${sig(kg / 10 ** e)} × 10${superscript(e)} kg`
}

/** Where a source has a page about this very body, link there. */
export function sourceUrl(source: SourceId, id: BodyId | null) {
  if (id && source === 'wikipedia') return info(id).wikipedia
  if (id && source === 'sbdb') return `${SOURCES.sbdb.url}#/?sstr=${physical(id)?.sbdb}`
  return SOURCES[source].url
}

const LAUNCHES: Partial<Record<BodyId, { date: string; source: SourceId }>> = {
  voyager1: { date: 'September 5, 1977', source: 'voyager' },
  voyager2: { date: 'August 20, 1977', source: 'voyager' },
  // 01:49 UTC, still March 2 in Florida.
  pioneer10: { date: 'March 3, 1972', source: 'wikipedia' },
  pioneer11: { date: 'April 6, 1973', source: 'pioneer11' },
  newhorizons: { date: 'January 19, 2006', source: 'newhorizons' },
}
export const launchOf = (id: BodyId) => LAUNCHES[id]!.date

const formatOrbit = (days: number) => (days > 1000 ? `${sig(days / 365.25)} years` : formatDuration(days * 86400))

export function facts(id: BodyId, t: number, system: SolarSystem): Fact[] {
  const out: Fact[] = []
  const add = (label: string, value: string, ...source: SourceId[]) => out.push({ label, value, source })
  const { parent } = info(id)
  if (parent) add(`From ${info(parent).name}`, formatKm(system.distance(id, parent, t)), 'horizons')
  if (id !== 'sun') {
    const d = system.distance(id, 'sun', t)
    add('From the Sun', `${formatKm(d)} (${formatAu(d)})`, 'horizons', 'au')
  }
  // The same way as on the light ride: from surface to surface.
  if (id === 'earth') add('Sunlight takes', formatDuration(system.aimLight(id, t, radiusOf(id))!.seconds), 'horizons', 'light')
  else {
    const d = system.distance(id, 'earth', t)
    if (parent !== 'earth') add('From Earth', `${formatKm(d)}${d > 1e7 ? ` (${formatAu(d)})` : ''}`, 'horizons', 'au')
    add('Light to Earth takes', lightTime(d), 'horizons', 'light')
  }
  const speed = id === 'sun' ? null : system.speed(id, t, parent)
  if (speed !== null) add(parent ? `Speed around ${info(parent).name}` : isProbe(id) ? 'Speed relative to the Sun' : 'Speed around the Sun', `${sig(speed)} km/s`, 'horizons')
  if (isProbe(id)) {
    add('Launched', LAUNCHES[id]!.date, LAUNCHES[id]!.source)
    return out
  }

  const b = physical(id)!
  const { from } = b
  const [x, y, z] = b.lengths ?? b.radii.map((r) => r * 2)
  const size = (km: number) => (km < 1 ? `${sig(km * 1000, 3)} m` : `${sig(km, x > 1e3 ? 6 : 4)} km`)
  if (y < x * 0.99) {
    const [unit, k] = x < 1 ? ['m', 1000] : ['km', 1]
    add('Length, width, height', `${[x, y, z].map((v) => sig(v * k, 4)).join(' × ')} ${unit}`, from.size!)
  } else add(x === z ? 'Diameter' : 'Diameter at the equator', size(x), from.size!)
  if (b.kg) add(b.massLabel ?? 'Mass', formatMass(b.kg), from.mass!)
  else if (b.kg === null || !b.gm) add('Mass', 'Not measured yet', from.mass ?? 'wikipedia')
  else add('Mass', formatMass(b.gm / G), from.mass!, 'gravity')
  if (b.spinDays) {
    const locked = parent && b.orbitDays && Math.abs(Math.abs(b.spinDays) / b.orbitDays - 1) < 1e-3
    const how = locked ? `, always facing ${info(parent).name}` : b.spinDays < 0 && !parent ? ', backward' : ''
    add(b.spinLabel ?? 'One rotation', formatDuration(Math.abs(b.spinDays) * 86400) + how, from.spin!)
  }
  if (b.orbitDays) add(parent ? `One orbit of ${info(parent).name}` : 'One orbit', formatOrbit(b.orbitDays), from.orbit!)
  return out
}
