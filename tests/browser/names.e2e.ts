import type { Page } from '@playwright/test'
import { closeMenu, expect, frames, goTo, lit, openMenu, start, test, title } from './app.ts'

/** The layers for whoever wants fewer names, or nothing but names. */

const option = (page: Page, name: string) => page.getByRole('switch', { name, exact: true })
const names = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.label.seen')].map((el) => el.firstChild!.textContent!))
const shown = (page: Page, selector: string) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => el.checkVisibility({ visibilityProperty: true })).length, selector)

test('with nothing but names, dots, marks, and lines are gone, and all of them come back', async ({ page }) => {
  await start(page)
  // Without the names themselves, so that only what is drawn in space is counted.
  await page.addStyleTag({ content: '#labels, #panel { opacity: 0 !important }' })
  await frames(page, 20)
  const before = await names(page)
  expect(before).toEqual(expect.arrayContaining(['Sun', 'Neptune']))
  expect(await shown(page, '.leaders .dot')).toBeGreaterThan(5)
  expect(await shown(page, '.leaders .brackets')).toBe(1)
  const lines = await lit(page)
  expect(lines).toBeGreaterThan(300)
  await openMenu(page, 'Layers')
  await option(page, 'Nothing but names').click()
  await closeMenu(page)
  await frames(page, 20)
  expect(await shown(page, '.leaders .dot')).toBe(0)
  expect(await shown(page, '.leaders .brackets')).toBe(0)
  expect(await lit(page)).toBeLessThan(lines / 5)
  expect(await names(page)).toEqual(expect.arrayContaining(['Sun', 'Neptune']))
  await openMenu(page, 'Layers')
  // What it decides about cannot be switched meanwhile, and says what there is to see.
  for (const name of ['Orbits and flight paths', 'Asteroids and small moons', 'Invisible borders']) {
    await expect(option(page, name)).toBeDisabled()
    await expect(option(page, name)).toHaveAttribute('aria-checked', 'false')
  }
  await expect(option(page, 'Names and dots')).toHaveAttribute('aria-checked', 'true')
  await expect(option(page, 'Probes and stations')).toBeEnabled()
  // What is chosen has nothing around it, so its small name stays.
  await page.evaluate(() => window.app.select('saturn'))
  await expect.poll(() => names(page)).toContain('Saturn')
  await option(page, 'Nothing but names').click()
  await expect(option(page, 'Orbits and flight paths')).toBeEnabled()
  await expect(option(page, 'Orbits and flight paths')).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => shown(page, '.leaders .dot')).toBeGreaterThan(0)
  expect(await shown(page, '.leaders .brackets')).toBe(1)
})

test('names that were switched off come along with nothing but names, and whoever asks for satellites gets them', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false, dots: false, onlyNames: true })))
  await start(page, 'free')
  await expect.poll(() => names(page)).toContain('Neptune')
  await page.evaluate(() => window.app.select('earth'))
  const button = page.locator('#panel .swarm')
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await openMenu(page, 'Layers')
  await expect(option(page, 'Nothing but names')).toHaveAttribute('aria-checked', 'false')
  await expect(option(page, 'Satellites')).toHaveAttribute('aria-checked', 'true')
  await expect(option(page, 'Names and dots')).toHaveAttribute('aria-checked', 'false')
  // Without names, there is nothing to leave out.
  await expect(option(page, 'Main names only')).toBeDisabled()
  // Another way to hide the dots is seen on the card, too.
  await option(page, 'Nothing but names').click()
  await expect(page.locator('#panel .swarm')).toHaveAttribute('aria-pressed', 'false')
  await expect(option(page, 'Main names only')).toBeEnabled()
})

test('with the main names only, the gray ones go, and planets and what is chosen stay', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'jupiter')
  const gray = () => page.evaluate(() => [...document.querySelectorAll('.label.seen:is(.faint, .nameless, .aside):not(.main, .picked)')].map((el) => el.textContent))
  // Its rings are gray beside it.
  await expect.poll(async () => (await gray()).length).toBeGreaterThan(0)
  await openMenu(page, 'Layers')
  await option(page, 'Main names only').click()
  await closeMenu(page)
  await expect.poll(gray).toEqual([])
  await page.keyboard.press('h')
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(['Sun', 'Neptune']))
  expect(await gray()).toEqual([])
  // What is gray by itself has its name once it is chosen.
  await page.evaluate(() => window.app.select('voyager1'))
  await expect(title(page)).toHaveText('Voyager 1')
  await page.keyboard.press('Escape')
  await expect.poll(() => names(page)).toContain('Voyager 1')
})
