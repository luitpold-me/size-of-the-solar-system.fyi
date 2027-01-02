import type { Vec3 } from './ephemeris.ts'

/** Obliquity Horizons uses for its ecliptic J2000 axes, in radians: 84381.448 arcseconds. */
export const OBLIQUITY = (84381.448 / 3600) * (Math.PI / 180)

/**
 * Orbital elements without singular cases, measured in a frame whose z axis is the mean
 * normal of the orbit: a (km), mean longitude l, k + ih = e * exp(i * longitude of periapsis),
 * q + ip = tan(i/2) * exp(i * longitude of the node).
 */
export interface Elements {
  a: number
  l: number
  k: number
  h: number
  q: number
  p: number
}

export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a: Vec3): Vec3 => {
  const n = Math.hypot(...a)
  return [a[0] / n, a[1] / n, a[2] / n]
}

/** Axes of the frame around a pole; x points along the node on the ecliptic. */
export function frameOf(pole: Vec3): [Vec3, Vec3, Vec3] {
  const x = unit([-pole[1], pole[0], 0])
  return [x, cross(pole, x), pole]
}

/** The two axes in the orbital plane from which longitudes are counted. */
function plane(q: number, p: number): [Vec3, Vec3] {
  const s = 1 + p * p + q * q
  return [
    [(1 - p * p + q * q) / s, (2 * p * q) / s, (-2 * p) / s],
    [(2 * p * q) / s, (1 + p * p - q * q) / s, (2 * q) / s],
  ]
}

export function toElements(r: Vec3, v: Vec3, gm: number, frame: [Vec3, Vec3, Vec3]): Elements {
  const x: Vec3 = [dot(r, frame[0]), dot(r, frame[1]), dot(r, frame[2])]
  const u: Vec3 = [dot(v, frame[0]), dot(v, frame[1]), dot(v, frame[2])]
  const d = Math.hypot(...x)
  const a = 1 / (2 / d - dot(u, u) / gm)
  const c = cross(x, u)
  const w = unit(c)
  const p = w[0] / (1 + w[2])
  const q = -w[1] / (1 + w[2])
  const [f, g] = plane(q, p)
  const e0 = cross(u, c)
  const e: Vec3 = [e0[0] / gm - x[0] / d, e0[1] / gm - x[1] / d, e0[2] / gm - x[2] / d]
  const k = dot(e, f)
  const h = dot(e, g)
  const root = Math.sqrt(1 - h * h - k * k)
  const b = 1 / (1 + root)
  const [X, Y] = [dot(x, f), dot(x, g)]
  const cos = k + ((1 - k * k * b) * X - h * k * b * Y) / (a * root)
  const sin = h + ((1 - h * h * b) * Y - h * k * b * X) / (a * root)
  return { a, l: Math.atan2(sin, cos) + h * cos - k * sin, k, h, q, p }
}

export function fromElements({ a, l, k, h, q, p }: Elements, frame: [Vec3, Vec3, Vec3]): Vec3 {
  let F = l
  for (let i = 0; i < 12; i++) {
    const step = (F + h * Math.cos(F) - k * Math.sin(F) - l) / (1 - h * Math.sin(F) - k * Math.cos(F))
    F -= step
    if (Math.abs(step) < 1e-13) break
  }
  const [c, s] = [Math.cos(F), Math.sin(F)]
  const b = 1 / (1 + Math.sqrt(1 - h * h - k * k))
  const X = a * ((1 - h * h * b) * c + h * k * b * s - k)
  const Y = a * ((1 - k * k * b) * s + h * k * b * c - h)
  const [f, g] = plane(q, p)
  const x = [X * f[0] + Y * g[0], X * f[1] + Y * g[1], X * f[2] + Y * g[2]]
  return [0, 1, 2].map((i) => x[0] * frame[0][i] + x[1] * frame[1][i] + x[2] * frame[2][i]) as Vec3
}
