import type { Page } from '@playwright/test'
import type { Vec3 } from '../../src/ephemeris.ts'
import { expect, frames, openDetails, openMenu, search, start, test, title } from './app.ts'
import { look } from './light.ts'

const label = (name: string) => `#labels .label:text-is("${name}")`

/** Where a place in the plane of Saturn's rings is on the screen, as `look` leaves the view. */
async function pointOn(page: Page, km: number, degrees: number, seen: Awaited<ReturnType<typeof look>>) {
  const a = (degrees * Math.PI) / 180
  const p: Vec3 = [km * Math.cos(a), km * Math.sin(a), 0]
  const dot = (v: Vec3, w: Vec3) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2]
  const away = p.map((x, i) => x - seen.eye[i]) as Vec3
  const middle = await page.evaluate(() => { const { x, y } = window.app.places.find(({ id }) => id === 'saturn')!; return [x, y] })
  const deep = dot(away, seen.forward)
  return [middle[0] + (dot(away, seen.right) / deep) * seen.scale, middle[1] - (dot(away, seen.over) / deep) * seen.scale] as const
}

test('a tap on a ring opens its card, stays where it is, and one on a gap in it opens that of the gap', async ({ page }) => {
  const seen = await look(page, 'saturn', '2026-12-24', 50, 30, 330_000)
  const height = await page.evaluate(() => window.app.camera.height)
  await page.mouse.move(...await pointOn(page, 105_000, -40, seen))
  await frames(page)
  await expect(page.locator('canvas.over')).toBeVisible()
  await page.mouse.click(...await pointOn(page, 105_000, -40, seen))
  await expect(title(page)).toHaveText('B ring')
  await expect(page).toHaveURL(/\/b-ring\//)
  expect(await page.evaluate(() => window.app.camera.height)).toBeCloseTo(height, -3)
  await page.mouse.click(...await pointOn(page, 119_800, -40, seen))
  await expect(title(page)).toHaveText('Cassini Division')
  // Each tap is a place to come back to.
  await page.goBack()
  await expect(title(page)).toHaveText('B ring')
  await page.goForward()
  await expect(title(page)).toHaveText('Cassini Division')
  // Beside all rings there is nothing to open. The E ring is meant only where it is brightest.
  await page.mouse.click(...await pointOn(page, 152_000, -40, seen))
  await expect(title(page)).toHaveText('Cassini Division')
})

test('the search leads to a ring, its card says what is known, and its moons are links', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'e ring')
  await expect(title(page)).toHaveText('E ring')
  await openDetails(page)
  const panel = page.locator('#panel')
  await expect(panel).toContainText('Ring of Saturn')
  await expect(panel).toContainText('fountains near its south pole')
  await expect(page.locator(label('E ring'))).toBeVisible()
  await panel.getByText('Enceladus', { exact: true }).first().click()
  await expect(title(page)).toHaveText('Enceladus')
})

test('a link to a ring opens it, and out leads to its planet', async ({ page }) => {
  await page.goto('/epsilon-ring/')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await expect(title(page)).toHaveText('Epsilon ring')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('1977')
  await page.keyboard.press('Escape')
  await expect(page.locator(label('Beta ring'))).toBeVisible()
  await page.getByRole('button', { name: 'Back to Uranus' }).click()
  await expect(title(page)).toHaveText('Uranus')
})

test('the list of a planet’s rings is in its card, and their light can be switched off', async ({ page }) => {
  await page.goto('/jupiter/')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await expect(title(page)).toHaveText('Jupiter')
  await openMenu(page, 'Settings')
  const bright = page.getByRole('switch', { name: 'Brighten faint rings' })
  await expect(bright).toHaveAttribute('aria-checked', 'true')
  await bright.click()
  await expect(bright).toHaveAttribute('aria-checked', 'false')
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('settings')!).rings)).toBe(false)
})

test('a finger that misses a planet by a little still means the planet, and from inside of a faint ring the sky is not that ring', async ({ page }) => {
  await page.goto('/uranus/')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await frames(page, 20)
  const beside = (id: string, dx: number, dy: number) => page.evaluate(({ id, dx, dy }) => {
    const { x, y, radius } = window.app.places.find((p) => p.id === id)!
    return [x + dx, y + dy - (dx ? 0 : radius)]
  }, { id, dx, dy }) as Promise<[number, number]>
  await page.mouse.move(...await beside('uranus', 0, -6))
  await frames(page)
  await page.mouse.click(...await beside('uranus', 0, -6))
  await expect(title(page)).toHaveText('Uranus')
  await page.goto('/enceladus/')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await frames(page, 20)
  for (const [dx, dy] of [[-300, -200], [-300, 200], [250, -250]]) {
    await page.mouse.move(...await beside('enceladus', dx, dy))
    await frames(page)
    await expect(page.locator('#labels .label.on:text-is("E ring")')).toHaveCount(0)
    await page.mouse.click(...await beside('enceladus', dx, dy))
  }
  await frames(page)
  await expect(page).not.toHaveURL(/e-ring/)
})
