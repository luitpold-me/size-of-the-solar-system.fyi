/** What exists here, and how it belongs together. Numbers are in data/constants.json, positions in data/ephemeris-*.bin. */

import { CLOSE_STARS } from './center.ts'
import list from './data/moons.json' with { type: 'json' } // also read by the build scripts
import stars from './data/stars.json' with { type: 'json' }
import type { SourceId } from './facts.ts'
import type { Number5, PairId } from './lagrange.ts'
import { RINGS } from './rings.ts'
import { inSentence, moonName, tr } from './words.ts'

/** A spot is a place where nothing is. */
export type Look = 'star' | 'planet' | 'moon' | 'probe' | 'hole' | 'spot'

const planet = (name: string, rank: number, more = {}) => ({ name, kind: 'Planet', look: 'planet' as Look, rank, ...more })
const dwarf = (name: string, more = {}) => ({ name, kind: 'Dwarf planet', look: 'planet' as Look, rank: 2.5, ...more })
/** Large enough that it is likely round, but not on the list of the International Astronomical Union. */
const likely = (name: string, more = {}) => ({ name, kind: 'Likely dwarf planet', look: 'planet' as Look, rank: 2.3, ...more })
const moon = (name: string, parent: string, rank = 2, more = {}) => ({ name, kind: `Moon of ${parent}`, look: 'moon' as Look, rank, parent: parent.toLowerCase(), ...more })
const asteroid = (name: string, more = {}) => ({ name, kind: 'Asteroid', look: 'moon' as Look, rank: 1.5, minor: true, ...more })
const probe = (name: string, more = {}) => ({ name, kind: 'Space probe', also: 'Spacecraft', look: 'probe' as Look, rank: 2.6, ...more })
const leaving = (name: string, more = {}) => probe(name, { rank: 3, leaving: true, ...more })
/** Spacecraft that can be seen up close. The two Voyagers are the same, and so are the two Pioneers. */
export type ModelId = 'voyager' | 'cassini' | 'webb' | 'pioneer' | 'newhorizons' | 'galileo' | 'juno' | 'ulysses' | 'clipper' | 'parker' | 'messenger' | 'dart' | 'juice' | 'bepicolombo' | 'solarorbiter' | 'hera' | 'iss' | 'hubble' | 'tiangong' | 'mir' | 'goes' | 'chandra'

interface Entry {
  /** Moons keep theirs in every language, but not our own. */
  name: string
  /** The name inside a sentence, if it needs an article there. */
  called?: string
  kind: string
  /** Another word for this kind, for the search. */
  also?: string
  look: Look
  /** Higher wins when labels collide. */
  rank: number
  parent?: string
  /** Edges of its rings, in km from its center. */
  rings?: { inner: number; outer: number }
  /** Title of the English Wikipedia article, if it is not the name. */
  article?: string
  /** One of very many of its kind. Its orbit is only drawn while it is chosen, and its name waits until its orbit is wide on the screen. */
  minor?: boolean
  /** On its way out of the solar system. */
  leaving?: boolean
  /** What it looks like up close. */
  model?: ModelId
  /** Out among the stars, where distances are light-years. */
  deep?: boolean
  /** One of hundreds of moons of unknown size: a dot, with a marker only while it is chosen or pointed at. */
  dot?: boolean
  /** Of an empty spot, how high a view of it with its two bodies is, km. */
  view?: number
}

const TABLE = {
  sun: { name: 'Sun', called: 'the Sun', kind: 'Star', look: 'star' as Look, rank: 10 },
  mercury: planet('Mercury', 5, { article: 'Mercury_(planet)' }),
  venus: planet('Venus', 6),
  earth: planet('Earth', 9),
  mars: planet('Mars', 7),
  jupiter: planet('Jupiter', 8),
  saturn: planet('Saturn', 8, { rings: RINGS }),
  uranus: planet('Uranus', 7),
  neptune: planet('Neptune', 7),
  ceres: dwarf('Ceres', { article: 'Ceres_(dwarf_planet)' }),
  pluto: dwarf('Pluto', { rank: 4 }),
  haumea: dwarf('Haumea'),
  makemake: dwarf('Makemake'),
  eris: dwarf('Eris', { article: 'Eris_(dwarf_planet)' }),
  quaoar: likely('Quaoar', { also: '50000 2002 LM60' }),
  gonggong: likely('Gonggong', { also: '225088 2007 OR10', article: 'Gonggong_(dwarf_planet)' }),
  orcus: likely('Orcus', { also: '90482 2004 DW', article: 'Orcus_(dwarf_planet)' }),
  sedna: likely('Sedna', { also: '90377 2003 VB12', article: 'Sedna_(dwarf_planet)' }),
  moon: moon('Moon', 'Earth', 4, { called: 'the Moon' }),
  phobos: moon('Phobos', 'Mars', 2, { article: 'Phobos_(moon)' }),
  deimos: moon('Deimos', 'Mars', 2, { article: 'Deimos_(moon)' }),
  io: moon('Io', 'Jupiter', 3, { article: 'Io_(moon)' }),
  europa: moon('Europa', 'Jupiter', 3, { article: 'Europa_(moon)' }),
  ganymede: moon('Ganymede', 'Jupiter', 3.1, { article: 'Ganymede_(moon)' }),
  callisto: moon('Callisto', 'Jupiter', 3, { article: 'Callisto_(moon)' }),
  metis: moon('Metis', 'Jupiter', 1, { article: 'Metis_(moon)' }),
  adrastea: moon('Adrastea', 'Jupiter', 1, { article: 'Adrastea_(moon)' }),
  amalthea: moon('Amalthea', 'Jupiter', 1.6, { article: 'Amalthea_(moon)' }),
  thebe: moon('Thebe', 'Jupiter', 1.2, { article: 'Thebe_(moon)' }),
  themisto: moon('Themisto', 'Jupiter', 1, { article: 'Themisto_(moon)' }),
  himalia: moon('Himalia', 'Jupiter', 1.5, { article: 'Himalia_(moon)' }),
  leda: moon('Leda', 'Jupiter', 1.1, { article: 'Leda_(moon)' }),
  lysithea: moon('Lysithea', 'Jupiter', 1.1, { article: 'Lysithea_(moon)' }),
  elara: moon('Elara', 'Jupiter', 1.3, { article: 'Elara_(moon)' }),
  ananke: moon('Ananke', 'Jupiter', 1.1, { article: 'Ananke_(moon)' }),
  carme: moon('Carme', 'Jupiter', 1.1, { article: 'Carme_(moon)' }),
  pasiphae: moon('Pasiphae', 'Jupiter', 1.2, { article: 'Pasiphae_(moon)' }),
  sinope: moon('Sinope', 'Jupiter', 1.1, { article: 'Sinope_(moon)' }),
  callirrhoe: moon('Callirrhoe', 'Jupiter', 1, { article: 'Callirrhoe_(moon)' }),
  kalyke: moon('Kalyke', 'Jupiter', 1),
  praxidike: moon('Praxidike', 'Jupiter', 1, { article: 'Praxidike_(moon)' }),
  mimas: moon('Mimas', 'Saturn', 2),
  enceladus: moon('Enceladus', 'Saturn', 2.5),
  tethys: moon('Tethys', 'Saturn', 2, { article: 'Tethys_(moon)' }),
  dione: moon('Dione', 'Saturn', 2, { article: 'Dione_(moon)' }),
  rhea: moon('Rhea', 'Saturn', 2.2, { article: 'Rhea_(moon)' }),
  titan: moon('Titan', 'Saturn', 3, { article: 'Titan_(moon)' }),
  hyperion: moon('Hyperion', 'Saturn', 1.8, { article: 'Hyperion_(moon)' }),
  iapetus: moon('Iapetus', 'Saturn', 2.2, { article: 'Iapetus_(moon)' }),
  phoebe: moon('Phoebe', 'Saturn', 1.8, { article: 'Phoebe_(moon)' }),
  s2009s2: moon('S/2009 S 2', 'Saturn', 1, { article: 'Moons_of_Saturn' }),
  pan: moon('Pan', 'Saturn', 1.4, { article: 'Pan_(moon)' }),
  daphnis: moon('Daphnis', 'Saturn', 1.3, { article: 'Daphnis_(moon)' }),
  atlas: moon('Atlas', 'Saturn', 1.2, { article: 'Atlas_(moon)' }),
  prometheus: moon('Prometheus', 'Saturn', 1.3, { article: 'Prometheus_(moon)' }),
  pandora: moon('Pandora', 'Saturn', 1.3, { article: 'Pandora_(moon)' }),
  epimetheus: moon('Epimetheus', 'Saturn', 1.4, { article: 'Epimetheus_(moon)' }),
  janus: moon('Janus', 'Saturn', 1.5, { article: 'Janus_(moon)' }),
  aegaeon: moon('Aegaeon', 'Saturn', 1, { article: 'Aegaeon_(moon)' }),
  methone: moon('Methone', 'Saturn', 1, { article: 'Methone_(moon)' }),
  anthe: moon('Anthe', 'Saturn', 1, { article: 'Anthe_(moon)' }),
  pallene: moon('Pallene', 'Saturn', 1, { article: 'Pallene_(moon)' }),
  telesto: moon('Telesto', 'Saturn', 1.1, { article: 'Telesto_(moon)' }),
  calypso: moon('Calypso', 'Saturn', 1.1, { article: 'Calypso_(moon)' }),
  helene: moon('Helene', 'Saturn', 1.2, { article: 'Helene_(moon)' }),
  polydeuces: moon('Polydeuces', 'Saturn', 1, { article: 'Polydeuces_(moon)' }),
  albiorix: moon('Albiorix', 'Saturn', 1.1, { article: 'Albiorix_(moon)' }),
  siarnaq: moon('Siarnaq', 'Saturn', 1.1),
  miranda: moon('Miranda', 'Uranus', 2.2, { article: 'Miranda_(moon)' }),
  ariel: moon('Ariel', 'Uranus', 2, { article: 'Ariel_(moon)' }),
  umbriel: moon('Umbriel', 'Uranus', 2),
  titania: moon('Titania', 'Uranus', 2.1, { article: 'Titania_(moon)' }),
  oberon: moon('Oberon', 'Uranus', 2, { article: 'Oberon_(moon)' }),
  s2025u1: moon('S/2025 U 1', 'Uranus', 1, { article: 'Moons_of_Uranus' }),
  cordelia: moon('Cordelia', 'Uranus', 1, { article: 'Cordelia_(moon)' }),
  ophelia: moon('Ophelia', 'Uranus', 1, { article: 'Ophelia_(moon)' }),
  bianca: moon('Bianca', 'Uranus', 1, { article: 'Bianca_(moon)' }),
  cressida: moon('Cressida', 'Uranus', 1.1, { article: 'Cressida_(moon)' }),
  desdemona: moon('Desdemona', 'Uranus', 1, { article: 'Desdemona_(moon)' }),
  juliet: moon('Juliet', 'Uranus', 1.2, { article: 'Juliet_(moon)' }),
  portia: moon('Portia', 'Uranus', 1.3, { article: 'Portia_(moon)' }),
  rosalind: moon('Rosalind', 'Uranus', 1, { article: 'Rosalind_(moon)' }),
  cupid: moon('Cupid', 'Uranus', 1, { article: 'Cupid_(moon)' }),
  belinda: moon('Belinda', 'Uranus', 1.1, { article: 'Belinda_(moon)' }),
  perdita: moon('Perdita', 'Uranus', 1, { article: 'Perdita_(moon)' }),
  puck: moon('Puck', 'Uranus', 1.6, { article: 'Puck_(moon)' }),
  mab: moon('Mab', 'Uranus', 1, { article: 'Mab_(moon)' }),
  caliban: moon('Caliban', 'Uranus', 1.2, { article: 'Caliban_(moon)' }),
  sycorax: moon('Sycorax', 'Uranus', 1.4, { article: 'Sycorax_(moon)' }),
  triton: moon('Triton', 'Neptune', 3, { article: 'Triton_(moon)' }),
  proteus: moon('Proteus', 'Neptune', 1.9, { article: 'Proteus_(moon)' }),
  nereid: moon('Nereid', 'Neptune', 1.8, { article: 'Nereid_(moon)' }),
  naiad: moon('Naiad', 'Neptune', 1, { article: 'Naiad_(moon)' }),
  thalassa: moon('Thalassa', 'Neptune', 1, { article: 'Thalassa_(moon)' }),
  despina: moon('Despina', 'Neptune', 1.1, { article: 'Despina_(moon)' }),
  galatea: moon('Galatea', 'Neptune', 1.1, { article: 'Galatea_(moon)' }),
  larissa: moon('Larissa', 'Neptune', 1.2, { article: 'Larissa_(moon)' }),
  hippocamp: moon('Hippocamp', 'Neptune', 1, { article: 'Hippocamp_(moon)' }),
  charon: moon('Charon', 'Pluto', 2.4, { article: 'Charon_(moon)' }),
  styx: moon('Styx', 'Pluto', 1, { article: 'Styx_(moon)' }),
  nix: moon('Nix', 'Pluto', 1.4, { article: 'Nix_(moon)' }),
  kerberos: moon('Kerberos', 'Pluto', 1, { article: 'Kerberos_(moon)' }),
  hydra: moon('Hydra', 'Pluto', 1.4, { article: 'Hydra_(moon)' }),
  arrokoth: asteroid('Arrokoth', { kind: 'Kuiper belt object', also: 'Ultima Thule 2014 MU69 486958', article: '486958_Arrokoth', rank: 1.75 }),
  vesta: asteroid('Vesta', { article: '4_Vesta', rank: 1.8 }),
  pallas: asteroid('Pallas', { article: '2_Pallas', rank: 1.7 }),
  juno: asteroid('Juno', { article: '3_Juno' }),
  hygiea: asteroid('Hygiea', { article: '10_Hygiea' }),
  psyche: asteroid('Psyche', { article: '16_Psyche' }),
  lutetia: asteroid('Lutetia', { article: '21_Lutetia', rank: 1.4 }),
  kleopatra: asteroid('Kleopatra', { article: '216_Kleopatra', rank: 1.4 }),
  ida: asteroid('Ida', { article: '243_Ida' }),
  eros: asteroid('Eros', { article: '433_Eros' }),
  itokawa: asteroid('Itokawa', { article: '25143_Itokawa' }),
  ryugu: asteroid('Ryugu', { article: '162173_Ryugu' }),
  bennu: asteroid('Bennu', { article: '101955_Bennu' }),
  didymos: asteroid('Didymos', { article: '65803_Didymos' }),
  apophis: asteroid('Apophis', { article: '99942_Apophis', rank: 1.6 }),
  voyager1: leaving('Voyager 1', { model: 'voyager' }),
  voyager2: leaving('Voyager 2', { model: 'voyager' }),
  pioneer10: leaving('Pioneer 10', { model: 'pioneer' }),
  pioneer11: leaving('Pioneer 11', { model: 'pioneer' }),
  newhorizons: leaving('New Horizons', { model: 'newhorizons' }),
  webb: probe('James Webb', { kind: 'Space telescope', also: 'Spacecraft JWST', model: 'webb', article: 'James_Webb_Space_Telescope' }),
  parker: probe('Parker Solar Probe', { model: 'parker' }),
  solarorbiter: probe('Solar Orbiter', { model: 'solarorbiter' }),
  bepicolombo: probe('BepiColombo', { model: 'bepicolombo' }),
  messenger: probe('MESSENGER', { model: 'messenger' }),
  mariner2: probe('Mariner 2'),
  roadster: probe('Tesla Roadster', { called: 'the Tesla Roadster', kind: 'Car', rank: 1.5, article: 'Elon_Musk%27s_Tesla_Roadster' }),
  hera: probe('Hera', { article: 'Hera_(space_mission)', model: 'hera' }),
  dart: probe('DART', { model: 'dart', article: 'Double_Asteroid_Redirection_Test' }),
  psychecraft: probe('Psyche (probe)', { called: 'Psyche', article: 'Psyche_(spacecraft)' }),
  lucy: probe('Lucy', { article: 'Lucy_(spacecraft)' }),
  galileo: probe('Galileo', { model: 'galileo', article: 'Galileo_(spacecraft)' }),
  junocraft: probe('Juno (probe)', { model: 'juno', called: 'Juno', article: 'Juno_(spacecraft)' }),
  clipper: probe('Europa Clipper', { model: 'clipper' }),
  juice: probe('Juice', { model: 'juice', article: 'Jupiter_Icy_Moons_Explorer' }),
  ulysses: probe('Ulysses', { model: 'ulysses', article: 'Ulysses_(spacecraft)' }),
  cassini: probe('Cassini', { model: 'cassini', article: 'Cassini%E2%80%93Huygens' }),
  iss: probe('ISS', { called: 'the ISS', kind: 'International Space Station', model: 'iss', rank: 2.8, article: 'International_Space_Station' }),
  hubble: probe('Hubble', { kind: 'Space telescope', model: 'hubble', article: 'Hubble_Space_Telescope' }),
  tiangong: probe('Tiangong', { kind: 'Space station', model: 'tiangong', also: 'Spacecraft Chinese Space Station CSS', article: 'Tiangong_space_station' }),
  mir: probe('Mir', { kind: 'Space station', model: 'mir' }),
  goes: probe('GOES-19', { kind: 'Weather satellite', model: 'goes', also: 'Spacecraft GOES East', rank: 2.4 }),
  chandra: probe('Chandra', { kind: 'Space telescope', model: 'chandra', also: 'Spacecraft X-ray Observatory', rank: 2.4, article: 'Chandra_X-ray_Observatory' }),
  sgra: { name: 'Sagittarius A*', kind: 'Black hole', also: 'Sgr A* Center of the Milky Way', look: 'hole' as Look, rank: 4, deep: true, article: 'Sagittarius_A*' },
} satisfies Record<string, Entry>

export type NamedId = keyof typeof TABLE
/** Moons of unknown size have their planet in front, like `jupiter-dia`, because some share their name with other objects. So do stars: `star-vega`. */
export type BodyId = NamedId | `${string}-${string}`

export interface Body extends Entry {
  id: BodyId
  /** The name in English. */
  key: string
  /** What it circles, if not the Sun. */
  parent?: BodyId
  wikipedia: string
  /** Its entry in the database of astronomers, for a star without an article, or in the catalog of satellites. */
  record?: string
}

const DOTS = list.map(({ id, name, planet, article }) => [id, moon(name, planet, 0.5, { article, dot: true })] as [string, Entry])
export interface Star {
  id: BodyId
  name: string
  also?: string
  /** Its place in stars.bin. */
  at: number
  /** Of a star without a name, what it is. */
  kind?: string
  /** Short for the constellation it is in, like `CMa`. */
  con: string
  /** Magnitude, seen from Earth. */
  mag: number
  /** Its brightness changes by a tenth of a magnitude or more. */
  varies?: boolean
  /** Spectral type. */
  type?: string
  /** Nobody has measured how fast it comes closer or moves away, only its motion across the sky. */
  across?: boolean
  article: string
  /** Of a star without a name: all its numbers in catalogs, and who gives them and its type. */
  numbers?: { text: string; from: SourceId[]; type: SourceId }
  /** Who measured how bright it looks. Missing: HYG says so. */
  seen?: SourceId
}
/** The stars with a name. */
export const STARS: Star[] = stars.map((s) => ({ ...s, id: `star-${s.id}` }))
const STAR_BY_ID = new Map(STARS.map((s) => [s.id, s]))
export const starOf = (id: BodyId) => STAR_BY_ID.get(id)
// The brighter, the more important.
const sunOf = ({ id, name, also, mag, article, kind = 'Star' }: Star): [string, Entry] => [id, { name, also, article, kind, look: 'star', rank: 1 - mag / 100, deep: true }]
const SUNS = STARS.map(sunOf)
const ARTICLES: Record<string, string> = { S2: 'S2_(star)', S55: 'S55_(star)' }
// The closer to the black hole, the more important.
const NEAREST = CLOSE_STARS.map(({ id, name, also }, i) => [id, { name, also, article: ARTICLES[name] ?? 'Sagittarius_A*_cluster', kind: 'Star around a black hole', look: 'star', parent: 'sgra', rank: name === 'S2' ? 3 : 2 - i / 100, deep: true }] as [string, Entry])
const bodyOf = ([id, b]: [string, Entry]): Body => ({
  ...b, id: id as BodyId, parent: b.parent as BodyId | undefined, key: b.name,
  name: b.parent && id !== 'moon' ? moonName(b.name) : tr(b.name), called: inSentence(b.name) ?? (b.called && tr(b.called)),
  wikipedia: `https://en.wikipedia.org/wiki/${b.article ?? b.name.replace(/ /g, '_')}`,
})
export const BODIES: Body[] = [...Object.entries<Entry>(TABLE), ...DOTS, ...SUNS, ...NEAREST].map(bodyOf)

/** An empty spot where something small goes around in step with two bodies, see lagrange.ts. */
export type SpotId = `${PairId}-l${Number5}`
export interface Spot extends Body {
  id: SpotId
  of: PairId
  number: Number5
}
/** The two bodies of each pair, and which masses count for the smaller one. */
export const COUPLES: Record<PairId, { large: BodyId; small: BodyId; counts: BodyId[]; whose: string; key: string }> = {
  moon: { large: 'earth', small: 'moon', counts: ['moon'], whose: 'the Moon’s', key: 'Earth and the Moon' },
  // For the Sun, Earth and the Moon are one, and the curve of Earth is the way of their common center.
  sun: { large: 'sun', small: 'earth', counts: ['earth', 'moon'], whose: 'Earth’s', key: 'the Sun and Earth' },
}
const spot = (of: PairId, number: Number5, where: string, rank: number, view: number): Spot => ({
  ...bodyOf([`${of}-l${number}`, {
    name: `L${number}`, called: `${COUPLES[of].whose} L${number}`, kind: `Empty spot ${where}`, also: 'Lagrange point Lagrangian libration Nothing',
    look: 'spot', rank, parent: COUPLES[of].large === 'sun' ? undefined : COUPLES[of].large, article: 'Lagrange_point', view,
  }]),
  // Both pairs have all five, and an address needs a name of its own.
  key: `L${number} of ${COUPLES[of].key}`, id: `${of}-l${number}`, of, number,
})
/** They are no bodies, so nothing that counts or draws those comes across them. */
export const SPOTS: Spot[] = [
  spot('moon', 1, 'between Earth and the Moon', 2.3, 1.1e6), spot('moon', 2, 'behind the Moon', 2.4, 1.3e6), spot('moon', 3, 'opposite the Moon', 2.1, 2.2e6),
  spot('moon', 4, 'ahead of the Moon', 2.2, 1.3e6), spot('moon', 5, 'following the Moon', 2.2, 1.3e6),
  spot('sun', 1, 'between the Sun and Earth', 2.7, 4.5e6), spot('sun', 2, 'beyond Earth', 2.8, 4.5e6), spot('sun', 3, 'on the far side of the Sun', 2.1, 7e8),
  spot('sun', 4, 'ahead of Earth', 2.2, 5e8), spot('sun', 5, 'following Earth', 2.2, 5e8),
]
const SPOT_BY_ID = new Map<string, Spot>(SPOTS.map((s) => [s.id, s]))
export const spotOf = (id: string) => SPOT_BY_ID.get(id)
const BY_ID = new Map([...BODIES, ...SPOTS].map((b) => [b.id, b]))
/** The stars without a name and the satellites that somebody has come across, see catalog.ts and satellites.ts. */
export const MET: Body[] = []
export function meet(star: Star, record: string) {
  const body = { ...bodyOf(sunOf(star)), record }
  STAR_BY_ID.set(star.id, star)
  BY_ID.set(star.id, body)
  MET.push(body)
}
/** One of thousands around Earth, when somebody has come across it. */
export interface Satellite {
  id: BodyId
  /** In the catalog of the US Space Force. */
  number: number
  name: string
  /** The how manieth of its year. Missing: nobody has said so yet. */
  launch?: { year: number; number: number }
}
const SATELLITES = new Map<BodyId, Satellite>()
export const satelliteOf = (id: BodyId) => SATELLITES.get(id)
export function meetSatellite(satellite: Satellite) {
  const { id, number, name } = satellite
  const body = { ...bodyOf([id, { name, kind: 'Satellite', look: 'probe', rank: 0.5, dot: true }]), record: `https://celestrak.org/satcat/table-satcat.php?CATNR=${number}` }
  SATELLITES.set(id, satellite)
  BY_ID.set(id, body)
  MET.push(body)
}
export const info = (id: BodyId) => BY_ID.get(id)!
export const called = (id: BodyId) => info(id).called ?? info(id).name
/** All of the solar system but the moons of unknown size: what has a marker of its own. */
export const MARKED = BODIES.filter((b) => !b.dot && !b.deep)
/** Any star that is seen in the sky, but not the Sun. */
export const isStar = (id: BodyId) => STAR_BY_ID.has(id)
/** Stars and what is among them, far outside the solar system. */
export const isDeep = (id: BodyId) => info(id).deep ?? false
/** A star without a name, or one of thousands of satellites. */
export const isMet = (id: string) => BY_ID.get(id as BodyId)?.record !== undefined
export const isProbe = (id: BodyId) => info(id).look === 'probe'
const CIRCLING = new Map<BodyId, BodyId[]>()
for (const { id, parent } of BODIES) if (parent) CIRCLING.set(parent, [...(CIRCLING.get(parent) ?? []), id])
export const moonsOf = (id: BodyId) => CIRCLING.get(id) ?? []
