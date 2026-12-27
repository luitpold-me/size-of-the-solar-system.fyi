/**
 * Sunlight in a round shell of haze, for one color. Light is counted so that a white, matte surface facing the Sun
 * sends back 1. What is scattered once follows the curve of the particles. What is scattered more often is taken to go on
 * evenly to all sides, in a haze that is thinner by what goes almost straight on (similarity relations, van de Hulst 1980).
 */
import { cosineAt, placeOf } from '../src/haze.ts'

export interface Haze {
  /** Lowest and highest place that counts, km from the center. */
  floor: number
  top: number
  /** What is lost of a ray of light, per km. */
  loss: (r: number) => number
  /** The share of that which is scattered and not absorbed. */
  albedo: (r: number) => number
  /** Light scattered by an angle with this cosine, compared with the average over all directions, and the mean cosine. */
  phase: (cosine: number) => number
  g: number
  /** Of what lies below. */
  ground: number
}

/**
 * The share of scattered light that counts as not scattered for what is scattered once, because it left its direction by
 * little. Without it, a globe with the Sun behind it gets too dark, because light scattered two or three times is still almost
 * in line. This is fitted: it brings Titan closest to what Cassini measured there. Following single rays of light at
 * random, which needs no such number, would ask for 0.5 to 0.6, and gives more light than Cassini saw.
 */
export const AHEAD = 0.35

const ZENITHS = 24
const AZIMUTHS = 8
const ROUNDS = 5000

/**
 * Tables with a row for each height, evenly from the floor to the top, and in it the cosines of the angle between the
 * Sun and straight up. `once` is the sunlight that arrives, and the others are what is scattered evenly from there, for each
 * loss: `first` of light straight from the Sun, `often` of light that was scattered before. Where the body is in the way of
 * the Sun, `once` and `first` go on as at the edge of its shadow, because between two rows that edge would turn into steps.
 * So whoever reads them has to leave out what lies in the shadow.
 */
export function scatter(haze: Haze, rows: number, columns: number) {
  const { floor, top, g } = haze
  const dz = (top - floor) / (rows - 1)
  const heights = Array.from({ length: rows }, (_, i) => Math.min(floor + i * dz, top - 1e-6))
  const cosines = Array.from({ length: columns }, (_, j) => cosineAt(j / (columns - 1)))
  /** The loss without what goes almost straight on, and the share of it that is scattered. */
  const thin = (r: number) => haze.loss(r) * (1 - haze.albedo(r) * g)
  const evenly = (r: number) => (haze.albedo(r) * (1 - g)) / (1 - haze.albedo(r) * g)
  const step = (r: number, cosine: number) => Math.min(dz / Math.max(Math.abs(cosine), 0.1), 0.25 / thin(Math.max(floor, r - dz / 2)), 0.05 * r)

  /** The share of sunlight that arrives at a place, where this much is lost per km. */
  function arrives(r: number, mu: number, loss: (r: number) => number) {
    const aside = r * Math.sqrt(1 - mu * mu)
    if (mu < 0 && aside < floor) return 0
    const way = -r * mu + Math.sqrt(Math.max(0, top * top - aside * aside))
    let taken = 0
    for (let s = 0; s < way - 1e-6 && taken < 30;) {
      const here = Math.hypot(r * mu + s, aside)
      const ds = Math.min(way - s, step(here, (r * mu + s) / here))
      taken += loss(Math.hypot(r * mu + s + ds / 2, aside)) * ds
      s += ds
    }
    return Math.exp(-taken)
  }

  // Each place gets light from the Sun, and from all other places and the ground, by the weights in this matrix.
  const air = rows * columns
  const all = air + columns
  const weights = new Float64Array(all * all)
  function along(row: number, r: number, mu: number, up: number, around: number, share: number) {
    const toSun = up * mu + Math.sqrt(1 - up * up) * Math.cos(around) * Math.sqrt(1 - mu * mu)
    for (let s = 0, left = share; left > 1e-5 * share;) {
      const here = Math.sqrt(r * r + s * s + 2 * r * s * up)
      if (here > top) return
      if (here < floor) {
        const x = Math.min(columns - 1.000001, placeOf((r * mu + s * toSun) / here) * (columns - 1))
        const j = Math.floor(x)
        weights[row + air + j] += left * (1 - x + j)
        weights[row + air + j + 1] += left * (x - j)
        return
      }
      const ds = step(here, (r * up + s) / here)
      const mid = Math.sqrt(r * r + (s + ds / 2) ** 2 + 2 * r * (s + ds / 2) * up)
      if (mid > top) return
      const kept = Math.exp(-thin(mid) * ds)
      const x = Math.min(columns - 1.000001, placeOf(Math.max(-1, Math.min(1, (r * mu + (s + ds / 2) * toSun) / mid))) * (columns - 1))
      const y = Math.min(rows - 1.000001, Math.max(0, (mid - floor) / dz))
      const [i, j] = [Math.floor(y), Math.floor(x)]
      const [fy, fx, at, given] = [y - i, x - j, row + i * columns + j, left * (1 - kept)]
      weights[at] += given * (1 - fy) * (1 - fx)
      weights[at + 1] += given * (1 - fy) * fx
      weights[at + columns] += given * fy * (1 - fx)
      weights[at + columns + 1] += given * fy * fx
      left *= kept
      s += ds
    }
  }
  /** Directions, closer together around the horizon, and the share of the sphere that each stands for. */
  const ways = Array.from({ length: ZENITHS }, (_, a) => {
    const x = (2 * (a + 0.5)) / ZENITHS - 1
    return { up: Math.sign(x) * x * x, share: Math.abs(x) }
  })
  const sphere = ways.reduce((sum, { share }) => sum + share, 0)
  for (let j = 0; j < columns; j++) for (let b = 0; b < AZIMUTHS; b++) {
    const around = ((b + 0.5) / AZIMUTHS) * Math.PI
    for (let i = 0; i < rows; i++) for (const { up, share } of ways) along((i * columns + j) * all, heights[i] + (i ? 0 : 1e-6), cosines[j], up, around, share / sphere / AZIMUTHS)
    // The ground counts light by how steeply it comes in.
    for (let a = 0; a < ZENITHS / 2; a++) along((air + j) * all, floor + 1e-6, cosines[j], Math.sqrt((a + 0.5) / (ZENITHS / 2)), around, 2 / ZENITHS / AZIMUTHS)
  }
  const returned = Float64Array.from({ length: all }, (_, i) => (i < air ? evenly(heights[Math.floor(i / columns)]) : haze.ground))
  const direct = Float64Array.from({ length: all }, (_, i) => (i < air ? arrives(heights[Math.floor(i / columns)], cosines[i % columns], thin) / 4 : arrives(floor, cosines[i - air], thin) * Math.max(0, cosines[i - air])))
  let light = returned.map((x, i) => x * direct[i])
  // Each round changes less than the one before, by an even factor. So what is still to come can be told from it.
  for (let round = 0, before = 1, rest = 1; rest > 2e-4; round++) {
    if (round === ROUNDS) throw new Error('The light in the haze does not settle')
    const last = light
    light = last.map((_, i) => {
      let sum = direct[i]
      for (let j = 0, at = i * all; j < all; j++) sum += weights[at + j] * last[j]
      return returned[i] * sum
    })
    const change = light.reduce((most, x, i) => Math.max(most, Math.abs(x - last[i])), 0) / Math.max(...light)
    rest = change < before ? change / (1 - change / before) : 1
    before = change
  }
  const lit = (i: number, loss: (r: number) => number) => {
    const r = heights[Math.floor(i / columns)]
    return arrives(r, Math.max(cosines[i % columns], 1e-9 - Math.sqrt(1 - (floor / r) ** 2)), loss)
  }
  const table = (value: (i: number) => number) => Float64Array.from({ length: air }, (_, i) => value(i))
  return {
    once: table((i) => lit(i, (r) => haze.loss(r) * (1 - haze.albedo(r) * AHEAD))),
    first: table((i) => (returned[i] * lit(i, thin)) / 4),
    often: table((i) => light[i] - returned[i] * direct[i]),
    ground: light.slice(air),
    thin,
  }
}

/** A curve over the cosine, with its average over the sphere brought to 1, and its mean cosine. */
export function normal(raw: (cosine: number) => number) {
  const steps = 4000
  let [sum, ahead] = [0, 0]
  for (let i = 0; i < steps; i++) {
    const u = (i + 0.5) / steps // close together where light goes almost straight on
    const [cosine, share] = [1 - 2 * u ** 4, (4 * u ** 3) / steps]
    sum += raw(cosine) * share
    ahead += raw(cosine) * share * cosine
  }
  return { phase: (cosine: number) => raw(cosine) / sum, g: ahead / sum }
}

/**
 * Loose clumps of `count` grains far smaller than the wave of light, as in Titan's haze: each grain scatters like air,
 * and the structure of a clump with a fractal dimension of 2 decides how the waves add up (Fisher and Burford 1967).
 */
export function clumps(um: number, grainUm: number, count: number) {
  const wide = grainUm * Math.sqrt(count / 1.3) // Sorensen 2011 for the factor
  const q = ((2 * Math.PI * wide) / um) ** 2
  return normal((c) => (1 + c * c) / (1 + (2 / 3) * q * (1 - c)))
}

/**
 * Round grains or drops, by Mie's theory, with sizes spread as in Hansen and Travis 1974, averaged over some wavelengths.
 * `index` says how strongly they bend light, and `dark` how strongly they absorb it. `albedo` is what share they scatter.
 */
export function drops(waves: number[], index: number, radiusUm: number, spread: number, dark = 0) {
  const sizes = 120
  const angles = 800
  const sum = new Float64Array(angles + 1)
  let [scattered, lost] = [0, 0]
  for (let n = 0; n < sizes; n++) {
    const r = ((n + 0.5) / sizes) * 4 * radiusUm
    const many = r ** ((1 - 3 * spread) / spread) * Math.exp(-r / (radiusUm * spread))
    for (const um of waves) {
      const { a, b } = mie((2 * Math.PI * r) / um, [index, dark])
      a.forEach(([ar, ai], k) => {
        const [br, bi] = b[k]
        scattered += many * um ** 2 * (2 * k + 3) * (ar * ar + ai * ai + br * br + bi * bi)
        lost += many * um ** 2 * (2 * k + 3) * (ar + br)
      })
      for (let i = 0; i <= angles; i++) {
        const cosine = 1 - 2 * (i / angles) ** 4
        let [s1r, s1i, s2r, s2i, before, pi] = [0, 0, 0, 0, 0, 1]
        a.forEach(([ar, ai], k) => {
          const order = k + 1
          const tau = order * cosine * pi - (order + 1) * before
          const f = (2 * order + 1) / (order * (order + 1))
          const [br, bi] = b[k]
          s1r += f * (ar * pi + br * tau); s1i += f * (ai * pi + bi * tau)
          s2r += f * (ar * tau + br * pi); s2i += f * (ai * tau + bi * pi)
          ;[before, pi] = [pi, ((2 * order + 1) * cosine * pi - (order + 1) * before) / order]
        })
        // The light of all angles together goes with the square of the wavelength.
        sum[i] += many * um ** 2 * (s1r ** 2 + s1i ** 2 + s2r ** 2 + s2i ** 2)
      }
    }
  }
  const curve = normal((c) => {
    const x = Math.max(0, (1 - c) / 2) ** 0.25 * angles
    const i = Math.min(angles - 1, Math.floor(x))
    return sum[i] + (sum[i + 1] - sum[i]) * (x - i)
  })
  return { ...curve, albedo: scattered / lost }
}

/** Products and quotients of numbers with a real and an imaginary part. */
type Complex = [number, number]
const times = ([a, b]: Complex, [c, d]: Complex): Complex => [a * c - b * d, a * d + b * c]
const over = ([a, b]: Complex, [c, d]: Complex): Complex => [(a * c + b * d) / (c * c + d * d), (b * c - a * d) / (c * c + d * d)]

/** The coefficients of Mie's series for a ball, as real and imaginary parts (Bohren and Huffman 1983). */
function mie(x: number, m: Complex) {
  const orders = Math.ceil(x + 4 * Math.cbrt(x) + 2)
  const inside = times(m, [x, 0])
  // The logarithmic derivative, from high orders down, because the other way errors grow.
  const d: Complex[] = Array(Math.ceil(Math.max(orders, Math.hypot(...inside))) + 17).fill([0, 0])
  for (let n = d.length - 1; n > 0; n--) {
    const share = over([n, 0], inside)
    const [re, im] = over([1, 0], [d[n][0] + share[0], d[n][1] + share[1]])
    d[n - 1] = [share[0] - re, share[1] - im]
  }
  let [psi0, psi1, chi0, chi1] = [Math.cos(x), Math.sin(x), -Math.sin(x), Math.cos(x)]
  const [a, b]: Complex[][] = [[], []]
  for (let n = 1; n <= orders; n++) {
    const psi = ((2 * n - 1) / x) * psi1 - psi0
    const chi = ((2 * n - 1) / x) * chi1 - chi0
    for (const [list, [re, im]] of [[a, over(d[n], m)], [b, times(d[n], m)]] as const) {
      const f: Complex = [re + n / x, im]
      const top: Complex = [f[0] * psi - psi1, f[1] * psi]
      const side = times(f, [psi, -chi])
      list.push(over(top, [side[0] - psi1, side[1] + chi1]))
    }
    ;[psi0, psi1, chi0, chi1] = [psi1, psi, chi1, chi]
  }
  return { a, b }
}

export type Scattered = ReturnType<typeof scatter>

/** Whether the Sun is seen from there, or the body is in the way. */
const sunny = (floor: number, r: number, cosine: number) => (cosine > 0 || r * Math.sqrt(1 - cosine * cosine) > floor ? 1 : 0)

/**
 * How bright the haze is on a line of sight that passes the center at `x` km toward the Sun and `y` km across, for an
 * angle in radians between the Sun and the viewer, both far away. In fine steps, unlike in the browser.
 */
export function seen(haze: Haze, { once, often, first, ground, thin }: Scattered, columns: number, x: number, y: number, angle: number, steps = 200) {
  const { floor, top } = haze
  const rows = once.length / columns
  const aside = x * x + y * y
  if (aside >= top * top) return 0
  const cosineOf = (z: number, r: number) => (x * Math.sin(angle) + z * Math.cos(angle)) / r
  const column = (cosine: number) => Math.min(columns - 1.000001, placeOf(Math.max(-1, Math.min(1, cosine))) * (columns - 1))
  const look = (table: Float64Array, r: number, cosine: number) => {
    const [u, v] = [column(cosine), Math.min(rows - 1.000001, Math.max(0, ((r - floor) / (top - floor)) * (rows - 1)))]
    const [i, j] = [Math.floor(v), Math.floor(u)]
    const at = i * columns + j
    return (table[at] * (1 - u + j) + table[at + 1] * (u - j)) * (1 - v + i) + (table[at + columns] * (1 - u + j) + table[at + columns + 1] * (u - j)) * (v - i)
  }
  const from = Math.sqrt(top * top - aside)
  const to = aside < floor * floor ? Math.sqrt(floor * floor - aside) : -from
  const dz = (from - to) / steps
  // Light that is scattered once has its own curve over the angle. The even part of it has a table of its own.
  const single = haze.phase(-Math.cos(angle)) - (1 - haze.g)
  let [sum, left, straight] = [0, 1, 1]
  for (let i = 0; i < steps; i++) {
    const z = from - (i + 0.5) * dz
    const r = Math.sqrt(aside + z * z)
    const [loss, even] = [haze.loss(r) * (1 - haze.albedo(r) * AHEAD) * dz, thin(r) * dz]
    const [gone, taken] = [Math.exp(-loss), Math.exp(-even)]
    const cosine = cosineOf(z, r)
    const lit = sunny(floor, r, cosine)
    sum += (straight * (1 - gone) * (haze.albedo(r) / (1 - haze.albedo(r) * AHEAD)) * single * lit * look(once, r, cosine)) / 4
    sum += left * (1 - taken) * (look(often, r, cosine) + lit * look(first, r, cosine))
    straight *= gone
    left *= taken
  }
  if (aside < floor * floor) {
    const u = column(cosineOf(to, floor))
    const j = Math.floor(u)
    sum += left * (ground[j] * (1 - u + j) + ground[j + 1] * (u - j))
  }
  return sum
}

/** Light of the whole globe, compared with a white disk of this radius that faces the Sun and the viewer. */
export function whole(haze: Haze, light: Scattered, columns: number, angle: number, radius: number, lines = 40) {
  // Rings of equal width in the angle from the middle, so that the thin edge gets its share, and there evenly up to the top.
  let sum = 0
  const add = (r: number, dr: number) => {
    for (let k = 0; k < lines; k++) {
      const turn = ((k + 0.5) / lines) * Math.PI
      sum += (seen(haze, light, columns, r * Math.cos(turn), r * Math.sin(turn), angle) * 2 * r * dr) / lines
    }
  }
  for (let i = 0; i < lines; i++) {
    const a = ((i + 0.5) / lines) * (Math.PI / 2)
    add(haze.floor * Math.sin(a), (haze.floor * Math.cos(a) * Math.PI) / 2 / lines)
    add(haze.floor + ((i + 0.5) / lines) * (haze.top - haze.floor), (haze.top - haze.floor) / lines)
  }
  return sum / radius ** 2
}

/** Reads a row of a table at more columns than it has, along a smooth curve: straight lines would show as streaks across the globe. */
export function finer(row: ArrayLike<number>, columns: number) {
  const last = row.length - 1
  const at = (i: number) => row[Math.max(0, Math.min(last, i))]
  return Array.from({ length: columns }, (_, k) => {
    const x = (k / (columns - 1)) * last
    const i = Math.min(last - 1, Math.floor(x))
    const [f, a, b] = [x - i, at(i), at(i + 1)]
    // As Fritsch and Carlson do, so that it never swings beyond the values themselves.
    const slope = (j: number) => {
      const [before, after] = [at(j) - at(j - 1), at(j + 1) - at(j)]
      return before * after > 0 ? (2 * before * after) / (before + after) : 0
    }
    return a + (b - a) * f * f * (3 - 2 * f) + slope(i) * f * (1 - f) ** 2 - slope(i + 1) * f * f * (1 - f)
  })
}
