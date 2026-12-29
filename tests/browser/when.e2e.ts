import type { Page } from '@playwright/test'
import { fromUnix } from '../../src/time.ts'
import { expect, frames, openDetails, openMenu, start, test, title } from './app.ts'

// The date on the clock is a button that leads to any other date.

const clock = (page: Page) => page.locator('#clock time')
const box = (page: Page) => page.locator('#when')
const field = (page: Page) => page.getByLabel('Go to a date', { exact: true }).and(page.locator('input'))
const days = (page: Page) => page.evaluate(() => window.app.t)
const BORN = fromUnix(Date.parse('1985-03-14T04:30Z') / 1000)

test('by keyboard, a date can be typed, and the focus comes back to the clock', async ({ page }) => {
  await start(page)
  await page.locator('#date').focus()
  await expect(page.locator('#date')).toHaveAccessibleName('Go to a date')
  // Time runs fast, and stops doing so where somebody wants to be.
  await page.keyboard.press('.')
  await page.keyboard.press('.')
  await page.keyboard.press('Enter')
  await expect(field(page)).toBeFocused()
  await field(page).fill('1985-03-14T04:30')
  await page.keyboard.press('Enter')
  await expect(box(page)).toBeHidden()
  await expect(clock(page)).toHaveText('Mar 14, 1985, 04:30')
  await expect(page.locator('#date')).toBeFocused()
  await expect(page.locator('#clock span')).toHaveText('')
  // The clock itself is silent, so the new date is said once.
  await expect(page.locator('#spoken')).toHaveText('Mar 14, 1985, 04:30')
  expect(Math.abs(await days(page) - BORN) * 1440).toBeLessThan(2)
})

test('the key T opens it, Escape closes only this box, and letters belong to the field', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('saturn'))
  await expect(title(page)).toHaveText('Saturn')
  await page.keyboard.press('t')
  await expect(field(page)).toBeFocused()
  // H would lead to the whole system, and N to the present.
  await page.keyboard.press('h')
  await page.keyboard.press('Escape')
  await expect(box(page)).toBeHidden()
  await expect(title(page)).toHaveText('Saturn')
})

test('a day without data is refused by the field', async ({ page }) => {
  await start(page)
  const before = await days(page)
  await page.locator('#date').click()
  for (const date of ['1949-12-31T12:00', '2100-06-01T12:00', '']) {
    await field(page).fill(date)
    await box(page).getByRole('button', { name: 'Go' }).click()
    await expect(box(page), date).toBeVisible()
  }
  expect(Math.abs(await days(page) - before)).toBeLessThan(0.01)
})

test('a tap on space closes the box and does nothing else', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('saturn'))
  await frames(page, 20)
  await page.locator('#date').click()
  await expect(box(page)).toBeVisible()
  await page.mouse.click(300, 250)
  await expect(box(page)).toBeHidden()
  await expect(title(page)).toHaveText('Saturn')
})

test('the box and the clock fit on small screens, with room for the thumb', async ({ page }) => {
  for (const [width, height] of [[360, 640], [844, 390], [1000, 700]]) {
    await page.setViewportSize({ width, height })
    await start(page)
    const button = (await page.locator('#date').boundingBox())!
    expect(button.height, `${width} px`).toBeGreaterThanOrEqual(40)
    // It must not take presses from what stands beside it.
    const slower = (await page.locator('#slower').boundingBox())!
    expect(button.x + button.width, `${width} px`).toBeLessThanOrEqual(slower.x + 2)
    await page.locator('#date').click()
    const r = (await box(page).boundingBox())!
    expect(r.x).toBeGreaterThanOrEqual(0)
    expect(r.x + r.width).toBeLessThanOrEqual(width)
    expect(r.y + r.height).toBeLessThan(height)
    expect(await box(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
})

test('a screen reader hears what others see pass by', async ({ page }) => {
  await start(page)
  const spoken = page.locator('#spoken')
  // The pace of time, but not the clock.
  await expect(page.locator('#clock span')).toHaveAttribute('aria-live', 'polite')
  await page.keyboard.press('.')
  await expect(page.locator('#clock span')).toHaveText('1 minute per second')
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(page.locator('#title')).toContainText('Sunlight to Mars')
  await expect(spoken).toHaveText('')
  // Venus is 5.9 to 6.1 light-minutes from the Sun, and Earth 8.2 to 8.5.
  await page.evaluate(() => window.app.setTime(window.app.t + 7 / 1440))
  await expect(spoken).toHaveText(/^Orbit of Venus, after (5 min 5\d|6 min \d+) s\.$/)
  await page.evaluate(() => window.app.setTime(window.app.t + 2 / 1440))
  await expect(spoken).toHaveText(/^Orbit of Earth, after 8 min \d+ s\.$/)
})

test('names of controls are short, and what they do is their description', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('mars'))
  const source = page.locator('#panel sup a').first()
  await expect(source).toHaveAccessibleName('Source 1')
  await expect(source).toHaveAccessibleDescription(/^Source 1: .{10}/)
  await expect(page.getByRole('group', { name: 'Scale' }).getByRole('button', { name: 'Earth', exact: true })).toBeVisible()
  await openMenu(page, 'Options')
  // “Names Off, only what you point at has one, on” says two things at once.
  const names = page.getByRole('switch', { name: 'Names', exact: true })
  await expect(names).toBeChecked()
  await expect(names).toHaveAccessibleDescription('Off, only what you point at has one.')
})

test('on a narrow screen, it makes room for itself, and gives way to what comes next', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 800 })
  await start(page)
  await page.evaluate(() => window.app.select('mars'))
  await openDetails(page)
  await page.keyboard.press('t')
  await expect(field(page)).toBeFocused()
  await expect(page.locator('#panel')).toBeHidden()
  await field(page).fill('1985-03-14T04:30')
  await page.keyboard.press('Control+k')
  await expect(page.locator('#search')).toBeVisible()
  await expect(box(page)).toBeHidden()
  await page.keyboard.press('Escape')
  // Whoever goes on by keyboard leaves it behind.
  await page.keyboard.press('t')
  await box(page).getByRole('button', { name: 'Go' }).focus()
  await page.keyboard.press('Tab')
  await expect(box(page)).toBeHidden()
})
