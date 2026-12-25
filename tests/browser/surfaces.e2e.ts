import { expect, goTo, start, test } from './app.ts'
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
  await page.reload()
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
