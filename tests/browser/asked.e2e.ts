import { brightness, expect, frames, goTo, look, openMenu, place, search, start, test, title } from './app.ts'

// What people ask for: Pluto among the sizes, the Enterprise, which way is up, and the site as an app.

test('Pluto ends the row of sizes as a dwarf planet, and leads to the others', async ({ page }) => {
  await start(page)
  const pluto = page.locator('.label', { has: page.locator('small', { hasText: 'Dwarf planet' }) })
  await expect(pluto.locator('small')).toBeHidden()
  await look(page, 'row')
  await expect(title(page)).toHaveText('Sizes')
  await expect(pluto).toHaveText('Pluto Dwarf planet')
  await expect(pluto.locator('small')).toBeVisible()
  await expect.poll(async () => (await place(page, 'pluto')).x).toBeGreaterThan((await place(page, 'neptune')).x)
  // Only there it could be taken for the ninth planet. The numbers in the text change with the zoom, and the keyboard stays on the button.
  const others = page.getByRole('button', { name: 'All dwarf planets' })
  await others.focus()
  const before = await page.locator('#words').textContent()
  await page.keyboard.down('-')
  await expect(page.locator('#words')).not.toHaveText(before!)
  await page.keyboard.up('-')
  await expect(others).toBeFocused()
  await page.keyboard.press('Enter')
  const heading = page.locator('#search h3', { hasText: /^Dwarf planets$/ })
  await expect(heading).toBeInViewport()
  await expect(heading).toBeFocused()
  await expect(page.locator('#search').getByText('Eris')).toBeInViewport()
  await page.locator('#search').getByText('Eris').click()
  await expect(title(page)).toHaveText('Eris')
  await expect(pluto.locator('small')).toBeHidden()
})

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true })
  for (const language of ['en', 'vi', 'de']) test(`every name of the row has room, in ${language}`, async ({ page }) => {
    await page.addInitScript((language) => localStorage.setItem('settings', JSON.stringify({ intro: false, language })), language)
    await page.goto('/sizes/')
    await page.waitForFunction(() => window.app?.places.length === 10 && window.app.complete)
    const names = page.locator('.label.seen')
    await expect(names).toHaveCount(10)
    await frames(page, 20)
    const edge = (await page.locator('#panel').boundingBox())!.y
    for (const box of await names.evaluateAll((all) => all.flatMap((el) => [el, ...el.querySelectorAll('small')]).map((el) => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left, right, middle: (top + bottom) / 2, text: el.textContent } }))) {
      expect(box.left, box.text!).toBeGreaterThanOrEqual(0)
      expect(box.right, box.text!).toBeLessThanOrEqual(360)
      expect(box.middle, box.text!).toBeLessThan(edge - 4)
    }
    // Long names once made the planets half as large.
    expect((await place(page, 'jupiter')).radius).toBeGreaterThan(28)
  })
})

for (const [language, width, height] of [['en', 900, 420], ['vi', 900, 420], ['en', 1000, 450], ['vi', 1280, 600], ['de', 900, 420], ['de', 1000, 450]] as const) {
  test(`in a low window, the names of the row keep clear of each other and of all else: ${width} x ${height}, ${language}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript((language) => localStorage.setItem('settings', JSON.stringify({ intro: false, language })), language)
    await page.goto('/sizes/')
    await page.waitForFunction(() => window.app?.places.length === 10 && window.app.complete)
    await expect(page.locator('.label.seen small')).toBeVisible()
    await frames(page, 20)
    const hits = await page.evaluate(() => {
      const box = (el: Element, cut = 0) => { const { left, right, top, bottom } = el.getBoundingClientRect(); return { left: left + 6, right: right - 6, top: top + cut, bottom: bottom - cut, text: el.textContent } }
      // A name is 30 px high for the finger, and its letters are not.
      const names = [...document.querySelectorAll('.label.seen')].flatMap((el) => [box(el, 8), ...[...el.querySelectorAll('small')].map((el) => box(el, 2))])
      const rest = [...document.querySelectorAll('#panel, #layers-button, #bar')].filter((el) => el.checkVisibility()).map((el) => box(el))
      const meet = (a: typeof names[0], b: typeof names[0]) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      return names.flatMap((a, i) => [...names.slice(i + 1), ...rest].filter((b) => meet(a, b)).map((b) => `${a.text} on ${b.text}`))
    })
    expect(hits).toEqual([])
  })
}

test('the search knows the Enterprise, and Earth turns to where it stands', async ({ page }) => {
  await start(page)
  await search(page, 'enterprise')
  await expect(title(page)).toHaveText('Enterprise')
  await expect(page.locator('#panel')).toContainText('so it is not on this map')
  await expect(page.locator('#panel sup a')).toHaveCount(2)
  // It has no address of its own, and the link is that of Earth.
  await expect(page).toHaveURL(/\/earth\/$/)
  const off = () => page.evaluate(async () => {
    const { towardNewYork } = await import('/src/enterprise.ts' as string) as typeof import('../../src/enterprise.ts')
    const { app } = window
    const [city, { forward }] = [towardNewYork(app.t, app.system), app.camera.basis()]
    return (Math.acos(-city.reduce((sum, x, i) => sum + x * forward[i], 0)) * 180) / Math.PI
  })
  await expect.poll(off).toBeLessThan(1)
  const { radius, visible } = await place(page, 'earth')
  expect(visible).toBe(true)
  expect(radius).toBeGreaterThan(50)
  // Back in the middle is New York again, and not the side with the day.
  await page.evaluate(() => { const { camera } = window.app; camera.look(camera.yaw + 0.6, camera.pitch) })
  expect(await off()).toBeGreaterThan(5)
  await page.keyboard.press('r')
  await expect.poll(off).toBeLessThan(1)
  await page.locator('#panel .up').click()
  await expect(title(page)).toHaveText('Earth')
  // It is a step of its own.
  await search(page, 'enterprise')
  await expect(title(page)).toHaveText('Enterprise')
  await page.goBack()
  await expect(title(page)).toHaveText('Earth')
})

test('other words for it lead there, too', async ({ page }) => {
  await start(page)
  for (const words of ['star trek', 'space shuttle', 'starship']) {
    await page.keyboard.press('/')
    await page.keyboard.type(words)
    await expect(page.locator('#found li').first()).toContainText('Enterprise')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
  }
})

test('a line marks north where poles are known, once somebody asks for it', async ({ page }) => {
  const north = page.locator('#north')
  // At some times of the day, the name of a space station stands beside the line.
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false, probes: false })))
  await start(page, 'free')
  await goTo(page, 'earth')
  await expect(north).toBeHidden()
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'North' }).click()
  await page.keyboard.press('Escape')
  await expect(north).toBeVisible()
  /** How far the word stands above the middle of a globe, in its radii. */
  const above = async (id: 'earth' | 'pluto') => {
    const [box, { y, radius }] = [(await north.boundingBox())!, await place(page, id)]
    return (y - box.y - box.height / 2) / radius
  }
  expect(await above('earth')).toBeGreaterThan(1)
  // And the line itself, just above the globe, where else there is only sky.
  const { x, y, radius } = await place(page, 'earth')
  const across = await brightness(page, Array.from({ length: 41 }, (_, i) => [x + ((i - 20) / 40) * radius, y - 1.08 * radius]))
  expect(Math.max(...across)).toBeGreaterThan(100)
  expect(across.filter((light) => light > 60).length).toBeLessThan(8)
  await goTo(page, 'pluto')
  await expect(north).toBeVisible()
  expect(await above('pluto')).toBeLessThan(0)
  await look(page, 'row')
  await expect(title(page)).toHaveText('Sizes')
  await expect(north).toBeHidden()
})

test('the stop about up and down looks from the side, and the next one from above again', async ({ page }) => {
  await start(page)
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: 'How big is it?' }).click()
  const next = page.getByRole('button', { name: 'Next' })
  const view = () => page.evaluate(() => { const { mode, pitch } = window.app.camera; return `${mode} ${Math.abs(pitch) < 0.01}` })
  for (const name of ['The Sun', 'Jupiter', 'Neptune']) {
    await next.click()
    await expect(title(page)).toHaveText(name)
    await expect(page.locator('#north')).toBeHidden()
  }
  await next.click()
  await expect(title(page)).toHaveText('Up and down')
  await expect(page.locator('#north')).toBeVisible()
  await expect.poll(view).toBe('free true')
  await next.click()
  await expect(title(page)).toHaveText('Voyager 1')
  await expect(page.locator('#north')).toBeHidden()
  await expect.poll(view).toMatch(/^top/)
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect.poll(view).toBe('free true')
})

test.describe('as an app', () => {
  const line = (page: import('@playwright/test').Page) => page.locator('#menu [data-section="Install"]')

  test('a browser that offers it gets a button, and a yes takes the button away', async ({ page }) => {
    await start(page)
    await page.evaluate(() => {
      const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: () => { document.title = 'asked'; return Promise.resolve({ outcome: 'accepted' }) } })
      dispatchEvent(offer)
      if (!offer.defaultPrevented) throw new Error('The browser shows a line of its own')
    })
    await page.click('#menu-button')
    await expect(page.locator('#menu .body > :last-child')).toHaveText('Made in Ho Chi Minh City')
    await line(page).click()
    await expect(line(page)).toHaveCount(0)
    expect(await page.title()).toBe('asked')
    await expect(page.locator('#menu h1')).toBeFocused()
  })

  test.describe('on an iPhone', () => {
    test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1' })
    test('there are steps to follow', async ({ page }) => {
      await start(page)
      await page.locator('#menu-button').tap()
      await line(page).tap()
      await expect(page.locator('#menu .steps li')).toHaveCount(3)
      await expect(page.locator('#menu .steps')).toContainText('Add to Home Screen')
      await page.locator('#menu .back').tap()
      await expect(line(page)).toBeFocused()
      await page.locator('#menu .close').tap()
      await expect(page.locator('#menu')).toBeHidden()
    })
  })

  test('a browser that refuses to ask leaves no error', async ({ page }) => {
    await start(page)
    await page.evaluate(() => dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: () => Promise.reject(new Error('No')) })))
    await page.click('#menu-button')
    await line(page).click()
    await expect(page.locator('#menu h1')).toHaveText('Menu')
  })

  test.describe('on a Mac with Safari', () => {
    test.use({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15' })
    test('the page with the steps has the same name as the line that leads there', async ({ page }) => {
      await start(page)
      await page.click('#menu-button')
      await expect(line(page)).toContainText('Put it among your apps')
      await line(page).click()
      await expect(page.locator('#menu h1')).toHaveText('Put it among your apps')
      await expect(page.locator('#menu .steps')).toContainText('Add to Dock')
    })
  })

  test.describe('on Android', () => {
    test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' })
    test('the steps stay, even if the browser makes its offer while the menu is open', async ({ page }) => {
      await start(page)
      await page.locator('#menu-button').tap()
      await expect(line(page)).toBeVisible()
      await page.evaluate(() => dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: () => Promise.resolve({ outcome: 'dismissed' }) })))
      await line(page).tap()
      await expect(page.locator('#menu .steps li')).toHaveCount(2)
    })
  })
})
