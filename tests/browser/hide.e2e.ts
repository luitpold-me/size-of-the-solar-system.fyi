import type { Page } from '@playwright/test'
import { drag, eyeFrom, expect, frames, goTo, length, openDetails, openMenu, place, start, sub, test, title, yellow } from './app.ts'

/** Everything that lies over space, except the button that brings it back. */
const OVER = ['#bar', '#labels', '#scale', '#panel', '#hint', '#center', '#craft', '#dusk', '#away']
const seen = (page: Page) => page.evaluate((all) => all.filter((s) => document.querySelector(s)!.checkVisibility({ opacityProperty: true, visibilityProperty: true })), OVER)
const nothing = (page: Page) => expect.poll(() => seen(page)).toEqual([])
const everything = (page: Page) => expect.poll(() => seen(page)).toEqual(expect.arrayContaining(['#bar', '#panel', '#labels', '#scale']))
/** Among the layers, below the ways to look at space. */
const hide = (page: Page) => page.getByRole('button', { name: 'Hide everything but space' })
const show = (page: Page) => page.getByRole('button', { name: 'Show the controls' })

test('a button hides all but space, and another one brings it back', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'saturn')
  await openDetails(page)
  const menu = (await page.locator('#menu-button').boundingBox())!
  await openMenu(page, 'Layers')
  // Below the two ways to look at space, and as large as both together.
  const [looks, button] = [(await page.locator('.looks').boundingBox())!, (await hide(page).boundingBox())!]
  expect([button.x, button.width, button.height]).toEqual([looks.x, looks.width, looks.height])
  expect(button.y - looks.y - looks.height).toBeLessThanOrEqual(12)
  await expect(show(page)).toBeHidden()
  await hide(page).click()
  await nothing(page)
  await expect(page.locator('#status')).not.toHaveClass(/on/)
  // In the place of the menu, and its word goes after a moment.
  expect(await show(page).boundingBox()).toEqual(menu)
  await expect(show(page).locator('small')).toHaveCSS('opacity', '1')
  await expect(show(page).locator('small')).toHaveCSS('opacity', '0')
  // Screen readers and the keyboard do not find what cannot be seen.
  expect(await page.evaluate(() => ['#bar', '#labels', '#scale', '#panel'].every((s) => document.querySelector(s)!.matches('[inert]')))).toBe(true)
  // The camera still moves, and nothing comes back by that.
  const before = await eyeFrom(page, 'saturn')
  await drag(page, [600, 200], [760, 330])
  await expect.poll(async () => length(sub(await eyeFrom(page, 'saturn'), before)) / length(before)).toBeGreaterThan(0.01)
  await nothing(page)
  // A click does nothing, neither beside everything nor on something.
  await page.mouse.click(1100, 640)
  const { x, y } = await place(page, 'saturn')
  await page.mouse.move(x, y)
  await page.mouse.click(x, y)
  await frames(page, 20)
  await nothing(page)
  await expect(page.locator('#view')).not.toHaveClass(/over/)
  await show(page).click()
  await everything(page)
  await expect(show(page)).toBeHidden()
  await expect(title(page)).toHaveText('Saturn')
  await expect(page.locator('#panel')).toBeVisible()
  await expect(page.locator('#bar')).toHaveJSProperty('inert', false)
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
  await expect(show(page)).toBeFocused()
  await nothing(page)
  await page.keyboard.press('Enter')
  await everything(page)
  // Its list has closed, so the button for that has the focus.
  await expect(page.locator('#layers-button')).toBeFocused()
})

test('who comes to the button by keyboard first goes on at the menu', async ({ page }) => {
  await start(page)
  await page.keyboard.press('u')
  await nothing(page)
  await page.keyboard.press('Tab')
  await expect(show(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await everything(page)
  await expect(page.locator('#menu-button')).toBeFocused()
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
    // Below the list of rides is the card, which stays.
    await (opened === '#panel' ? expect(title(page)).toHaveText('Solar System') : expect(page.locator(opened)).toBeHidden())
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
  await frames(page)
  await nothing(page)
  await show(page).click()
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
  await openMenu(page, 'Settings')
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
  await page.addStyleTag({ content: '#labels, #panel { opacity: 0 !important }' })
  await frames(page, 20)
  const before = await lit()
  // About 500 in January 2027. The planets move, and the lines within this part with them, so it needs room below.
  expect(before).toBeGreaterThan(300)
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
  await page.addStyleTag({ content: '#labels, #panel, #bar, #scale { opacity: 0 !important }' })
  await expect.poll(() => yellow(page), { timeout: 20000 }).toBeGreaterThan(500)
  await page.keyboard.press('u')
  await expect.poll(() => yellow(page), { timeout: 20000 }).toBeLessThan(20)
})

test('what is not true or calculated is said even while everything else is hidden', async ({ page }) => {
  await start(page, 'free')
  const says = page.locator('#truth')
  await page.keyboard.press('u')
  await expect(page.locator('body')).toHaveClass(/clean/)
  await expect(says).toBeHidden()
  await page.keyboard.press('u')
  await page.keyboard.press('4')
  await expect(title(page)).toHaveText('Sizes')
  await expect(says).toBeHidden()
  await page.keyboard.press('u')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(says).toBeVisible()
  await expect(says).toHaveText('Not true: distances and light.')
  await page.goto('about:blank')
  await page.goto('/#at=sun&view=free&km=1.3e15&turn=30,20&years=300000&paused')
  await expect(page.locator('html.ages')).toHaveCount(1, { timeout: 30_000 })
  await page.keyboard.press('u')
  await expect(says).toHaveText('Calculated from how the stars move today.')
  await expect(says).toBeVisible()
})
