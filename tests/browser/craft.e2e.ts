import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { brightness, expect, frames, goTo, place, start, test } from './app.ts'

const up = (page: Page) => page.locator('#title .up')
const height = (page: Page) => page.evaluate(() => window.app.camera.height)
const isModel = (url: URL) => /craft-[a-z]+[^/]*\.bin$/.test(url.pathname) && !/[?&](url|import)/.test(url.search)
/** How bright it is at some places on a spacecraft, in meters along its own axes: x, y, and z, to which its antenna points. */
const lightOn = async (page: Page, id: BodyId, spots: [number, number, number][]) => {
  const { x, y } = await place(page, id)
  return brightness(page, await page.evaluate(async ({ id, spots, x, y }) => {
    const { app } = window
    const { axesOf } = await import('/src/rotation.ts' as string) as typeof import('../../src/rotation.ts')
    const axes = axesOf(id, app.t, app.system)
    const { right, up, forward } = app.camera.basis()
    const perKm = innerHeight / app.camera.height
    return spots.map((spot): [number, number] => {
      const p = [0, 1, 2].map((c) => spot.reduce((sum, m, axis) => sum + (m / 1000) * axes[axis][c], 0))
      const along = (way: number[]) => p.reduce((sum, a, c) => sum + a * way[c], 0)
      const near = perKm / (1 + along(forward) * app.camera.k)
      return [x + along(right) * near, y - along(up) * near]
    })
  }, { id, spots, x, y }))
}
/** Looks at it along one of the axes that it is drawn with, from a distance at which it fills the view. */
const lookFrom = async (page: Page, id: BodyId, to: 'sun' | 'earth', behind = false) => {
  await page.evaluate(([id, to, behind]) => {
    const { app } = window
    const way = app.system.position(to as BodyId, app.t).map((x, i) => (x - app.system.position(id as BodyId, app.t)[i]) * (behind ? -1 : 1))
    app.camera.yaw = Math.atan2(way[1], way[0])
    app.camera.pitch = Math.asin(way[2] / Math.hypot(...way))
  }, [id, to, behind] as const)
  await frames(page)
}

test('a spacecraft is loaded when somebody comes close, and a button leads there and back', async ({ page }) => {
  const models: string[] = []
  page.on('request', (r) => { if (isModel(new URL(r.url()))) models.push(/craft-([a-z]+)/.exec(r.url())![1]) })
  await start(page, 'free')
  await goTo(page, 'voyager1')
  const far = await height(page)
  expect(far).toBeGreaterThan(1e7)
  expect(models).toEqual([])
  await expect(up(page)).toHaveText('Up close')
  await up(page).click()
  await expect(up(page)).toHaveText('Its path')
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  await expect.poll(() => models).toEqual(['voyager'])
  // Its white antenna faces Earth, and so nearly the Sun.
  await lookFrom(page, 'voyager1', 'earth')
  await expect.poll(async () => (await lightOn(page, 'voyager1', [[0.9, 0.9, 1]]))[0], { timeout: 15_000 }).toBeGreaterThan(120)
  await up(page).click()
  await expect(up(page)).toHaveText('Up close')
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeGreaterThan(1e7)
  // Its twin looks the same.
  await goTo(page, 'voyager2')
  await up(page).click()
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  await lookFrom(page, 'voyager2', 'earth')
  await expect.poll(async () => (await lightOn(page, 'voyager2', [[0.9, 0.9, 1]]))[0], { timeout: 15_000 }).toBeGreaterThan(120)
  expect(models).toEqual(['voyager'])
})

test('others have no such button', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'newhorizons')
  await expect(page.locator('#title .details')).toBeVisible()
  await expect(up(page)).toHaveCount(0)
})

test('parts of a spacecraft throw shadows on others', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false, orbits: false, band: false })))
  await start(page, 'free')
  // Cassini had just turned its antenna to Earth, and the Sun stood 20° beside it. So the small mirror in front of the dish throws its shadow to one side.
  await page.evaluate(() => window.app.setTime(50))
  await goTo(page, 'cassini')
  await up(page).click()
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  // Close enough that the shadow is wider than the few pixels that are read at once.
  await page.evaluate(() => window.app.camera.flyTo(0.009))
  await lookFrom(page, 'cassini', 'earth')
  const [x, y, z] = await page.evaluate(async () => {
    const { app } = window
    const { axesOf } = await import('/src/rotation.ts' as string) as typeof import('../../src/rotation.ts')
    const place = app.system.position('cassini', app.t)
    return axesOf('cassini', app.t, app.system).map((axis) => -axis.reduce((sum, a, c) => sum + a * place[c], 0) / Math.hypot(...place))
  })
  expect(Math.hypot(x, y) / z).toBeGreaterThan(0.25)
  // On the dish, just beside the mirror in front of it.
  const row = (side: number) => [0.35, 0.4, 0.45, 0.5].map((m): [number, number, number] => [(-side * m * x) / Math.hypot(x, y), (-side * m * y) / Math.hypot(x, y), 1])
  const ratio = async () => {
    const [shaded, lit] = [await lightOn(page, 'cassini', row(1)), await lightOn(page, 'cassini', row(-1))]
    return Math.min(...lit) > 60 ? Math.min(...shaded) / Math.min(...lit) : 1
  }
  await expect.poll(ratio, { timeout: 30_000 }).toBeLessThan(0.6)
})

test('a model that does not arrive says so', async ({ page, quiet }) => {
  await page.route(isModel, (r) => r.fulfill({ status: 500 }))
  await start(page, 'free')
  await page.evaluate(() => window.app.setTime(3500))
  await goTo(page, 'cassini')
  await up(page).click()
  await expect(page.locator('#status')).toHaveText('The model of Cassini could not be loaded.')
  expect(quiet.splice(0).length).toBeGreaterThan(0)
})

test('nobody gets inside of a spacecraft', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'voyager1')
  await up(page).click()
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  const { x, y } = await place(page, 'voyager1')
  await page.mouse.move(x, y)
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, -600)
    await frames(page, 3)
  }
  const away = await page.evaluate(() => Math.hypot(...window.app.eye().map((x, i) => x - window.app.system.position('voyager1', window.app.t)[i])))
  // Its antenna is 1.8 m from the middle to the rim. The places are good to a few millimeters out there.
  expect(away).toBeGreaterThan(0.0023)
  expect(away).toBeLessThan(0.006)
})
