import { BODIES, info, type BodyId } from './bodies.ts'
import { ROW_BASIS } from './camera.ts'
import type { Vec3 } from './ephemeris.ts'
import { FAINT_RINGS } from './faint-rings.ts'
import { axesOf } from './rotation.ts'
import { dot, orbitKm, outlineOf, radiusOf, scale, type SolarSystem } from './system.ts'

/**
 * The Sun and the planets side by side, and Pluto at the end, because people look for it there. Their sizes, tilts and turns
 * are true, and seen from one direction. Their distances are not: at this scale, the real row would be thousands of screens long.
 */
export const ROW = BODIES.filter((b) => b.id === 'sun' || b.kind === 'Planet' || b.id === 'pluto')
/** What is said below a name in the row, so that nobody takes Pluto for the ninth planet. */
export const kindInRow = (id: BodyId) => (id === 'sun' || info(id).kind === 'Planet' ? undefined : info(id).kind)
/** Side by side on a wide screen, below each other on a tall one, all in km. */
const LAYOUT = {
  /** `gap` lies between two of them, and the small ones get at least `least`: beside each other, so that their names fit,
   * and below each other, so that a finger finds them. `peek` is how much of the Sun can be seen: whole, it would be ten
   * times as wide as Jupiter. `beside` is enough between a faint ring and what comes next. */
  across: { gap: 24000, least: 46000, peek: 40000, beside: 18000 },
  down: { gap: 11000, least: 46000, peek: 30000, beside: 12000 },
}
/** Free on both sides, as a share of the whole. */
const MARGIN = 0.03

const { right, up } = ROW_BASIS

export interface Row {
  /** Below each other instead of side by side. */
  down: boolean
  /** Centers, km from the middle of the row. */
  places: Map<BodyId, Vec3>
  /** Size of the row, km. */
  long: number
  wide: number
  /** Direction to the Sun for everything in the row, as right, up and ahead: from its side, but far enough in front to light most of what we see. */
  light: Vec3
}

export function rowOf(down: boolean, system: SolarSystem, t: number): Row {
  const [ahead, aside] = down ? [scale(up, -1), right] : [right, up]
  const { gap, least, peek, beside } = LAYOUT[down ? 'down' : 'across']
  /** How far a ring of this size reaches in a direction, seen at its angle. */
  const across = (id: BodyId, ring: number, way: Vec3) => ring * Math.sqrt(1 - dot(axesOf(id, t, system)[2], way) ** 2)
  const reach = (id: BodyId, way: Vec3) => Math.max(outlineOf(id), across(id, info(id).rings?.outer ?? 0, way))
  /** Of the faint rings, only the brightest have room. The others reach up to three times as far as the planet. */
  const faint = (id: BodyId, way: Vec3) => across(id, FAINT_RINGS[id]?.main ?? 0, way)
  const spots = new Map<BodyId, number>()
  let end = 0
  for (const { id } of ROW) {
    if (id === 'sun') {
      spots.set(id, peek - radiusOf(id))
      end = peek
      continue
    }
    const room = Math.max(least, 2 * reach(id, ahead) + gap, 2 * faint(id, ahead) + beside)
    spots.set(id, end + room / 2)
    end += room
  }
  const long = end
  return {
    down,
    places: new Map([...spots].map(([id, at]) => [id, scale(ahead, at - long / 2)])),
    long,
    wide: 2 * Math.max(...ROW.filter((b) => b.id !== 'sun').map((b) => Math.max(reach(b.id, aside), faint(b.id, aside)))) * (1 + 2 * MARGIN),
    light: down ? [0, 0.6, -0.8] : [-0.6, 0, -0.8],
  }
}

/** The view that shows a planet with its big moons, km: those at least half as large as the largest. Null without moons. */
export function systemKm(id: BodyId) {
  const moons = BODIES.filter((b) => b.parent === id && radiusOf(b.id))
  const most = Math.max(...moons.map((b) => radiusOf(b.id)))
  const big = moons.filter((b) => radiusOf(b.id) >= most / 2).map((b) => orbitKm(b.id))
  return big.length ? 2.5 * Math.max(...big) : null
}

/** Room for each name in a column, px: at most, and at least, so that a finger still finds each. */
const [MOST, LEAST] = [46, 28]
/** A planet smaller than this has no height of its own that a name could stand at, px. */
const SMALL = 12
/**
 * Where the names of planets below each other stand in a column beside them: next to their planet if there is room, else as
 * close as the others allow. They move closer together so that none of a large planet ends up beside the next one.
 */
export function nameHeights(planets: { y: number; radius: number }[], top: number, bottom: number) {
  const last = planets.length - 1
  // Pushed from above, a name stands behind as many others as there are before it, and pushed from below the same.
  const pitch = Math.max(LEAST, Math.min(MOST, (bottom - top) / planets.length,
    ...planets.flatMap(({ y, radius }, i) => (radius > SMALL ? [(y + radius - top) / (i + 0.5), (bottom - y + radius) / (last - i + 0.5)] : []))))
  const ys: number[] = []
  planets.forEach(({ y }, i) => ys.push(Math.max(y, i ? ys[i - 1] + pitch : top + pitch / 2)))
  for (let i = last; i >= 0; i--) ys[i] = Math.min(ys[i], i < last ? ys[i + 1] - pitch : bottom - pitch / 2)
  return ys
}
