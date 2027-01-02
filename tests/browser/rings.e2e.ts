import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import type { Vec3 } from '../../src/ephemeris.ts'
import { FAINT_RINGS, LIFT, TOP, dustLight, ringZero, rockLight, turnedBy } from '../../src/faint-rings.ts'
import { MEASURED_PHASE, RINGS, ringLevels } from '../../src/rings.ts'
import { bodyAxes } from '../../src/rotation.ts'
import { expect, length, test } from './app.ts'
import { encode, look } from './light.ts'

// What is drawn, pixel by pixel, against the same physics calculated here in another way. Positions are in km from
// the planet's center: toward the Sun along the rings, sideways, and north.

const bytes = readFileSync('src/data/rings.bin')
const [rings] = ringLevels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const maps = JSON.parse(readFileSync('src/data/maps.json', 'utf8')) as Record<string, { light: number[] }>
const [WIDE, HIGH] = [60_268, 54_364]
const DEG = Math.PI / 180

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: Vec3): Vec3 => a.map((x) => x / length(a)) as Vec3

/** Light scattered once in a layer, added up in thin slices: sunlight on its way in, then on its way to the eye. */
function scattered(depth: number, mu: number, mu0: number, sunny: boolean) {
  const SLICES = 2000
  let sum = 0
  for (let i = 0; i < SLICES; i++) {
    const inside = ((i + 0.5) / SLICES) * depth
    sum += Math.exp(-inside / mu0) * Math.exp(-(sunny ? inside : depth - inside) / mu)
  }
  return ((2 / mu) * sum * depth) / SLICES
}

const RINGS_AT = [['C ring', 82_000], ['B ring', 100_000], ['B ring', 108_000], ['A ring', 127_000]] as const
for (const [side, high] of [['sunny', 40], ['unlit', -40]] as const) {
  test(`the ${side} side of the rings returns the light that single scattering gives`, async ({ page }) => {
    const { at, sun, eye } = await look(page, 'saturn', '2017-05-24', high, 60, 300_000)
    expect(sun[2] * eye[2] > 0).toBe(side === 'sunny')
    for (const [name, r] of RINGS_AT) {
      const p: Vec3 = [r * Math.cos(-0.6), r * Math.sin(-0.6), 0]
      const ray = unit(eye.map((x, i) => x - p[i]) as Vec3)
      const phase = ((Math.PI - Math.acos(dot(ray, sun))) / (Math.PI - MEASURED_PHASE)) ** 3.09
      // About as much of the rings as three pixels cover.
      let [expected, count] = [0, 0]
      for (let i = 0; i < RINGS.steps; i += 4) {
        const here = RINGS.from + ((i + 0.5) / RINGS.steps) * (RINGS.to - RINGS.from)
        if (Math.abs(here - r) > 700) continue
        expected += encode(rings[i * 4 + 1] * phase * scattered(-Math.log(rings[i * 4 + 3]), Math.abs(ray[2]), Math.abs(sun[2]), side === 'sunny'))
        count++
      }
      expect(Math.abs(at(p)[1] - expected / count), `${name}, ${r} km: ${at(p)[1].toFixed(0)}, expected ${(expected / count).toFixed(0)}`).toBeLessThan(6)
    }
  })
}

test('the rings shade what lies behind them, and nothing else', async ({ page }) => {
  const { at, sun, eye } = await look(page, 'saturn', '2026-12-23', 35, 20, 150_000)
  const picture = await sharp('src/textures/saturn-1024.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let [clear, shaded] = [0, 0]
  for (let north = 5; north <= 80; north += 5) {
    for (let east = -60; east <= 60; east += 20) {
      // Latitude counts by where the ground points, as in the map.
      const up: Vec3 = [Math.cos(north * DEG) * Math.cos(east * DEG), Math.cos(north * DEG) * Math.sin(east * DEG), Math.sin(north * DEG)]
      const size = Math.hypot(WIDE * Math.cos(north * DEG), HIGH * Math.sin(north * DEG))
      const p: Vec3 = [(WIDE ** 2 * up[0]) / size, (WIDE ** 2 * up[1]) / size, (HIGH ** 2 * up[2]) / size]
      const day = dot(up, sun)
      if (day < 0.15 || dot(up, unit(eye.map((x, i) => x - p[i]) as Vec3)) < 0.3) continue
      const row = Math.floor(((90 - north) / 180) * picture.info.height)
      const texel = picture.data[row * picture.info.width * 3 + 1] / 255
      const ground = (texel <= 0.04045 ? texel / 12.92 : ((texel + 0.055) / 1.055) ** 2.4) * maps.saturn.light[1]
      const share = at(p)[1] / encode(ground * day)
      // Where the way to the Sun crosses the plane of the rings.
      const r = Math.hypot(p[0] - (p[2] / sun[2]) * sun[0], p[1] - (p[2] / sun[2]) * sun[1])
      if (r > RINGS.outer + 3000 || r < RINGS.inner - 3000) {
        expect(share, `${north}° north, ${east}° from noon, ${r.toFixed(0)} km`).toBeGreaterThan(0.93)
        expect(share, `${north}° north, ${east}° from noon, ${r.toFixed(0)} km`).toBeLessThan(1.07)
        clear++
      } else if (r > 95_000 && r < 115_000) {
        expect(share, `${north}° north, ${east}° from noon, ${r.toFixed(0)} km`).toBeLessThan(0.2)
        shaded++
      }
    }
  }
  expect(clear).toBeGreaterThan(20)
  expect(shaded).toBeGreaterThan(3)
})

const toEye = (eye: Vec3, p: Vec3) => unit(eye.map((x, i) => x - p[i]) as Vec3)
/** How long a ray is inside a flat ring, compared with going straight through. */
const slant = (eye: Vec3, p: Vec3) => Math.abs(toEye(eye, p)[2])
const ringOf = (planet: 'saturn' | 'jupiter' | 'uranus' | 'neptune', name: string) => FAINT_RINGS[planet]!.rings.find((r) => r.name === name)!

/** The green of a faint ring on the screen: how much light `dense` of it returns at this angle to the Sun, then brightened. */
function lifted(planet: 'saturn' | 'jupiter' | 'uranus', name: string, dense: number, eye: Vec3, p: Vec3, sun: Vec3) {
  // Nothing but the light of Saturn's dust was measured, so its densities are those of particles as dark as those of Uranus.
  const { shine = 0.056, dust = 0, tint = [1, 1, 1] } = ringOf(planet, name)
  const phase = Math.acos(dot(toEye(eye, p), sun))
  // With the Sun behind it, dust has no color.
  const white = Math.min(1, Math.max(0, 0.5 - Math.cos(phase)))
  const most = Math.max(...tint.map((x) => x * rockLight(phase) * (1 - dust) + (x + (1 - x) * white * white * (3 - 2 * white)) * dustLight(phase) * dust))
  const green = rockLight(phase) * (1 - dust) + dustLight(phase) * dust
  const light = (most * shine * dense) / 2
  const shown = TOP * (light / FAINT_RINGS[planet]!.bright) ** (1 / LIFT)
  return encode(((shown / (1 + shown)) * green) / most)
}

test('Uranus’ wide rings are brightened by the same rule, but not in front of its clouds, and not in its shadow', async ({ page }) => {
  const { at, sun, eye } = await look(page, 'uranus', '2015-06-01', 25, 60, 260_000)
  expect(sun[2]).toBeGreaterThan(0)
  for (const [name, r, depth] of [['Zeta', 39_600, 0.0045], ['Nu', 67_300, 3e-5], ['Mu', 97_700, 1e-5]] as const) {
    for (const turned of [-0.9, 0.3]) {
      const p: Vec3 = [r * Math.cos(turned), r * Math.sin(turned), 0]
      const expected = lifted('uranus', name, scattered(depth, slant(eye, p), sun[2], true), eye, p, sun)
      expect(Math.abs(at(p)[1] - expected), `${name}: ${at(p)[1].toFixed(1)}, expected ${expected.toFixed(1)}`).toBeLessThan(3)
    }
  }
  const front = [1, 2].map((i) => eye[i - 1] / Math.hypot(eye[0], eye[1]))
  const beside = (r: number) => at([r * front[0], r * front[1], 0])[1]
  // Nothing is drawn between Zeta and the planet, so a jump at its inner edge could only come from the ring. The light of the clouds falls off evenly there.
  expect(beside(36_500)).toBeGreaterThan(60)
  const falls = (from: number) => beside(from) - beside(from + 2100)
  expect(Math.abs(falls(36_800) - falls(34_600))).toBeLessThan(2)
  expect(at([-39_600, 0, 0])[1]).toBeLessThan(2)
})

test('all ten narrow rings of Uranus are there, and Epsilon’s closest point is where it was measured to be', async ({ page }) => {
  await page.setViewportSize({ width: 1900, height: 800 })
  const { at, axes, over, t } = await look(page, 'uranus', '2026-12-24', 75, 0, 78_000)
  const uranus = FAINT_RINGS.uranus!
  const narrow = uranus.rings.filter(({ inner, name }) => typeof inner !== 'number' || name === 'Lambda')
  expect(narrow).toHaveLength(10)
  for (const side of [-1, 1]) {
    // Along the rings, and level on the screen, where there is the most room.
    const way = unit([over[1] * side, -over[0] * side, 0])
    const spots = narrow.map((ring) => {
      const [[a, da], [b, db]] = [ring.inner, ring.outer].map((e) => (typeof e === 'number' ? [e, 0] : e))
      const [km, closer] = [(a + b) / 2, (da + db) / 2]
      const angle = ringZero(bodyAxes('uranus', t), true) - (turnedBy(ring, t) ?? 0)
      const e = closer / km
      // The closest point is given along the planet's own axes, `way` along those that follow the Sun.
      const cos = Math.cos(angle) * dot(way, axes[0]) + Math.sin(angle) * dot(way, axes[1])
      return { name: ring.name, km, r: (km * (1 - e * e)) / (1 + e * cos) }
    })
    const light = (r: number) => at([way[0] * r, way[1] * r, 0], 0)[1]
    spots.forEach(({ name, r }, i) => {
      const next = spots[i + 1]
      expect(light(r), name).toBeGreaterThan(6)
      if (next) expect(light((r + next.r) / 2), `between ${name} and ${next.name}`).toBeLessThan(light(r) * 0.7)
    })
    const { km, r } = spots.at(-1)!
    expect(Math.abs(r - km)).toBeGreaterThan(150)
    expect(light(2 * km - r)).toBeLessThan(light(r) * 0.7)
  }
})

for (const [date, seen] of [['2016-08-23', true], ['2026-12-24', false]] as const) test(`Neptune’s arcs ${seen ? 'are brighter than the ring they are in' : 'are gone after they were last seen'}`, async ({ page }) => {
  const { at, axes, t } = await look(page, 'neptune', date, 60, 0, 160_000)
  const arc = FAINT_RINGS.neptune!.rings.find(({ name }) => name === 'Fraternité')!
  const start = ringZero(bodyAxes('neptune', t)) + turnedBy({ ...arc, seen: undefined }, t)!
  const light = (degrees: number) => {
    const a = start + degrees * DEG
    return at(axes[0].map((x, i) => 62_933 * (Math.cos(a) * x + Math.sin(a) * axes[1][i])) as Vec3)[1]
  }
  // Averaged along the ring, because a line as wide as a pixel looks a little different wherever it falls between two.
  const mean = (from: number, to: number) => {
    const steps = Array.from({ length: (to - from) * 10 + 1 }, (_, i) => light(from + i / 10))
    return steps.reduce((sum, x) => sum + x) / steps.length
  }
  // Fraternité goes from -4.8° to 4.8°, Egalité from 9.1° to 12.1° and from 13.1° to 14.1°.
  const [fraternite, egalite, between, before, after] = [mean(-4, 4), mean(10, 11), mean(6, 8), mean(-14, -6), mean(16, 24)]
  expect(before).toBeGreaterThan(3)
  expect(between / before).toBeLessThan(1.1)
  for (const share of [fraternite / before, egalite / after]) {
    // By how the line falls between the pixels, which depends on the size of the window, it is 0.97 to 1.13 without them, and 1.43 to 1.51 with them.
    if (seen) expect(share).toBeGreaterThan(1.35)
    else expect(share).toBeLessThan(1.2)
  }
})

test('Jupiter’s rings are as bright as the way through their dust is long, and dark behind the planet', async ({ page }) => {
  const { at, sun, eye } = await look(page, 'jupiter', '2026-12-24', 35, 90, 560_000)
  // Each ring lies within the thin ones that reach farther out.
  for (const [name, r, depth] of [['Main', 126_000, 5.11e-6], ['Amalthea', 150_000, 1.1e-7], ['Thebe', 202_000, 1e-8]] as const) {
    for (const turned of [-0.5, 0.5]) {
      const p: Vec3 = [r * Math.cos(turned), r * Math.sin(turned), 0]
      const expected = lifted('jupiter', name, (2 * depth) / slant(eye, p), eye, p, sun)
      expect(Math.abs(at(p)[1] - expected), `${name}: ${at(p)[1].toFixed(1)}, expected ${expected.toFixed(1)}`).toBeLessThan(3)
    }
    expect(at([-r, 0, 0])[1], name).toBeLessThan(2)
  }
})

test('the faintest rings have no holes, on their dark side either', async ({ page }) => {
  const { at, sun, eye } = await look(page, 'uranus', '2026-12-24', -75, 20, 260_000)
  expect(sun[2] * eye[2]).toBeLessThan(0)
  for (const [name, r, depth] of [['Nu', 67_300, 3e-5], ['Mu', 97_700, 1e-5]] as const) {
    for (let degrees = -60; degrees <= 60; degrees += 2) {
      const p: Vec3 = [r * Math.cos(degrees * DEG), r * Math.sin(degrees * DEG), 0]
      const share = at(p)[1] / lifted('uranus', name, scattered(depth, slant(eye, p), Math.abs(sun[2]), false), eye, p, sun)
      // A star behind the ring may add light, but nothing takes any away.
      expect(share, `${name}, ${degrees}°`).toBeGreaterThan(0.85)
    }
  }
})

test('Jupiter’s halo fades toward the planet as measured', async ({ page }) => {
  const { at, sun, eye } = await look(page, 'jupiter', '2026-12-24', 35, 90, 460_000)
  const [inner, outer, thick] = [100_000, 122_400, 10_000]
  /** Adds up what a ray passes in small steps, with everything the review says about how the dust is spread. */
  const passed = (p: Vec3) => {
    const ray = unit(eye.map((x, i) => x - p[i]) as Vec3)
    const density = (z: number) => (z < 0.6 ? z ** -0.6 : 0.6 ** 0.9 * z ** -1.5)
    const STEPS = 200_000
    let [all, column] = [0, 0]
    for (let i = 0; i < STEPS; i++) {
      const up = (i + 0.5) / STEPS
      column += density(up) / STEPS
      for (const side of [-1, 1]) {
        const way = (side * up * (thick / 2)) / ray[2]
        const r = Math.hypot(p[0] + ray[0] * way, p[1] + ray[1] * way)
        if (r > inner && r < outer) all += (density(up) * 2 * (r - inner)) / (outer - inner) / STEPS
      }
    }
    return (1e-6 * all) / 2 / column / Math.abs(ray[2])
  }
  for (const r of [102_000, 110_000, 120_000]) {
    // At 80°, the bright edge of the planet would be a pixel away.
    for (const degrees of [10, 70]) {
      const p: Vec3 = [r * Math.cos(degrees * DEG), r * Math.sin(degrees * DEG), 0]
      const share = at(p)[1] / lifted('jupiter', 'Halo', 2 * passed(p), eye, p, sun)
      expect(Math.abs(share - 1), `${r} km, ${degrees}°: ${share.toFixed(2)}`).toBeLessThan(0.1)
    }
  }
})

test('Jupiter’s rings pass in front of its night side', async ({ page }) => {
  // From the side and a little behind, the near part of the main ring is still in sunlight, and the ground beyond is not.
  const { at } = await look(page, 'jupiter', '2026-12-24', 12, 115, 300_000)
  expect(at([126_000 * Math.cos(115 * DEG), 126_000 * Math.sin(115 * DEG), 0])[1]).toBeGreaterThan(8)
  expect(at([0, 0, 50_000])[1]).toBeLessThan(2)
})

test('the faint rings of Saturn are as bright as Cassini saw them', async ({ page }) => {
  const { at, sun, eye } = await look(page, 'saturn', '2017-05-24', 40, 60, 620_000)
  const p = (r: number, degrees: number): Vec3 => [r * Math.cos(degrees * DEG), r * Math.sin(degrees * DEG), 0]
  for (const degrees of [-30, 20]) {
    const here = p(240_000, degrees)
    const { depth } = ringOf('saturn', 'E')
    const expected = lifted('saturn', 'E', (2 * depth) / slant(eye, here), eye, here, sun)
    expect(Math.abs(at(here)[1] - expected), `E, ${degrees}°: ${at(here)[1].toFixed(1)}, expected ${expected.toFixed(1)}`).toBeLessThan(4)
  }
  // Nothing is known to be between the bright rings and the G ring but the F ring.
  expect(at(p(155_000, 20))[1]).toBeLessThan(at(p(168_500, 20))[1])
})

test('with the Sun behind it, dust lights up', async ({ page }) => {
  const { at, sun, eye } = await look(page, 'jupiter', '2026-12-24', 20, 150, 560_000)
  const p: Vec3 = [126_000 * Math.cos(1.9), 126_000 * Math.sin(1.9), 0]
  expect(dot(toEye(eye, p), sun)).toBeLessThan(-0.7)
  const expected = lifted('jupiter', 'Main', (2 * 5.11e-6) / slant(eye, p), eye, p, sun)
  expect(Math.abs(at(p)[1] - expected), `${at(p)[1].toFixed(1)}, expected ${expected.toFixed(1)}`).toBeLessThan(5)
})

test('switched off, faint rings are as dark as they really are', async ({ page }) => {
  const { at } = await look(page, 'jupiter', '2026-12-24', 35, 90, 560_000, false, false)
  expect(at([126_000 * Math.cos(0.5), 126_000 * Math.sin(0.5), 0])[1]).toBeLessThan(1)
})
