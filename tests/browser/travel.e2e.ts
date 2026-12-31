import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { atRest, expect, frames, openDetails, place, start, test, title } from './app.ts'

const clock = (page: Page) => page.locator('#clock')
const row = (page: Page, name: string) => page.locator('#panel details dl > div', { hasText: name }).locator('dd')
const flight = (page: Page) => page.getByRole('button', { name: 'Watch this flight' })
/** Opens a card on a date, with the times to get there. */
async function card(page: Page, id: BodyId) {
  await page.evaluate((id) => window.app.select(id), id)
  await frames(page)
  if (await page.locator('#panel').isHidden()) await openDetails(page)
  const fold = page.locator('#panel summary', { hasText: 'How long to get there' })
  if (!(await row(page, 'On foot').isVisible())) await fold.click()
  await expect(row(page, 'On foot')).toContainText(/\d/)
  await atRest(page)
}
const today = (page: Page) => page.evaluate(() => window.app.setTime(Date.UTC(2026, 11, 24) / 864e5 - 10957.5))

test('a card says how long the way takes, and what does not fly is not promised', async ({ page }) => {
  await start(page)
  await today(page)
  await card(page, 'saturn')
  await expect(row(page, 'Airbus A380')).toContainText('175 years')
  await expect(row(page, 'Next good launch')).toHaveText('Jun 28, 2027')
  await expect(row(page, 'Arrives')).toHaveText('Oct 20, 2033')
  await expect(row(page, 'Flight')).toHaveText('6.31 years')
  // Open on one card, open on all.
  await page.evaluate(() => window.app.select('moon'))
  await expect(row(page, 'By car')).toContainText('days')
  await expect(flight(page)).toHaveCount(0)
  await page.evaluate(() => { window.app.select('neptune'); window.app.setTime(window.app.t + 71 * 365.25) })
  await expect(page.locator('#panel')).toContainText('After this date, no good launch arrives before 2100')
  await expect(flight(page)).toBeHidden()
  await page.evaluate(() => window.app.select('earth'))
  await expect(page.getByText('How long to get there')).toHaveCount(0)
})

test('a flight stands at its goal with reduced motion, and goes with the card', async ({ page }) => {
  await start(page)
  await today(page)
  await card(page, 'mars')
  await flight(page).focus()
  await page.keyboard.press('Enter')
  await expect(clock(page)).toContainText('Jul 14, 2029')
  await expect(clock(page)).toContainText('Paused')
  await expect(title(page)).toHaveText('Mars')
  await expect(flight(page)).toBeFocused()
  // Somewhere on the way, the dot shows where.
  await page.evaluate(() => window.app.setTime(window.app.t - 100))
  await expect(page.locator('#craft')).toBeVisible()
  await expect(row(page, 'Flight')).toHaveText('Day 114 of 214')
  await expect(row(page, 'Launch')).toHaveText('Dec 12, 2028')
  // Side by side, the planets have no way between them.
  await page.keyboard.press('4')
  await frames(page)
  await expect(page.locator('#craft')).toBeHidden()
  await card(page, 'mars')
  await flight(page).click()
  await page.evaluate(() => window.app.setTime(window.app.t - 0.01))
  await expect(row(page, 'Flight')).toHaveText('Day 310 of 310')
  await page.evaluate(() => window.app.select('venus'))
  await expect(page.locator('#craft')).toBeHidden()
  await expect(row(page, 'Next good launch')).toHaveText('Dec 28, 2032')
})

test('who goes to another time gets the flight that comes next there', async ({ page }) => {
  await start(page)
  await today(page)
  await card(page, 'mars')
  await flight(page).click()
  await expect(row(page, 'Launch')).toHaveText('Dec 12, 2028')
  await page.evaluate(() => window.app.setTime(window.app.t + 5))
  await expect(row(page, 'Next good launch')).toHaveText('Feb 13, 2031')
  // Shortly before a launch, that launch is still the next.
  await page.evaluate(() => window.app.setTime(Date.UTC(2028, 11, 11) / 864e5 - 10957.5))
  await expect(row(page, 'Next good launch')).toHaveText('Dec 12, 2028')
})

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  test('a flight runs from launch to arrival, and then time slows down', async ({ page }) => {
    test.slow()
    await start(page)
    await today(page)
    await card(page, 'mars')
    await flight(page).click()
    await expect(clock(page)).toContainText('Dec 12, 2028')
    await expect(clock(page)).toContainText('10 days per second')
    await expect(page.locator('#craft')).toBeVisible()
    await expect(page.locator('#clock span')).toBeEmpty({ timeout: 60000 })
    await expect(clock(page)).toContainText('Jul 14, 2029')
    await expect(page.locator('#craft')).toBeHidden()
  })
})

test('while a flight goes on, the Sun stays where it is', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await start(page, 'free')
  await today(page)
  await card(page, 'mars')
  await flight(page).click()
  await expect.poll(() => page.evaluate(() => window.app.camera.travels), { timeout: 20000 }).toBe(false)
  const days = () => page.evaluate(() => window.app.t)
  const [begun, sun] = [await days(), await place(page, 'sun')]
  // Halfway along.
  await expect.poll(async () => (await days()) - begun, { timeout: 60000 }).toBeGreaterThan(80)
  const now = await place(page, 'sun')
  expect(Math.hypot(now.x - sun.x, now.y - sun.y)).toBeLessThan(5)
})

