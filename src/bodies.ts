/** What exists here, and how it belongs together. Numbers are in data/constants.json, positions in data/ephemeris.bin. */

import { RINGS } from './rings.ts'

export type Look = 'star' | 'planet' | 'moon' | 'probe'

const planet = (name: string, rank: number, more = {}) => ({ name, kind: 'Planet', look: 'planet' as Look, rank, ...more })
const dwarf = (name: string, more = {}) => ({ name, kind: 'Dwarf planet', look: 'planet' as Look, rank: 2.5, ...more })
const moon = (name: string, parent: string, rank = 2, more = {}) => ({ name, kind: `Moon of ${parent}`, look: 'moon' as Look, rank, parent: parent.toLowerCase(), ...more })
const asteroid = (name: string, more = {}) => ({ name, kind: 'Asteroid', look: 'moon' as Look, rank: 1.5, ...more })
const probe = (name: string) => ({ name, kind: 'Space probe', look: 'probe' as Look, rank: 3 })

interface Entry {
  name: string
  /** The name inside a sentence, if it needs an article there. */
  called?: string
  kind: string
  look: Look
  /** Higher wins when labels collide. */
  rank: number
  parent?: string
  /** Edges of its rings, in km from its center. */
  rings?: { inner: number; outer: number }
  /** Title of the English Wikipedia article, if it is not the name. */
  article?: string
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
  moon: moon('Moon', 'Earth', 4, { called: 'the Moon' }),
  phobos: moon('Phobos', 'Mars', 2, { article: 'Phobos_(moon)' }),
  deimos: moon('Deimos', 'Mars', 2, { article: 'Deimos_(moon)' }),
  io: moon('Io', 'Jupiter', 3, { article: 'Io_(moon)' }),
  europa: moon('Europa', 'Jupiter', 3, { article: 'Europa_(moon)' }),
  ganymede: moon('Ganymede', 'Jupiter', 3.1, { article: 'Ganymede_(moon)' }),
  callisto: moon('Callisto', 'Jupiter', 3, { article: 'Callisto_(moon)' }),
  mimas: moon('Mimas', 'Saturn', 2),
  enceladus: moon('Enceladus', 'Saturn', 2.5),
  tethys: moon('Tethys', 'Saturn', 2, { article: 'Tethys_(moon)' }),
  dione: moon('Dione', 'Saturn', 2, { article: 'Dione_(moon)' }),
  rhea: moon('Rhea', 'Saturn', 2.2, { article: 'Rhea_(moon)' }),
  titan: moon('Titan', 'Saturn', 3, { article: 'Titan_(moon)' }),
  hyperion: moon('Hyperion', 'Saturn', 1.8, { article: 'Hyperion_(moon)' }),
  iapetus: moon('Iapetus', 'Saturn', 2.2, { article: 'Iapetus_(moon)' }),
  phoebe: moon('Phoebe', 'Saturn', 1.8, { article: 'Phoebe_(moon)' }),
  miranda: moon('Miranda', 'Uranus', 2.2, { article: 'Miranda_(moon)' }),
  ariel: moon('Ariel', 'Uranus', 2, { article: 'Ariel_(moon)' }),
  umbriel: moon('Umbriel', 'Uranus', 2),
  titania: moon('Titania', 'Uranus', 2.1, { article: 'Titania_(moon)' }),
  oberon: moon('Oberon', 'Uranus', 2, { article: 'Oberon_(moon)' }),
  triton: moon('Triton', 'Neptune', 3, { article: 'Triton_(moon)' }),
  proteus: moon('Proteus', 'Neptune', 1.9, { article: 'Proteus_(moon)' }),
  nereid: moon('Nereid', 'Neptune', 1.8, { article: 'Nereid_(moon)' }),
  charon: moon('Charon', 'Pluto', 2.4, { article: 'Charon_(moon)' }),
  vesta: asteroid('Vesta', { article: '4_Vesta', rank: 1.8 }),
  pallas: asteroid('Pallas', { article: '2_Pallas', rank: 1.7 }),
  juno: asteroid('Juno', { article: '3_Juno' }),
  hygiea: asteroid('Hygiea', { article: '10_Hygiea' }),
  psyche: asteroid('Psyche', { article: '16_Psyche' }),
  ida: asteroid('Ida', { article: '243_Ida' }),
  eros: asteroid('Eros', { article: '433_Eros' }),
  itokawa: asteroid('Itokawa', { article: '25143_Itokawa' }),
  ryugu: asteroid('Ryugu', { article: '162173_Ryugu' }),
  bennu: asteroid('Bennu', { article: '101955_Bennu' }),
  didymos: asteroid('Didymos', { article: '65803_Didymos' }),
  apophis: asteroid('Apophis', { article: '99942_Apophis', rank: 1.6 }),
  voyager1: probe('Voyager 1'),
  voyager2: probe('Voyager 2'),
  pioneer10: probe('Pioneer 10'),
  pioneer11: probe('Pioneer 11'),
  newhorizons: probe('New Horizons'),
} satisfies Record<string, Entry>

export type BodyId = keyof typeof TABLE

export interface Body extends Entry {
  id: BodyId
  /** What it circles, if not the Sun. */
  parent?: BodyId
  wikipedia: string
}

export const BODIES: Body[] = Object.entries<Entry>(TABLE).map(([id, b]) => ({
  ...b, id: id as BodyId, parent: b.parent as BodyId | undefined,
  wikipedia: `https://en.wikipedia.org/wiki/${b.article ?? b.name.replace(/ /g, '_')}`,
}))
const BY_ID = new Map(BODIES.map((b) => [b.id, b]))
export const info = (id: BodyId) => BY_ID.get(id)!
export const called = (id: BodyId) => info(id).called ?? info(id).name
export const isProbe = (id: BodyId) => info(id).look === 'probe'
export const moonsOf = (id: BodyId) => BODIES.filter((b) => b.parent === id).map((b) => b.id)
