/**
 * Borders in space that nobody can see: where the magnetic field of a planet holds off the solar wind, where that wind
 * ends, and a cloud of icy bodies that so far is only a theory. Each has its typical size and shape, measured or from a
 * published model, and is drawn only as far as that reaches. The last one is not out there: it is where the stars shown
 * here end.
 */
import data from './data/borders.json'
import edgeOfStars from './data/edge.json'
import type { BodyId } from './bodies.ts'
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import { GALACTIC } from './galactic.ts'
import { axesOf, type Axes } from './rotation.ts'
import { surface, toward } from './sphere.ts'
import { AU_KM, LY_KM, add, radiusOf, scale, sub, unit, type SolarSystem } from './system.ts'
import { RANGE } from './time.ts'
import { formatKm } from './units.ts'
import { tr } from './words.ts'

/** Distances in a direction, both in the border's own axes and units. */
type Reach = (u: Vec3) => number

export interface Wall {
  reach: Reach
  /** How much of it to show, from 0 to 1. It fades out where measurements end. */
  sure: Reach
  /** Its light compared with the main one. */
  strength: number
}

interface Entry {
  /** Its address is made from this one, so it stays. */
  name: string
  /** What it is called on the screen, if that is something else. */
  shown?: string
  /** The name inside a sentence. */
  called: string
  kind: string
  /** What it is, in one line. */
  where: string
  /** Higher wins when labels collide. */
  rank: number
  /** What it surrounds. */
  planet?: BodyId
  article: string
  /** What its own unit is worth in km, and how many of these a view of it shows. */
  unit: number
  view: number
  /** Distance of its nearest edge, and of the outer one if that is what shows its size from afar, in units. */
  least: number
  most?: number
  walls: Wall[]
}

/** A planet's magnetic field. Its axes: x against the solar wind, z on the side of the north pole. Unit: the planet's radius. */
interface Field {
  /** Distance of the edge toward the Sun. */
  nose: number
  shape: Reach
  /** How far behind the planet's center, in radii, the outline begins to fade, and where it ends. */
  ends: [from: number, to: number]
  view: number
  /** How far the center of the field lies north of the planet's, km. */
  north?: number
  /** Where else that edge often is: what about it, and how many radii. Missing where a single flyby is all there is. */
  range?: [label: string, radii: string]
  by: string
  text: string
  source: SourceId[]
}

/** Shape that Shue et al. found at Earth in 1997, and others at other planets: `flare` says how wide it opens behind the planet. */
const flared = (nose: number, flare: number): Reach => ([x]) => nose * (2 / (1 + x)) ** flare
/** A parabola with its focus halfway between the center and the nose, as Masters 2014 uses it at Uranus. */
const parabola = (nose: number): Reach => ([x]) => (2 * nose) / (x + Math.sqrt(2 - x * x))
/** Squeezed from north and south: every point moves toward the equator, but keeps its place along it. */
const flattened = (shape: Reach, share: number): Reach => ([x, y, z]) => {
  // Which direction of the round shape ends up in this one.
  const long = Math.hypot(x, y, z / share)
  return shape([x / long, y / long, z / share / long]) / long
}

/** Speed of the solar wind, km/s. Planets cross it, so their tails point a little behind them. */
const WIND = 400

/** Shue et al. 1998, for a wind that presses with 2.1 nPa, the average of 2025's largest collection of crossings, and carries no field north or south. */
const EARTH = { nose: (10.22 + 1.29 * Math.tanh(0.184 * 8.14)) * 2.1 ** (-1 / 6.6), flare: 0.58 * (1 + 0.024 * Math.log(2.1)) }

/** Rutala et al. 2025, equation 8, for the median pressure they give, 0.071 nPa. It bulges on the evening side. */
const JUPITER = { nose: 33.5 * 0.071 ** -0.25, flare: 0.19 + 1.27 * 0.071 }
const jupiter: Reach = (u) => {
  const [x, y, z] = u
  const side = (y * y) / (y * y + z * z || 1)
  return flared(JUPITER.nose, JUPITER.flare)(u) + ((1 - x) / 2) * (y < 0 ? 12.9 : 25.8) * side * 0.071 ** -0.25
}

/** Pilkington et al. 2015: 43% of the crossings gather around 20.7 radii, and 57% around this one. */
const SATURN = 27.1
/** Their second paper of that year has the better shape: flatter by 14%, and with a flare that is larger on the morning side. */
const saturn = flattened((u) => flared(SATURN, 0.688 - (0.024 * u[1]) / (Math.hypot(u[1], u[2]) || 1))(u), 0.86)

const FIELDS: Partial<Record<BodyId, Field>> = {
  mercury: {
    nose: 1.42, shape: flared(1.42, 0.5), ends: [2, 3], view: 9, north: 479, by: tr('MESSENGER, 2011 and 2012'), source: ['mercuryField'],
    text: tr`Mercury’s field is weak, so its edge lies close above the ground. Its center is ${formatKm(479)} north of Mercury’s own. The outline fades out three radii behind the planet, where the data it rests on ends.`,
  },
  earth: {
    nose: EARTH.nose, shape: flared(EARTH.nose, EARTH.flare), ends: [62, 80], view: 200, range: [tr('In strong or weak solar wind'), tr('8 or 13 radii')], by: tr('Four satellites'), source: ['earthField', 'earthWind'],
    text: tr`The Moon passes through the tail for four or five days around every full moon. The outline ends a little behind the Moon’s orbit, but the real tail is more than ${formatKm(6.3e6, 2)} long.`,
  },
  jupiter: {
    nose: JUPITER.nose, shape: jupiter, ends: [60, 90], view: 350, range: [tr('In strong or weak solar wind'), tr('51 or 89 radii')], by: tr('Four spacecraft, 1992 to 2018'), source: ['jupiterField', 'jupiterLargest'],
    text: tr('No other planet’s field is larger: ten Suns would fit in it side by side. In usual solar wind, its edge lies at 65 to 71 radii, depending on how it is calculated. The smaller value is drawn. The outline fades out 90 radii behind Jupiter, where too few spacecraft have crossed the edge. The real tail goes on far beyond.'),
  },
  saturn: {
    nose: SATURN, shape: saturn, ends: [20, 38], view: 170, range: [tr('Its two usual sizes'), tr('21 and 27 radii')], by: tr('Cassini, 2004 to 2013'), source: ['saturnField', 'saturnDawn'],
    text: tr('At Saturn, hot gas inside the field can decide its size almost alone, whatever the solar wind does. The outline shows the more common of two usual sizes. It is 14% flatter from pole to pole than a round one, and reaches a little farther on the morning side. It fades out behind Saturn, where Cassini’s crossings end.'),
  },
  uranus: {
    nose: 18, shape: parabola(18), ends: [-6, 0], view: 75, by: tr('Voyager 2, January 1986'), source: ['uranusField', 'uranusVisit'],
    text: tr('Only one spacecraft ever crossed it, so this is its size on that day, with a simple curve as its shape. Only the side toward the Sun is drawn.'),
  },
  neptune: {
    nose: 26.5, shape: parabola(26.5), ends: [-9, 0], view: 110, by: tr('Voyager 2, August 1989'), source: ['neptuneField', 'uranusField'],
    text: tr('Only one spacecraft ever crossed it, and even that place is uncertain. So this is its size on that day, with the shape used for Uranus. Only the side toward the Sun is drawn.'),
  },
}
export const fieldOf = (id: BodyId) => FIELDS[id]

const clamp = (x: number) => Math.max(0, Math.min(1, x))

const magnetosphere = (planet: BodyId, name: string): Entry => {
  const { nose, shape, ends: [from, to], view } = FIELDS[planet]!
  return {
    name: `${name} magnetosphere`, called: `${name} magnetosphere`, kind: 'Magnetic field', where: 'Its shield against the solar wind',
    rank: 1.7, planet, article: MAGNETIC[planet] ?? 'Magnetosphere', unit: radiusOf(planet), view, least: nose,
    walls: [{ reach: shape, sure: (u) => clamp((u[0] * shape(u) + to) / (to - from)), strength: 1 }],
  }
}
const MAGNETIC: Partial<Record<BodyId, string>> = {
  mercury: 'Mercury%27s_magnetic_field', jupiter: 'Magnetosphere_of_Jupiter', saturn: 'Magnetosphere_of_Saturn',
}

/** Published guesses for the Oort cloud, au. Between the middle two, all of them agree. */
export const OORT = [2000, 5000, 10000, 100000] as const

const { points, shock, edge, sure } = data.heliosphere
const places = points.map(([lon, lat]) => toward(lon, lat))
const [shockAt, edgeAt, sureAt] = [shock, edge, sure].map((weights) => surface(places, weights))
/** Within this are nine in ten of the stars shown here, light-years, in every direction. */
const starsEnd = surface(edgeOfStars.points.map(([lon, lat]) => toward(lon, lat)), edgeOfStars.weights)
/** How far that is within the disk of the Milky Way and straight out of it. */
export function starsWithin() {
  const around = Array.from({ length: 72 }, (_, i) => starsEnd(add(scale(GALACTIC[0], Math.cos((i * Math.PI) / 36)), scale(GALACTIC[1], Math.sin((i * Math.PI) / 36)))))
  const out = [1, -1].map((side) => starsEnd(scale(GALACTIC[2], side)))
  return { disk: [Math.min(...around), Math.max(...around)], out: [Math.min(...out), Math.max(...out)] }
}

/** Distances of both borders in the 56 measured directions, au, and how good they are. */
export const SOUNDED = points.map(([lon, lat, shock, edge, category]) => ({ lon, lat, shock, edge, category }))

const TABLE = {
  heliosphere: {
    name: 'Heliosphere', called: 'the heliosphere', kind: 'Solar wind', where: 'The bubble that the solar wind blows', rank: 3.4, article: 'Heliosphere',
    unit: AU_KM, view: 640, least: Math.min(...points.map((p) => p[3])),
    walls: [
      { reach: edgeAt, sure: (u) => clamp(sureAt(u)), strength: 1 },
      { reach: shockAt, sure: () => 1, strength: 0.6 },
    ],
  } as Entry,
  mercuryfield: magnetosphere('mercury', 'Mercury’s'),
  earthfield: magnetosphere('earth', 'Earth’s'),
  jupiterfield: magnetosphere('jupiter', 'Jupiter’s'),
  saturnfield: magnetosphere('saturn', 'Saturn’s'),
  uranusfield: magnetosphere('uranus', 'Uranus’'),
  neptunefield: magnetosphere('neptune', 'Neptune’s'),
  oort: {
    name: 'Oort cloud', called: 'the Oort cloud', kind: 'Theory', where: 'A theory: nobody has ever seen an object there', rank: 3.4, article: 'Oort_cloud',
    unit: AU_KM, view: 230000, least: OORT[0], most: OORT[3], walls: [],
  } as Entry,
  dragons: {
    name: 'Here be dragons', shown: 'Edge of this map', called: 'the edge of the stars shown here', kind: 'Edge of the map', where: 'At least nine in ten of the stars shown here are inside', rank: 3.2, article: 'Here_be_dragons',
    unit: LY_KM, view: 12000, least: Math.min(...edgeOfStars.points.map((p) => p[2])), walls: [{ reach: starsEnd, sure: () => 1, strength: 1 }],
  } as Entry,
}
export type BorderId = keyof typeof TABLE

export interface Border extends Omit<Entry, 'article'> {
  id: BorderId
  /** The name in English. */
  key: string
  /** Another word for this kind, for the search. */
  also: string
  wikipedia: string
}

export const BORDERS: Border[] = Object.entries(TABLE).map(([id, { article, ...more }]) =>
  ({ ...more, key: more.name, name: tr(more.shown ?? more.name), called: tr(more.called), where: tr(more.where), id: id as BorderId, also: 'Border', wikipedia: `https://en.wikipedia.org/wiki/${article}` }))
const BY_ID = new Map(BORDERS.map((b) => [b.id as string, b]))
export const borderOf = (id: string) => BY_ID.get(id)

const SPACE: Axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]

/** Where a border has its center, km from the Sun, and its axes. */
export function placeOf({ planet }: Border, t: number, system: SolarSystem): { center: Vec3; axes: Axes } {
  if (!planet) return { center: [0, 0, 0], axes: SPACE }
  const p = system.position(planet, t)
  const north = axesOf(planet, t, system)[2]
  // Straight from the curve: the system remembers places of one moment only.
  const [a, b] = [Math.max(RANGE.start, t - 0.001), Math.min(RANGE.end, t + 0.001)]
  const curve = system.curve(planet)
  const moves = scale(sub(curve.position(b), curve.position(a)), 1 / ((b - a) * 86400))
  const x = unit(sub(moves, scale(unit(p), WIND)))
  const y = unit(cross(north, x))
  return { center: add(p, scale(north, FIELDS[planet]!.north ?? 0)), axes: [x, y, cross(x, y)] }
}
