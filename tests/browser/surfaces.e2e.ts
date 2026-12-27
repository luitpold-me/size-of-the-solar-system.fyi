import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { brightness, expect, goTo, start, test } from './app.ts'
import { lightAt, noonOf } from './light.ts'

test('the largest group of sunspots is where NOAA saw it, and other stars have none', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'sun')
  await expect.poll(async () => (await lightAt(page, 'sun', 348, -19)) / (await lightAt(page, 'sun', 348, 40))).toBeLessThan(0.97)
  await goTo(page, 'star-proximacentauri')
  expect((await lightAt(page, 'star-proximacentauri', 348, -19)) / (await lightAt(page, 'star-proximacentauri', 348, 40))).toBeCloseTo(1, 2)
})

test('at midnight the cities of India outshine the bright sand of the Sahara, but only while night sides are brightened', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const [india, sahara] = [[78, 26], [15, 23]] as const
  const see = async ([east, north]: readonly [number, number], hour: number) => {
    const noon = await noonOf(page, 'earth')
    await page.evaluate((days) => window.app.setTime(window.app.t + days), ((((noon - east + (hour - 12) * 15) % 360) + 360) % 360) / 360)
    return lightAt(page, 'earth', east, north)
  }
  expect(await see(sahara, 12)).toBeGreaterThan(await see(india, 12))
  await expect.poll(async () => (await see(india, 0)) / (await see(sahara, 0))).toBeGreaterThan(1.2)
  await page.evaluate(() => localStorage.setItem('settings', JSON.stringify({ intro: false, night: false })))
  await start(page, 'free')
  await goTo(page, 'earth')
  expect(await see(india, 0)).toBeLessThan(4)
})

test('the dark side of Iapetus leads the way around Saturn', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'iapetus')
  const light: Record<string, number> = {}
  for (const [name, east] of [['leading', 270], ['trailing', 90]] as const) {
    // Turn time until the Sun stands above this side. Its day lasts 79 days.
    const off = (((east - (await noonOf(page, 'iapetus'))) % 360) + 360) % 360
    await page.evaluate((days) => window.app.setTime(window.app.t + days), ((360 - off) / 360) * 79.33)
    const left = Math.abs((((await noonOf(page, 'iapetus')) - east + 540) % 360) - 180)
    expect(left).toBeLessThan(10)
    light[name] = await lightAt(page, 'iapetus', east, 0)
  }
  expect(light.trailing).toBeGreaterThan(light.leading * 1.8)
})

/** Lets time pass until the Sun stands above this longitude of a body that turns once in so many days. */
const shine = async (page: Page, id: BodyId, east: number, days: number) => {
  const off = (((((await noonOf(page, id)) - east) % 360) + 360) % 360) / 360
  await page.evaluate((days) => window.app.setTime(window.app.t + days), off * days)
}

/** How light the floor of Stickney is, 9 km wide on Phobos, at noon and while the Sun stands 20 degrees high. */
const stickney = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, night: false })))
  await start(page, 'free')
  await goTo(page, 'phobos')
  const light: number[] = []
  for (const away of [0, 70]) {
    await shine(page, 'phobos', 311 + away, 0.3189)
    await page.waitForLoadState('networkidle')
    light.push(await lightAt(page, 'phobos', 311, 1))
  }
  expect(light[0]).toBeGreaterThan(40)
  return light[1] / light[0]
}

test('the largest crater of Phobos lies in the shadow of its own rim while the Sun is low', async ({ page }) => {
  expect(await stickney(page)).toBeLessThan(0.1)
})

test('a shape that does not arrive says so, and the body stays smooth', async ({ page, quiet }) => {
  await page.route((url) => /shape-phobos[^/]*\.bin$/.test(url.pathname) && !/[?&](url|import)/.test(url.search), (r) => r.fulfill({ status: 500 }))
  await start(page, 'free')
  await goTo(page, 'phobos')
  await expect(page.locator('#status')).toHaveText('The shape of Phobos could not be loaded.')
  expect(await stickney(page)).toBeGreaterThan(0.4)
  quiet.length = 0
})

for (const [name, width, height, size] of [['a desktop', 1200, 800, 4096], ['a phone', 390, 844, 2048]] as const) {
  test(`${name} loads the small map first, then the one of ${size} pixels, and no other`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const asked: string[] = []
    page.on('request', (r) => { asked.push(...(r.url().match(/(?<=ganymede-)\d+(?=\.webp$)/) ?? [])) })
    await start(page, 'free')
    await goTo(page, 'ganymede')
    await lightAt(page, 'ganymede', 0, 0)
    await expect.poll(() => asked).toEqual(['1024', String(size)])
  })
}

test('only the corners of the picture are darker, and the options turn that off', async ({ page }) => {
  // Nothing but the bright middle of the Sun, from close up.
  const bright = async () => {
    await page.goto('about:blank')
    await page.goto('/#at=sun&view=free&km=250000&turn=60,10&time=2024-05-30T12:00:00Z&paused&card=sun')
    await page.waitForFunction(() => window.app?.places.length)
    await page.waitForLoadState('networkidle')
    await page.keyboard.press('u')
    await expect(page.locator('#bar')).toBeHidden()
    await page.waitForTimeout(500)
    return brightness(page, [[600, 400], [600, 60], [280, 400], [900, 560], [4, 4], [1195, 4], [4, 795], [1195, 795]])
  }
  const faded = await bright()
  await page.evaluate(() => localStorage.setItem('settings', '{"intro":false,"corners":false}'))
  const plain = await bright()
  const share = faded.map((x, i) => x / plain[i])
  expect(Math.min(...plain)).toBeGreaterThan(150)
  for (const x of share.slice(0, 4)) expect(x).toBeGreaterThan(0.96)
  for (const x of share.slice(4)) expect(Math.abs(x - 0.7)).toBeLessThan(0.04)
})
