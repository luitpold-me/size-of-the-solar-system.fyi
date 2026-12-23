import { expect, goTo, start, test } from './app.ts'
import { lightAt, noonOf } from './light.ts'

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
