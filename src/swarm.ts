/**
 * The motion of thousands of small bodies, calculated instead of stored. Each follows an exact ellipse around the Sun,
 * and in the middle of every step all planets pull once (Wisdom and Holman 1991, https://doi.org/10.1086/115978).
 * Lengths are in au and times in days.
 */

/** The moment for which JPL gives the orbits: June 9, 2026, in TDB days since J2000. Steps are counted from here. */
export const EPOCH = 9655.5

/** What the planets do in every step. */
export interface Tugs {
  /** Length of a step in days. */
  step: number
  /** Number of the first step in `pulls`. Step 0 begins at the epoch. */
  first: number
  /** Mass of the Sun times the gravitational constant, au^3/day^2, and that of each planet. */
  sun: number
  gm: ArrayLike<number>
  /** For the middle of every step: how the planets together pull the Sun away, then the place of each. */
  pulls: ArrayLike<number>
}

/** Moves a body along its ellipse. `s` holds x, y, z and the speed along them, from index `o` on. */
export function drift(s: Float64Array, o: number, days: number, gm: number) {
  const [x, y, z, u, v, w] = [s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5]]
  const r = Math.sqrt(x * x + y * y + z * z)
  const a = 1 / (2 / r - (u * u + v * v + w * w) / gm)
  const n = Math.sqrt(gm / a) / a
  // Eccentricity times cosine and sine of the eccentric anomaly at the start.
  const ec = 1 - r / a
  const es = (x * u + y * v + z * w) / (n * a * a)
  let d = n * days
  for (let i = 0; i < 12; i++) {
    const [c, q] = [Math.cos(d), Math.sin(d)]
    const slope = 1 - ec * c + es * q
    const rough = (d - ec * q + es * (1 - c) - n * days) / slope
    const miss = rough / (1 - (rough * (ec * q + es * c)) / (2 * slope))
    d -= miss
    // Halley's method: what is still missing is about the third power of the last step.
    if (Math.abs(miss) < 1e-5) break
  }
  const [c, q] = [Math.cos(d), Math.sin(d)]
  const far = 1 - ec * c + es * q
  const f = 1 - (a / r) * (1 - c)
  const g = days - (d - q) / n
  const df = (-a * n * q) / (r * far)
  const dg = 1 - (1 - c) / far
  s[o] = f * x + g * u
  s[o + 1] = f * y + g * v
  s[o + 2] = f * z + g * w
  s[o + 3] = df * x + dg * u
  s[o + 4] = df * y + dg * v
  s[o + 5] = df * z + dg * w
}

/** Takes all bodies in `s` from the beginning of one step to the beginning of another, forward or backward. */
export function advance(s: Float64Array, from: number, to: number, { step, first, sun, gm, pulls }: Tugs) {
  if (from === to) return
  const way = Math.sign(to - from)
  const row = 3 + 3 * gm.length
  for (let o = 0; o < s.length; o += 6) {
    drift(s, o, (way * step) / 2, sun)
    for (let k = from; k !== to; k += way) {
      const i = ((way > 0 ? k : k - 1) - first) * row
      let [x, y, z] = [-pulls[i], -pulls[i + 1], -pulls[i + 2]]
      for (let j = 0; j < gm.length; j++) {
        const p = i + 3 + 3 * j
        const dx = pulls[p] - s[o]
        const dy = pulls[p + 1] - s[o + 1]
        const dz = pulls[p + 2] - s[o + 2]
        const square = dx * dx + dy * dy + dz * dz
        const pull = gm[j] / (square * Math.sqrt(square))
        x += dx * pull
        y += dy * pull
        z += dz * pull
      }
      s[o + 3] += x * step * way
      s[o + 4] += y * step * way
      s[o + 5] += z * step * way
      // Two half ways in a row are one.
      drift(s, o, k + way === to ? (way * step) / 2 : way * step, sun)
    }
  }
}

/** The step that begins closest to a moment. */
export const stepAt = (t: number, step: number) => Math.round((t - EPOCH) / step)
