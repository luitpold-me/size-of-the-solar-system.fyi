import type { Page } from '@playwright/test'
import { drag, eyeFrom, expect, frames, goTo, length, openDetails, start, sub, test, title } from './app.ts'

/** Everything that lies over space, except the line that says how to get it back. */
const OVER = ['#bar', '#title', '#labels', '#scale', '#panel', '#hint', '#center', '#craft']
const seen = (page: Page) => page.evaluate((all) => all.filter((s) => document.querySelector(s)!.checkVisibility({ opacityProperty: true, visibilityProperty: true })), OVER)
const nothing = (page: Page) => expect.poll(() => seen(page)).toEqual([])
const everything = (page: Page) => expect.poll(() => seen(page)).toEqual(expect.arrayContaining(['#bar', '#title', '#labels', '#scale']))
const hide = (page: Page) => page.getByRole('button', { name: 'Nothing but space' })
const says = (page: Page) => page.locator('#status')

test('a button hides all but space, and a click brings it back', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'saturn')
  await openDetails(page)
  await hide(page).click()
  await nothing(page)
  await expect(says(page)).toHaveText('Click or press Escape to bring everything back.')
  await expect(says(page)).toHaveClass(/on/)
  // Screen readers and the keyboard do not find what cannot be seen.
  expect(await page.evaluate(() => ['#bar', '#title', '#labels', '#scale', '#panel'].every((s) => document.querySelector(s)!.matches('[inert]')))).toBe(true)
  // The camera still moves, and nothing comes back by that.
  const before = await eyeFrom(page, 'saturn')
  await drag(page, [600, 200], [760, 330])
  await expect.poll(async () => length(sub(await eyeFrom(page, 'saturn'), before)) / length(before)).toBeGreaterThan(0.01)
  await nothing(page)
  await page.mouse.click(1100, 640)
  await everything(page)
  // The click has not chosen anything.
  await expect(title(page)).toHaveText('Saturn')
  await expect(page.locator('#panel')).toBeVisible()
  await expect(page.locator('#bar')).toHaveJSProperty('inert', false)
  await expect(says(page)).not.toHaveClass(/on/)
})

test('so does a key, and the keyboard goes on where it was', async ({ page }) => {
  await start(page)
  await page.keyboard.press('u')
  await nothing(page)
  await page.keyboard.press('u')
  await everything(page)
  await page.keyboard.press('u')
  await nothing(page)
  await page.keyboard.press('Escape')
  await everything(page)
  // Escape has done its work with that.
  await expect(page.locator('#menu')).toHaveJSProperty('open', false)
  await hide(page).focus()
  await page.keyboard.press('Enter')
  await nothing(page)
  await page.keyboard.press('Tab')
  await everything(page)
  await expect(hide(page)).toBeFocused()
})

test('what opens brings everything back', async ({ page }) => {
  await start(page)
  for (const [key, opened] of [['/', '#search'], ['l', '#panel'], ['Control+k', '#search']]) {
    await page.keyboard.press('u')
    await nothing(page)
    await page.keyboard.press(key)
    await expect(page.locator(opened)).toBeVisible()
    await everything(page)
    await page.keyboard.press('Escape')
    await expect(page.locator(opened)).toBeHidden()
  }
})

test('on a phone, it is in the list of views', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await start(page)
  await page.locator('#view-button').click()
  await hide(page).click()
  await nothing(page)
  await expect(page.locator('#modes')).toBeHidden()
  await page.mouse.click(200, 300)
  await everything(page)
  await expect(title(page)).toHaveText('Solar System')
})

test('Ctrl or Command with K opens and closes the search from everywhere', async ({ page }) => {
  await start(page)
  const field = page.locator('#search input')
  for (const key of ['Control+k', 'Meta+k']) {
    await page.keyboard.press(key)
    await expect(field).toBeFocused()
    await page.keyboard.press(key)
    await expect(field).toBeHidden()
  }
  // From the menu, and without the shortcuts of a single key.
  await page.locator('#menu-button').click()
  await expect(page.locator('#menu')).toHaveJSProperty('open', true)
  await page.getByRole('button', { name: 'Options' }).click()
  await page.getByRole('switch', { name: 'Keyboard shortcuts' }).click()
  await page.keyboard.press('Control+k')
  await expect(field).toBeFocused()
  await expect(page.locator('#menu')).toHaveJSProperty('open', false)
  await page.keyboard.type('titan')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Titan')
  await page.keyboard.press('u')
  await frames(page, 20)
  await everything(page)
})

test('an empty search shows the planets, and says what else there is', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  const more = page.locator('#search .more')
  await expect(page.locator('#found li')).toHaveCount(11)
  await expect(page.locator('#found li').nth(1)).toContainText('Mercury')
  await expect(more).toHaveText('Also here: moons, probes, asteroids, stars, and constellations. Most stars go by a number, like HIP 418.')
  await page.keyboard.type('ti')
  await expect(more).toBeHidden()
  await page.keyboard.type('xyz')
  await expect(page.locator('#found')).toHaveText('Nothing by this name.')
  await expect(more).toBeVisible()
})
