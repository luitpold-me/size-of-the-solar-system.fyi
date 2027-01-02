import type { Page } from '@playwright/test'
import sharp from 'sharp'
import type { BodyId } from '../../src/bodies.ts'
import type { Vec3 } from '../../src/ephemeris.ts'
import { expect, frames, goTo, place, start } from './app.ts'

/**
 * Looks straight down on a place of a body from where the whole globe fits the view, and measures how light it is there.
 * Its map gets some frames to arrive. A test that looks again until it is there needs only a few.
 */
export async function lightAt(page: Page, id: BodyId, east: number, north: number, count = 20) {
  await page.evaluate(async ({ id, east, north }) => {
    const { app } = window
    const { bodyAxes } = await import('/src/rotation.ts' as string) as typeof import('../../src/rotation.ts')
    const [x, y, z] = bodyAxes(id, app.t)
    const [lon, lat] = [(east * Math.PI) / 180, (north * Math.PI) / 180]
    const up = x.map((_, i) => Math.cos(lat) * (Math.cos(lon) * x[i] + Math.sin(lon) * y[i]) + Math.sin(lat) * z[i])
    const { camera } = app
    const height = 3 * (await import('/src/system.ts' as string) as typeof import('../../src/system.ts')).radiusOf(id)
    camera.yaw = Math.atan2(up[1], up[0])
    camera.pitch = Math.asin(up[2])
    camera.height = height
    const distance = height / (2 * Math.tan(Math.PI / 8))
    camera.setEye([up[0] * distance, up[1] * distance, up[2] * distance])
  }, { id, east, north })
  await frames(page, count)
  const { x, y, radius } = await place(page, id)
  const size = Math.round(radius / 4)
  const picture = await page.screenshot({ clip: { x: Math.round(x - size / 2), y: Math.round(y - size / 2), width: size, height: size } })
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data: pixels } = context.getImageData(0, 0, image.width, image.height)
    let sum = 0
    for (let i = 0; i < pixels.length; i += 4) sum += pixels[i + 1]
    return (sum * 4) / pixels.length
  }, picture.toString('base64'))
}

/** Where on a body the Sun stands highest, in degrees east. */
export const noonOf = (page: Page, id: BodyId) => page.evaluate(async (id) => {
  const { app } = window
  const { bodyAxes } = await import('/src/rotation.ts' as string) as typeof import('../../src/rotation.ts')
  const [x, y] = bodyAxes(id, app.t)
  const p = app.system.position(id, app.t)
  return (Math.atan2(-(p[0] * y[0] + p[1] * y[1] + p[2] * y[2]), -(p[0] * x[0] + p[1] * x[1] + p[2] * x[2])) * 180) / Math.PI
}, id)

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** What a share of full light becomes on the screen. */
export const encode = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055)

/**
 * Looks at a planet from a height above its rings in degrees, turned away from the Sun by another angle, and measures
 * places. These are in km from its center: toward the Sun along the rings, sideways, and north.
 */
export async function look(page: Page, planet: BodyId, date: string, high: number, turned: number, heightKm: number, night = false, rings = true) {
  // The brightened shadows, the lines, the Milky Way, and the darker corners would mix with what is measured here. `night` brings back the first, `rings` is whether faint ones are brightened.
  await page.addInitScript((own) => localStorage.setItem('settings', JSON.stringify({ intro: false, ...own, orbits: false, band: false, corners: false })), { night, rings })
  await start(page, 'free')
  await page.addStyleTag({ content: 'body > :not(main), main > :not(canvas) { opacity: 0 !important }' })
  await page.evaluate((t) => window.app.setTime(t), (Date.parse(`${date}T00:00Z`) - Date.UTC(2000, 0, 1, 12)) / 864e5)
  await goTo(page, planet)
  const view = await page.evaluate(async ({ planet, high, turned, heightKm }) => {
    type V = [number, number, number]
    const { app } = window
    const { bodyAxes } = await import('/src/rotation.ts' as string) as typeof import('../../src/rotation.ts')
    const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    const unit = (a: V) => a.map((x) => x / Math.hypot(...a)) as V
    const [x0, y0, north] = bodyAxes(planet, app.t) as V[]
    const sun = unit(app.system.position(planet, app.t).map((x) => -x) as V)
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
    return { t: app.t, axes: [own(x0), own(y0), own(north)] as [V, V, V], sun: own(sun), eye: own(up.map((x) => x * distance)), right: own(right), over: own(over), forward: own(forward), scale: innerHeight / (2 * Math.tan(Math.PI / 8)) }
  }, { planet, high, turned, heightKm })
  // The large map arrives a moment later.
  await page.waitForLoadState('networkidle')
  await frames(page, 20)
  // The card moves the middle of the view aside.
  const middle = await place(page, planet)
  const { data, info } = await sharp(await page.screenshot({ scale: 'css' })).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  /**
   * Red, green and blue on the screen around a point, averaged over as much as a pixel around it and some more on each
   * side. Each pixel counts by how much of it lies in there. Rounded to whole pixels, the middle of the view would lie
   * between two of them, and the last digit of a number would decide which one is measured.
   */
  const at = (p: Vec3, more = 1) => {
    const d = p.map((x, i) => x - view.eye[i]) as Vec3
    const depth = dot(d, view.forward)
    const [x, y] = [middle.x + (dot(d, view.right) / depth) * view.scale, middle.y - (dot(d, view.over) / depth) * view.scale]
    expect(x > 2 && y > 2 && x < info.width - 2 && y < info.height - 2).toBe(true)
    const reach = more + 0.5
    /** The pixels around a place along one side, and how much of each. */
    const parts = (v: number) => Array.from({ length: 2 * more + 2 }, (_, i) => Math.floor(v - reach) + i).map((i) => [i, Math.max(0, Math.min(i + 1, v + reach) - Math.max(i, v - reach)) / (2 * reach)])
    const sum = [0, 0, 0]
    for (const [j, high] of parts(y)) for (const [i, wide] of parts(x)) if (high * wide) for (let c = 0; c < 3; c++) sum[c] += data[(j * info.width + i) * 3 + c] * high * wide
    return sum
  }
  return { ...view, at }
}
