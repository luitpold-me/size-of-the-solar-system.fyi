import type { Page } from '@playwright/test'
import data from '../../src/data/moments.json' with { type: 'json' }
import { copyLink, expect, frames, listenToClipboard, openDetails, openMenu, search, start, test, title } from './app.ts'

// Who saves data does not get the faint stars, and most tests save data. The music would only be in the way here.
const settings = (more = {}) => ({ cookies: [], origins: [{ origin: 'http://localhost:5173', localStorage: [{ name: 'settings', value: JSON.stringify({ intro: false, music: false, ...more }) }] }] })
test.use({ music: true, storageState: settings() })

/** The years of all moments on the line. */
const MOMENTS = [...data.passes, ...data.peaks].map(([, years]) => years)
const flag = (page: Page) => page.locator('#ages .flag b')
const words = (page: Page) => page.locator('#panel .first p').first()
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

test('on a phone, it still says that places are calculated while something covers the title', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await openAt(page, 300_000)
  await expect(page.locator('#ages .flag')).toHaveText(/calculated/)
  for (const button of ['#layers-button', '#time-button']) {
    await page.locator(button).click()
    await expect(page.locator('#panel')).toBeHidden()
    await expect(page.locator('#truth')).toBeVisible()
    await expect(page.locator('#truth')).toHaveText('Calculated from how the stars move today.')
  }
})

test('a button among the stars opens the timeline, and a button leads back to the planets of today', async ({ page }) => {
  await start(page, 'free')
  const ready = () => page.evaluate(() => window.app.faint.moves)
  await page.evaluate(() => window.app.camera.restore('free', 0.6, 0.5, 40 * 9.4607e12, [0, 0, 0]))
  await expect(title(page)).toHaveText('Nearest stars')
  await expect(flag(page)).toBeHidden()
  // The speeds of all stars are only for those who travel.
  expect(await ready()).toBe(false)
  // The menu has it under the same name.
  await page.click('#menu-button')
  await expect(page.locator('#menu').getByRole('button', { name: /^Stars over time/ })).toContainText('Watch them move for millions of years')
  await page.click('#menu-button')
  await button(page, 'Stars over time').click()
  await expect(flag(page)).toHaveText('Today')
  await expect(title(page)).toHaveText('Stars over time')
  await expect(words(page)).toContainText('Drag the line, or press Play')
  await expect(page.locator('#scale')).toBeHidden()
  expect(await ready()).toBe(true)
  // With reduced motion, nothing moves until somebody wants it.
  await expect(button(page, 'Play')).toBeVisible()
  const before = await years(page)
  await button(page, 'Play').click()
  await expect(page.locator('#clock')).toContainText('30,000 years per second')
  await expect.poll(() => years(page)).toBeGreaterThan(before + 5000)
  await page.keyboard.press(',')
  await expect(page.locator('#clock')).toContainText('10,000 years per second')
  await button(page, 'Pause').click()
  await expect(clock(page)).toHaveText(/^Year [\d,]+$/)
  await button(page, 'Back to today').click()
  await expect(flag(page)).toBeHidden()
  await expect(page.locator('#scale')).toBeVisible()
  await expect(clock(page)).toHaveText(/20\d\d/)
  expect(Math.abs(await years(page))).toBeLessThan(0.01)
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
})

test('at another time, the view always says that it is calculated', async ({ page }) => {
  await openAt(page, 1_000_000)
  await expect(title(page)).toHaveText('Stars over time')
  for (const go of [async () => {}, () => button(page, 'See it from the Sun').click(), () => search(page, 'vega'), () => search(page, 'orion')]) {
    await go()
    await frames(page, 10)
    await expect(page.locator('#ages .flag p')).toBeVisible()
    await expect(page.locator('#ages .flag')).toHaveText(/calculated/)
  }
})

test('the name stays the same whatever the year, also for the way back, and the flag says which one it is', async ({ page }) => {
  await openAt(page, 1_000_000)
  for (const text of ['+100,000', '−1 million']) {
    await page.locator('#ages .stop', { hasText: text }).click({ force: true })
    await expect(flag(page)).toHaveText(text === '+100,000' ? '100,000 years from now' : '1 million years ago')
    await expect(page.locator('#ages .flag small')).toHaveText('calculated')
    await expect(page.locator('#panel h1')).toHaveText('Stars over time')
    await expect(page.locator('#panel')).toHaveAttribute('aria-label', 'Stars over time')
    await expect(page.locator('#panel')).toHaveAccessibleDescription(text === '+100,000' ? /100,000 years from now ?calculated$/ : /1 million years ago ?calculated$/)
  }
  await search(page, 'sirius')
  await expect(title(page)).toHaveText('Sirius')
  await page.locator('#panel > .close').click()
  await expect(title(page)).toHaveText('Stars over time')
})

test('all of the flag stays on the screen at both ends of the line, and beside the search', async ({ page }) => {
  const plate = page.locator('#ages .flag p')
  for (const [width, height] of [[1280, 800], [600, 400]]) {
    await page.setViewportSize({ width, height })
    for (const at of [-5_000_000, -3_000_000, 5_000_000]) {
      await openAt(page, at)
      const box = (await plate.boundingBox())!
      expect(box.x, `${at}`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `${at}`).toBeLessThanOrEqual(width)
      await page.keyboard.press('/')
      const list = (await page.locator('#search').boundingBox())!
      await expect(plate).toBeVisible()
      await expect.poll(async () => (await plate.boundingBox())!.x, { message: `${at}, ${width} px` }).toBeGreaterThanOrEqual(list.x + list.width - 1)
      await page.keyboard.press('Escape')
    }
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
  await expect(words(page)).toContainText('This is the closest flyby that is known well.')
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
  await button(page, 'See it from the Sun').click()
  await expect(button(page, 'Fly among the stars')).toBeVisible()
  await expect.poll(() => eye(page)).toBeLessThan(0.01)
  // No planet, no orbit, and no border is there.
  await frames(page, 10)
  expect(await page.evaluate(() => window.app.places.filter(({ id }) => ['earth', 'jupiter', 'oort', 'voyager1'].includes(id)))).toEqual([])
  await button(page, 'Fly among the stars').click()
  await expect.poll(() => eye(page)).toBeGreaterThan(10)
})

test('a constellation falls apart, and its lines stay tied to its stars', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'orion')
  await expect(title(page)).toHaveText('Orion')
  await button(page, 'Stars over time').click()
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
  await expect(words(page)).toContainText('The lines stay tied to its stars')
  expect(await apart()).toBeGreaterThan(10)
})

test('every press of an arrow key counts, however fast they come', async ({ page }) => {
  const press = (times: number, slowly: boolean) => line(page).evaluate(async (el, [times, slowly]) => {
    for (let i = 0; i < times; i++) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      if (slowly) for (let k = 0; k < 2; k++) await new Promise(requestAnimationFrame)
    }
  }, [times, slowly] as const)
  await openAt(page, 0)
  await press(8, true)
  const far = await years(page)
  expect(far).toBeGreaterThan(1000)
  await openAt(page, 0)
  // All of them before the next picture.
  await press(8, false)
  expect((await years(page)) / far).toBeCloseTo(1, 2)
  // Back by one mark and on by two is one further on, also within one picture.
  const marks = (keys: string[]) => line(page).evaluate((el, keys) => { for (const key of keys) el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) }, keys)
  await openAt(page, 1_000_000)
  await marks(['PageUp'])
  const next = await years(page)
  await openAt(page, 1_000_000)
  await marks(['PageUp', 'PageUp', 'PageDown'])
  expect(await years(page)).toBeCloseTo(next, -2)
  await marks(['PageUp', 'PageDown', 'PageUp'])
  expect(await years(page)).toBeGreaterThan(next + 1000)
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
  await expect(words(page)).toContainText('light-years from the Sun. Closest 1.28 million years from now, at 0.17 light-years.')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('All values are those of today.')
  await expect(page.locator('#panel').getByRole('button', { name: 'Send a flash' })).toHaveCount(0)
  // Escape closes one thing after the other, and the timeline comes last.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(title(page)).toHaveText('Stars over time')
  await expect(flag(page)).toHaveText('1 million years from now')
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
  // Hidden, it would still have its old text.
  await expect(flag(page)).toBeVisible()
  await expect(flag(page)).toHaveText('300,000 years from now')
  expect(Math.abs((await years(page)) - 300_000)).toBeLessThan(100)
  await page.goBack()
  await expect(title(page)).toHaveText('Stars over time')
  await expect(flag(page)).toHaveText('300,000 years from now')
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
  await expect(title(page)).toHaveText('Stars over time')
  await expect(flag(page)).toHaveText('5 million years from now')
  await expect(flag(page)).toBeVisible()
})

test('a tour through the years survives a new start of the page, and waits while somebody goes on alone', async ({ page }) => {
  await page.goto('/the-sky-in-a-million-years/')
  await expect(title(page)).toHaveText('The Big Dipper today', { timeout: 30000 })
  await button(page, 'Next').click()
  await expect(flag(page)).toHaveText('36,000 years from now')
  // Its place is written down once a second.
  await expect.poll(() => page.evaluate(() => (history.state as { guide?: { step: number } | null }).guide?.step)).toBe(1)
  await page.reload()
  await expect(title(page)).toHaveText('In 36,000 years', { timeout: 30000 })
  await expect(flag(page)).toHaveText('36,000 years from now')
  // The text of a stop is about its moment only.
  await line(page).focus()
  await page.keyboard.press('PageDown')
  await expect(title(page)).toHaveText('Stars over time')
  await expect(flag(page)).toHaveText('27,000 years from now')
  await button(page, 'Back to the tour').click()
  await expect(title(page)).toHaveText('In 36,000 years')
  await expect(flag(page)).toHaveText('36,000 years from now')
  // From the timeline, another start of it begins at its first stop.
  await button(page, 'End the tour').click()
  await expect(title(page)).toHaveText('Stars over time')
  await expect(flag(page)).toHaveText('36,000 years from now')
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^The sky in a million years/ }).click()
  await expect(title(page)).toHaveText('The Big Dipper today')
  await expect(flag(page)).toBeVisible()
})

test('the card of a star goes along when the timeline opens', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'betelgeuse')
  await expect(words(page)).toContainText('from Earth')
  await search(page, 'stars over time')
  await expect(flag(page)).toHaveText('Today', { timeout: 30000 })
  await expect(title(page)).toHaveText('Betelgeuse')
  await expect(words(page)).toContainText('light-years from the Sun.')
  await line(page).focus()
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('#ages .flag')).toHaveText(/calculated/)
})

test('where a star is, and when it is closest, is only said if that is known', async ({ page }) => {
  // Its old speed has no error, and it is far away.
  await openAt(page, 1_000_000)
  await search(page, 'wasat')
  await expect(title(page)).toHaveText('Wasat')
  await expect(words(page)).toHaveText('Its place then is too uncertain to show. When it is closest to the Sun is uncertain, too.')
  await expect(page.locator('#labels .label.seen:text-is("Wasat")')).toHaveCount(0)
  // By then, another star could be brighter than any of those that are known.
  await openAt(page, 2_300_000)
  await expect(words(page)).toContainText('Which star is the brightest in the sky by then is not known well enough.')
})

test('a player leads from moment to moment, also from a star, and keeps the keyboard at both ends', async ({ page }) => {
  await openAt(page, 4_600_000)
  const player = page.locator('#panel').getByRole('group', { name: 'Moments' })
  await expect(player.getByRole('button')).toHaveCount(3)
  // How fast time runs is a matter of the time.
  await expect(page.locator('#panel').getByRole('button', { name: 'Backward' })).toHaveCount(0)
  await player.getByRole('button', { name: 'The next moment' }).focus()
  await page.keyboard.press('Enter')
  await expect(flag(page)).toHaveText('4.84 million years from now')
  // There is none after that.
  await expect(player.getByRole('button', { name: 'The next moment' })).toHaveAttribute('aria-disabled', 'true')
  await expect(player.getByRole('button', { name: 'The next moment' })).toBeFocused()
  await page.keyboard.press('Enter')
  await frames(page, 6)
  await expect(flag(page)).toHaveText('4.84 million years from now')
  await expect(player.getByRole('button', { name: 'The moment before' })).toHaveAttribute('aria-disabled', 'false')
  await search(page, 'vega')
  await expect(title(page)).toHaveText('Vega')
  await player.getByRole('button', { name: 'The moment before' }).click()
  await expect(flag(page)).toHaveText('4.48 million years from now')
  await expect(title(page)).not.toHaveText('Vega')
  await player.getByRole('button', { name: 'Play' }).click()
  await expect(player.getByRole('button', { name: 'Pause' })).toBeVisible()
})

test('light, and a hand that still holds the line, leave the years alone', async ({ page }) => {
  await openAt(page, 0)
  await page.keyboard.press('f')
  await expect(title(page)).toHaveText('Flash from the Sun')
  await expect(flag(page)).toBeHidden()
  await openAt(page, 300_000)
  const box = (await page.locator('#ages').boundingBox())!
  await page.mouse.move(700, box.y + 30)
  await page.mouse.down()
  await page.mouse.move(760, box.y + 30, { steps: 3 })
  await page.keyboard.press('n')
  await page.mouse.move(900, box.y + 30, { steps: 3 })
  await page.mouse.up()
  await expect(flag(page)).toBeHidden()
  expect(Math.abs(await years(page))).toBeLessThan(0.01)
  // The flag only says where one is.
  await openAt(page, 1_000_000)
  const plate = (await page.locator('#ages .flag p').boundingBox())!
  await page.mouse.click(plate.x + plate.width / 2, plate.y + plate.height / 2)
  await frames(page, 6)
  await expect(flag(page)).toHaveText('1 million years from now')
})

test('links from elsewhere lead no further than what is calculated', async ({ page }) => {
  await openAt(page, 5_000_000)
  await expect(flag(page)).toHaveText('5 million years from now')
  await page.goto('about:blank')
  await openAt(page, 1_000_000, '&card=saturn')
  await expect(title(page)).toHaveText('Stars over time')
  await expect(flag(page)).toHaveText('1 million years from now')
  await page.goto('about:blank')
  await page.goto('/#at=sun&view=free&km=1.3e15&turn=30,20&years=6000000')
  await expect(page.locator('#status')).toContainText('more than five million years away', { timeout: 30000 })
})

test('a number on the line leads to exactly that year, and keeps the constellation', async ({ page }) => {
  await openAt(page, 0)
  await search(page, 'orion')
  const tap = async (text: string) => {
    const box = (await page.locator('#ages .stop', { hasText: text }).boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  }
  // Marks are close to both of these.
  for (const [text, wanted] of [['+100,000', 100_000], ['−1 million', -1_000_000]] as const) {
    await tap(text)
    expect(Math.abs((await years(page)) - wanted), text).toBeLessThan(1)
    await expect(title(page), text).toHaveText('Orion')
  }
  // After a look at the past, Play goes ahead from today.
  await button(page, 'Play').click()
  for (let i = 0; i < 6; i++) await page.keyboard.press(',')
  await expect(page.locator('#moment')).toContainText('Backward')
  await tap('Today')
  await button(page, 'Play').click()
  await expect(page.locator('#moment')).toContainText('years per second')
  await expect(page.locator('#moment')).not.toContainText('Backward')
})

test('a mouse on a mark says what happens there, all the way up to its tip', async ({ page }) => {
  await openAt(page, 200_000)
  const box = (await page.locator('#ages .moment[aria-label^="Gliese 710"]').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + 1)
  await expect(page.locator('#tip')).toContainText('Gliese 710 passes the Sun')
  await page.mouse.click(box.x + box.width / 2, box.y + 1)
  await expect(words(page)).toContainText('Gliese 710 passes the Sun')
})

test('from the sky of the Sun, marks stay there, and Now shows the planets', async ({ page }) => {
  await openAt(page, 1_200_000)
  await button(page, 'The next moment').click()
  await expect(words(page)).toContainText('Gliese 710')
  // The closest of all once kept the eye from getting there.
  await button(page, 'See it from the Sun').click()
  await expect.poll(() => eye(page)).toBeLessThan(0.001)
  await expect(page.locator('#labels .label.seen:text-is("Gliese 710")')).toBeVisible()
  await button(page, 'The moment before').click()
  await expect(words(page)).toContainText('passes the Sun')
  expect(await eye(page)).toBeLessThan(0.001)
  await button(page, 'Back to today').click()
  await expect(title(page)).toHaveText('Solar System')
  await expect(page.locator('#labels .label.seen:text-is("Neptune")')).toBeVisible()
})

test('from a star, and with ever faster time, the way leads to the timeline', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'sirius')
  await expect(button(page, 'Stars over time')).toBeVisible()
  for (let i = 0; i < 7; i++) await page.keyboard.press('.')
  await expect(page.locator('#clock')).toContainText('1 year per second')
  await expect(flag(page)).toBeHidden()
  // The end of the list, but there is more to come.
  await frames(page, 20)
  await expect(page.locator('#faster')).not.toHaveAttribute('aria-disabled')
  await page.keyboard.press('.')
  await expect(flag(page)).toBeVisible({ timeout: 30000 })
  await expect.poll(() => years(page)).toBeGreaterThan(1000)
  await expect(title(page)).toHaveText('Sirius')
  for (let i = 0; i < 4; i++) await page.keyboard.press('.')
  await expect(page.locator('#faster')).toHaveAttribute('aria-disabled', 'true')
  await expect(page.locator('#slower')).not.toHaveAttribute('aria-disabled')
  // The moment that many have heard of can be found like a place.
  await search(page, 'gliese 710')
  await expect(words(page)).toContainText('Gliese 710 passes the Sun at 0.17 light-years.')
})

test.describe('with all satellites', () => {
  test.use({ storageState: settings({ satellites: true }) })
  test('they are gone at other times, and come back with Earth', async ({ page }) => {
    const dots = () => page.evaluate(() => window.app.satellites.near)
    await page.goto('/#at=earth&view=free&km=90000&turn=30,20&card=earth')
    await expect(title(page)).toHaveText('Earth', { timeout: 30000 })
    await expect.poll(dots).toBe(true)
    await search(page, 'stars over time')
    await expect(flag(page)).toBeVisible({ timeout: 30000 })
    expect(await dots()).toBe(false)
    await line(page).focus()
    await page.keyboard.press('End')
    await expect(flag(page)).toHaveText('5 million years from now')
    await search(page, 'earth')
    await expect.poll(dots).toBe(true)
  })
})

test('a date leads from millions of years back to the planets', async ({ page }) => {
  await openAt(page, 1_000_000)
  await page.click('#time-button')
  await page.locator('#when').getByLabel('Date').fill('1969-07-20')
  await page.keyboard.press('Enter')
  await expect(flag(page)).toBeHidden()
  await expect(clock(page)).toContainText('Jul 20, 1969')
  // Time stood because of the timeline, and not because somebody wanted it to.
  await expect(page.locator('#clock span')).toBeEmpty()
  await search(page, 'earth')
  await expect(title(page)).toHaveText('Earth')
  await expect(clock(page)).toContainText('Jul 20, 1969')
})

test('the years right after the data of the planets are there as well', async ({ page }) => {
  for (const at of [100, -140]) {
    await page.goto('about:blank')
    await openAt(page, at)
    await expect(flag(page)).toHaveText(at > 0 ? '100 years from now' : '140 years ago')
  }
})

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  test('the way to a moment can be stopped, and three presses lead three moments on', async ({ page }) => {
    await openAt(page, 0)
    for (let i = 0; i < 3; i++) await button(page, 'The next moment').click()
    await expect(button(page, 'Pause')).toBeVisible()
    await expect(flag(page)).toHaveText('60,000 years from now', { timeout: 30000 })
    await expect(button(page, 'Play')).toBeVisible()
    await button(page, 'The next moment').click()
    await button(page, 'Pause').click()
    await expect(button(page, 'Play')).toBeVisible()
    const stopped = await years(page)
    await frames(page, 10)
    expect(await years(page)).toBeCloseTo(stopped, 0)
    expect(stopped).toBeLessThan(82_000)
  })
})

// The largest and the smallest room for the words, in all languages.
for (const [language, width, height] of [['en', 360, 640], ['vi', 360, 640], ['vi', 600, 400], ['de', 360, 640], ['de', 600, 400], ['en', 1280, 800]] as const) {
  test.describe(`${language}, ${width} px`, () => {
    test.use({ viewport: { width, height }, storageState: settings({ language }) })
    test('nothing in the title moves while the years go by', async ({ page }) => {
      test.slow()
      await openAt(page, 0)
      /** Goes to some years, and says how high the title and the words in it are there, and what they say. */
      const look = (all: number[]) => page.evaluate(async (all) => {
        const [found, box] = [[] as { title: number; words: number; says: string }[], document.querySelector<HTMLElement>('#panel')!]
        const today = Date.now() / 86400000 - 10957.5
        for (const years of all) {
          window.app.setTime(today + years * 365.25)
          // The text is written ten times a second.
          await new Promise((go) => setTimeout(go, 120))
          for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
          const words = box.querySelector<HTMLElement>('.far')!
          found.push({ title: box.offsetHeight, words: words.offsetHeight, says: words.textContent! })
        }
        return found
      }, all)
      const steps = [-4_900_000, -1_500_000, -300_000, 0, 150_000, 1_000_000, 4_900_000]
      const moments = await look([...MOMENTS, ...steps])
      expect(new Set(moments.map(({ says }) => says)).size).toBeGreaterThan(25)
      for (const m of moments) expect(m, m.says).toMatchObject({ title: moments[0].title, words: moments[0].words })
      // Around whatever is chosen, there is the same room.
      for (const name of ['orion', 'vega', 'wasat', 'sun']) {
        await search(page, name)
        await frames(page, 6)
        const chosen = await look(steps)
        for (const m of chosen) expect(m, m.says).toMatchObject({ title: chosen[0].title, words: moments[0].words })
      }
    })
  })
}

test('while time runs, the words only change for something that can be read', async ({ page }) => {
  await openAt(page, 70_000)
  await expect(words(page)).toHaveText('Brightest star in the sky: Sirius.')
  await page.locator('#panel').evaluate((el) => {
    const said: string[] = Object.assign(window, { said: [] }).said
    new MutationObserver(() => { const says = el.querySelector('.far')!.textContent!; if (says !== said.at(-1)) said.push(says) }).observe(el, { childList: true, characterData: true, subtree: true })
  })
  // As fast as it gets, a flyby and the best time of Vega are each over in less than a tenth of a second.
  for (let i = 0; i < 3; i++) await page.keyboard.press('.')
  await expect.poll(() => years(page), { timeout: 60_000 }).toBeGreaterThan(300_000)
  await page.keyboard.press('Space')
  await frames(page, 6)
  const said = await page.evaluate(() => (window as unknown as { said: string[] }).said)
  // One of them stands there again at the end, when time does.
  expect(said.slice(0, -1).filter((text) => text.includes('passes the Sun') || text.includes('is the brightest star'))).toEqual([])
  expect(said.length).toBeLessThan(4)
})

test.describe('trails', () => {
  const shown = (page: Page) => page.evaluate(() => (window.app.sky as unknown as { trails: { mesh: { visible: boolean } } }).trails.mesh.visible)
  test('show only for those who want them, and only at another time', async ({ page }) => {
    await openAt(page, 200_000)
    expect(await shown(page)).toBe(false)
    await openMenu(page, 'Layers')
    await page.getByRole('switch', { name: /^Trails of the stars/ }).click()
    await page.keyboard.press('Escape')
    await expect.poll(() => shown(page)).toBe(true)
    await button(page, 'Back to today').click()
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
    // All of the drawer is below the line.
    for (const el of await page.locator('#panel .act > *').all()) {
      const { x, width, y, height } = (await el.boundingBox())!
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + width).toBeLessThanOrEqual(360)
      expect(y).toBeGreaterThanOrEqual(bar.y + bar.height)
      expect(y + height).toBeLessThanOrEqual(640)
    }
  })
})

test('leaving with open details works, and leads to the picked date', async ({ page }) => {
  for (const leave of ['Now', 'a date']) {
    await openAt(page, 1_000_000)
    await openDetails(page)
    await expect(page.locator('#panel')).toContainText('Stars over time')
    if (leave === 'Now') await page.keyboard.press('n')
    else {
      await page.keyboard.press('t')
      await page.locator('#when').getByLabel('Date').fill('1985-03-14')
      await page.keyboard.press('Enter')
    }
    await expect(flag(page)).toBeHidden()
    await expect(page.locator('#panel')).toBeHidden()
    await expect(clock(page)).toContainText(leave === 'Now' ? String(new Date().getUTCFullYear()) : 'Mar 14, 1985')
  }
})

test('whoever goes on through time does not get the words of a stop that they have left', async ({ browser }) => {
  for (const [key, text] of [['n', /20\d\d/], ['Space', /^Year/]] as const) {
    const context = await browser.newContext({ storageState: settings() })
    const page = await context.newPage()
    let arrive = () => {}
    const held = new Promise<void>((go) => { arrive = go })
    await page.route(/ephemeris-rest\.bin$/, async (route) => {
      await held
      await route.continue()
    })
    await page.goto('/the-sky-in-a-million-years/#at=sun&view=free&km=1.3e15&turn=30,20&years=1279000&paused&stop=4')
    await expect(flag(page)).toBeVisible({ timeout: 30000 })
    await page.keyboard.press(key)
    arrive()
    await page.waitForFunction(() => window.app.complete, null, { timeout: 30000 })
    await frames(page, 6)
    await expect(page.locator('#panel')).not.toContainText('Gliese 710 is')
    await expect(clock(page)).toHaveText(text)
    await context.close()
  }
})

test('a screen reader hears no pause after a way through the years, and Hide leaves only the stars', async ({ page }) => {
  // Otherwise there is no way, only the arrival.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await openAt(page, 0)
  await page.evaluate(() => {
    const heard: string[] = Object.assign(window, { heard: [] }).heard
    new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => heard.push(n.textContent!.trim())))).observe(document.querySelector('#spoken')!, { childList: true })
  })
  await line(page).focus()
  await page.keyboard.press('PageUp')
  await expect.poll(() => years(page), { timeout: 60000 }).not.toBeCloseTo(0, -1)
  await expect.poll(() => page.locator('#ages').evaluate((el) => el.checkVisibility())).toBe(true)
  await expect(page.locator('#clock span')).toHaveText('Paused', { timeout: 60000 })
  await frames(page, 4)
  expect(await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual([])
  await page.keyboard.press('u')
  await expect.poll(() => page.locator('#ages').evaluate((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))).toBe(false)
  await page.keyboard.press('u')
  await expect(flag(page)).toBeVisible()
})

test('from beside a planet, the travel begins without a word about the end of its data', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/#at=mars&view=free&km=1.3e15&turn=30,20&card=mars')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await page.evaluate(() => {
    const said: string[] = Object.assign(window, { said: [] }).said
    new MutationObserver(() => said.push(document.querySelector('#status')!.textContent!)).observe(document.querySelector('#status')!, { childList: true, characterData: true, subtree: true })
  })
  await search(page, 'stars over time')
  await expect(flag(page)).toBeVisible({ timeout: 30000 })
  await expect.poll(() => years(page), { timeout: 30000 }).toBeGreaterThan(200)
  expect((await page.evaluate(() => (window as unknown as { said: string[] }).said)).filter((text) => text.includes('data'))).toEqual([])
})
