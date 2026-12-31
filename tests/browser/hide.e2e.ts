import type { Page } from '@playwright/test'
import { drag, eyeFrom, expect, frames, goTo, length, openDetails, openMenu, start, sub, test, title, yellow } from './app.ts'

/** Everything that lies over space, except the line that says how to get it back. */
const OVER = ['#bar', '#title', '#labels', '#scale', '#panel', '#hint', '#center', '#craft', '#dusk', '#away']
const seen = (page: Page) => page.evaluate((all) => all.filter((s) => document.querySelector(s)!.checkVisibility({ opacityProperty: true, visibilityProperty: true })), OVER)
const nothing = (page: Page) => expect.poll(() => seen(page)).toEqual([])
const everything = (page: Page) => expect.poll(() => seen(page)).toEqual(expect.arrayContaining(['#bar', '#title', '#labels', '#scale']))
/** The last one of the layers. */
const hide = (page: Page) => page.getByRole('button', { name: 'Hide everything but space' })
const says = (page: Page) => page.locator('#status')

test('a button hides all but space, and a click brings it back', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'saturn')
  await openDetails(page)
  await openMenu(page, 'Layers')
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
  await page.locator('#layers-button').focus()
  await page.keyboard.press('Enter')
  await hide(page).focus()
  await page.keyboard.press('Enter')
  await nothing(page)
  await page.keyboard.press('Tab')
  await everything(page)
  // Its list has closed, so the button for that has the focus.
  await expect(page.locator('#layers-button')).toBeFocused()
})

test('what opens brings everything back', async ({ page }) => {
  await start(page)
  for (const [key, opened] of [['/', '#search'], ['l', '#panel'], ['Control+k', '#search']]) {
    await page.keyboard.press('u')
    await nothing(page)
    await page.keyboard.press(key)
    await expect(page.locator(opened)).toBeVisible()
    await expect(page.locator('#bar')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator(opened)).toBeHidden()
    // The search would cover half of the title, so that comes back after it.
    await everything(page)
  }
})

test('on a phone, too, and the list has closed by then', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await start(page)
  await page.locator('#layers-button').click()
  await hide(page).click()
  await nothing(page)
  await expect(page.locator('#menu')).toBeHidden()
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
  await openMenu(page, 'Options')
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

test('lines and dots go along with the names', async ({ page }) => {
  await start(page)
  /** How many pixels are brighter than the space between the stars, in the middle, where nothing else lies. */
  const lit = async () => {
    const shot = (await page.screenshot({ clip: { x: 200, y: 150, width: 800, height: 320 } })).toString('base64')
    return page.evaluate(async (shot) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
      const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!
      g.drawImage(image, 0, 0)
      const { data } = g.getImageData(0, 0, image.width, image.height)
      let count = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] > 45) count++
      return count
    }, shot)
  }
  // Without the names, so that only what is drawn in space is counted.
  await page.addStyleTag({ content: '#labels, #title { opacity: 0 !important }' })
  await frames(page, 20)
  const before = await lit()
  expect(before).toBeGreaterThan(500)
  await page.keyboard.press('u')
  await nothing(page)
  await expect.poll(lit).toBeLessThan(before / 5)
  await page.keyboard.press('u')
  await expect.poll(lit).toBeGreaterThan(before / 2)
})

test('a flash of light goes along, too, and comes back', async ({ page }) => {
  await start(page)
  await page.keyboard.press('f')
  await expect(title(page)).toContainText('Flash from')
  await page.evaluate(() => window.app.setTime(window.app.t + 5 / 86400))
  await page.keyboard.press('u')
  await nothing(page)
  await expect.poll(() => yellow(page)).toBeLessThan(20)
  await page.keyboard.press('u')
  await everything(page)
  await expect(title(page)).toContainText('Flash from')
})

test('in the galaxy, only its light stays', async ({ page }) => {
  await start(page, 'free')
  await page.keyboard.press('g')
  // Star clusters and pulsating stars are drawn as signs of their kind.
  await page.addStyleTag({ content: '#labels, #title, #bar, #scale { opacity: 0 !important }' })
  await expect.poll(() => yellow(page), { timeout: 20000 }).toBeGreaterThan(500)
  await page.keyboard.press('u')
  await expect.poll(() => yellow(page), { timeout: 20000 }).toBeLessThan(20)
})
