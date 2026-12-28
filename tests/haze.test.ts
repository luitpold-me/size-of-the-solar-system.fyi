import { readFileSync } from 'node:fs'
import { DataUtils } from 'three'
import { expect, test, vi } from 'vitest'
import { AIRS, COLORS, HAZE_OF_PLUTO, hazeOfPluto, sizeOf, THINS_OF_PLUTO } from '../scripts/hazes.ts'
import { around, compared, misfit } from '../scripts/pluto-seen.ts'
import { drops, scatter, seen, whole, type Haze } from '../scripts/scatter.ts'
import hazes from '../src/data/haze.json'
import { CURVE, LIT } from '../src/haze.ts'
import { outlineOf, physical, radiusOf } from '../src/system.ts'

// Light in haze takes a few seconds to work out, and several times that on a busy machine.
vi.setConfig({ testTimeout: 60_000 })

const DEG = Math.PI / 180
const [ROWS, COLUMNS] = [36, 32]
const BODIES = ['titan', 'venus', 'mars', 'pluto'] as const
const hazeOf = (id: (typeof BODIES)[number], color: number) => AIRS[id]!.of(COLORS[color], sizeOf(id), hazes[id].fit[color])
const brightness = (haze: Haze, radius: number) => {
  const light = scatter(haze, ROWS, COLUMNS)
  return (degrees: number) => whole(haze, light, COLUMNS, degrees * DEG, radius, 18)
}
/** Working out a haze takes a while, so each is kept. */
const known = new Map<string, ReturnType<typeof brightness>>()
function drawn(id: (typeof BODIES)[number], color: number) {
  const key = id + color
  if (!known.has(key)) known.set(key, brightness(hazeOf(id, color), sizeOf(id)))
  return known.get(key)!
}

test('Titan gets darker and brighter with the angle to the Sun as Cassini measured', () => {
  // Points of figure 1 of García Muñoz 2017, averaged over 5 degrees: their mean angle, and the brightness in the filters CB1, GRN and BL1.
  const measured = [
    [[13.7, 0.2724], [33.8, 0.2198], [60.5, 0.1593], [80.7, 0.1157], [89.7, 0.1027], [111.1, 0.083], [125.9, 0.0793], [130.8, 0.0777], [140.2, 0.0776], [145.1, 0.0865], [148.5, 0.089], [155, 0.0922], [159.1, 0.1013], [164.3, 0.1515]],
    [[13.4, 0.2294], [34.9, 0.1844], [60.1, 0.1325], [80.6, 0.0983], [89.3, 0.088], [110.2, 0.0728], [125.6, 0.0716], [130.4, 0.0704], [139.9, 0.0712], [144.8, 0.0805], [148.3, 0.0801], [155.2, 0.0873], [159.1, 0.0948], [163.8, 0.1174]],
    [[13.8, 0.1228], [34.8, 0.0989], [60.2, 0.0717], [80.5, 0.0536], [89.4, 0.0495], [110.1, 0.0451], [125.6, 0.0463], [130.4, 0.0467], [139.9, 0.0495], [145.1, 0.0553], [148.4, 0.0553], [155.4, 0.0651], [159.1, 0.0705], [163.8, 0.0898]],
  ]
  // Up to the limits that docs/known-limits.md names. Past 120 degrees this is no independent check: `AHEAD` in scatter.ts was chosen by it.
  measured.forEach((points, color) => {
    const at = drawn('titan', color)
    for (const [angle, point] of points) {
      const ratio = at(angle) / point
      expect(ratio, `${angle}° in color ${color}`).toBeGreaterThan(angle < 105 ? 0.9 : 0.74)
      expect(ratio, `${angle}° in color ${color}`).toBeLessThan(angle < 160 ? 1.16 : 1.33)
    }
  })
})

test.each(BODIES)('the disk of %s has the measured brightness and color that the haze was fitted to', (id) => {
  // If this fails after data:constants, data:haze has to run again.
  for (const color of [0, 1, 2]) {
    expect(Math.abs(drawn(id, color)(AIRS[id]!.angle) / physical(id)!.color![color] - 1), `${id} in color ${color}`).toBeLessThan(0.02)
  }
})

test('Venus gets darker with the angle to the Sun as measured from Earth and by SOHO', () => {
  const at = drawn('venus', 1)
  // Equation 3 of Mallama and Hilton 2018, https://arxiv.org/abs/1808.01973, which holds up to 163.7 degrees.
  const magnitude = (a: number) => -1.044e-3 * a + 3.687e-4 * a ** 2 - 2.814e-6 * a ** 3 + 8.938e-9 * a ** 4
  for (const angle of [15, 30, 60, 90, 120, 140, 145, 150, 160]) {
    const ratio = at(angle) / (physical('venus')!.albedo! * 10 ** (-0.4 * magnitude(angle)))
    expect(ratio, `${angle}°`).toBeGreaterThan(0.8)
    expect(ratio, `${angle}°`).toBeLessThan(1.12)
  }
})

test('Mars gets darker with the angle to the Sun as the Viking orbiters saw it', () => {
  const at = drawn('mars', 1)
  // Thorpe 1977 at 532 nm, read from figure 10 of https://arxiv.org/abs/2612.04525. Closer to the Sun's direction, the ground
  // throws back more light than a matte ball does here. This would notice clearly more dust than there is, but not less.
  for (const [angle, point] of [[40, 0.561], [50, 0.494], [60, 0.427], [70, 0.369], [110, 0.165], [115, 0.142], [125, 0.107], [130, 0.092], [135, 0.077]]) {
    const ratio = at(angle) / at(30) / (point / 0.632)
    expect(ratio, `${angle}°`).toBeGreaterThan(0.9)
    expect(ratio, `${angle}°`).toBeLessThan(angle < 130 ? 1.08 : angle < 135 ? 1.13 : 1.22)
  }
})

test.each(['blue', 'red'] as const)('the haze beside Pluto is as bright as New Horizons measured in %s, and no other fits better', (color) => {
  const radius = sizeOf('pluto')
  const values = HAZE_OF_PLUTO.map((pair) => pair[color === 'blue' ? 0 : 1])
  const look = (values: number[], thins = THINS_OF_PLUTO) => {
    const haze = hazeOfPluto(radius, values, thins, hazes.pluto.fit[color === 'blue' ? 2 : 0])
    const light = scatter(haze, ROWS, COLUMNS)
    return { haze, light, ratios: compared(haze, light, COLUMNS, color) }
  }
  const { haze, light, ratios } = look(values)
  // The limits that docs/known-limits.md names.
  for (const { km, degrees, ratio } of ratios) {
    const [least, most] = degrees > 90 ? (km < 140 ? [0.8, 1.2] : [0.7, 1.9]) : km > 20 ? [0.6, 1.7] : [0.7, 3.5]
    expect(ratio, `${km} km at ${degrees}°`).toBeGreaterThan(least)
    expect(ratio, `${km} km at ${degrees}°`).toBeLessThan(most)
  }
  for (const [i, change] of [0.12, 0.03, 0.12].entries()) for (const sign of [1, -1]) {
    const other = values.map((x, j) => (i === j ? x * (1 + sign * change) : x))
    expect(misfit(look(other).ratios), `value ${i} by ${sign * change}`).toBeGreaterThan(misfit(ratios))
  }
  for (const sign of [1, -1]) expect(misfit(look(values, THINS_OF_PLUTO.map((x) => x * (1 + sign * 0.12))).ratios)).toBeGreaterThan(misfit(ratios))
  // The camera LORRI, which the fit has not seen, at an angle between those above: table 4 of Cheng 2017, https://arxiv.org/abs/1702.07771.
  if (color === 'red') expect(Math.abs(around(haze, light, COLUMNS, 45, 148) / 0.02 - 1)).toBeLessThan(0.15)
})

test('grains that absorb light scatter as much of it as miepython 3.4.1 calculates', () => {
  for (const [um, radius, spread, dark, albedo, g] of [[0.46, 1.5, 0.3, 0.00718, 0.80355, 0.7975], [0.65, 1.5, 0.3, 0.00103, 0.96986, 0.7233], [0.5, 0.5, 0.2, 0.05, 0.69042, 0.7847]]) {
    const grains = drops([um], 1.5, radius, spread, dark)
    expect(grains.albedo).toBeCloseTo(albedo, 4)
    expect(grains.g).toBeCloseTo(g, 2)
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

test('the haze is at most a third darker than a calculation that follows single rays', () => {
  const haze = { ...hazeOf('titan', 1), ground: 0 }
  const radius = sizeOf('titan')
  const degrees = [15, 60, 90, 120, 130, 140, 150, 160]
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
  // Titan: 2,880 km in blue and 2,840 in red light, good to 25 km (Smith 1980, https://doi.org/10.1029/ja085ia11p05943). This is green.
  expect(Math.abs(outlineOf('titan') - 2860)).toBeLessThan(25)
  // Venus: 79 km, in front of the Sun in 2012 (Reale 2015, https://arxiv.org/abs/1507.00195), good to 13 km.
  expect(Math.abs(outlineOf('venus') - radiusOf('venus') - 79)).toBeLessThan(13)
  expect(outlineOf('mars')).toBe(radiusOf('mars'))
})

test('the haze fades out before it ends, also with the Sun behind it', () => {
  // In steps of a screen that has 255: one cannot be seen on black.
  for (const [id, color] of [['titan', 2], ['venus', 1], ['mars', 0], ['pluto', 2]] as const) {
    const haze = hazeOf(id, color)
    const light = scatter(haze, ROWS, COLUMNS)
    for (const degrees of [120, 150, 165, 172]) expect(12.92 * 255 * seen(haze, light, COLUMNS, haze.top - 2, 0, degrees * DEG), `${id} at ${degrees}°`).toBeLessThan(1)
  }
})

test.each(BODIES)('the file of %s was made with the values that the code has now', (id) => {
  const file = new Uint16Array(new Uint8Array(readFileSync(`src/data/haze-${id}.bin`)).buffer)
  for (const color of [0, 1, 2]) {
    const haze = hazeOf(id, color)
    const { thin } = scatter(haze, 4, 4)
    for (let i = 0; i < CURVE.width; i += 9) {
      const share = i / (CURVE.width - 1)
      const [curve, loss] = [0, CURVE.width].map((row) => DataUtils.fromHalfFloat(file[(row + i) * 3 + color]))
      const height = haze.top - haze.floor
      expect(curve / (haze.phase(Math.cos(share * Math.PI)) - (1 - haze.g)), `curve at ${i} in color ${color}`).toBeCloseTo(1, 1)
      if (loss > 1e-6) expect(loss / (thin(haze.floor + share * height) * height), `loss at ${i} in color ${color}`).toBeCloseTo(1, 1)
    }
  }
})

test('the files hold what the shader reads', () => {
  for (const id of BODIES) {
    expect(readFileSync(`src/data/haze-${id}.bin`).byteLength).toBe(2 * 3 * (CURVE.width * 2 + LIT.columns * 3 * (LIT.rows + 1)))
    const { floor, top, opaque, edge } = hazes[id]
    expect([floor, opaque, edge, top]).toEqual([floor, opaque, edge, top].sort((a, b) => a - b))
  }
})
