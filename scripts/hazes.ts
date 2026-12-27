/** What is known of haze, clouds and dust around other worlds, for build-haze.ts and the tests. */
import type { BodyId } from '../src/bodies.ts'
import { physical } from '../src/system.ts'
import { clumps, drops, normal, type Haze } from './scatter.ts'

/** The wavelengths that stand for the red, green and blue of a screen, in micrometers, as for the Sun in build-constants.ts. */
export const COLORS = [0.6114, 0.5491, 0.4642]

/** A line through measured points. */
const between = (points: [number, number][]) => (x: number) => {
  if (x < points[0][0] || x > points.at(-1)![0]) throw new Error(`Nothing is known at ${x}`)
  const i = Math.max(1, points.findIndex(([at]) => at >= x))
  const [[a, from], [b, to]] = [points[i - 1], points[i]]
  return from + ((to - from) * (x - a)) / (b - a)
}

/**
 * Optical depth of the dust of Mars from the ground up, in visible light, in the calm half of its year: 0.15 in infrared
 * light (Määttänen 2024), times 2.6 (Montabone 2015).
 */
const DUST = 0.4

/**
 * The haze of Pluto at the ground, in blue (0.475 micrometers) and red (0.62): how much light large grains take per km, the
 * mean cosine of the angle by which they turn it, and how much light is taken per km by grains so small that they scatter
 * like air. No other values come closer to what New Horizons saw, by `misfit` in pluto-seen.ts. A test checks that.
 */
export const HAZE_OF_PLUTO = [[1.277e-4, 4.27e-5], [0.82, 0.814], [1.246e-4, 7.9e-5]]
/** How that haze thins out, in km: by a factor of e over the first, and faster higher up. */
export const THINS_OF_PLUTO = [112, 135]
/** It is taken to absorb nothing. That would hardly show in so thin a haze. */
export function hazeOfPluto(radius: number, [ahead, turned, air]: number[], [evenly, faster]: number[], ground: number): Haze {
  return {
    floor: radius, top: radius + 350, ground, albedo: () => 1,
    loss: (r) => (ahead + air) * Math.exp(-(r - radius) / evenly - ((r - radius) / faster) ** 2),
    ...normal((c) => (ahead * (1 - turned ** 2)) / (1 + turned ** 2 - 2 * turned * c) ** 1.5 + air * 0.75 * (1 + c * c)),
  }
}

interface Air {
  /** The phase angle at which the disk was measured. */
  angle: number
  /** Whether the ground can be seen through it from above. */
  clear?: boolean
  /** Over how many km it thins out by a factor of e, at its edge. */
  thins: number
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
    thins: 45,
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
    thins: 4,
    range: [0.997, 1],
    of: (um, radius, fit) => ({
      floor: radius + 56, top: radius + 130,
      loss: (r) => Math.exp(-(r - radius - 70) / 4) / 4,
      ...dropsOfVenus(um),
      albedo: () => fit,
      ground: 0.9,
    }),
  },
  /**
   * Dust on a calm day. It thins out by a factor of e over 12 km (Thomas 2025). Higher up it does so faster, because the air,
   * which thins out over 11 km, can no longer carry it (Conrath 1975, with the number of Forget 1999). What is fitted is how
   * light the ground below is.
   */
  mars: {
    angle: 0,
    clear: true,
    thins: 12,
    range: [0.02, 0.8],
    of(um, radius, fit) {
      const { albedo, ...dust } = dustOf(um)
      const thinner = (h: number) => Math.exp(-h / 12 + 0.007 * (1 - Math.exp(h / 11)))
      let column = 0
      for (let h = 0.05; h < 80; h += 0.1) column += thinner(h) * 0.1
      return { floor: radius, top: radius + 80, loss: (r) => (DUST / column) * thinner(r - radius), albedo: () => albedo, ...dust, ground: fit }
    },
  },
  /** Haze that hides nothing, as New Horizons saw it beside the globe in July 2015. What is fitted is how light the ground is. */
  pluto: {
    angle: 0,
    clear: true,
    thins: 50,
    range: [0.3, 1.2],
    of(um, radius, fit) {
      // The colors of a screen lie between the two, or almost.
      const share = Math.log(um / 0.475) / Math.log(0.62 / 0.475)
      return hazeOfPluto(radius, HAZE_OF_PLUTO.map(([blue, red]) => blue * (red / blue) ** share), THINS_OF_PLUTO, fit)
    },
  },
}

/** Working out grains takes a while, so those of each color are kept. */
function kept<T>(make: (um: number) => T) {
  const known = new Map<number, T>()
  return (um: number) => {
    if (!known.has(um)) known.set(um, make(um))
    return known.get(um)!
  }
}

// A screen's color stands for a band of waves. A single one would show stripes in rainbow colors that nobody sees.
const dropsOfVenus = kept((um) => drops([-0.04, -0.02, 0, 0.02, 0.04].map((off) => um + off), 1.44, 1.05, 0.07))

/**
 * Round grains with a radius of 1.5 micrometers (Määttänen 2024), spread as in Chen-Chen 2019 and as dark as the dust of Mars.
 * How strongly that absorbs, by wavelength, was measured from orbit (Wolff 2009). Here it is what gives the albedo that
 * Khuller and others published in 2021 for a thick layer of such dust, with their equations A18 to A28. How strongly the
 * grains bend light is 1.5 (Martikainen 2023).
 */
const grains = kept((um) => drops([um - 0.03, um, um + 0.03], 1.5, 1.5, 0.3, between([
  [0.43, 0.00804], [0.46, 0.00708], [0.49, 0.00582], [0.52, 0.00464], [0.55, 0.00354], [0.57, 0.00279], [0.59, 0.00203],
  [0.6, 0.00166], [0.61, 0.00152], [0.63, 0.00124], [0.65, 0.00117], [0.68, 0.00102], [0.7, 0.00089], [0.73, 0.00096],
])(um)))

/**
 * The dust in the air of Mars. Its grains are not round, so how they spread light is taken from the sky that Curiosity saw in
 * red (Chen-Chen 2019), and only how that differs in other colors from round ones.
 */
const dustOf = kept((um) => {
  const [here, red] = [grains(um), grains(0.65)]
  const lobe = (g: number, c: number) => (1 - g * g) / (1 + g * g - 2 * g * c) ** 1.5
  return { ...normal((c) => ((0.743 * lobe(0.889, c) + 0.257 * lobe(0.094, c)) * here.phase(c)) / red.phase(c)), albedo: here.albedo }
})

/** Of a ball with the same volume, km. */
export const sizeOf = (id: BodyId) => Math.cbrt(physical(id)!.radii!.reduce((x, r) => x * r))
