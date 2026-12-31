import type { Page } from '@playwright/test'
import { expect, frames, place, start, test, title } from './app.ts'

/** The page begins with a view from an angle, and whatever has the large name can be let go of. */

const name = (page: Page) => page.locator('#title')
const label = (page: Page, text: string) => page.getByRole('button', { name: text, exact: true }).and(page.locator('.label'))
/** Marks around what has the large name. */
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

test('a click beside everything takes away the name of what the view shows, until it shows something else', async ({ page }) => {
  await start(page, 'first')
  await expect(title(page)).toHaveText('Solar System')
  await expect(brackets(page)).toBeVisible()
  const [x, y] = await empty(page)
  await page.mouse.click(x, y)
  await expect(name(page)).toBeHidden()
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
  await expect(name(page)).toBeHidden()
  // Among the stars, there is another name, and that can go too.
  await page.getByRole('slider', { name: 'Zoom' }).press('End')
  await expect(title(page)).toHaveText('Milky Way')
  await page.keyboard.press('Escape')
  await expect(name(page)).toBeHidden()
  await expect(page.locator('#menu')).toBeHidden()
  // And whoever asks for the system gets its name again.
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Solar System')
})

test('what is chosen can be let go of where it is, and at its name', async ({ page }) => {
  await start(page, 'first')
  await label(page, 'Neptune').click()
  await expect(title(page)).toHaveText('Neptune')
  await expect(page).toHaveURL(/\/neptune\/$/)
  // On a wide screen, its details came along. The first click closes them and leaves the name.
  const [c, d] = await empty(page)
  await page.mouse.click(c, d)
  await expect(page.locator('#panel')).toBeHidden()
  await expect(title(page)).toHaveText('Neptune')
  await frames(page, 30)
  const { x, y } = await place(page, 'neptune')
  await page.mouse.click(x, y)
  await expect(name(page)).toBeHidden()
  await expect(page).toHaveURL(/fyi\/$|:\d+\/$/)
  // To zoom in on it is no choice.
  await page.mouse.move(x, y)
  await page.mouse.wheel(0, -200)
  await frames(page, 30)
  await expect(name(page)).toBeHidden()
  await page.mouse.click(x, y)
  await expect(title(page)).toHaveText('Neptune')
  // What keeps its small name while it is chosen.
  await page.keyboard.press('h')
  await page.getByRole('button', { name: 'Stars we see' }).click()
  await expect(title(page)).toHaveText('Stars we can see')
  await page.keyboard.press('Escape')
  const [a, b] = await empty(page)
  await page.mouse.click(a, b)
  await expect(name(page)).toBeHidden()
})

test('a double click on a name is one choice, and the keyboard goes on after letting go', async ({ page }) => {
  await start(page, 'first')
  await label(page, 'Neptune').dblclick()
  await expect(title(page)).toHaveText('Neptune')
  await frames(page, 30)
  await expect(title(page)).toHaveText('Neptune')
  // First the details, then the name.
  await page.keyboard.press('Escape')
  await expect(title(page)).toHaveText('Neptune')
  await page.keyboard.press('Escape')
  await expect(name(page)).toBeHidden()
  await label(page, 'Neptune').focus()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Neptune')
  // At the title, one step before its buttons.
  await expect(page.locator('#title')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  await page.getByRole('button', { name: 'Details' }).focus()
  await page.keyboard.press('Escape')
  await expect(name(page)).toBeHidden()
  // Back to where it came from, or else to the way to something new.
  await expect(label(page, 'Neptune')).toBeFocused()
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Solar System')
  await page.getByRole('button', { name: 'Take a tour' }).focus()
  await page.keyboard.press('Escape')
  await expect(name(page)).toBeHidden()
  await expect(page.locator('#find-button')).toBeFocused()
})

test('going back shows the name of a place again', async ({ page }) => {
  await start(page, 'first')
  await label(page, 'Neptune').click()
  await expect(title(page)).toHaveText('Neptune')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(name(page)).toBeHidden()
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
    // On a phone, the first line has a bare icon before the name.
    const phone = width < 941
    expect(await lefts(`${phone ? '#title > .back svg, #title > :not(.grip, .back, h1)' : '#title > :not(.grip)'}, #title .act > :first-child`)).toHaveLength(1)
    await page.keyboard.press('l')
    // The words of a row, and the heading above, or its icon.
    expect(await page.evaluate((first) => [...document.querySelectorAll(`${first}, #panel .pick b`)].filter((el) => el.checkVisibility()).map((el) => {
      const words = document.createRange()
      words.selectNodeContents(el)
      return Math.round((el.matches('svg') ? el : words).getBoundingClientRect().left)
    }).filter((x, _, all) => Math.abs(x - all[0]) > 1), phone ? '#panel .close svg' : '#panel h1')).toEqual([])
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
