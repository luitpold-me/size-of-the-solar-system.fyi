/** From spectrum to screen: reflectance x sunlight x CIE 1931 observer, with sunlight itself as white. */
import { download } from './download.ts'

const cie = (await download('https://files.cie.co.at/Publications-datasets/CIE_xyz_1931_2deg.csv')).toString()
/** Wavelength in nm, then how much it adds to X, Y, and Z. */
export const observer = cie.trim().split('\n').map((l) => l.split(',').map(Number)).filter((r) => r.length >= 4 && !Number.isNaN(r[0]))
export const T_SUN = 5772 // IAU 2015 nominal solar effective temperature
const planck = (nm: number) => 1 / (nm ** 5 * (Math.exp(1.438777e7 / (nm * T_SUN)) - 1))
export const toLinearSrgb = ([x, y, z]: number[]) => [
  3.2406 * x - 1.5372 * y - 0.4986 * z,
  -0.9689 * x + 1.8758 * y + 0.0415 * z,
  0.0557 * x - 0.204 * y + 1.057 * z,
]

export interface Point {
  nm: number
  /** Reflectance, on any scale. */
  a: number
}

/** Linear sRGB of a surface whose reflectance is known at some wavelengths, in ascending order. Beyond them it stays flat. */
export function colorOf(points: Point[]) {
  const sun = [0, 0, 0]
  const body = [0, 0, 0]
  let i = 0
  for (const [nm, ...xyz] of observer) {
    while (i < points.length && points[i].nm < nm) i++
    const [p, q] = [points[Math.max(0, i - 1)], points[Math.min(i, points.length - 1)]]
    const a = p === q ? p.a : p.a + ((q.a - p.a) * (nm - p.nm)) / (q.nm - p.nm)
    xyz.slice(0, 3).forEach((c, k) => {
      sun[k] += c * planck(nm)
      body[k] += c * planck(nm) * a
    })
  }
  const white = toLinearSrgb(sun)
  return toLinearSrgb(body).map((c, k) => c / white[k])
}
