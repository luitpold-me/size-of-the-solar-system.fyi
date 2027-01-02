/**
 * The Lagrange points: for two bodies that circle each other, the five places where something small goes around in step
 * with both. Nothing marks them in space, so their places are calculated from those of the two bodies and their masses.
 */
import type { SpotId } from './bodies.ts'
import { cross } from './elements.ts'
import { Curve, type Vec3 } from './ephemeris.ts'

/** Which of the five it is, as astronomers count them. */
export type Number5 = 1 | 2 | 3 | 4 | 5
/** The larger body of a pair: of Earth and the Moon, or of the Sun and Earth. */
export type PairId = 'moon' | 'sun'

/** Before and after a moment, to see in which direction a body moves, days. */
const STEP = 0.01

/**
 * Where the three points on the line through both bodies are, as shares of the way from the large to the small one. There,
 * the pull of both is exactly what it takes to go around in the same time. `share` is that of the small one in the mass of both.
 */
function onLine(share: number): [number, number, number] {
  const off = (x: number) => x - share - ((1 - share) * Math.sign(x)) / x ** 2 - (share * Math.sign(x - 1)) / (x - 1) ** 2
  const root = (low: number, high: number) => {
    for (let i = 0; i < 80; i++) {
      const middle = (low + high) / 2
      if (off(middle) > 0) high = middle
      else low = middle
    }
    return low
  }
  return [root(0.5, 1 - 1e-9), root(1 + 1e-9, 2), root(-1.5, -0.5)]
}

/** Places of one of the points, seen from the larger body. */
export class SpotCurve extends Curve {
  private readonly way: Curve
  /** How far along the line to the smaller body, and how far beside it in the direction in which that moves, as shares of its distance. */
  readonly along: number
  readonly beside: number

  /** `way` leads from the large body to the small one, and `share` is that of the small one in the mass of both. */
  constructor(id: SpotId, number: Number5, way: Curve, share: number) {
    super({ id, target: id, center: way.meta.center, start: way.meta.start, end: way.meta.end, kind: 'spot' })
    this.way = way
    this.along = number > 3 ? 0.5 : onLine(share)[number - 1]
    this.beside = number > 3 ? (number === 4 ? 1 : -1) * Math.sqrt(0.75) : 0
  }

  protected read(t: number): Vec3 {
    const p = this.way.position(t)
    const { along, beside } = this
    if (!beside) return [p[0] * along, p[1] * along, p[2] * along]
    const [, y] = this.axes(t)
    const far = Math.hypot(...p) * beside
    return [p[0] * along + y[0] * far, p[1] * along + y[1] * far, p[2] * along + y[2] * far]
  }

  /** Directions that turn with both bodies: to the smaller one, where that moves, and north of its orbit. */
  axes(t: number): [x: Vec3, y: Vec3, z: Vec3] {
    const { start, end } = this.way.meta
    const [a, b] = [this.way.position(Math.max(start, t - STEP)), this.way.position(Math.min(end, t + STEP))]
    const x = unit(this.way.position(t))
    const z = unit(cross(x, [b[0] - a[0], b[1] - a[1], b[2] - a[2]]))
    return [x, cross(z, x), z]
  }
}

const unit = (a: Vec3): Vec3 => {
  const long = Math.hypot(...a)
  return [a[0] / long, a[1] / long, a[2] / long]
}
