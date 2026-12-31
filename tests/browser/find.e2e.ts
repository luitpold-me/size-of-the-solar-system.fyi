import type { Page } from '@playwright/test'
import { expect, eyeFrom, frames, length, openDetails, search, start, sub, test, title } from './app.ts'

const shelf = (page: Page, id: string) => page.locator(`[data-shelf=${id}]`)
const way = (page: Page, id: string) => page.locator(`[data-way="${id}"]`)
const line = (page: Page, name: string) => page.locator('.entry').filter({ has: page.locator('span > span', { hasText: new RegExp(`^${name}$`) }) })
const field = (page: Page) => page.locator('#search input')
const top = (page: Page) => page.locator('.lists').evaluate((el) => el.scrollTop)

test('an empty search shows everything there is, and places to start', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await expect(page.locator('.shelf')).toHaveCount(8)
  await expect(shelf(page, 'moons')).toHaveText('460Moons')
  await expect(line(page, 'Ganymede')).toContainText('Largest moon')
  // Nothing belongs to the Sun alone.
  await expect(page.locator('.shelves h3')).toHaveText(['Good places to start'])
  await page.keyboard.type('ti')
  await expect(page.locator('.shelf').first()).toBeHidden()
  await expect(page.locator('#found li').first()).toContainText('Titan')
  // Who finds nothing can still look around.
  await page.keyboard.type('xyzxyz')
  await expect(page.locator('.lists > .note')).toHaveText('Nothing by this name.')
  await expect(page.locator('#search [role=status]')).toHaveText('Nothing by this name.')
  await expect(page.locator('.shelf')).toHaveCount(8)
  await field(page).fill('beetlejuice')
  await expect(page.locator('.lists > .note')).toContainText('Did you mean')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Betelgeuse')
})

test('a list opens again where somebody has chosen from it, until they leave it', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await shelf(page, 'moons').click()
  await expect(page.locator('.shelves h2')).toHaveText('Moons')
  await way(page, 'saturn').click()
  await expect(way(page, 'saturn')).toHaveAttribute('aria-pressed', 'true')
  await line(page, 'Helene').scrollIntoViewIfNeeded()
  const before = await top(page)
  expect(before).toBeGreaterThan(100)
  await line(page, 'Helene').click()
  await expect(title(page)).toHaveText('Helene')
  await expect(page.locator('#search')).toBeHidden()

  await page.keyboard.press('/')
  await expect(line(page, 'Helene')).toBeVisible()
  await expect(line(page, 'Helene')).toHaveAttribute('aria-current', 'true')
  expect(await top(page)).toBe(before)
  // Typing still searches all there is.
  await page.keyboard.type('mars')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Mars')
  await page.keyboard.press('/')
  await expect(page.locator('.shelf')).toHaveCount(8)
  // Now with what is around the place somebody is at.
  await expect(page.locator('.shelves h3').first()).toHaveText('Around Mars')
  await expect(line(page, 'Phobos')).toBeVisible()
  await shelf(page, 'moons').click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('/')
  await expect(page.locator('.shelf')).toHaveCount(8)
})

test('the arrow keys reach every line, and letters go into the field and steer nothing', async ({ page }) => {
  await start(page)
  const mode = () => page.evaluate(() => window.app.camera.mode)
  await page.keyboard.press('/')
  await expect(field(page)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(shelf(page, 'planets')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(shelf(page, 'moons')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(shelf(page, 'small')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(page.locator('.shelves h2')).toBeFocused()
  await page.keyboard.press('3')
  await expect(field(page)).toBeFocused()
  await expect(field(page)).toHaveValue('3')
  expect(await mode()).toBe('top')
  await field(page).fill('')
  // Back to the shelf that somebody comes from.
  await page.locator('.head button').focus()
  await page.keyboard.press('Enter')
  await expect(shelf(page, 'moons')).toBeFocused()
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowUp')
  await expect(field(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('#search')).toBeHidden()
  expect(await mode()).toBe('top')
})

test('after a press with the mouse, too, letters go into the field', async ({ page }) => {
  await start(page)
  await search(page, 'neptune')
  await openDetails(page)
  await page.getByRole('button', { name: 'Moons with a known orbit' }).click()
  await way(page, 'saturn').click()
  await expect(way(page, 'saturn')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.shelves h2')).toBeFocused()
  await page.keyboard.press('3')
  await expect(field(page)).toHaveValue('3')
  expect(await page.evaluate(() => window.app.camera.mode)).toBe('top')
  await field(page).fill('')
  await page.keyboard.press('ArrowDown')
  await page.locator('.head button').click()
  await expect(shelf(page, 'moons')).toBeFocused()
  // This one opens the search everywhere else.
  await page.keyboard.press('/')
  await expect(field(page)).toBeFocused()
  await expect(field(page)).toHaveValue('')
  // The title lies half below it, so it waits.
  await expect(page.locator('#title')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#title')).toBeVisible()
  // Back to where somebody has come from.
  const link = page.getByRole('button', { name: 'Moons with a known orbit' })
  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.shelves h2')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(link).toBeFocused()
})

test('a list that was typed opens in its place, and a screen reader hears it', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  await page.keyboard.type('saturn moons')
  await page.keyboard.press('Enter')
  await expect(field(page)).toBeFocused()
  await expect(field(page)).toHaveValue('')
  await expect(way(page, 'saturn')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#search [role=status]')).toHaveText('Moons, Saturn, List of 292')
  await page.keyboard.type('largest moon')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Ganymede')
})

test('the arrow keys wait for lines that are not there yet', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await shelf(page, 'moons').click()
  // As on a computer that cannot keep up: only the keys make new lines.
  await page.evaluate(() => { IntersectionObserver.prototype.observe = () => {} })
  await page.keyboard.press('ArrowDown')
  const seen = await page.evaluate(() => {
    const names = new Set<string>()
    for (let i = 0; i < 200; i++) {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
      if (document.activeElement!.closest('li')) names.add(document.activeElement!.textContent!)
    }
    return names.size
  })
  // 169 have a name.
  expect(seen).toBe(169)
})

test('beside a wide view, the search goes when somebody goes on there', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await shelf(page, 'stars').click()
  // Leaving the window, or a press on its own words, is no reason.
  await field(page).evaluate((el: HTMLElement) => el.blur())
  await page.locator('.shelves h2').click()
  await expect(page.locator('#search')).toBeVisible()
  await page.locator('#search .close').click()
  await expect(page.locator('#search')).toBeHidden()
  await page.locator('#find-button svg').click()
  await page.mouse.click(1000, 500)
  await expect(page.locator('#search')).toBeHidden()
})

test('a long list grows while somebody scrolls, and has all of it at the end', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await shelf(page, 'stars').click()
  await way(page, 'name').click()
  const lines = page.locator('.entry')
  expect(await lines.count()).toBeLessThan(200)
  await expect.poll(async () => {
    await page.locator('.lists').evaluate((el) => { el.scrollTop = el.scrollHeight })
    return lines.count()
  }, { timeout: 20_000, intervals: [100] }).toBe(690)
  // The same for what was found. The one before the first is the last.
  await field(page).fill('star')
  const found = page.locator('#found [role=option]')
  const first = await found.count()
  expect(first).toBeLessThan(200)
  await field(page).focus()
  await page.keyboard.press('ArrowUp')
  await expect(found.last()).toHaveAttribute('aria-selected', 'true')
  expect(await found.count()).toBeGreaterThan(700)
})

test('moons without a name unfold where somebody is, by keyboard, too', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await shelf(page, 'moons').click()
  const more = page.getByRole('button', { name: /291 more without a name/ })
  // The lists above it grow on the way.
  await expect.poll(async () => {
    await page.locator('.lists').evaluate((el) => { el.scrollTop = el.scrollHeight })
    return page.locator('.entry').count()
  }).toBe(170)
  const before = await top(page)
  await more.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.shelves h3').last()).toContainText('291 more without a name')
  await expect(page.locator('.shelves section').last().locator('.entry').first()).toBeFocused()
  expect(await top(page)).toBeGreaterThan(before)
})

test('distances in the lists follow the clock', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.setTime(Date.UTC(2010, 0, 1) / 864e5 - 10957.5))
  await page.locator('#find-button svg').click()
  await shelf(page, 'craft').click()
  await expect(line(page, 'Cassini')).toContainText('Near Saturn')
  await page.evaluate(() => window.app.setTime(Date.UTC(2020, 0, 1) / 864e5 - 10957.5))
  await expect(line(page, 'Cassini')).toContainText('1997 to 2017')
  // A spacecraft that ends in the meantime does not take the focus or the place in the list with it.
  await page.evaluate(() => window.app.setTime(Date.UTC(2010, 0, 1) / 864e5 - 10957.5))
  await expect(line(page, 'Cassini')).toContainText('Near Saturn')
  await page.locator('.lists').evaluate((el) => { el.scrollTop = 200 })
  await line(page, 'Pioneer 11').evaluate((el) => el.focus({ preventScroll: true }))
  await page.evaluate(() => window.app.setTime(Date.UTC(2020, 0, 1) / 864e5 - 10957.5))
  await expect(line(page, 'Cassini')).toContainText('1997 to 2017')
  await expect(line(page, 'Pioneer 11')).toBeFocused()
  expect(await top(page)).toBe(200)
})

test('the card of a planet leads to the list of its moons', async ({ page }) => {
  await start(page)
  await search(page, 'neptune')
  await openDetails(page)
  await page.getByRole('button', { name: 'Moons with a known orbit' }).click()
  await expect(way(page, 'neptune')).toHaveAttribute('aria-pressed', 'true')
  await expect(line(page, 'Triton')).toBeVisible()
  await expect(page.locator('.shelves h2')).toBeFocused()
})

test('tours are found by their name', async ({ page }) => {
  await start(page)
  await search(page, 'moons worth')
  await expect(page).toHaveURL(/\/moons-worth-a-visit\/$/)
  await search(page, 'sizes')
  await expect(title(page)).toHaveText('Sizes')
})

test.describe('on a phone', () => {
  // Firefox knows no mobile pages, but fingers.
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true })
  /** Its keyboard comes with the focus of the field. */
  const coarse = (page: Page) => page.addInitScript(() => {
    const real = window.matchMedia
    window.matchMedia = (query) => (query === '(pointer: coarse)' ? Object.assign(new EventTarget(), { matches: true, media: query }) as MediaQueryList : real(query))
  })

  test('the keyboard waits for a tap on the field, and goes when somebody scrolls', async ({ page }) => {
    await coarse(page)
    await start(page)
    await page.locator('#find-button svg').tap()
    await expect(page.locator('#search')).toBeVisible()
    await expect(field(page)).not.toBeFocused()
    await shelf(page, 'moons').tap()
    await line(page, 'Titan').tap()
    await expect(title(page)).toHaveText('Titan')
    await page.locator('#find-button svg').tap()
    await expect(field(page)).not.toBeFocused()
    await expect(page.locator('.shelves h2')).toHaveText('Moons')
    await field(page).tap()
    await expect(field(page)).toBeFocused()
    await page.keyboard.type('i')
    await page.locator('.lists').dispatchEvent('touchmove')
    await expect(field(page)).not.toBeFocused()
    await expect(field(page)).toHaveValue('i')
    await page.locator('#found li').first().tap()
    await expect(title(page)).toHaveText('Io')
    // A list that was typed is not covered by the keyboard either.
    await page.locator('#find-button svg').tap()
    await field(page).tap()
    await page.keyboard.type('zodiac')
    await page.keyboard.press('Enter')
    await expect(page.locator('.shelves h2')).toBeFocused()
  })

  test('one step back leads from a list to the shelves, and the next one out', async ({ page }) => {
    await coarse(page)
    // The gesture of Android, which only Chromium passes on, and no test can make.
    await page.addInitScript(() => {
      const open = new Set<CloseWatcher>()
      Object.assign(window, { open, CloseWatcher: class { constructor() { open.add(this as unknown as CloseWatcher) } destroy() { open.delete(this as unknown as CloseWatcher) } } })
    })
    await start(page)
    await page.locator('#find-button svg').tap()
    await shelf(page, 'borders').tap()
    await expect(page.locator('.shelf')).toHaveCount(0)
    const back = () => page.evaluate(() => {
      const { open } = window as unknown as { open: Set<CloseWatcher> }
      const [last] = open
      open.clear()
      last.onclose!(new Event('close'))
      return open.size
    })
    // After the first step, the gesture still belongs to the search, and after the second one to the browser again.
    expect(await back()).toBe(1)
    await expect(shelf(page, 'borders')).toBeVisible()
    expect(await back()).toBe(0)
    await expect(page.locator('#search')).toBeHidden()
    await expect(title(page)).toHaveText('Solar System')
    // A key outside of the search does the same, and only once.
    await page.locator('#find-button svg').tap()
    await shelf(page, 'borders').tap()
    for (const seen of [true, false]) {
      await page.evaluate(() => (document.activeElement as HTMLElement).blur())
      await page.keyboard.press('Escape')
      await expect(shelf(page, 'borders')).toBeVisible({ visible: seen })
    }
    await expect(title(page)).toHaveText('Solar System')
  })

  for (const width of [360, 390]) {
    test(`everything fits, ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 640 })
      await start(page)
      await page.locator('#find-button svg').click()
      const wide = () => page.locator('.lists').evaluate((el) => [el.scrollWidth - el.clientWidth, ...[...el.querySelectorAll('span, small, b, h2, h3, p')].filter((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').map((x) => x.textContent)])
      expect(await wide()).toEqual([0])
      for (const id of ['planets', 'moons', 'craft', 'small', 'stars', 'figures', 'galaxy', 'borders']) {
        await shelf(page, id).click()
        await frames(page, 2)
        expect(await wide(), id).toEqual([0])
        await page.locator('.head button').click()
      }
    })
  }
})

test('the wheel scrolls the lists, and the view behind them stays where it is', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 680 })
  await start(page, 'free')
  const before = await eyeFrom(page, 'jupiter')
  await page.locator('#find-button svg').click()
  const middle = async (what: string) => {
    const box = (await page.locator(what).first().boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  }
  const turns = async (what: string) => {
    await middle(what)
    await page.mouse.wheel(0, 400)
    await expect.poll(() => top(page)).toBeGreaterThan(50)
    await page.locator('.lists').evaluate((el) => { el.scrollTop = 0 })
  }
  await turns('.shelf')
  await shelf(page, 'moons').click()
  await turns('.shelves h2')
  await turns('.entry')
  await field(page).fill('moon')
  await turns('#found li')
  // There is nothing to scroll in the field, and still it is not the view that somebody means.
  await middle('#search input')
  await page.mouse.wheel(0, 400)
  await frames(page, 30)
  expect(length(sub(await eyeFrom(page, 'jupiter'), before)) / length(before)).toBeLessThan(1e-6)
})

test('every line ends with a rule, and what follows one keeps its distance', async ({ page }) => {
  await start(page)
  await search(page, 'jupiter')
  await page.locator('#find-button svg').click()
  const look = () => page.locator('.lists').evaluate((lists) => {
    const all = [...lists.querySelectorAll<HTMLElement>('.entry, .shelf, .head, .ways, #found li')].filter((el) => el.checkVisibility())
    const text = (el: Element) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return range.getBoundingClientRect().top
    }
    const gaps = [...lists.querySelectorAll('h3')].filter((el) => el.checkVisibility()).map((el) => {
      const above = Math.max(lists.getBoundingClientRect().top - lists.scrollTop, ...[...all, ...lists.querySelectorAll('.note')].map((x) => x.getBoundingClientRect().bottom).filter((y) => y <= el.getBoundingClientRect().top + 1))
      return text(el) - above
    })
    return { bare: all.filter((el) => parseFloat(getComputedStyle(el).borderBottomWidth) < 0.5).map((el) => el.textContent), lines: all.length, gaps }
  })
  const seen: number[] = []
  const check = async () => {
    const { bare, lines, gaps } = await look()
    expect(bare).toEqual([])
    expect(lines).toBeGreaterThan(3)
    seen.push(...gaps)
  }
  await check()
  for (const id of ['planets', 'craft', 'stars']) {
    await shelf(page, id).click()
    await check()
    await page.getByRole('button', { name: 'Everything' }).click()
  }
  await field(page).fill('mars')
  await check()
  expect(seen.length).toBeGreaterThan(5)
  // Browsers put a line on whole pixels, and the text on parts of them.
  expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(1)
})

test('what was typed goes first, and the list behind it is as it was', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  const clear = page.locator('#search > .close')
  await expect(clear).toHaveAttribute('aria-label', 'Close')
  await shelf(page, 'stars').click()
  await way(page, 'large').click()
  await page.locator('.entry').nth(30).scrollIntoViewIfNeeded()
  const before = await top(page)
  expect(before).toBeGreaterThan(300)
  const back = async () => {
    await expect(field(page)).toHaveValue('')
    await expect(page.locator('.shelves h2')).toHaveText('Stars with a name')
    await expect(way(page, 'large')).toHaveAttribute('aria-pressed', 'true')
    expect(await top(page)).toBe(before)
  }
  await field(page).fill('mars')
  await expect(clear).toHaveAttribute('aria-label', 'Clear')
  await clear.click()
  await back()
  await expect(field(page)).toBeFocused()
  // Also after everything has stood there instead, because nothing had this name.
  await field(page).fill('xyzxyz')
  await expect(page.locator('.shelf')).toHaveCount(8)
  await page.keyboard.press('Escape')
  await back()
  await page.keyboard.press('Escape')
  await expect(page.locator('#search')).toBeHidden()
})

test('the way back stays in view, and hides no line that the keys go to', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await shelf(page, 'moons').click()
  await page.locator('.lists').evaluate((el) => { el.scrollTop = 900 })
  const back = page.getByRole('button', { name: 'Everything' })
  await expect(back).toBeInViewport()
  const lowest = (await page.locator('.head').boundingBox())!
  await page.locator('.entry').nth(30).focus()
  for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowUp')
  const focused = (await page.locator('.entry:focus').boundingBox())!
  expect(focused.y).toBeGreaterThanOrEqual(lowest.y + lowest.height - 1)
  // From right below the title, the button in it is closer than the line that is hidden behind it.
  const steps = await page.locator('.lists').evaluate((lists) => {
    const lines = [...lists.querySelectorAll<HTMLElement>('.entry')]
    return [0, 13, 27, 41].map((gap) => {
      lines[40].focus({ preventScroll: true })
      lists.scrollTop += lines[40].getBoundingClientRect().top - lists.querySelector('.head')!.getBoundingClientRect().bottom - gap
      lines[40].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }))
      return lines.indexOf(document.activeElement as HTMLElement)
    })
  })
  expect(steps).toEqual([39, 39, 39, 39])
  await back.click()
  await expect(page.locator('.shelf')).toHaveCount(8)
})

test('down from the title comes the order that is chosen, and it stays pressed under the finger', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  await shelf(page, 'moons').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.shelves h2')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(way(page, 'all')).toBeFocused()
  // The same button, not a new one in its place, which would get a ring.
  const mars = await way(page, 'mars').elementHandle()
  await way(page, 'mars').click()
  await expect(page.locator('.head small')).toHaveText('2')
  expect(await mars!.evaluate((el) => el.isConnected && el.ariaPressed)).toBe('true')
})

test('spacecraft say for which day their distances are', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await shelf(page, 'craft').click()
  await expect(page.locator('.part .note').first()).toHaveText(/^How far they are from the Sun on \w+ \d+, \d{4}\.$/)
})

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, locale: 'vi-VN' })

  test('the buttons above a list take one row, and the list begins on the screen', async ({ page }) => {
    await start(page)
    await page.locator('#find-button svg').click()
    // It says that somebody can type there, because no keyboard does.
    await expect(field(page)).toHaveAttribute('placeholder', 'Nhập tên')
    await expect(field(page)).not.toBeFocused()
    await shelf(page, 'moons').click()
    const row = page.locator('.ways')
    expect((await row.boundingBox())!.height).toBeLessThan(60)
    expect((await page.locator('.part .entry').first().boundingBox())!.y).toBeLessThan(320)
    for (const el of await row.locator('button').all()) {
      const { width, height } = await el.evaluate((x) => x.getBoundingClientRect())
      expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
    }
    // The last one comes out from under the fade.
    await way(page, 'pluto').tap()
    await expect(way(page, 'pluto')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.head small')).toHaveText('5')
    await expect(way(page, 'pluto')).toBeInViewport({ ratio: 1 })
    expect(await page.locator('.lists').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await field(page).fill('sao')
    await page.locator('#search > .close').tap()
    await expect(field(page)).toHaveValue('')
    await expect(page.locator('#search')).toBeVisible()
    await page.locator('#search > .close').tap()
    await expect(page.locator('#search')).toBeHidden()
  })
})

test('the search leaves no half of a number on the ruler', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 })
  await start(page)
  const says = page.locator('#scale .flag p')
  await expect(says).toBeVisible()
  await page.locator('#find-button svg').click()
  await expect(says).toBeHidden()
  await page.locator('#search .close').click()
  await expect(says).toBeVisible()
})

test('the whole system has a name to look for, too', async ({ page }) => {
  await start(page)
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  await search(page, 'the solar system')
  await expect(title(page)).toHaveText('Solar System')
})

test('moons around a planet have disks of one scale, and all names begin at the same place', async ({ page }) => {
  await start(page)
  await search(page, 'saturn')
  await page.locator('#find-button svg').click()
  const near = page.locator('.shelves section').first()
  await expect(near.locator('h3')).toHaveText('Around Saturn')
  await expect(near.locator('ellipse')).toHaveCount(4)
  const wide = (name: string) => line(page, name).locator('ellipse').evaluate((el) => el.getBoundingClientRect().width)
  // 5,150 and 1,531 km, as their lines say.
  expect(await wide('Titan') / await wide('Rhea')).toBeCloseTo(5150 / 1531, 1)
  const lefts = await near.locator('.entry > span').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().left)))
  expect(lefts).toHaveLength(6)
  expect(new Set(lefts).size).toBe(1)
  // One disk alone would say nothing.
  await search(page, 'earth')
  await page.locator('#find-button svg').click()
  await expect(near.locator('h3')).toHaveText('Around Earth')
  await expect(near.locator('.disk')).toHaveCount(0)
})

test('what arrives later comes last, and moves nobody who has gone down the list', async ({ page }) => {
  let arrive = () => {}
  const wait = new Promise<void>((go) => { arrive = go })
  await page.route(/catalog\.json$/, async (route) => { await wait; await route.continue() })
  await start(page)
  await page.keyboard.press('/')
  await page.keyboard.type('kappa')
  const marked = page.locator('#found [aria-selected="true"]')
  const count = () => page.locator('#found li').count()
  const before = await count()
  expect(before).toBeGreaterThan(1)
  await page.keyboard.press('ArrowDown')
  const name = (await marked.textContent())!
  arrive()
  await expect.poll(count).toBeGreaterThan(before)
  await expect(marked).toHaveText(name)
})

test('the largest stars say which of them are measured, and which are estimated', async ({ page }) => {
  await start(page)
  await page.locator('#find-button svg').click()
  await shelf(page, 'stars').click()
  await expect(page.locator('.part .note').first()).toContainText('like HIP 418')
  await way(page, 'large').click()
  await expect(page.locator('.part h3')).toHaveText(['Measured', 'Estimated'])
})
