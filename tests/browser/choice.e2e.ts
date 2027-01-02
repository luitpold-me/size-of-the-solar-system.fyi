import type { Page } from '@playwright/test'
import { expect, frames, place, start, test, title } from './app.ts'

/** The page begins with a view from an angle, and whatever the card is about can be let go of. */

const card = (page: Page) => page.locator('#panel')
const label = (page: Page, text: string) => page.getByRole('button', { name: text, exact: true }).and(page.locator('.label'))
/** Marks around what the card is about. */
const brackets = (page: Page) => page.locator('.leaders .brackets')
/** A point with nothing near it. */
const empty = (page: Page) => page.evaluate(() => {
  const names = [...document.querySelectorAll('.label.seen, .sign.on')].map((el) => el.getBoundingClientRect())
  for (let y = 100; y < innerHeight - 200; y += 10) for (let x = 20; x < innerWidth - 20; x += 10) {
    const far = window.app.places.every((p) => !p.visible || Math.hypot(p.x - x, p.y - y) > p.radius + 45)
    if (far && document.elementFromPoint(x, y)?.id === 'view' && names.every((b) => x < b.left - 40 || x > b.right + 40 || y < b.top - 25 || y > b.bottom + 25)) return [x, y] as const
  }
  throw new Error('There is something everywhere')
})

test('the first view is the free one, from an angle, and nothing asks to be put right', async ({ page }) => {
  await start(page, 'first')
  const { mode, pitch } = await page.evaluate(() => { const { mode, pitch } = window.app.camera; return { mode, pitch } })
  expect(mode).toBe('free')
  expect(pitch).toBeGreaterThan(0.3)
  expect(pitch).toBeLessThan(0.8)
  await expect(page.locator('#center')).toBeHidden()
  await expect(page.locator('#hint')).toHaveText('Pick a name. Drag to turn, scroll to zoom.')
  for (const id of ['sun', 'neptune'] as const) {
    const { x, y } = await place(page, id)
    const { width, height } = page.viewportSize()!
    expect(x > 0 && x < width && y > 0 && y < height, id).toBe(true)
  }
})

test('a click beside everything closes the card about what the view shows, until somebody goes somewhere', async ({ page }) => {
  await start(page, 'first')
  await expect(title(page)).toHaveText('Solar System')
  await expect(brackets(page)).toBeVisible()
  const [x, y] = await empty(page)
  await page.mouse.click(x, y)
  await expect(card(page)).toBeHidden()
  await expect(brackets(page)).toBeHidden()
  // The ruler still says where that is.
  await expect(page.getByRole('button', { name: 'System' })).toHaveAttribute('aria-current', 'true')
  // It does not come back by itself, whatever somebody does here.
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 90, y, { steps: 5 })
  await page.mouse.up()
  await page.mouse.wheel(0, 200)
  await frames(page, 30)
  await expect(card(page)).toBeHidden()
  // Nor among the stars.
  await page.getByRole('slider', { name: 'Zoom' }).press('End')
  await frames(page, 30)
  await expect(card(page)).toBeHidden()
  // And whoever asks for the system gets its card again.
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Solar System')
})

test('what is chosen can be let go of where it is, and at its name', async ({ page }) => {
  await start(page, 'first')
  await label(page, 'Neptune').click()
  await expect(title(page)).toHaveText('Neptune')
  await expect(page).toHaveURL(/\/neptune\/$/)
  await frames(page, 30)
  // The first click closes its card. The marks say that it is still chosen, and its small name is back.
  const [c, d] = await empty(page)
  await page.mouse.click(c, d)
  await expect(card(page)).toBeHidden()
  await expect(brackets(page)).toBeVisible()
  await expect(label(page, 'Neptune')).toBeVisible()
  await expect(page).toHaveURL(/\/neptune\/$/)
  await frames(page, 30)
  // A click on it opens the card again, and two beside it let go.
  const { x, y } = await place(page, 'neptune')
  await page.mouse.click(x, y)
  await expect(title(page)).toHaveText('Neptune')
  await page.mouse.click(c, d)
  await expect(card(page)).toBeHidden()
  await page.mouse.click(c, d)
  await expect(brackets(page)).toBeHidden()
  // To zoom in on it is no choice.
  await page.mouse.move(x, y)
  await page.mouse.wheel(0, -200)
  await frames(page, 30)
  await expect(card(page)).toBeHidden()
  await page.mouse.click(x, y)
  await expect(title(page)).toHaveText('Neptune')
  // What keeps its small name while it is chosen.
  await page.keyboard.press('h')
  await page.getByRole('button', { name: 'Stars we see' }).click()
  await expect(title(page)).toHaveText('Stars we can see')
  const [a, b] = await empty(page)
  await page.mouse.click(a, b)
  await expect(card(page)).toBeHidden()
})

test('on a phone, a second tap beside what is chosen lets go of it for good', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await start(page, 'first')
  await page.evaluate(() => window.app.select('saturn'))
  await expect(title(page)).toHaveText('Saturn')
  await frames(page, 30)
  const beside = async () => page.mouse.click(...await empty(page))
  await beside()
  // Down to its name, and still chosen.
  await expect(page.locator('body')).toHaveClass(/shut/)
  await expect(title(page)).toHaveText('Saturn')
  await expect(brackets(page)).toBeVisible()
  const eye = () => page.evaluate(() => window.app.camera.goal.height)
  const before = await eye()
  await beside()
  await expect(brackets(page)).toBeHidden()
  await expect(title(page)).toHaveText('Solar System')
  await expect(label(page, 'Saturn')).toBeVisible()
  expect(await page.evaluate(() => window.app.chosen)).toBeNull()
  await expect(page).toHaveURL(/\/saturn\/$/)
  // The view stays where it is, and nothing brings the name back by itself.
  expect((await eye()) / before).toBeCloseTo(1, 2)
  await page.mouse.wheel(0, 100)
  await frames(page, 30)
  await expect(title(page)).toHaveText('Solar System')
  await expect(brackets(page)).toBeHidden()
  // Not even loading the page again, or coming back from somewhere else.
  await page.waitForFunction(() => history.state?.dropped)
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await expect(title(page)).toHaveText('Solar System')
  await expect(label(page, 'Saturn')).toBeVisible()
  await page.evaluate(() => window.app.select('mars'))
  await expect(title(page)).toHaveText('Mars')
  await frames(page, 30)
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  await expect(label(page, 'Saturn')).toBeVisible()
  await label(page, 'Saturn').click()
  await expect(title(page)).toHaveText('Saturn')
  await expect(brackets(page)).toBeVisible()
})

test('on a phone, what the view comes to has a name on the screen, although nobody has chosen it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await start(page)
  await page.mouse.click(...await empty(page))
  await expect(page.locator('body')).toHaveClass(/shut/)
  const { x, y } = await place(page, 'neptune')
  await page.mouse.move(x, y)
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -200)
  await expect(title(page)).toHaveText('Neptune')
  await expect(brackets(page)).toBeHidden()
  await expect(label(page, 'Neptune')).toHaveClass(/seen/)
})

test('a double click on a name is one choice, and the keyboard goes on after letting go', async ({ page }) => {
  await start(page, 'first')
  await label(page, 'Neptune').dblclick()
  await expect(title(page)).toHaveText('Neptune')
  await frames(page, 30)
  await expect(title(page)).toHaveText('Neptune')
  // First the card closes, then the choice goes.
  await page.keyboard.press('Escape')
  await expect(card(page)).toBeHidden()
  await expect(brackets(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(brackets(page)).toBeHidden()
  await label(page, 'Neptune').focus()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Neptune')
  // At the card, one step before its buttons.
  await expect(card(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(card(page)).toBeHidden()
  // Back to where it came from.
  await expect(label(page, 'Neptune')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(brackets(page)).toBeHidden()
})

test('whoever closes the first card by keyboard goes on at the way to something new', async ({ page }) => {
  await start(page, 'first')
  await page.getByRole('button', { name: 'Take a tour' }).focus()
  await page.keyboard.press('Escape')
  await expect(card(page)).toBeHidden()
  await expect(page.locator('#find-button')).toBeFocused()
})

test('going back shows the card of a place again', async ({ page }) => {
  await start(page, 'first')
  await label(page, 'Neptune').click()
  await expect(title(page)).toHaveText('Neptune')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(brackets(page)).toBeHidden()
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
})

test('a name under the pointer is black on yellow, also a faint one', async ({ page }) => {
  await start(page, 'first')
  await page.getByRole('button', { name: 'Stars we see' }).click()
  await frames(page, 60)
  const faint = page.locator('.label.faint.seen').first()
  await expect(faint).toBeVisible()
  expect(await faint.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgb(0, 0, 0)')
  const text = await faint.textContent()
  await faint.hover()
  const el = page.locator('.label', { hasText: text! }).first()
  await expect.poll(() => el.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el, '::before').backgroundColor])).toEqual(['rgb(0, 0, 0)', 'rgb(242, 226, 5)'])
})

for (const width of [390, 1280]) {
  test(`at ${width} px, plates, buttons, and lists begin at one line`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await start(page, 'first')
    const lefts = (selector: string) => page.locator(selector).evaluateAll((all) => [...new Set(all.filter((el) => el.checkVisibility()).map((el) => Math.round(el.getBoundingClientRect().left)))])
    await page.evaluate(() => window.app.startRide('earth'))
    await expect(title(page)).toHaveText('Sunlight to Earth')
    expect(await lefts('#panel h1, #panel .first > *')).toHaveLength(1)
    await page.keyboard.press('l')
    // The words of a row, and the heading above.
    expect(await page.evaluate(() => [...document.querySelectorAll('#panel h1, #panel .pick b')].filter((el) => el.checkVisibility()).map((el) => {
      const words = document.createRange()
      words.selectNodeContents(el)
      return Math.round(words.getBoundingClientRect().left)
    }).filter((x, _, all) => Math.abs(x - all[0]) > 1))).toEqual([])
  })
}

test('more contrast leaves nothing pale', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more' })
  await start(page, 'first')
  const { dim, plate } = await page.evaluate(() => {
    const css = getComputedStyle(document.documentElement)
    return { dim: css.getPropertyValue('--dim').trim(), plate: css.getPropertyValue('--plate').trim() }
  })
  expect([dim, plate]).toEqual(['#fff', '#000'])
  await label(page, 'Neptune').click()
  await expect(page.locator('#panel')).toBeVisible()
  expect(await page.locator('#panel').evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).backdropFilter])).toEqual(['rgb(13, 13, 13)', 'none'])
})
