import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import sharp from 'sharp'
import type { Vec3 } from '../../src/ephemeris.ts'
import { MEASURED_PHASE, RINGS, ringLevels } from '../../src/rings.ts'
import { expect, frames, goTo, length, place, start, test } from './app.ts'

// What is drawn, pixel by pixel, against the same physics calculated here in another way. Positions are in km from
// Saturn's center: toward the Sun along the rings, sideways, and north.

const bytes = readFileSync('src/data/rings.bin')
const [rings] = ringLevels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const maps = JSON.parse(readFileSync('src/data/maps.json', 'utf8')) as Record<string, { light: number[] }>
const [WIDE, HIGH] = [60_268, 54_364]
const DEG = Math.PI / 180

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: Vec3): Vec3 => a.map((x) => x / length(a)) as Vec3
const encode = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055)

/** Looks at Saturn from a height above the rings in degrees, turned away from the Sun by another angle. */
async function look(page: Page, date: string, high: number, turned: number, heightKm: number) {
  // The brightened shadows and the lines would mix with what is measured here.
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, night: false, orbits: false })))
  await start(page, 'free')
  await page.addStyleTag({ content: 'body > *:not(canvas) { opacity: 0 !important }' })
  await page.evaluate((t) => window.app.setTime(t), (Date.parse(`${date}T00:00Z`) - Date.UTC(2000, 0, 1, 12)) / 864e5)
  await goTo(page, 'saturn')
  const view = await page.evaluate(async ({ high, turned, heightKm }) => {
    type V = [number, number, number]
    const { app } = window
    const { bodyAxes } = await import('/src/rotation.ts' as string) as typeof import('../../src/rotation.ts')
    const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    const unit = (a: V) => a.map((x) => x / Math.hypot(...a)) as V
    const north = bodyAxes('saturn', app.t)[2] as V
    const sun = unit(app.system.position('saturn', app.t).map((x) => -x) as V)
    const toward = unit(sun.map((x, i) => x - dot(sun, north) * north[i]) as V)
    const side: V = [north[1] * toward[2] - north[2] * toward[1], north[2] * toward[0] - north[0] * toward[2], north[0] * toward[1] - north[1] * toward[0]]
    const [h, a] = [(high * Math.PI) / 180, (turned * Math.PI) / 180]
    const up = toward.map((x, i) => Math.cos(h) * (Math.cos(a) * x + Math.sin(a) * side[i]) + Math.sin(h) * north[i])
    const { camera } = app
    camera.yaw = Math.atan2(up[1], up[0])
    camera.pitch = Math.asin(up[2])
    camera.height = heightKm
    const distance = heightKm / (2 * Math.tan(Math.PI / 8))
    camera.setEye(up.map((x) => x * distance) as V)
    const own = (v: readonly number[]) => [dot(v as V, toward), dot(v as V, side), dot(v as V, north)] as V
    const { right, up: over, forward } = camera.basis()
    return { sun: own(sun), eye: own(up.map((x) => x * distance)), right: own(right), over: own(over), forward: own(forward), scale: innerHeight / (2 * Math.tan(Math.PI / 8)) }
  }, { high, turned, heightKm })
  // The large map arrives a moment later.
  await page.waitForLoadState('networkidle')
  await frames(page, 20)
  // The card moves the middle of the view aside.
  const middle = await place(page, 'saturn')
  const { data, info } = await sharp(await page.screenshot({ scale: 'css' })).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  /** Red, green and blue on the screen around a point, averaged over 3 × 3 pixels. */
  const at = (p: Vec3) => {
    const d = p.map((x, i) => x - view.eye[i]) as Vec3
    const depth = dot(d, view.forward)
    const [x, y] = [middle.x + (dot(d, view.right) / depth) * view.scale, middle.y - (dot(d, view.over) / depth) * view.scale].map(Math.floor)
    expect(x > 1 && y > 1 && x < info.width - 1 && y < info.height - 1).toBe(true)
    const sum = [0, 0, 0]
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (let c = 0; c < 3; c++) sum[c] += data[((y + j) * info.width + x + i) * 3 + c] / 9
    return sum
  }
  return { ...view, at }
}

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
    const { at, sun, eye } = await look(page, '2017-05-24', high, 60, 300_000)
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
  const { at, sun, eye } = await look(page, '2026-12-23', 35, 20, 150_000)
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
