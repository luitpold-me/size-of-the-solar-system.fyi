/** Everything there is to see, sorted: for the search (search.ts), and for the page that lists all objects (scripts/pages.ts). */
import { THINGS, type Thing } from './addresses.ts'
import { info, isStar, spotOf, type BodyId } from './bodies.ts'
import { borderOf } from './borders.ts'
import { figureOf } from './figures.ts'
import { groupOf } from './groups.ts'
import { ringPartOf } from './ring-parts.ts'
import { FIVES, fiveOf } from './spots.ts'
import { vistaOf } from './vistas.ts'
import { tr } from './words.ts'

export type ShelfId = 'planets' | 'moons' | 'craft' | 'small' | 'stars' | 'figures' | 'galaxy' | 'borders' | 'rings' | 'spots'

/** Some things that belong together, best known first. */
export interface Part {
  id: string
  name: string
  all: Thing[]
}
export interface Shelf {
  id: ShelfId
  name: string
  /** All of it, as a line among other things that were found. */
  every: string
  /** Words that lead here, in English and in the language of the page. */
  words: string[]
  parts: Part[]
}

const PLANETS_WITH_MOONS = ['earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const
const lookOf = (x: Thing) => ('look' in x ? x.look : null)
const parentOf = (x: Thing) => ('parent' in x ? x.parent : undefined)
const isMoon = (x: Thing) => lookOf(x) === 'moon' && parentOf(x) !== undefined

type Sort = [id: string, key: string, belongs: (x: Thing) => boolean]
const shelf = (id: ShelfId, key: string, every: string, words: string, parts: Sort[]): Shelf => ({
  id, name: tr(key), every: tr(every), words: [key, every, words, ...[key, every, words].map((text) => tr(text))].flatMap((text) => text.split(', ')),
  parts: parts.map(([part, name, belongs]) => ({
    id: part, name: tr(name),
    // The planets go by their distance, everything else by how well known it is.
    all: THINGS.filter(belongs).sort((a, b) => (part === 'planets' ? 0 : b.rank - a.rank)),
  })),
})

/** Each thing is on one of them, and only once. */
export const SHELVES: Shelf[] = [
  shelf('planets', 'Sun, planets, and dwarf planets', 'Sun, planets, and dwarf planets', 'planets, dwarf planets', [
    ['planets', 'Sun and planets', (x) => x.id === 'sun' || x.kind === 'Planet'],
    ['dwarfs', 'Dwarf planets', (x) => x.kind === 'Dwarf planet'],
    ['likely', 'Likely dwarf planets', (x) => x.kind === 'Likely dwarf planet'],
  ]),
  shelf('moons', 'Moons', 'All moons', 'moons, satellites', PLANETS_WITH_MOONS.map((id): Sort =>
    [id, id === 'earth' ? 'Moon of Earth' : `Moons of ${info(id).key}`, (x) => isMoon(x) && parentOf(x) === id])),
  shelf('rings', 'Rings', 'All rings', 'rings, ring systems', (['saturn', 'jupiter', 'uranus', 'neptune'] as const).map((id): Sort => [id, `Rings of ${info(id).key}`, (x) => ringPartOf(x.id)?.planet === id])),
  shelf('craft', 'Spacecraft', 'All spacecraft', 'space probes, probes, missions', [['craft', 'Spacecraft', (x) => lookOf(x) === 'probe']]),
  shelf('small', 'Asteroids and belts', 'All asteroids and belts', 'asteroids, belts', [
    ['belts', 'Belts and swarms', (x) => groupOf(x.id) !== undefined],
    ['single', 'Small bodies up close', (x) => lookOf(x) === 'moon' && !isMoon(x)],
  ]),
  shelf('stars', 'Stars with a name', 'All stars with a name', 'stars', [['stars', 'Stars with a name', (x) => isStar(x.id as BodyId)]]),
  shelf('figures', 'Constellations', 'All constellations', 'constellations', [
    ['zodiac', 'Zodiac', (x) => figureOf(x.id)?.sun !== undefined],
    ['others', 'Other constellations', (x) => figureOf(x.id) !== undefined && !figureOf(x.id)!.sun],
  ]),
  shelf('galaxy', 'Milky Way', 'All of the Milky Way', 'galaxy, spiral arms', [
    ['whole', 'Galaxy and visible stars', (x) => ['stars', 'ages', 'galaxy'].includes(x.id)],
    ['arms', 'Spiral arms', (x) => vistaOf(x.id)?.kind === 'Spiral arm'],
    ['clusters', 'Star clusters', (x) => vistaOf(x.id)?.kind === 'Star cluster'],
    ['center', 'Around the black hole', (x) => x.id === 'sgra' || parentOf(x) === 'sgra'],
  ]),
  shelf('borders', 'Invisible borders', 'All invisible borders', 'borders, magnetic fields', [['borders', 'Invisible borders', (x) => borderOf(x.id) !== undefined]]),
  shelf('spots', 'Lagrange points', 'All Lagrange points', 'empty spots, libration points', FIVES.map(({ of, kind }): Sort => [of, kind, (x) => fiveOf(x.id)?.of === of || spotOf(x.id)?.of === of])),
]
const BY_ID = new Map(SHELVES.map((s) => [s.id, s]))
export const shelfOf = (id: ShelfId) => BY_ID.get(id)!
/** How many there are. Five spots are five, and not six because there is a card about all of them. */
export const countOf = ({ parts }: Shelf) => parts.reduce((sum, { all }) => sum + all.filter((x) => !fiveOf(x.id)).length, 0)
