/** The 88 constellations as star charts draw them: lines between stars of stars.bin. Made by scripts/build-stars.ts. */

import data from './data/figures.json' with { type: 'json' }
import { TAN, basisOf, toView, type Basis } from './camera.ts'
import type { BodyId } from './bodies.ts'
import type { Vec3 } from './ephemeris.ts'
import { NOWHERE, type StarTable } from './stars.ts'
import { LY_KM, add, dot, length, scale, sub, unit, type SolarSystem } from './system.ts'
import { language, tr } from './words.ts'

export type FigureId = `figure-${string}`

export interface Figure {
  id: FigureId
  name: string
  /** The name on star charts in English, which is the Latin one. */
  key: string
  /** What it is supposed to show. */
  english: string
  kind: string
  /** The English meaning and what people call a part of it, for the search. */
  also: string
  /** That part. */
  part?: string
  rank: number
  /** Numbers of stars along each line. */
  lines: number[][]
  stars: number[]
  /** Only the zodiac: longitudes on the ecliptic, in degrees, where the Sun comes in front of it and where it leaves. */
  sun?: number[]
  wikipedia: string
}

/** Some share their name with a planet, a moon, or a word. */
const plain = new Set(['Boötes', 'Canis Major', 'Canis Minor', 'Canes Venatici', 'Coma Berenices', 'Corona Australis', 'Corona Borealis', 'Leo Minor', 'Piscis Austrinus', 'Triangulum Australe', 'Ursa Major', 'Ursa Minor'])
export const FIGURES: Figure[] = data.map(({ id, name, english, also, lines, sun }) => ({
  id: `figure-${id}` as FigureId, name: tr(name), key: name, english, kind: 'Constellation', also: [`The ${english}`, also].join(' '), part: also, rank: 0.8, lines, sun, stars: [...new Set(lines.flat())],
  wikipedia: `https://en.wikipedia.org/wiki/${name.replace(/ /g, '_')}${plain.has(name) ? '' : '_(constellation)'}`,
}))
/** The seven stars of the Big Dipper, the only part of a constellation that has lines of its own here. */
export const DIPPER: BodyId[] = ['star-dubhe', 'star-merak', 'star-phecda', 'star-megrez', 'star-alioth', 'star-mizar', 'star-alkaid']
/** Each line between two stars once. Where a chart draws one back over itself, it would be twice as bright. */
export function linksOf({ lines }: Figure): [from: number, to: number][] {
  const links = lines.flatMap((line) => line.slice(1).map((to, i): [number, number] => [line[i], to]))
  return [...new Map(links.map(([a, b]) => [`${Math.min(a, b)},${Math.max(a, b)}`, [a, b] as [number, number]])).values()]
}
const BY_ID = new Map(FIGURES.map((f) => [f.id as string, f]))
export const figureOf = (id: string) => BY_ID.get(id)

export interface Shape {
  /** The middle of it in the sky: a direction from the Sun. */
  toward: Vec3
  /** The largest angle between that direction and one of its stars. */
  reach: number
  /** Its stars and their distances from the Sun in light-years, nearest first. Those nobody knows well are left out. */
  order: number[]
  away: number[]
}

/** "The Lion", or nothing where the English name is the same, like Andromeda. Other languages use names that already say it. */
export const meaning = ({ key, english, part }: Figure) => (language !== 'en' || english === key ? '' : `The ${english}${part ? ` with the ${part}` : ''}`)

const YEAR = 365.256
/** When the Sun is in front of it, seen from Earth: the pass that is closest to a moment. Null if never, or not within our dates. */
export function sunIn({ sun }: Figure, t: number, system: SolarSystem): [from: number, to: number] | null {
  if (!sun) return null
  /** Days until the Sun stands at a longitude, less than half a year away. */
  const until = (longitude: number, at: number) => {
    const [x, y] = sub(system.position('sun', at), system.position('earth', at))
    const left = longitude - Math.atan2(y, x) * (180 / Math.PI)
    return ((left - 360 * Math.round(left / 360)) / 360) * YEAR
  }
  const find = (longitude: number, near: number) => {
    let at = near
    for (let i = 0; i < 5; i++) {
      if (!system.exists('earth', at)) return NaN
      at += until(longitude, at)
    }
    return at
  }
  const width = (((sun[1] - sun[0] + 360) % 360) / 360) * YEAR
  const middle = find((sun[0] + ((sun[1] - sun[0] + 360) % 360) / 2) % 360, t)
  const [from, to] = [find(sun[0], middle - width / 2), find(sun[1], middle + width / 2)]
  return from < to ? [from, to] : null
}

const shapes = new Map<FigureId, Shape>()
export function shapeOf(figure: Figure, { place }: StarTable): Shape {
  let shape = shapes.get(figure.id)
  if (!shape) shapes.set(figure.id, shape = shapeAt(figure, (i) => [place[i * 3], place[i * 3 + 1], place[i * 3 + 2]]))
  return shape
}
/** With its stars at other places, light-years. */
export function shapeAt({ stars }: Figure, placeOf: (star: number) => Vec3): Shape {
  const places = stars.map(placeOf)
  const ways = places.map(unit)
  let toward = ways[0]
  // Every step goes toward the star farthest off, and each is shorter: this ends in the middle (Badoiu and Clarkson).
  for (let i = 1; i < 300; i++) {
    const far = ways.reduce((a, b) => (dot(a, toward) < dot(b, toward) ? a : b))
    toward = unit(add(toward, scale(sub(far, toward), 1 / (i + 1))))
  }
  const known = stars.map((i, k) => ({ i, ly: length(places[k]) })).filter(({ ly }) => ly < NOWHERE / 2).sort((a, b) => a.ly - b.ly)
  return { toward, reach: Math.acos(Math.min(...ways.map((w) => dot(w, toward)))), order: known.map(({ i }) => i), away: known.map(({ ly }) => ly) }
}

/** Where to look and how high the view is, so that all points are in a part of the screen. Its width and height are shares of the height of the screen. */
function fit(points: Vec3[], basis: Basis, width: number, height: number) {
  const seen = points.map((p) => toView(p, [0, 0, 0], basis))
  const middle = [0, 1, 2].map((k) => (Math.min(...seen.map((p) => p[k])) + Math.max(...seen.map((p) => p[k]))) / 2) as Vec3
  let km = 0
  // What is closer than the middle looks larger, by how much depends on the height.
  for (let i = 0; i < 12; i++) {
    const k = km ? (2 * TAN) / km : 0
    const [x, y] = [0, 1].map((side) => Math.max(...seen.map((p) => Math.abs(p[side] - middle[side]) / Math.max(0.2, 1 + (p[2] - middle[2]) * k))))
    km = Math.max((2 * x) / width, (2 * y) / height) * 1.12
  }
  const { right, up, forward } = basis
  return { at: add(add(scale(right, middle[0]), scale(up, middle[1])), scale(forward, middle[2])), height: km }
}

/** The eye stays this close to the Sun, km: 26,000 light-years. From farther out, a constellation is a small thing. */
export const FARTHEST = 2.5e17
/** Steeper, the view would show how the stars stand side by side, and not how far away they are. */
const HIGHEST = 1.35
/** A view from the side with the Sun and all of its stars that have a place: next to each other on a wide screen, above each other on a tall one. */
export function sideOf(figure: Figure, table: StarTable, width: number, height: number) {
  const { toward, order } = shapeOf(figure, table)
  const points: Vec3[] = [[0, 0, 0], ...order.map((i): Vec3 => scale([table.place[i * 3], table.place[i * 3 + 1], table.place[i * 3 + 2]], LY_KM))]
  const [across, above] = [Math.atan2(toward[1], toward[0]), Math.asin(toward[2])]
  let best = null
  // Not quite from the side shows more of the depth. Best with the stars behind the Sun, and more so where the eye would have to go too far.
  for (const lean of [0.15, -0.15, 0.25, 0.35, 0.45, 0.55]) {
    const poses = width > height ? [{ yaw: across - Math.PI / 2 - lean, pitch: 0.2 }]
      : [{ yaw: across + Math.PI, pitch: Math.PI / 2 - lean - above }, { yaw: across, pitch: Math.PI / 2 + lean + above }]
    for (const pose of poses) {
      if (Math.abs(pose.pitch) > HIGHEST) continue
      const basis = basisOf(pose)
      const goal = fit(points, basis, width, height)
      best = { ...pose, ...goal }
      if (length(sub(goal.at, scale(basis.forward, goal.height / (2 * TAN)))) < FARTHEST) return best
    }
  }
  return best!
}
