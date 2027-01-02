import type { Page } from '@playwright/test'
import { expect, frames, openMenu, search, start, test, title } from './app.ts'

const MOON = (n: number) => `/l${n}-of-earth-and-the-moon/`
const SUN = (n: number) => `/l${n}-of-the-sun-and-earth/`
const label = (page: Page, name: string) => page.locator(`#labels .label.empty.seen:has-text("${name}")`)
const open = async (page: Page, path: string) => {
  await page.goto(path)
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await frames(page, 20)
}
const where = (page: Page, id: string) => page.evaluate((id) => { const { x, y } = window.app.places.find((p) => p.id === id)!; return { x, y } }, id)
const crosses = (page: Page) => page.locator('#labels .cross').evaluateAll((all) => all.filter((el) => (el as SVGElement).style.display !== 'none').length)

test('the card of an empty spot says that nothing is there, and leads to all five and to who circles it', async ({ page }) => {
  await open(page, SUN(2))
  const panel = page.locator('#panel')
  await expect(title(page)).toHaveText('L2')
  await expect(panel).toContainText('Empty spot beyond Earth')
  await expect(panel).toContainText('Nothing is here.')
  await expect(panel).toContainText('James Webb')
  await panel.getByRole('button', { name: 'Lagrange points', exact: true }).click()
  await expect(title(page)).toHaveText('Lagrange points')
  await expect(panel).toContainText('The Sun and Earth')
  await expect(page).toHaveURL(/lagrange-points-of-the-sun-and-earth/)
  await panel.getByRole('button', { name: 'L4', exact: true }).click()
  await expect(title(page)).toHaveText('L4')
  await page.goBack()
  await expect(title(page)).toHaveText('Lagrange points')
})

test('all five have a cross and a name while one is chosen, and the layer shows them from the start', async ({ page }) => {
  await start(page)
  expect(await crosses(page)).toBe(0)
  await open(page, '/lagrange-points-of-earth-and-the-moon/')
  expect(await crosses(page)).toBe(5)
  await expect(label(page, 'L2')).toContainText('Empty spot')
  await open(page, '/moon/')
  expect(await crosses(page)).toBe(0)
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Lagrange points' }).click()
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.app.camera.flyTo(1.6e6))
  await frames(page, 20)
  // Never those of both pairs at once, because they have the same names.
  await expect.poll(() => crosses(page)).toBe(5)
  await page.evaluate(() => window.app.camera.flyTo(8e8))
  await frames(page, 20)
  await expect.poll(() => page.evaluate(() => window.app.places.filter(({ id, visible }) => visible && /^(sun|moon)-l/.test(id)).map(({ id }) => id).sort())).toEqual(['sun-l1', 'sun-l2', 'sun-l3', 'sun-l4', 'sun-l5'])
})

test('the view turns along with both bodies, so they stay in place', async ({ page }) => {
  await open(page, MOON(1))
  const before = [await where(page, 'moon'), await where(page, 'moon-l4'), await where(page, 'earth')]
  await page.evaluate(() => window.app.setTime(window.app.t + 9))
  await frames(page, 8)
  const after = [await where(page, 'moon'), await where(page, 'moon-l4'), await where(page, 'earth')]
  const spread = Math.hypot(before[0].x - before[2].x, before[0].y - before[2].y)
  // The Moon's distance changes by a tenth, and its orbit is a little tilted.
  before.forEach(({ x, y }, i) => expect(Math.hypot(x - after[i].x, y - after[i].y)).toBeLessThan(0.25 * spread))
})

test('the pulls are arrows that go with a button, and stay on for the next spot', async ({ page }) => {
  await open(page, MOON(1))
  const arrows = page.locator('#labels .pull')
  await expect(arrows.first()).toBeHidden()
  await page.getByRole('button', { name: 'Show the pulls' }).click()
  await frames(page)
  await expect(arrows).toHaveText(['Earth', 'Moon', 'Both together'])
  await expect(arrows.first()).toBeVisible()
  await search(page, 'l2')
  await expect(title(page)).toHaveText('L2')
  await expect(arrows.first()).toBeVisible()
  await page.getByRole('button', { name: 'Hide the pulls' }).click()
  await frames(page)
  await expect(arrows.first()).toBeHidden()
})

test('a stone is followed for a month, ends where it is, and leaves with its card', async ({ page }) => {
  await open(page, MOON(1))
  const from = await page.evaluate(() => window.app.t)
  await page.getByRole('button', { name: 'Let go of a stone' }).click()
  const panel = page.locator('#panel')
  await expect(title(page)).toHaveText('A stone at L1')
  await expect(panel).toContainText('There is no such stone.')
  // With reduced motion, all of it stands there at once.
  await expect(panel).toContainText('Day 30 of 30')
  expect(await page.evaluate(() => window.app.t)).toBeCloseTo(from + 30, 1)
  await expect(page.locator('#craft')).toHaveClass(/on/)
  await panel.getByRole('button', { name: 'Done' }).click()
  await expect(title(page)).toHaveText('L1')
  await frames(page)
  await expect(page.locator('#craft')).not.toHaveClass(/on/)
  // Another time ends it, too.
  await page.getByRole('button', { name: 'Let go of a stone' }).click()
  await expect(title(page)).toHaveText('A stone at L1')
  await page.evaluate((t) => window.app.setTime(t - 5), from)
  await expect(title(page)).toHaveText('L1')
  // And so does another object.
  await page.getByRole('button', { name: 'Let go of a stone' }).click()
  await search(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await frames(page)
  await expect(page.locator('#craft')).not.toHaveClass(/on/)
})

test('only the search leads to the teapot', async ({ page }) => {
  await open(page, SUN(2))
  await expect(page.getByText('teapot')).toHaveCount(0)
  await search(page, 'teapot')
  await expect(title(page)).toHaveText('A teapot at L2')
  await expect(page.locator('#panel')).toContainText('Bertrand Russell')
  await expect(page.locator('#craft')).toHaveClass(/teapot/)
  await expect(page.locator('#craft svg')).toBeVisible()
})

test('nobody can let go of a stone where nothing would happen for years, or where the data ends', async ({ page }) => {
  await open(page, SUN(4))
  await expect(page.getByRole('button', { name: 'Let go of a stone' })).toHaveCount(0)
  await open(page, MOON(2))
  await page.evaluate(() => window.app.setTime(window.app.system.span('moon-l2').end - 5))
  await frames(page)
  await page.getByRole('button', { name: 'Let go of a stone' }).click()
  await expect(page.locator('#status')).toContainText('The data ends too soon')
  await expect(title(page)).toHaveText('L2')
})

test('at the end of its run, the stone waits, and playing on lets it go again', async ({ page }) => {
  await open(page, MOON(1))
  const panel = page.locator('#panel')
  await page.getByRole('button', { name: 'Let go of a stone' }).click()
  await expect(panel).toContainText('Day 30 of 30')
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Play')
  await page.keyboard.press(' ')
  await expect(panel).not.toContainText('Day 30 of 30')
  await expect(title(page)).toHaveText('A stone at L1')
  // Today ends it, and time runs on as it does in reality.
  await page.keyboard.press('n')
  await expect(title(page)).toHaveText('L1')
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Pause')
  // And so does closing its card.
  await page.getByRole('button', { name: 'Let go of a stone' }).click()
  await expect(title(page)).toHaveText('A stone at L1')
  await panel.locator('.close').click()
  await expect(title(page)).toHaveText('L1')
})

test('a reload leads to the spot without the stone', async ({ page }) => {
  await open(page, MOON(2))
  await page.getByRole('button', { name: 'Let go of a stone' }).click()
  await expect(title(page)).toHaveText('A stone at L2')
  // The address is written a moment later.
  await page.waitForTimeout(600)
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await expect(title(page)).toHaveText('L2')
  await expect(page.locator('#craft')).not.toHaveClass(/on/)
  await expect(page.locator('#play')).toHaveAttribute('aria-label', 'Pause')
})

test('the layer rests where only the stars have a date', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, spots: true })))
  await open(page, '/#at=sun&view=free&km=1.3e15&turn=30,20&years=50000&paused')
  await page.evaluate(() => window.app.camera.flyTo(8e8))
  await frames(page, 20)
  expect(await crosses(page)).toBe(0)
  // The same without the years, so that it is the date that keeps them away.
  await open(page, '/sun/')
  await page.evaluate(() => window.app.camera.flyTo(8e8))
  await frames(page, 20)
  // Those close to Earth are in one place with it from here.
  await expect.poll(() => crosses(page)).toBeGreaterThan(2)
})

test('whoever lets go of an empty spot sees no more of it, and only names leave out the crosses', async ({ page }) => {
  await open(page, MOON(4))
  // Not all five have room on the screen.
  expect(await crosses(page)).toBeGreaterThan(2)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect.poll(() => crosses(page)).toBe(0)
  await open(page, '/lagrange-points-of-earth-and-the-moon/')
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Main names only' }).click()
  await frames(page, 20)
  // This is about them, so their names stay, although they are gray.
  await expect(label(page, 'L4')).toBeVisible()
  await page.getByRole('switch', { name: 'Nothing but names' }).click()
  await expect(page.getByRole('switch', { name: 'Lagrange points' })).toBeDisabled()
  await frames(page, 20)
  await expect(label(page, 'L4')).toBeVisible()
  await expect(page.locator('#labels .cross').filter({ visible: true })).toHaveCount(0)
})
