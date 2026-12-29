import type { Page } from '@playwright/test'
import { copyLink, expect, frames, listenToClipboard, openDetails, openMenu, search, start, test, title } from './app.ts'

// Who saves data does not get the faint stars, and most tests save data. The music would only be in the way here.
const settings = (more = {}) => ({ cookies: [], origins: [{ origin: 'http://localhost:5173', localStorage: [{ name: 'settings', value: JSON.stringify({ intro: false, music: false, ...more }) }] }] })
test.use({ music: true, storageState: settings() })

const flag = (page: Page) => page.locator('#ages .flag b')
const words = (page: Page) => page.locator('#title p').first()
const clock = (page: Page) => page.locator('#clock time')
const line = (page: Page) => page.getByRole('slider', { name: 'Time among the stars' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
/** Among the stars at another time, by a link. */
async function openAt(page: Page, years: number, more = '') {
  await page.goto(`/#at=sun&view=free&km=1.3e15&turn=30,20&years=${years}&paused${more}`)
  await expect(flag(page)).toBeVisible({ timeout: 30000 })
  await frames(page, 6)
}
const years = (page: Page) => page.evaluate(() => (window.app.t - (Date.now() / 86400000 - 10957.5)) / 365.25)
/** How far the eye is from the Sun, light-years. */
const eye = (page: Page) => page.evaluate(() => Math.hypot(...window.app.eye()) / 9.4607e12)

test('a button among the stars opens the timeline, and Now leads back to the planets', async ({ page }) => {
  await start(page, 'free')
  const ready = () => page.evaluate(() => window.app.faint.moves)
  await page.evaluate(() => window.app.camera.restore('free', 0.6, 0.5, 40 * 9.4607e12, [0, 0, 0]))
  await expect(title(page)).toHaveText('Nearest stars')
  await expect(flag(page)).toBeHidden()
  // The speeds of all stars are only for those who travel.
  expect(await ready()).toBe(false)
  await button(page, 'Travel through time').click()
  await expect(flag(page)).toHaveText('Today')
  await expect(title(page)).toHaveText('Today')
  await expect(words(page)).toContainText('Drag the line below, or press Play')
  await expect(page.locator('#scale')).toBeHidden()
  expect(await ready()).toBe(true)
  // With reduced motion, nothing moves until somebody wants it.
  await expect(button(page, 'Play')).toBeVisible()
  const before = await years(page)
  await button(page, 'Play').click()
  await expect(page.locator('#clock')).toContainText('10,000 years per second')
  await expect.poll(() => years(page)).toBeGreaterThan(before + 5000)
  await button(page, 'Slower, then backward').click()
  await expect(page.locator('#clock')).toContainText('3,000 years per second')
  await button(page, 'Pause').click()
  await expect(clock(page)).toHaveText(/^Year [\d,]+$/)
  await button(page, 'Back to now').click()
  await expect(flag(page)).toBeHidden()
  await expect(page.locator('#scale')).toBeVisible()
  await expect(clock(page)).toHaveText(/20\d\d/)
  expect(Math.abs(await years(page))).toBeLessThan(0.01)
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
})

test('at another time, the view always says that it is calculated', async ({ page }) => {
  await openAt(page, 1_000_000)
  await expect(title(page)).toHaveText('1 million years from now')
  for (const go of [async () => {}, () => button(page, 'Sky from the Sun').click(), () => search(page, 'vega'), () => search(page, 'orion')]) {
    await go()
    await frames(page, 10)
    await expect(page.locator('#ages .flag')).toHaveText(/calculated/)
    await expect(words(page)).toContainText('Calculated from how')
  }
})

test('dragging the line goes through the years, a tap on a mark leads to its moment, and the keys do the same', async ({ page }) => {
  await openAt(page, 0)
  const box = (await page.locator('#ages').boundingBox())!
  const [middle, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(middle, y)
  await page.mouse.down()
  await page.mouse.move(middle + 150, y, { steps: 6 })
  await page.mouse.up()
  await expect(flag(page)).toHaveText(/\d+,000 years from now/)
  await expect(button(page, 'Play')).toBeVisible()
  // Beside each other: the moments in the order of time, until the closest of all.
  await line(page).focus()
  for (let i = 0; i < 20 && !(await words(page).textContent())!.includes('Gliese 710'); i++) {
    const before = await flag(page).textContent()
    await page.keyboard.press('PageDown')
    await page.keyboard.press('PageUp')
    await page.keyboard.press('PageUp')
    await expect(flag(page)).not.toHaveText(before!)
    await frames(page, 6)
  }
  await expect(flag(page)).toHaveText('1.28 million years from now')
  await expect(words(page)).toContainText('No other known star comes this close.')
  // The star that it is about has its name, and the line from the title.
  await expect(page.locator('#labels .label.seen:text-is("Gliese 710")')).toBeVisible()
  await page.keyboard.press('Home')
  await expect(flag(page)).toHaveText('5 million years ago')
  await expect(line(page)).toHaveAttribute('aria-valuetext', '5 million years ago, calculated')
  await expect(button(page, 'The moment before')).toBeDisabled()
  await page.keyboard.press('ArrowRight')
  await expect(flag(page)).toHaveText('4.9 million years ago')
  // A tap on the mark of Sirius, which is at its best in 60,000 years.
  await openAt(page, 0)
  await page.mouse.click(middle + (box.width / 2 - 1) * Math.sqrt(60_000 / 5e6), box.y + 6)
  await expect(words(page)).toContainText('Sirius is the brightest star in the sky')
  await expect.poll(() => eye(page)).toBeLessThan(0.01)
})

test('the sky from the Sun, and back between the stars', async ({ page }) => {
  await openAt(page, 100_000)
  await button(page, 'Sky from the Sun').click()
  await expect(button(page, 'Between the stars')).toBeVisible()
  await expect.poll(() => eye(page)).toBeLessThan(0.01)
  // No planet, no orbit, and no border is there.
  await frames(page, 10)
  expect(await page.evaluate(() => window.app.places.filter(({ id }) => ['earth', 'jupiter', 'oort', 'voyager1'].includes(id)))).toEqual([])
  await button(page, 'Between the stars').click()
  await expect.poll(() => eye(page)).toBeGreaterThan(10)
})

test('a constellation falls apart, and its lines stay tied to its stars', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'orion')
  await expect(title(page)).toHaveText('Orion')
  await button(page, 'Travel through time').click()
  await expect(flag(page)).toHaveText('Today')
  await expect(title(page)).toHaveText('Orion')
  const spot = (name: string) => page.locator(`#labels .label.seen:text-is("${name}")`)
  await expect(spot('Betelgeuse')).toBeVisible()
  /** How far one of its closest stars has moved in the sky since today, degrees. */
  const apart = () => page.evaluate(() => {
    const [a, b] = [0, window.app.t].map((t) => window.app.system.position('star-tabit', t))
    return (Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b)) * 180) / Math.PI
  })
  expect(await apart()).toBeLessThan(0.1)
  await line(page).focus()
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight')
  await expect(words(page)).toContainText('The lines stay tied to them')
  expect(await apart()).toBeGreaterThan(10)
})

test('whatever is only there today ends the travel', async ({ page }) => {
  for (const [name, heading] of [['mars', 'Mars'], ['voyager 1', 'Voyager 1'], ['oort', 'Oort cloud'], ['milky way', 'Milky Way']] as const) {
    await openAt(page, -2_000_000)
    await search(page, name)
    await expect(title(page), name).toHaveText(heading)
    await expect(flag(page), name).toBeHidden()
    expect(Math.abs(await years(page)), name).toBeLessThan(0.01)
  }
})

test('the card of a star says where it is by then, and keeps the values of today', async ({ page }) => {
  await openAt(page, 1_000_000)
  await page.keyboard.press('/')
  await page.keyboard.type('HIP 89825')
  await expect(page.locator('#search')).toContainText('Gliese 710')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Gliese 710')
  await expect(words(page)).toContainText('from the Sun, 1 million years from now. Calculated from how it moves today. It will be closest 1.28 million years from now, at 0.17 light-years.')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('All values are those of today.')
  await expect(page.locator('#panel').getByRole('button', { name: 'Send a flash' })).toHaveCount(0)
  // Escape closes one thing after the other, and the timeline comes last.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(title(page)).toHaveText('1 million years from now')
  await page.keyboard.press('Escape')
  await expect(flag(page)).toBeHidden()
})

test('links and the way back lead to the same years', async ({ page }) => {
  await listenToClipboard(page)
  await openAt(page, 300_000)
  const link = await copyLink(page)
  expect(link).toContain('years=300000')
  await search(page, 'vega')
  await expect(title(page)).toHaveText('Vega')
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  await expect(flag(page)).toBeHidden()
  await page.goBack()
  await expect(title(page)).toHaveText('Vega')
  await expect(flag(page)).toHaveText('300,000 years from now')
  await page.goBack()
  await expect(title(page)).toHaveText('300,000 years from now')
  await page.reload()
  await expect(flag(page)).toHaveText('300,000 years from now', { timeout: 30000 })
})

test('the search and an address of its own lead there, and the details have all moments', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'time travel')
  await expect(flag(page)).toHaveText('Today', { timeout: 30000 })
  expect(await page.evaluate(() => location.pathname)).toBe('/stars-over-time/')
  await expect.poll(() => eye(page)).toBeGreaterThan(10)
  await openDetails(page)
  await page.locator('#panel summary', { hasText: 'Moments' }).click()
  await page.locator('#panel').getByRole('button', { name: /Vega/ }).click()
  await expect(words(page)).toContainText('Vega is the brightest star in the sky')
})

test('the tour through a million years shows each moment, and ends on the timeline', async ({ page }) => {
  await start(page, 'free')
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^The sky in a million years/ }).click()
  for (const [heading, when] of [['The Big Dipper today', 'Today'], ['In 36,000 years', '36,000 years from now'], ['In 100,000 years', '100,000 years from now'], ['In 1.28 million years', '1.28 million years from now'],
    ['820,000 years ago', '820,000 years ago'], ['In five million years', '5 million years from now']]) {
    await expect(title(page)).toHaveText(heading, { timeout: 30000 })
    await expect(flag(page)).toHaveText(when)
    if (heading === 'In 36,000 years') await expect(page.locator('#labels .label.seen:text-is("Ross 248")')).toBeVisible()
    if (heading !== 'In five million years') await button(page, 'Next').click()
  }
  await button(page, 'Finish').click()
  await expect(title(page)).toHaveText('5 million years from now')
  await expect(flag(page)).toBeVisible()
})

test.describe('trails', () => {
  const shown = (page: Page) => page.evaluate(() => (window.app.sky as unknown as { trails: { mesh: { visible: boolean } } }).trails.mesh.visible)
  test('show only for those who want them, and only at another time', async ({ page }) => {
    await openAt(page, 200_000)
    expect(await shown(page)).toBe(false)
    await openMenu(page, 'Options')
    await page.getByRole('switch', { name: /^Trails of the stars/ }).click()
    await page.keyboard.press('Escape')
    await expect.poll(() => shown(page)).toBe(true)
    await button(page, 'Back to now').click()
    await expect.poll(() => shown(page)).toBe(false)
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true })
  test('the line moves below the flag, and everything has room', async ({ page }) => {
    await openAt(page, 0)
    const [bar, plate] = [(await page.locator('#ages').boundingBox())!, page.locator('#ages .flag p')]
    await expect(page.locator('#ages')).toHaveClass(/moves/)
    await page.mouse.move(180, bar.y + 25)
    await page.mouse.down()
    await page.mouse.move(80, bar.y + 25, { steps: 5 })
    await page.mouse.up()
    await expect(flag(page)).toHaveText(/years from now/)
    const box = (await plate.boundingBox())!
    expect(Math.abs(box.x + box.width / 2 - 180)).toBeLessThan(2)
    for (const el of await page.locator('#title .act > *').all()) {
      const { x, width, y, height } = (await el.boundingBox())!
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + width).toBeLessThanOrEqual(360)
      expect(y + height).toBeLessThanOrEqual(box.y)
    }
  })
})
