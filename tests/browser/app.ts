import { test as base, expect, type Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import type { Camera } from '../../src/camera.ts'
import type { Vec3 } from '../../src/ephemeris.ts'
import type { Placement } from '../../src/labels.ts'
import type { SolarSystem } from '../../src/system.ts'

declare global {
  interface Window {
    /** Only in development, see the end of `start` in main.ts. */
    app: { camera: Camera; system: SolarSystem; /** Days since J2000. */ t: number; places: Placement[]; belts: { clouds: { at: number }[] }; select(id: BodyId): void; setTime(t: number): void; eye(): Vec3 }
  }
}

export { expect }

/** Every test fails on an error or a warning in the console, whatever else it looks at. */
export const test = base.extend<{ quiet: string[] }>({
  quiet: [async ({ page }, use) => {
    const heard: string[] = []
    page.on('pageerror', (e) => heard.push(e.message))
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) heard.push(m.text()) })
    await use(heard)
    expect(heard).toEqual([])
  }, { auto: true }],
})

export async function start(page: Page, mode?: 'free' | 'iso') {
  await page.goto('/')
  await page.waitForFunction(() => window.app)
  if (mode) await page.keyboard.press(mode === 'free' ? '3' : '2')
  await frames(page)
}

/** Let the page draw. Motion is reduced in tests, so most things are in place after a few frames. */
export const frames = (page: Page, count = 8) => page.evaluate(async (n) => {
  for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
}, count)

export async function goTo(page: Page, id: BodyId) {
  await page.evaluate((id) => window.app.select(id), id)
  await expect.poll(async () => {
    const before = await eyeFrom(page, id)
    await frames(page, 4)
    return length(sub(await eyeFrom(page, id), before)) / length(before)
  }).toBeLessThan(1e-3)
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

export const title = (page: Page) => page.locator('#panel h1')
export const length = (v: Vec3) => Math.hypot(...v)
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
