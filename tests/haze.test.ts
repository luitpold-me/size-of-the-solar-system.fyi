import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { AIRS, COLORS, sizeOf } from '../scripts/hazes.ts'
import { drops, scatter, whole, type Haze } from '../scripts/scatter.ts'
import hazes from '../src/data/haze.json'
import { CURVE, LIT } from '../src/haze.ts'
import { closestTo, outlineOf, physical, radiusOf } from '../src/system.ts'

const DEG = Math.PI / 180
const COLUMNS = 32
const hazeOf = (id: 'titan' | 'venus', color: number) => AIRS[id]!.of(COLORS[color], sizeOf(id), hazes[id].fit[color])
const brightness = (haze: Haze, radius: number) => {
  const light = scatter(haze, 24, COLUMNS)
  return (degrees: number) => whole(haze, light, COLUMNS, degrees * DEG, radius, 24)
}

test('Titan gets darker and brighter with the angle to the Sun as Cassini measured', () => {
  // Averages of the points in figure 1 of García Muñoz 2017, within 3 degrees of these angles, for the filters CB1, GRN and BL1.
  const angles = [15, 30, 60, 90, 120, 140, 150, 160, 165]
  const measured = [
    [0.2717, 0.2325, 0.159, 0.1028, 0.0802, 0.0788, 0.0887, 0.1133, 0.1515],
    [0.2304, 0.1989, 0.1318, 0.0883, 0.0719, 0.0712, 0.0803, 0.0977, 0.1174],
    [0.1244, 0.1065, 0.0714, 0.0495, 0.0452, 0.0495, 0.0559, 0.0727, 0.0898],
  ]
  measured.forEach((points, color) => {
    const at = brightness(hazeOf('titan', color), sizeOf('titan'))
    points.forEach((point, i) => {
      const ratio = at(angles[i]) / point
      // Only what is fitted to the light at 5.7 degrees went in. The haze lights up a little too early when the Sun gets behind it.
      expect(ratio, `${angles[i]}° in color ${color}`).toBeGreaterThan(0.75)
      expect(ratio, `${angles[i]}° in color ${color}`).toBeLessThan(angles[i] < 155 ? 1.15 : 1.5)
    })
  })
})

test('Venus gets darker with the angle to the Sun as measured from Earth and by SOHO', () => {
  const at = brightness(hazeOf('venus', 1), sizeOf('venus'))
  // Equation 3 of Mallama and Hilton 2018, https://arxiv.org/abs/1808.01973, which holds up to 163.7 degrees.
  const magnitude = (a: number) => -1.044e-3 * a + 3.687e-4 * a ** 2 - 2.814e-6 * a ** 3 + 8.938e-9 * a ** 4
  for (const angle of [15, 30, 60, 90, 120, 140, 150, 160]) {
    const ratio = at(angle) / (physical('venus')!.albedo! * 10 ** (-0.4 * magnitude(angle)))
    expect(ratio, `${angle}°`).toBeGreaterThan(0.8)
    expect(ratio, `${angle}°`).toBeLessThan(1.12)
  }
})

/** Follows single rays backward from the viewer through the haze, turning them at random by its own curve. */
function atRandom(haze: Haze, radius: number, degrees: number[], rays: number) {
  let seed = 1
  const random = () => { // mulberry32
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32
  }
  const { floor, top } = haze
  // How far light is turned, as a table to draw from. Most of it goes almost straight on, so the steps are small there.
  const parts = 2000
  const cosineOf = (u: number) => 1 - 2 * u ** 4
  const sums = [0]
  for (let i = 0; i < parts; i++) sums.push(sums[i] + haze.phase(cosineOf((i + 0.5) / parts)) * ((i + 0.5) / parts) ** 3)
  function turn() {
    const wanted = random() * sums[parts]
    let [a, b] = [0, parts]
    while (b - a > 1) { const m = (a + b) >> 1; if (sums[m] < wanted) a = m; else b = m }
    return cosineOf((a + (wanted - sums[a]) / (sums[b] - sums[a])) / parts)
  }
  const passes = (r: number, mu: number) => {
    const aside = r * Math.sqrt(1 - mu * mu)
    if (mu < 0 && aside < floor) return 0
    const way = -r * mu + Math.sqrt(top * top - aside * aside)
    let taken = 0
    for (let i = 0; i < 48; i++) {
      const [a, b] = [(i / 48) ** 2 * way, ((i + 1) / 48) ** 2 * way]
      taken += haze.loss(Math.hypot(r * mu + (a + b) / 2, aside)) * (b - a)
    }
    return Math.exp(-taken)
  }
  const suns = degrees.map((a) => [Math.sin(a * DEG), 0, Math.cos(a * DEG)])
  const light = degrees.map(() => 0)
  for (let n = 0; n < rays; n++) {
    const [b, around] = [top * Math.sqrt((n + random()) / rays), random() * 2 * Math.PI]
    let p = [b * Math.cos(around), b * Math.sin(around), Math.sqrt(top * top - b * b)]
    let d = [0, 0, -1]
    for (let left = 1; left > 0.003;) {
      // Steps so short that the haze hardly changes on the way.
      let r = Math.hypot(...p)
      for (let wait = -Math.log(1 - random()); r <= top + 1e-6 && r > floor;) {
        const ds = 12
        const middle = Math.hypot(p[0] + d[0] * 6, p[1] + d[1] * 6, p[2] + d[2] * 6)
        const here = haze.loss(middle) * ds
        const go = here < wait ? ds : (ds * wait) / here
        p = p.map((x, i) => x + d[i] * go)
        r = Math.hypot(...p)
        if (here >= wait) break
        wait -= here
      }
      // What reaches the ground is lost here: Titan's is dark, and hardly any light gets back from there.
      if (r > top || r <= floor) break
      left *= haze.albedo(r)
      suns.forEach((sun, k) => {
        const along = d[0] * sun[0] + d[2] * sun[2]
        light[k] += (left * haze.phase(along) * passes(r, (p[0] * sun[0] + p[2] * sun[2]) / r)) / 4
      })
      const [cosine, spin] = [turn(), random() * 2 * Math.PI]
      const sine = Math.sqrt(1 - cosine * cosine)
      const side = Math.abs(d[2]) < 0.9 ? [-d[1], d[0], 0] : [0, -d[2], d[1]]
      const u = side.map((x) => x / Math.hypot(...side))
      const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
      d = d.map((x, i) => cosine * x + sine * (Math.cos(spin) * u[i] + Math.sin(spin) * v[i]))
    }
  }
  return light.map((x) => ((x / rays) * top * top) / radius ** 2)
}

test('light that is scattered often comes close to a calculation that follows single rays', () => {
  const haze = { ...hazeOf('titan', 1), ground: 0 }
  const radius = sizeOf('titan')
  const degrees = [15, 60, 90, 120, 150, 160]
  const at = brightness(haze, radius)
  const rays = atRandom(haze, radius, degrees, 30000)
  degrees.forEach((angle, i) => {
    const ratio = at(angle) / rays[i]
    expect(ratio, `${angle}°`).toBeGreaterThan(angle < 100 ? 0.9 : 0.68)
    expect(ratio, `${angle}°`).toBeLessThan(1.12)
  })
})

test('tiny drops scatter like air', () => {
  const { phase, g } = drops([0.55], 1.44, 0.005, 0.07)
  for (const cosine of [-1, -0.5, 0, 0.5, 1]) expect(phase(cosine)).toBeCloseTo(0.75 * (1 + cosine * cosine), 1)
  expect(g).toBeCloseTo(0, 2)
})

test('haze makes a body look as wide as others have measured', () => {
  // Titan: around 300 km, in the shadow that it threw on Saturn in 1995 (Karkoschka and Lorenz 1997, https://doi.org/10.1006/icar.1996.5621).
  expect(Math.abs(outlineOf('titan') - radiusOf('titan') - 300)).toBeLessThan(25)
  // Venus: 79 km, in front of the Sun in 2012 (Reale 2015, https://arxiv.org/abs/1507.00195), good to 13 km.
  expect(Math.abs(outlineOf('venus') - radiusOf('venus') - 79)).toBeLessThan(13)
  expect(outlineOf('mars')).toBe(radiusOf('mars'))
})

test('the files hold what the shader reads, and no view gets into the haze', () => {
  for (const id of ['titan', 'venus'] as const) {
    expect(readFileSync(`src/data/haze-${id}.bin`).byteLength).toBe(2 * 3 * (CURVE.width * 2 + LIT.columns * 2 * (LIT.rows + 1)))
    const { floor, top, opaque, edge } = hazes[id]
    expect([floor, opaque, edge, top]).toEqual([floor, opaque, edge, top].sort((a, b) => a - b))
    expect(closestTo(id)).toBeGreaterThanOrEqual(radiusOf(id) + top)
  }
})
