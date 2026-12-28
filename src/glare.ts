import type { Light } from './system.ts'

/*
 * A bright light scatters inside the eye and lies as a veil over what is around it. A screen is far too dim to do that,
 * so the veil around a star is drawn. By the law of Stiles and Holladay (Vos 2003) it is 10 E / θ², where E is the light
 * that arrives and θ the angle to it in degrees. Added up over a round disk, that is π ln(r² / (r² - 1)) at r times its
 * radius from its middle. So it looks the same from any distance, and without perspective.
 */
const SCATTERED = 10 * (Math.PI / 180) ** 2 * Math.PI
/** Next to a disk that the screen cannot show as bright as it is, the true veil could hardly be seen. */
const STRONGER = 5
/** How bright the veil is for each unit of the logarithm, next to the disk. */
export const VEIL = SCATTERED * STRONGER
/** Keeps it finite at the edge. The law is not made for angles so small. */
export const SOFT = 0.01
/** Where it ends, in radii of the star. Only its last traces are missing. */
export const GLARE_RADII = 9
/** At the edge and all over the disk. */
export const FULL = Math.log(1 / SOFT)
/** The logarithm at `r` radii from the middle. */
export const veilAt = (r: number) => Math.log(r ** 2 / (r ** 2 - 1 + SOFT))

const SUN_KELVIN = 5772
/** Light from each piece of the surface next to that of the Sun, by Planck's law at 555 nm, where the eye sees best. */
export const shineOf = (kelvin: number) => Math.expm1(25924 / SUN_KELVIN) / Math.expm1(25924 / kelvin)
/** How far a star is overexposed. The hottest are thousands of times brighter than the coolest, and only a trace of that is left. */
export const exposureOf = ({ kelvin }: Light) => 2.8 * (kelvin.reduce((sum, k) => sum + shineOf(k), 0) / kelvin.length) ** 0.22
/** Color of the veil, which is that of the whole disk. */
export const veilOf = ({ color, belt = color }: Light) => color.map((c, i) => ((c + belt[i]) / 2) * VEIL)
