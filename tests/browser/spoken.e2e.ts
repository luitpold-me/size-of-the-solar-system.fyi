import { expect, openMenu, start, test } from './app.ts'

// What only screen readers get, or voice control.

test('a screen reader hears what others see pass by', async ({ page }) => {
  await start(page)
  const lines = page.locator('#spoken span')
  // The pace of time, but not the clock. Of two in a row, only the newer one counts.
  await page.keyboard.press('.')
  await expect(lines).toHaveText(['1 minute per second'])
  // The way back to today leads to a date, too.
  await page.keyboard.press('n')
  await expect(lines).toHaveText([new RegExp(String(new Date().getUTCFullYear())), 'Real time'])
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(page.locator('#panel')).toContainText('Sunlight to Mars')
  // Venus is 5.9 to 6.1 light-minutes from the Sun, and Earth 8.2 to 8.5.
  await page.evaluate(() => window.app.setTime(window.app.t + 7 / 1440))
  await expect(lines.last()).toHaveText(/^Orbit of Venus, after (5 min 5\d|6 min \d+) s\. $/)
  await page.evaluate(() => window.app.setTime(window.app.t + 2 / 1440))
  await expect(lines.last()).toHaveText(/^Orbit of Earth, after 8 min \d+ s\. $/)
  // Nobody comes across it later.
  await expect(lines).toHaveCount(0, { timeout: 15000 })
})

test('a new date is said, and is on the clock as soon as the focus is back there', async ({ page }) => {
  await start(page)
  await page.keyboard.press('.')
  await page.keyboard.press('.')
  // The pace is only said again once it has been said.
  await expect(page.locator('#spoken')).toContainText('10 minutes per second')
  await page.locator('#time-button').focus()
  await page.keyboard.press('Enter')
  const form = page.locator('#when')
  await expect(form).toBeVisible()
  await form.getByLabel('Date').focus()
  await expect(form.getByLabel('Date')).toHaveAccessibleDescription(/^From 1950 to 2100, by your clock \(.+\)\./)
  await form.getByLabel('Date').fill('1985-03-14')
  await form.getByLabel('Time of day').fill('04:30')
  await page.keyboard.press('Enter')
  await expect(form).toBeHidden()
  await expect(page.locator('#time-button')).toBeFocused()
  await expect(page.locator('#spoken')).toContainText('Mar 14, 1985, 04:30')
  // The fast time of before has ended with that.
  await expect(page.locator('#spoken')).toContainText('Real time')
})

test('names of controls are short, and what they do is their description', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('mars'))
  const source = page.locator('#panel sup a').first()
  await expect(source).toHaveAccessibleName('Source 1')
  await expect(source).toHaveAccessibleDescription(/^Source 1: .{10}/)
  await expect(page.getByRole('group', { name: 'Scale' }).getByRole('button', { name: 'Earth', exact: true })).toBeVisible()
  await openMenu(page, 'Layers')
  // “Names Off, only what you point at has one, on” says two things at once.
  const names = page.getByRole('switch', { name: 'Names and dots', exact: true })
  await expect(names).toBeChecked()
  await expect(names).toHaveAccessibleDescription('Off, only what you point at has a name.')
})
