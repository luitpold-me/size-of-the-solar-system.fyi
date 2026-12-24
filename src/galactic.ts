/** Directions in the Milky Way. */
import { OBLIQUITY, type Axes } from './rotation.ts'

/**
 * Directions that galactic longitude and latitude are counted from, on ecliptic J2000 axes: to the center, to where the
 * Sun is heading, and north. From section 1.5.3 of the Hipparcos catalog, which gives them for Earth's equator.
 */
export const GALACTIC = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]]
  .map(([x, y, z]) => [x, y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY), z * Math.cos(OBLIQUITY) - y * Math.sin(OBLIQUITY)]) as unknown as Axes
