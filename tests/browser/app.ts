import { test as base, expect, type Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import type { Camera } from '../../src/camera.ts'
import type { Vec3 } from '../../src/ephemeris.ts'
import type { Placement } from '../../src/labels.ts'
import type { SolarSystem } from '../../src/system.ts'

declare global {
  interface Window {
    /** Only in development, see the end of `start` in main.ts. */
    app: { camera: Camera; system: SolarSystem; /** Days since J2000. */ t: number; places: Placement[]; /** Whether the paths of the small moons, asteroids and probes are there too. */ complete: boolean; belts: { clouds: { at: number }[] }; radius(id: BodyId): number; select(id: BodyId): void; startRide(id: BodyId): void; setTime(t: number): void; eye(): Vec3 }
  }
}

export { expect }

/** Every test fails on an error or a warning in the console, whatever else it looks at. */
export const test = base.extend<{ quiet: string[] }>({
  quiet: [async ({ page }, use) => {
    const heard: string[] = []
    page.on('pageerror', (e) => heard.push(e.message))
    page.on('console', (m) => {
      // Firefox says this about every file that it unpacks itself (`DecompressionStream`), and unpacks it well.
      if (['error', 'warning'].includes(m.type()) && !m.text().includes('execution of microtasks on this page was reordered')) heard.push(m.text())
    })
    await use(heard)
    expect(heard).toEqual([])
  }, { auto: true }],
})

export async function start(page: Page, mode?: 'free' | 'iso') {
  await page.goto('/')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  if (mode) await page.keyboard.press(mode === 'free' ? '3' : '2')
  await frames(page)
}

/** Let the page draw. Motion is reduced in tests, so most things are in place after a few frames. */
export const frames = (page: Page, count = 8) => page.evaluate(async (n) => {
  for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
}, count)

/** Waits until the details have stopped moving. While a part of them slides open, a button can move away between press and release. */
export const atRest = (page: Page) => page.locator('#panel').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => {}))

export async function search(page: Page, name: string) {
  await page.keyboard.press('/')
  await page.keyboard.type(name)
  await page.keyboard.press('Enter')
}

export async function goTo(page: Page, id: BodyId) {
  await page.evaluate((id) => window.app.select(id), id)
  await expect.poll(async () => {
    const before = await eyeFrom(page, id)
    await frames(page, 4)
    return length(sub(await eyeFrom(page, id), before)) / length(before)
    // On a busy computer, a flight takes longer.
  }, { timeout: 10_000 }).toBeLessThan(1e-3)
}

/** The eye relative to a body, km. */
export const eyeFrom = (page: Page, id: BodyId) => page.evaluate((id) => {
  const { app } = window
  const [eye, body] = [app.eye(), app.system.position(id, app.t)]
  return eye.map((x, i) => x - body[i]) as Vec3
}, id)

export const place = (page: Page, id: BodyId) => page.evaluate((id) => {
  const { x, y, radius, visible } = window.app.places.find((p) => p.id === id)!
  return { x, y, radius, visible: visible && x > 0 && y > 0 && x < innerWidth && y < innerHeight }
}, id)

export async function drag(page: Page, from: [number, number], to: [number, number], button: 'left' | 'right' = 'left') {
  await page.mouse.move(...from)
  await page.mouse.down({ button })
  await page.mouse.move(...to, { steps: 8 })
  await page.mouse.up({ button })
  await frames(page)
}

/** For each point: the brightest value close to it, 0 to 255. */
export async function brightness(page: Page, points: [number, number][]) {
  const shot = (await page.screenshot()).toString('base64')
  return page.evaluate(async ({ shot, points }) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    g.drawImage(image, 0, 0)
    const { data, width } = g.getImageData(0, 0, image.width, image.height)
    return points.map(([x, y]) => {
      let most = 0
      for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) most = Math.max(most, data[((Math.round(y) + i) * width + Math.round(x) + j) * 4 + 2])
      return most
    })
  }, { shot, points })
}

/** How many pixels are clearly blue. The glow of the galaxy, its lines, and nearly all stars are not. */
export async function blue(page: Page) {
  const shot = (await page.screenshot()).toString('base64')
  return page.evaluate(async (shot) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    g.drawImage(image, 0, 0)
    const { data } = g.getImageData(0, 0, image.width, image.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 2] > 90 && data[i + 2] > 1.6 * data[i]) count++
    return count
  }, shot)
}

/** The largest words on the screen. While something is open, they are at its top. */
export const title = (page: Page) => page.locator('#title h1, #panel h1').filter({ visible: true })
/** Opens the details of what the title names. They stay open for what is chosen next. */
export async function openDetails(page: Page) {
  await page.locator('#title .details').click()
  await expect(page.locator('#panel')).toBeVisible()
}
export const length = (v: Vec3) => Math.hypot(...v)
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

/** Browsers only hand out the clipboard with permissions that differ between them, so the page gets its own. */
export const listenToClipboard = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { document.title = text } } })
})
export async function copyLink(page: Page) {
  await page.keyboard.press('c')
  await expect(page).toHaveTitle(/^http/)
  await expect(page.locator('#status')).toContainText('Link copied')
  return page.title()
}
