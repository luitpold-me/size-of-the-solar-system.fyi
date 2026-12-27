/** What is known of haze and clouds that hide the ground, for build-haze.ts and the tests. */
import type { BodyId } from '../src/bodies.ts'
import { physical } from '../src/system.ts'
import { clumps, drops, type Haze } from './scatter.ts'

/** The wavelengths that stand for the red, green and blue of a screen, in micrometers, as for the Sun in build-constants.ts. */
export const COLORS = [0.6114, 0.5491, 0.4642]

/** A line through measured points. */
const between = (points: [number, number][]) => (x: number) => {
  const i = Math.max(1, points.findIndex(([at]) => at >= x))
  const [[a, from], [b, to]] = [points[i - 1], points[i]]
  return from + ((to - from) * (x - a)) / (b - a)
}

interface Air {
  /** The phase angle at which the disk was measured. */
  angle: number
  /** All heights are km above the radius of the solid body. `fit` is what is fitted. */
  of: (um: number, radius: number, fit: number) => Haze
  /** Between which values that has to be. */
  range: [number, number]
}

export const AIRS: Partial<Record<BodyId, Air>> = {
  /**
   * What Huygens measured on its way down in 2005 (Tomasko 2008, as given by West and others, "Titan Haze"). From 80 km up,
   * the haze thins out by a factor of e over 65 km, and from 140 km on over 45 km (Doose 2016). `fit` is the share of the
   * light that the particles above 144 km scatter, relative to Huygens, which could only measure it from below. The newer
   * study of 2016 only gives how the haze thins out here, because its tables could not be opened. Below 30 km, where hardly any
   * light gets, the particles are taken to absorb as much as those up to 80 km.
   */
  titan: {
    angle: 5.7,
    range: [0.96, 1.05],
    of(um, radius, fit) {
      const nm = um * 1000
      const [high, middle, low] = [1.012e7 * nm ** -2.339, 2.029e4 * nm ** -1.409, 6.27e2 * nm ** -0.9706]
      const at140 = Math.exp(-(140 - 80) / 65)
      const at80 = high / (65 * (1 - at140) + 45 * at140)
      const above = fit * between([[430, 0.82], [490, 0.87], [531, 0.9], [555, 0.91], [600, 0.919], [631, 0.925], [671, 0.933]])(nm)
      const below = between([[430, 0.925], [490, 0.945], [531, 0.96], [555, 0.968], [600, 0.981], [631, 0.989], [671, 0.99]])(nm)
      return {
        floor: radius, top: radius + 800,
        loss(r) {
          const h = r - radius
          return h > 140 ? at80 * at140 * Math.exp(-(h - 140) / 45) : h > 80 ? at80 * Math.exp(-(h - 80) / 65) : h > 30 ? middle / 50 : low / 30
        },
        albedo: (r) => below + (above - below) * Math.max(0, Math.min(1, (r - radius - 80) / 64)),
        // 4,000 grains with a radius of 0.04 micrometers (Tomasko 2009).
        ...clumps(um, 0.04, 4000),
        // Karkoschka and Schröder 2016, as given by García Muñoz 2017.
        ground: between([[441, 0.067], [455, 0.072], [569, 0.109], [619, 0.123]])(nm),
      }
    },
  },
  /**
   * Clouds that become opaque from above at 70 km and thin out by a factor of e over 4 km (García Muñoz and Mills 2012), of the
   * drops that Hansen and Hovenier found in 1974. What lies below 56 km sends most of the light back. How much exactly
   * makes no difference, because it is fitted.
   */
  venus: {
    angle: 0,
    range: [0.997, 1],
    of: (um, radius, fit) => ({
      floor: radius + 56, top: radius + 130,
      loss: (r) => Math.exp(-(r - radius - 70) / 4) / 4,
      albedo: () => fit,
      // A screen's color stands for a band of waves. A single one would show stripes in rainbow colors that nobody sees.
      ...drops([-0.04, -0.02, 0, 0.02, 0.04].map((off) => um + off), 1.44, 1.05, 0.07),
      ground: 0.9,
    }),
  },
}

/** Of a ball with the same volume, km. */
export const sizeOf = (id: BodyId) => Math.cbrt(physical(id)!.radii!.reduce((x, r) => x * r))
