/**
 * The axes that orbits of satellites are published in: the equator of the day, and the spring point as it would be if the
 * axis of Earth did not nod. Vallado and others 2006, https://doi.org/10.2514/6.2006-6753, call them TEME.
 */
import { OBLIQUITY } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'

const SEC = Math.PI / 180 / 3600
const DEG = Math.PI / 180
/**
 * How the axis of Earth nods, from the theory that belongs to these axes (IAU 1980): multiples of the five angles below, and
 * how far it moves along and across the ecliptic, in 0.0001 arcseconds. What is left out adds up to less than 0.05 arcseconds,
 * 2 m in a low orbit.
 */
const NODS: [number, number, number, number, number, along: number, across: number][] = [
  [0, 0, 0, 0, 1, -171996, 92025], [0, 0, 2, -2, 2, -13187, 5736], [0, 0, 2, 0, 2, -2274, 977], [0, 0, 0, 0, 2, 2062, -895],
  [0, 1, 0, 0, 0, 1426, 54], [1, 0, 0, 0, 0, 712, -7], [0, 1, 2, -2, 2, -517, 224], [0, 0, 2, 0, 1, -386, 200],
  [1, 0, 2, 0, 2, -301, 129], [0, -1, 2, -2, 2, 217, -95], [1, 0, 0, -2, 0, -158, -1], [0, 0, 2, -2, 1, 129, -70],
  [-1, 0, 2, 0, 2, 123, -53],
]
type Rows = [Vec3, Vec3, Vec3]
const about = (axis: 0 | 1 | 2, angle: number, [...m]: Rows): Rows => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const [a, b] = [(axis + 1) % 3, (axis + 2) % 3]
  const [x, y] = [m[a], m[b]]
  m[a] = [0, 1, 2].map((k) => c * x[k] + s * y[k]) as Vec3
  m[b] = [0, 1, 2].map((k) => c * y[k] - s * x[k]) as Vec3
  return m
}

/** These three axes at a moment, in TDB days since J2000, along the ecliptic axes of the year 2000 that everything here has. */
export function temeOf(t: number): Rows {
  const T = t / 36525
  const [l, m, f, d, node] = [
    134.96298139 + (477198.8673981 + 0.0086972 * T) * T, 357.52772333 + (35999.05034 - 0.0001603 * T) * T,
    93.27191028 + (483202.0175381 - 0.0036825 * T) * T, 297.85036306 + (445267.11148 - 0.0019142 * T) * T,
    125.04452222 + (-1934.1362608 + 0.0020708 * T) * T,
  ].map((x) => x * DEG)
  let [along, across] = [0, 0]
  for (const [a, b, c, e, g, x, y] of NODS) {
    const angle = a * l + b * m + c * f + e * d + g * node
    along += x * Math.sin(angle) * 1e-4 * SEC
    across += y * Math.cos(angle) * 1e-4 * SEC
  }
  const tilt = (84381.448 + (-46.815 + (-0.00059 + 0.001813 * T) * T) * T) * SEC
  // The slow way of the axis over the centuries (IAU 1976), then its nodding, and then back to the even spring point.
  let r = about(0, -OBLIQUITY, [[1, 0, 0], [0, 1, 0], [0, 0, 1]])
  r = about(2, -(2306.2181 + (0.30188 + 0.017998 * T) * T) * T * SEC, r)
  r = about(1, (2004.3109 + (-0.42665 - 0.041833 * T) * T) * T * SEC, r)
  r = about(2, -(2306.2181 + (1.09468 + 0.018203 * T) * T) * T * SEC, r)
  r = about(0, tilt, r)
  r = about(2, -along, r)
  r = about(0, -(tilt + across), r)
  return about(2, along * Math.cos(tilt), r)
}
