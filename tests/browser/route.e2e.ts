import type { Page } from '@playwright/test'
import { expect, frames, openDetails, place, search, start, test } from './app.ts'

const DAY = Date.UTC(2026, 11, 24) / 864e5 - 10957.5
/** The sentence stays where it is while the speeds or the search are open beside it. */
const title = (page: Page) => page.locator('#panel h1')
const word = (page: Page, name: string) => page.locator('#panel .word', { hasText: name })
const button = (page: Page, name: string) => page.locator('#panel').getByRole('button', { name, exact: true })
const strip = (page: Page) => page.getByRole('slider', { name: 'Where you are on the way' })
/** From the card of something, as most people get there. */
async function plan(page: Page, name = 'saturn') {
  await start(page, 'free')
  await page.evaluate((t) => window.app.setTime(t), DAY)
  await search(page, name)
  await openDetails(page)
  await page.locator('#panel').getByRole('button', { name: 'Plan a route' }).click()
  await frames(page)
}
/** Whether something is in the free part of the window, where nothing covers it. */
async function inView(page: Page, id: string) {
  const { x, y } = await place(page, id as 'sun')
  const { width, height } = page.viewportSize()!
  const top = await page.locator('#panel').evaluate((el) => el.getBoundingClientRect().top)
  return x > 0 && x < width && y > 0 && y < (width < 941 ? top : height)
}

test('the words of the sentence are its controls', async ({ page }) => {
  await plan(page)
  await expect(title(page)).toHaveText('Walking from Earth to Saturn takes 31,600 years.')
  await expect(page.locator('#panel')).toContainText('1.385 billion km in a straight line, if nothing moved.')
  for (const id of ['earth', 'saturn']) expect(await inView(page, id), id).toBe(true)
  // How fast.
  await word(page, 'Walking').click()
  await page.locator('#panel').getByRole('button', { name: /By motorbike/ }).click()
  await expect(title(page)).toHaveText(/^Riding a motorbike\sfrom Earth\sto Saturn\stakes 2,630 years\.$/)
  // Where to.
  await word(page, 'Saturn').click()
  await page.keyboard.type('uranus')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText(/^Riding a motorbike\sfrom Earth\sto Uranus\stakes \d,\d\d0 years\.$/)
  // Where from, and what is already at the other end changes places.
  await word(page, 'Earth').click()
  await page.keyboard.type('uranus')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText(/^Riding a motorbike\sfrom Uranus\sto Earth\stakes/)
  await button(page, 'Swap').click()
  await expect(title(page)).toHaveText(/^Riding a motorbike\sfrom Earth\sto Uranus\stakes/)
})

test('only places can be picked, and no region or picture in the sky', async ({ page }) => {
  await plan(page)
  await word(page, 'Saturn').click()
  await page.keyboard.type('orion')
  await expect(page.locator('#search')).not.toContainText('Constellation')
  for (let i = 0; i < 2; i++) await page.keyboard.press('Escape')
  await expect(title(page)).toContainText('from Earth to Saturn')
})

test('closest and farthest are dates to go to, and back', async ({ page }) => {
  await plan(page, 'mars')
  const near = page.getByRole('button', { name: /^Closest/ })
  await expect(near).toContainText(/55\.\d+ million km/)
  await near.click()
  await expect(page.locator('#panel')).toContainText(/55\.\d+ million km in a straight line/)
  await expect(near).toHaveAttribute('aria-pressed', 'true')
  await frames(page)
  for (const id of ['earth', 'mars']) expect(await inView(page, id), id).toBe(true)
  await page.getByRole('button', { name: /^Farthest/ }).click()
  await expect(page.locator('#panel')).toContainText(/40\d\.?\d* million km in a straight line/)
  // Today keeps its place on the line, and leads back.
  const today = page.locator('#panel .today')
  const [mark, line, now] = await Promise.all(['.rail > i:not(.tick)', '.rail', '.rail > .tick'].map((part) => page.locator(`#panel ${part}`).evaluate((el) => el.getBoundingClientRect().right)))
  expect(Math.abs(mark - line)).toBeLessThan(2)
  expect(now).toBeLessThan(line - 20)
  await expect(today).toHaveAttribute('aria-pressed', 'false')
  await today.click()
  await expect(today).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#panel')).not.toContainText(/40\d\.?\d* million km in a straight line/)
})

test('the line at the lower edge is the way, by keyboard and by hand', async ({ page }) => {
  await plan(page)
  await strip(page).focus()
  await expect(strip(page)).toHaveAttribute('aria-valuenow', '0.00')
  await page.keyboard.press('End')
  await expect(page.locator('#panel')).toContainText('You have arrived.')
  await page.keyboard.press('Home')
  const box = (await strip(page).boundingBox())!
  await page.mouse.move(box.x + 3, box.y + 10)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 10, { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('#panel')).toContainText(/15,800 years on foot: 692 million km done, 692 million km to go\./)
  await expect(page.locator('#panel')).toContainText(/Jupiter/)
  await expect(page.locator('#craft')).toBeVisible()
})

test('a link, the history, and the address lead to the same route', async ({ page }) => {
  await plan(page)
  await word(page, 'Walking').click()
  await page.locator('#panel').getByRole('button', { name: /At light speed/ }).click()
  await expect(title(page)).toHaveText(/^Traveling at light speed/)
  // Another goal is another place, and so is another thing.
  await button(page, 'Swap').press('Enter')
  await expect(title(page)).toHaveText(/^Traveling at light speed\sfrom Saturn\sto Earth/)
  await expect(button(page, 'Swap')).toBeFocused()
  await page.goBack()
  await expect(title(page)).toHaveText(/^Traveling at light speed\sfrom Earth\sto Saturn/)
  await page.evaluate(() => window.app.select('mars'))
  await expect(title(page)).toHaveText('Mars')
  await page.goBack()
  await expect(title(page)).toHaveText(/^Traveling at light speed\sfrom Earth\sto Saturn/)
  // Without the history, which would bring back that one.
  await page.goto('about:blank')
  await page.goto('/route/')
  await expect(title(page)).toHaveText(/^Walking\sfrom Earth\sto Uranus\stakes 6\d,\d00 years\.$/)
  await page.goto('/#at=sun&view=free&km=5e9&turn=1,40&route=star-sirius&goal=titan&pace=parker&along=0.5')
  await expect(title(page)).toHaveText(/^Flying like Parker Solar Probe\sfrom Sirius\sto Titan\stakes 13,\d00 years\.$/)
  await expect(page.locator('#panel')).toContainText('The line crosses orbits of planets only in the last')
})

test('a link shows the view that was shared, and only the whole way where it was that', async ({ page }) => {
  const height = () => page.evaluate(() => window.app.camera.height)
  await page.goto('/#at=mars&view=free&km=20000&turn=1,40&route=earth&goal=uranus&pace=foot')
  await expect(title(page)).toContainText('from Earth to Uranus')
  await frames(page, 20)
  expect(await height()).toBeLessThan(30000)
  await page.goto('about:blank')
  await page.goto('/#at=sun&view=free&km=20000&turn=1,40&route=earth&goal=uranus&pace=foot&whole')
  await expect(title(page)).toContainText('from Earth to Uranus')
  await expect.poll(height).toBeGreaterThan(1e9)
  // Back to it, it still follows both ends.
  await page.evaluate(() => window.app.select('mars'))
  await expect(title(page)).toHaveText('Mars')
  await page.goBack()
  await page.getByRole('button', { name: /^Farthest/ }).click()
  await frames(page, 20)
  for (const id of ['earth', 'uranus']) await expect.poll(() => inView(page, id), { message: id }).toBe(true)
})

test('a link to a way that has an end without data says why', async ({ page }) => {
  await page.goto('/#at=sun&view=free&km=5e9&turn=1,40&route=earth&goal=cassini&pace=foot')
  await expect(page.locator('#status')).toContainText('September 15, 2017')
})

test('the button goes along the way by itself, and a real flight takes its place', async ({ page }) => {
  await plan(page, 'mars')
  await button(page, 'Travel').click()
  await expect(button(page, 'Pause')).toBeVisible()
  await expect(page.locator('#panel')).toContainText(/ in 15 seconds\./)
  await expect(page.locator('#panel')).toContainText(/on foot: .* to go/)
  await button(page, 'Pause').click()
  await expect(button(page, 'Travel')).toBeVisible()
  await button(page, 'Travel').click()
  await page.locator('#panel summary', { hasText: 'Compare all speeds' }).click()
  await page.getByRole('button', { name: 'Watch this flight' }).click()
  await expect(page.locator('#panel')).toContainText('if nothing moved')
  await expect(button(page, 'Pause')).toHaveCount(0)
})

test('the clock stops where one of them has no data', async ({ page }) => {
  await plan(page, 'new horizons')
  await expect(title(page)).toContainText('to New Horizons takes')
  await page.evaluate(() => window.app.setTime(-5000))
  await expect(page.locator('#clock')).toContainText('2006')
  await expect(page.locator('#clock')).toContainText('Paused')
  await expect(page.locator('#status')).toContainText('New Horizons')
  await expect(title(page)).toContainText('to New Horizons takes')
  // Mir has a gap of nine days, and the clock stops right before it.
  await page.evaluate(() => window.app.select('sun'))
  await expect(title(page)).toHaveText('Sun')
  await page.evaluate(() => window.app.setTime(Date.UTC(1987, 1, 15) / 864e5 - 10957.5))
  await page.evaluate(() => window.app.select('mir' as 'iss'))
  await openDetails(page)
  await page.locator('#panel').getByRole('button', { name: 'Plan a route' }).click()
  await page.evaluate(() => window.app.setTime(Date.UTC(1987, 1, 24) / 864e5 - 10957.5))
  await expect(page.locator('#clock')).toContainText('Feb 20, 1987')
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true })
  for (const [lang, said, far] of [['en', 'Walking from Earth to Saturn', '1.385 billion km in'], ['de', 'Zu Fuß dauert es von der Erde zum Saturn', '1,385 Mrd. km auf'], ['vi', 'Đi bộ từ Trái Đất đến Sao Thổ', '1,385 tỷ km theo']]) {
    test(`both ends are in view and nothing is wider than the window: ${lang}`, async ({ page }) => {
      await page.addInitScript((language) => localStorage.setItem('settings', JSON.stringify({ intro: false, language })), lang)
      await page.goto('/#at=sun&view=free&km=5e9&turn=1,40&time=2026-12-24T00:00:00Z&paused&route=earth&goal=saturn&pace=foot&along=0.5&whole')
      await expect(title(page)).toContainText(said)
      await frames(page, 20)
      await expect.poll(async () => (await inView(page, 'earth')) && (await inView(page, 'saturn'))).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
      for (const el of await page.locator('#panel button').all()) {
        const box = await el.boundingBox()
        if (box) expect(box.x + box.width).toBeLessThanOrEqual(360)
      }
      // The ruler stays one, whatever its name is in this language, and a link from the middle of a way shows all of it.
      await expect(page.locator('#scale.slides')).toHaveCount(0)
      await expect(page.locator('#panel')).toContainText(far)
      await expect(page.locator('#craft')).toBeHidden()
    })
  }
})
