/** Directions in the Milky Way, and where its center is. */
import { OBLIQUITY } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import { type Axes } from './rotation.ts'
import { PARSEC_LY } from './star-files.ts'

/**
 * Directions that galactic longitude and latitude are counted from, on ecliptic J2000 axes: to the center, to where the
 * Sun is heading, and north. From section 1.5.3 of the Hipparcos catalog, which gives them for Earth's equator.
 */
export const GALACTIC = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]]
  .map(([x, y, z]) => [x, y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), z * Math.cos(OBLIQUITY) - y * Math.sin(OBLIQUITY)]) as unknown as Axes

const DEG = Math.PI / 180
/** The point in a direction, given by galactic longitude and latitude in degrees, and so far from the Sun, on ecliptic axes. */
export function outward(longitude: number, latitude: number, distance: number): Vec3 {
  const [l, b] = [longitude * DEG, latitude * DEG]
  const [x, y, z] = [Math.cos(b) * Math.cos(l) * distance, Math.cos(b) * Math.sin(l) * distance, Math.sin(b) * distance]
  return [0, 1, 2].map((i) => GALACTIC[0][i] * x + GALACTIC[1][i] * y + GALACTIC[2][i] * z) as Vec3
}

/** From the Sun to Sagittarius A*, parsecs. Measured with the stars that circle it, see https://arxiv.org/abs/2409.12261, table B.1. */
export const CENTER_PARSECS = 8275.9
export const CENTER_LY = CENTER_PARSECS * PARSEC_LY
/** How long the Sun takes for one round at its speed today, years. Reid & Brunthaler 2020 saw Sagittarius A* move backward by 6.411 thousandths of an arcsecond each year. */
export const ROUND_YEARS = (360 * 3600 * 1000) / 6.411
/** Where it is, light-years from the Sun. */
export const CENTER = outward(359.9442, -0.0462, CENTER_LY)
