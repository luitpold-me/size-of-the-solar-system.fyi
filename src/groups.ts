/** Regions full of small bodies. Which of them are shown, and how many there are, comes from data/swarm.json. */

import manifest from './data/swarm.json'
import type { SourceId } from './facts.ts'

const TABLE = {
  belt: { name: 'Asteroid belt', called: 'the asteroid belt', kind: 'Asteroids', where: 'Between Mars and Jupiter', rank: 2.4, viewKm: 1.15e9, article: 'Asteroid_belt',
    choice: 'Shown are the brightest, so those larger than about 4 to 10 km, depending on how dark they are.', cites: ['brightness'] },
  trojans: { name: 'Jupiter’s trojans', called: 'Jupiter’s trojans', kind: 'Asteroids', where: 'Ahead of Jupiter and behind it, on its orbit', rank: 1.9, viewKm: 1.9e9, article: 'Jupiter_trojan',
    choice: 'Shown are the brightest, so those larger than about 4 to 10 km, depending on how dark they are.', cites: ['brightness'] },
  kuiper: { name: 'Kuiper belt', called: 'the Kuiper belt', kind: 'Icy bodies', where: 'Beyond Neptune', rank: 2.3, viewKm: 1.75e10, article: 'Kuiper_belt',
    choice: 'JPL counts every orbit larger than Neptune’s here, so some come closer. Shown are the well-known orbits, as a rule good to within 15 million km from 1950 to 2100. Toward the Milky Way fewer are known: its dense star fields hide them, and searches avoid it.', cites: ['ossos'] },
  centaurs: { name: 'Centaurs', called: 'the centaurs', kind: 'Icy bodies', where: 'On orbits between Jupiter and Neptune', rank: 1.8, viewKm: 9e9, article: 'Centaur_(small_Solar_System_body)',
    choice: 'Shown are the well-known orbits, as a rule good to within 15 million km from 1950 to 2100. Some that come very close to a giant planet are missing, because this way of calculating cannot follow them.' },
} satisfies Record<string, Partial<Group> & { article: string }>
export type GroupId = keyof typeof TABLE

export interface Group {
  id: GroupId
  name: string
  /** The name inside a sentence. */
  called: string
  kind: string
  where: string
  rank: number
  /** What the view shows of it, km. */
  viewKm: number
  wikipedia: string
  /** Which of them are shown, and why not all. */
  choice: string
  /** Sources of that text besides JPL's list. */
  cites?: SourceId[]
  shown: number
  /** How many JPL had in its list on a day. */
  known: number
  asOf: string
  /** Where nine out of ten are: distance from the Sun, and time for one orbit. */
  au: number[]
  years: number[]
  /** Typical distance from one of those shown to the next. */
  gapKm: number
  /** The same, seen from above. */
  flatGapKm: number
  /** How far the calculation is off at most, compared with a finer one. */
  missKm: number
}

/** In the order of the data. */
export const GROUPS: Group[] = manifest.groups.map((g) => {
  const { article, ...more } = TABLE[g.id as GroupId]
  return { ...g, ...more, id: g.id as GroupId, wikipedia: `https://en.wikipedia.org/wiki/${article}` }
})
const BY_ID = new Map(GROUPS.map((g) => [g.id as string, g]))
export const groupOf = (id: string) => BY_ID.get(id)

/** Bodies are calculated and drawn in parts, so that some are there early and none has to wait for all. */
const PART = 2048
export const PARTS = GROUPS.flatMap(({ id, shown, flatGapKm }) =>
  Array.from({ length: Math.ceil(shown / PART) }, (_, i) => ({ group: id, flatGapKm, count: Math.min(PART, shown - i * PART) })))
