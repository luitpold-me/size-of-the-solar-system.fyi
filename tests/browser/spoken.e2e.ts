import { expect, openMenu, start, test } from './app.ts'

// What only screen readers get, or voice control.

test('a screen reader hears what others see pass by', async ({ page }) => {
  await start(page)
  const spoken = page.locator('#spoken')
  // The pace of time, but not the clock.
  await page.keyboard.press('.')
  await expect(spoken).toHaveText('1 minute per second')
  await page.keyboard.press('n')
  await expect(spoken).toHaveText('Real time')
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(page.locator('#title')).toContainText('Sunlight to Mars')
  await page.evaluate(() => { document.querySelector('#spoken')!.textContent = '' })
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
