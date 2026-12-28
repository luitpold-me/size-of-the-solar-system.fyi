import type { Light } from './system.ts'

/*
 * A bright light scatters inside the eye and lies as a veil over what is around it. A screen is far too dim to do that,
 * so the veil around a star is drawn. By the law of Stiles and Holladay (Vos 2003) it is 10 E / θ², where E is the light
 * that arrives at the eye and θ the angle to it in degrees. Added up over a round disk that is equally bright all over, it is
 * π ln(r² / (r² - 1)) at r times its radius from its middle. So it looks the same from any distance, and without perspective.
 * The law was measured between 1 and 30°, and is used here from the edge of the disk on.
 */
const SCATTERED = 10 * (Math.PI / 180) ** 2 * Math.PI
/** Next to a disk that the screen cannot show as bright as it is, the true veil could hardly be seen. */
export const STRONGER = 6
/** How bright the veil is for each unit of the logarithm, next to a disk as bright as 1. */
export const VEIL = SCATTERED * STRONGER
/** Keeps it finite at the edge. */
export const SOFT = 0.01
/** The logarithm at the edge, and all over the disk. */
export const FULL = Math.log(1 / SOFT)
/** From where on it is weaker than by the law, and where it ends, in radii of the star. In full, the far part would be a fog over the whole picture. */
export const [FADE_RADII, GLARE_RADII] = [2, 9]

const SUN_KELVIN = 5772
/** Light from each piece of the surface next to that of the Sun, by Planck's law at 555 nm, where the eye sees best. */
export const shineOf = (kelvin: number) => Math.expm1(25924 / SUN_KELVIN) / Math.expm1(25924 / kelvin)
/** How far a star is overexposed. The hottest are thousands of times brighter than the coolest, and only a trace of that is left. */
export const exposureOf = ({ kelvin }: Light) => 2.8 * (kelvin.reduce((sum, k) => sum + shineOf(k), 0) / kelvin.length) ** 0.22
/** Color and strength of the veil. They are those of the whole disk, which is darker than its middle, because it fades toward the edge. */
export const veilOf = ({ color, edge, belt = color }: Light) => color.map((c, i) => ((c + belt[i]) / 2) * (2 / (edge[i] + 2)) * VEIL)
