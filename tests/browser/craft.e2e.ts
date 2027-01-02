import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { brightness, expect, frames, goTo, place, start, test } from './app.ts'

const up = (page: Page) => page.locator('#panel .path')
const height = (page: Page) => page.evaluate(() => window.app.camera.height)
/** From the eye to its middle, km. */
const distance = (page: Page, id: BodyId) => page.evaluate((id) => {
  const [eye, place] = [window.app.eye(), window.app.system.position(id, window.app.t)]
  return Math.hypot(...eye.map((x, i) => x - place[i]))
}, id)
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

test('a spacecraft is seen up close first, and a button leads to its path and back', async ({ page }) => {
  const models: string[] = []
  page.on('request', (r) => { if (isModel(new URL(r.url()))) models.push(/craft-([a-z]+)/.exec(r.url())![1]) })
  await start(page, 'free')
  await goTo(page, 'jupiter')
  expect(models).toEqual([])
  await goTo(page, 'voyager1')
  await expect(up(page)).toHaveText('Show its path', { useInnerText: true })
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  await expect.poll(() => models).toEqual(['voyager'])
  // Its white antenna faces Earth, and so nearly the Sun.
  await lookFrom(page, 'voyager1', 'earth')
  await expect.poll(async () => (await lightOn(page, 'voyager1', [[0.9, 0.9, 1]]))[0], { timeout: 15_000 }).toBeGreaterThan(120)
  await up(page).click()
  await expect(up(page)).toHaveText('Up close', { useInnerText: true })
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeGreaterThan(1e7)
  await up(page).click()
  await expect(up(page)).toHaveText('Show its path', { useInnerText: true })
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  // Its twin looks the same.
  await goTo(page, 'voyager2')
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  await lookFrom(page, 'voyager2', 'earth')
  await expect.poll(async () => (await lightOn(page, 'voyager2', [[0.9, 0.9, 1]]))[0], { timeout: 15_000 }).toBeGreaterThan(120)
  expect(models).toEqual(['voyager'])
})

const DATES: [BodyId, string, string][] = [
  ['pioneer10', 'pioneer', '1973-12-04'], ['newhorizons', 'newhorizons', '2015-07-14'], ['galileo', 'galileo', '1995-07-01'], ['junocraft', 'juno', '2020-01-01'], ['ulysses', 'ulysses', '1995-03-13'], ['clipper', 'clipper', '2026-10-15'],
  ['parker', 'parker', '2024-12-24'], ['messenger', 'messenger', '2005-07-01'], ['dart', 'dart', '2022-09-26'], ['juice', 'juice', '2026-12-28'], ['bepicolombo', 'bepicolombo', '2021-10-01'], ['solarorbiter', 'solarorbiter', '2025-03-31'], ['hera', 'hera', '2025-08-10'], ['webb', 'webb', '2026-12-28'],
]
for (const [id, model, date] of DATES) test(`the model of ${id} comes, with the parts and the turned panels of its time`, async ({ page }) => {
  const models: string[] = []
  page.on('response', (r) => { if (r.ok() && isModel(new URL(r.url()))) models.push(/craft-([a-z]+)/.exec(r.url())![1]) })
  await start(page, 'free')
  await page.evaluate((date) => window.app.setTime(Date.parse(date) / 864e5 - 10957.5), date)
  await goTo(page, id)
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  await expect.poll(() => models, { timeout: 15_000 }).toEqual([model])
  // Its sunlit side hides the dark sky.
  await lookFrom(page, id, 'sun')
  await expect.poll(async () => (await lightOn(page, id, [[0, 0, 0]]))[0], { timeout: 15_000 }).toBeGreaterThan(10)
})

test('others have no such button', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'roadster')
  await expect(page.locator('#panel .details')).toBeVisible()
  await expect(up(page)).toHaveCount(0)
})

test('parts of a spacecraft throw shadows on others', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false, orbits: false, band: false })))
  await start(page, 'free')
  // Cassini had just turned its antenna to Earth, and the Sun stood 20° beside it. So the small mirror in front of the dish throws its shadow to one side.
  await page.evaluate(() => window.app.setTime(50))
  await goTo(page, 'cassini')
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

test('the side of Webb that faces the Sun is lit', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false, orbits: false, band: false })))
  await start(page, 'free')
  await goTo(page, 'webb')
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeLessThan(0.1)
  await lookFrom(page, 'webb', 'sun')
  // The wings of its sunshield are thin sheets, which must not take themselves for something in their way.
  await expect.poll(async () => Math.min(...await lightOn(page, 'webb', [[0.8, -3, -2.5], [-1.2, -3, -2.5], [1, -2.6, -2.5], [-1.5, -2.6, -2.5]])), { timeout: 30_000 }).toBeGreaterThan(90)
})

test('a model that takes its time says so, until it is there', async ({ page }) => {
  let go = () => {}
  const wait = new Promise<void>((done) => { go = done })
  await page.route(isModel, async (route) => { await wait; await route.continue() })
  await start(page, 'free')
  await goTo(page, 'webb')
  await expect(page.locator('#status.on')).toHaveText('Loading the model of James Webb')
  go()
  await expect(page.locator('#status.on')).toHaveCount(0, { timeout: 5_000 })
})

test('a model that does not arrive says so, and leaves the path to look at', async ({ page, quiet }) => {
  await page.route(isModel, (r) => r.fulfill({ status: 500 }))
  await start(page, 'free')
  await page.evaluate(() => window.app.setTime(3500))
  await goTo(page, 'cassini')
  await expect(page.locator('#status')).toHaveText('The model of Cassini could not be loaded.')
  // There is nothing to see up close, but its path is there, now and the next time.
  await expect.poll(() => height(page), { timeout: 15_000 }).toBeGreaterThan(1e3)
  await expect(up(page)).toHaveText('Up close', { useInnerText: true })
  await goTo(page, 'saturn')
  await goTo(page, 'cassini')
  await expect(up(page)).toHaveText('Up close', { useInnerText: true })
  // Once it can be loaded, the button leads there.
  await page.unroute(isModel)
  await up(page).click()
  await expect.poll(async () => (await lightOn(page, 'cassini', [[0, 0, 0]]))[0], { timeout: 30_000 }).toBeGreaterThan(10)
  expect(quiet.splice(0).length).toBeGreaterThan(0)
})

test('no planet takes the view away from a spacecraft', async ({ page }) => {
  await start(page, 'free')
  // Webb within reach of Earth's gravity, Voyager 1 beside Jupiter, and Cassini closer to Saturn than anybody else may come.
  for (const [id, date, way] of [['webb', '2026-10-13T00:00Z', 'orbit'], ['voyager1', '1979-03-05T12:04Z', 'path'], ['cassini', '2017-09-15T10:28Z', 'orbit']] as const) {
    await page.evaluate((t) => { window.app.select('sun'); window.app.setTime(t) }, Date.parse(date) / 864e5 - 10957.5)
    await goTo(page, id)
    await frames(page, 8)
    expect(await distance(page, id), id).toBeLessThan(0.1)
    // Voyager 1 only passes.
    await expect(up(page).last()).toHaveText(`Show its ${way}`, { useInnerText: true })
  }
})

test('a spacecraft turns with the hand, however close it is', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'webb')
  await expect.poll(() => distance(page, 'webb'), { timeout: 15_000 }).toBeLessThan(0.1)
  await page.evaluate(() => window.app.camera.flyTo(0.0075))
  await frames(page, 3)
  const yaw = () => page.evaluate(() => window.app.camera.yaw)
  const before = await yaw()
  await page.mouse.move(500, 250)
  await page.mouse.down()
  await page.mouse.move(700, 250, { steps: 4 })
  await page.mouse.up()
  await frames(page, 2)
  expect(Math.abs(await yaw() - before)).toBeGreaterThan(0.5)
})

test('nobody gets inside of a spacecraft', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'voyager1')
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
