import type { Page } from '@playwright/test'
import { brightness, expect, frames, look, openMenu, openSources, place, start, test, title } from './app.ts'

// How somebody gets in: the planets side by side, and the flight on the first visit.

const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const
/** What the row says about itself. Only there while the planets stand side by side. */
const caption = (page: Page) => page.locator('.row #panel .far')
const mode = (page: Page) => page.evaluate(() => window.app.camera.mode)

test.describe('planets side by side', () => {
  for (const [name, width, height] of [['a desktop', 1200, 800], ['a phone', 360, 740], ['a small phone', 360, 640], ['a short phone', 390, 664], ['a phone on its side', 740, 360], ['a small phone on its side', 640, 360]] as const) {
    test(`all planets fit on ${name}, at true size, with nothing in front of them`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await start(page)
      await look(page, 'row')
      await expect(caption(page)).toContainText('True sizes and tilts, without the faintest rings. Not true: distances and light.')
      await frames(page, 20)
      const spots = await Promise.all(PLANETS.map((id) => place(page, id)))
      const box = async (selector: string) => (await page.locator(selector).isVisible() ? page.locator(selector).boundingBox() : null)
      const boxes = (await Promise.all(['#panel', '#find-button svg', '#time-button', '#menu-button', '#layers-button', '#scale .track', '#scale .flag p'].map(box))).filter((b) => b !== null)
      for (const [i, { x, y, radius }] of spots.entries()) {
        expect(x - radius, PLANETS[i]).toBeGreaterThan(0)
        expect(x + radius, PLANETS[i]).toBeLessThan(width)
        for (const b of boxes) {
          const [dx, dy] = [Math.max(b.x - x, 0, x - b.x - b.width), Math.max(b.y - y, 0, y - b.y - b.height)]
          expect(Math.hypot(dx, dy), PLANETS[i]).toBeGreaterThan(radius)
        }
      }
      const px = (id: (typeof PLANETS)[number]) => spots[PLANETS.indexOf(id)].radius
      expect(px('jupiter') / px('earth')).toBeCloseTo(71492 / 6378.1, 1)
      expect(px('mercury') / px('earth')).toBeCloseTo(2440.5 / 6378.1, 1)
      // Every name is there, and every small planet can be told apart.
      for (const id of PLANETS) await expect(page.locator('.label', { hasText: new RegExp(`^${id}$`, 'i') })).toBeVisible()
      const names = await page.locator('.label').evaluateAll((all) => all.filter((el) => el.checkVisibility({ visibilityProperty: true })).map((el) => { const { x, y, width, height } = el.getBoundingClientRect(); return { name: el.textContent, x, y, width, height } }))
      for (const [i, a] of names.entries()) for (const b of names.slice(i + 1)) {
        expect(a.x + a.width <= b.x + 9 || b.x + b.width <= a.x + 9 || a.y + a.height <= b.y + 9 || b.y + b.height <= a.y + 9, `${a.name} and ${b.name}`).toBe(true)
      }
    })
  }

  test('a planet leads to its moons, and the way of looking stays', async ({ page }) => {
    await start(page, 'iso')
    await page.keyboard.press('4')
    await frames(page, 20)
    const { x, y } = await place(page, 'uranus')
    await page.mouse.click(x, y)
    await expect(title(page)).toHaveText('Uranus')
    await expect(caption(page)).toBeHidden()
    expect(await mode(page)).toBe('iso')
    await frames(page, 20)
    for (const id of ['titania', 'oberon'] as const) expect((await place(page, id)).visible).toBe(true)
  })

  test('the Sun at the edge can be picked', async ({ page }) => {
    await start(page)
    await page.keyboard.press('4')
    await frames(page, 20)
    await page.mouse.click(8, 300)
    await expect(title(page)).toHaveText('Sun')
    expect(await mode(page)).toBe('top')
  })

  test('the sky between the planets is black, without any glow of the Sun', async ({ page }) => {
    await start(page)
    await page.keyboard.press('4')
    await frames(page, 20)
    const [mercury, venus] = [await place(page, 'mercury'), await place(page, 'venus')]
    const between = (mercury.x + venus.x) / 2
    await expect(page.locator('#dusk')).toBeHidden()
    expect(Math.max(...await brightness(page, [[between, mercury.y], [between, 150], [mercury.x, 150], [700, 150]]))).toBeLessThan(5)
  })

  for (const [name, width, height] of [['a desktop', 1440, 900], ['a low window', 780, 360]] as const) {
    test(`a panel on ${name} leaves room for the row and its caption`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await start(page)
      await page.keyboard.press('4')
      await frames(page, 20)
      for (const what of ['light', 'sources']) {
        if (what === 'light') await page.keyboard.press('l')
        else await openSources(page)
        await expect(title(page)).toHaveText(what === 'light' ? 'Ride the light' : 'Sources')
        await frames(page, 40)
        const [panel, text] = [(await page.locator('#panel').boundingBox())!, (await caption(page).boundingBox())!]
        // On the right or on the left, depending on the window.
        const beside = (left: number, right: number) => left >= panel.x + panel.width || right <= panel.x
        expect(beside(text.x, text.x + text.width), what).toBe(true)
        for (const id of PLANETS) {
          const { x, y, radius, visible } = await place(page, id)
          expect(visible && beside(x - radius, x + radius) && y + radius < text.y, `${what} ${id}`).toBe(true)
        }
      }
    })
  }

  test('Escape and a second press lead back', async ({ page }) => {
    await start(page)
    for (const key of ['Escape', '4', 'h', '2']) {
      await page.keyboard.press('4')
      await expect(caption(page)).toBeVisible()
      expect(await mode(page)).toBe('row')
      await page.keyboard.press(key)
      await expect(caption(page)).toBeHidden()
      expect(await mode(page)).toBe(key === '2' ? 'iso' : 'top')
    }
  })

  test('what the caption says follows the zoom, and the button shows the whole row again', async ({ page }) => {
    await start(page)
    await page.keyboard.press('4')
    const screens = async () => Number((await caption(page).textContent())!.match(/([\d,.]+) screens/)![1].replaceAll(',', ''))
    await frames(page, 20)
    const [whole, height] = [await screens(), await page.evaluate(() => window.app.camera.height)]
    // Earth is about 149.6 million km from the Sun, and the screen is half as wide again as high.
    expect(whole / (149.6e6 / (height * 1.5))).toBeCloseTo(1, 1)
    await page.mouse.move(600, 300)
    await page.mouse.wheel(0, -600)
    await expect.poll(screens).toBeGreaterThan(whole * 1.5)
    await page.keyboard.press('4')
    await expect.poll(screens).toBe(whole)
    expect(await mode(page)).toBe('row')
  })

  test('a link opens the row, and fits it to the other screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/#at=sun&view=row&km=409600&turn=60,5&time=2026-12-24T00:00:00Z')
    await expect(caption(page)).toBeVisible()
    await frames(page, 20)
    const [mercury, neptune] = [await place(page, 'mercury'), await place(page, 'neptune')]
    expect(neptune.y - mercury.y).toBeGreaterThan(250)
    expect(neptune.visible && mercury.visible).toBe(true)
    // Turning the phone lays the row the other way, even after zooming in.
    await page.mouse.move(180, 400)
    await page.mouse.wheel(0, -500)
    await frames(page, 20)
    await page.setViewportSize({ width: 740, height: 360 })
    await expect.poll(async () => (await place(page, 'neptune')).x - (await place(page, 'mercury')).x).toBeGreaterThan(400)
    expect((await place(page, 'neptune')).visible).toBe(true)
  })
})

test.describe('planets side by side, with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  /** Presses a key and follows the view for some frames. */
  const watch = (page: Page, key: string) => page.evaluate(async (key) => {
    dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    const seen: { height: number; away: number; sun: number }[] = []
    for (let i = 0; i < 40; i++) {
      await new Promise(requestAnimationFrame)
      const { camera, places } = window.app
      seen.push({ height: camera.height, away: Math.hypot(...camera.offset), sun: places.find((p) => p.id === 'sun')?.radius ?? 0 })
    }
    return seen
  }, key)

  test('from a ride and from the middle of a trip, the row comes at once', async ({ page }) => {
    await start(page)
    await page.evaluate(() => window.app.startRide('neptune'))
    await frames(page, 20)
    // Neither inside the Sun, where all is white, nor in the emptiness far from the row.
    for (const { height, away } of await watch(page, '4')) {
      expect(height).toBeGreaterThan(1e5)
      expect(away).toBeLessThan(1e6)
    }
    await page.keyboard.press('Escape')
    // To where the ride began, which is a step back of the browser, too.
    await expect.poll(() => mode(page)).not.toBe('row')
    await page.evaluate(() => window.app.select('neptune'))
    await expect.poll(async () => (await place(page, 'neptune')).radius, { timeout: 15_000 }).toBeGreaterThan(100)
    await page.keyboard.press('h')
    await frames(page, 12)
    for (const { away } of await watch(page, '4')) expect(away).toBeLessThan(1e6)
  })

  for (const [name, link] of [['the overview', ''], ['the Oort cloud', '#at=sun&view=top&km=3.4e13&turn=0,90']] as const) {
    test(`from ${name}, the row does not need seconds to come close`, async ({ page }) => {
      await page.goto(`/${link}`)
      await page.waitForFunction(() => window.app?.places.length)
      await frames(page)
      const heights = (await watch(page, '4')).map((s) => s.height)
      await page.keyboard.press('Escape')
      // It is a step back of the browser, which takes a moment.
      await expect.poll(() => mode(page)).not.toBe('row')
      await page.keyboard.press('4')
      await expect.poll(async () => {
        const before = await page.evaluate(() => window.app.camera.height)
        await frames(page, 4)
        return (await page.evaluate(() => window.app.camera.height)) / before
      }).toBeCloseTo(1, 4)
      const whole = await page.evaluate(() => window.app.camera.height)
      expect(Math.max(...heights) / whole).toBeLessThan(4.5)
      expect(heights[0] / whole).toBeGreaterThan(2)
    })
  }

  test('on the way back, the Sun does not sweep across the screen', async ({ page }) => {
    await start(page)
    await page.keyboard.press('4')
    await frames(page, 60)
    for (const { sun } of await watch(page, '1')) expect(sun).toBeLessThan(5)
    expect(await mode(page)).toBe('top')
  })
})

test.describe('first visit', () => {
  test.use({ storageState: { cookies: [], origins: [] }, contextOptions: { reducedMotion: 'no-preference' } })
  const flight = (page: Page) => page.locator('#tour')
  const seen = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('settings') ?? '{}').intro)

  test('starts with the flight, once', async ({ page }) => {
    await page.goto('/')
    await expect(flight(page)).toContainText('The Sun. Its light starts here')
    await expect(page.locator('#menu-button')).toBeHidden()
    await expect(page.locator('#scale')).toBeHidden()
    expect(await seen(page)).toBeUndefined()
    // It passes planets, but is not about them: loading the page again starts it again.
    await frames(page, 30)
    expect(new URL(page.url()).pathname).toBe('/')
    await expect(page).toHaveTitle('Size of the Solar System')
    await page.getByRole('button', { name: 'Skip' }).click()
    await expect(flight(page)).toBeHidden()
    // Whoever goes on by keyboard is not sent back to the start of the page.
    await expect(page.locator('#panel')).toBeFocused()
    await expect(page.locator('#menu-button')).toBeVisible()
    expect(await mode(page)).toBe('free')
    expect(await seen(page)).toBe(false)
    // Nothing else begins by itself. Whoever wants to know the controls is one press away from them.
    await expect(title(page)).toHaveText('Solar System')
    await expect(page.locator('#hint')).toContainText('only markers. Pick a name')
    const learn = page.getByRole('button', { name: 'Learn the controls' })
    await expect(page.getByRole('button', { name: 'Take a tour' })).toBeVisible()
    await learn.click()
    await expect(title(page)).toHaveText('Names and dots')
    await expect(page.locator('#panel').getByRole('button', { name: 'Back', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: 'End the tour' }).click()
    await expect(title(page)).toHaveText('Solar System')
    await expect(learn).toHaveCount(0)
    await page.reload()
    await expect(page.locator('#hint')).toContainText('Pick a name')
    await expect(flight(page)).toBeHidden()
  })

  const ways: [string, (page: Page) => Promise<unknown>][] = [
    ['Escape', (page) => page.keyboard.press('Escape')],
    ['a link', (page) => page.evaluate(() => { location.hash = 'at=mars&view=top&km=20000&turn=0,90&card=mars' })],
    ['a link to an object', (page) => page.evaluate(() => { location.hash = 'mars' })],
    ['a damaged link', (page) => page.evaluate(() => { location.hash = 'at=mars&view=top' })],
  ]
  for (const [name, act] of ways) {
    test(`gives way to ${name}`, async ({ page }) => {
      await page.goto('/')
      await expect(flight(page)).toBeVisible()
      await act(page)
      await expect(flight(page)).toBeHidden()
      // Only a link that names a view leads to another one.
      expect(await mode(page)).toBe(name === 'a link' ? 'top' : 'free')
      await expect(page.locator('#menu')).toBeHidden()
      await expect(title(page)).toHaveText(name.startsWith('a link') ? 'Mars' : 'Solar System')
      await expect(page.getByRole('button', { name: 'Back to the tour' })).toHaveCount(0)
    })
  }

  test('goes on whatever somebody touches by accident, and points to Skip', async ({ page }) => {
    await page.goto('/')
    await expect(flight(page)).toBeVisible()
    const skip = page.getByRole('button', { name: 'Skip' })
    // It only lights up for a moment, so the page counts.
    await skip.evaluate((el) => {
      const animate = el.animate.bind(el)
      el.dataset.lit = '0'
      el.animate = (...how) => { el.dataset.lit = String(Number(el.dataset.lit) + 1); return animate(...how) }
    })
    const acts: [string, () => Promise<unknown>][] = [
      ['a click', () => page.mouse.click(300, 300)], ['the wheel', () => page.mouse.wheel(0, 100)], ['a letter', () => page.keyboard.press('g')],
    ]
    for (const [i, [name, act]] of acts.entries()) {
      await act()
      await expect(skip, name).toHaveAttribute('data-lit', String(i + 1))
      await expect.poll(() => skip.evaluate((el) => el.getAnimations().length)).toBe(0)
      await expect(flight(page), name).toBeVisible()
      expect(await mode(page), name).toBe('free')
    }
    await skip.click()
    await expect(flight(page)).toBeHidden()
    await expect(title(page)).toHaveText('Solar System')
  })

  test.describe('with a finger', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
    test('goes on after a tap on space', async ({ page }) => {
      await page.goto('/')
      await expect(flight(page)).toBeVisible()
      await frames(page, 10)
      await page.touchscreen.tap(195, 300)
      await frames(page, 10)
      await expect(flight(page)).toBeVisible()
      await page.getByRole('button', { name: 'Skip' }).tap()
      await expect(flight(page)).toBeHidden()
      expect(await mode(page)).toBe('free')
    })
  })

  test('a tap on Skip does nothing else, whatever lies below it', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium lets a test place real fingers.')
    await page.setViewportSize({ width: 390, height: 844 })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await page.goto('/')
    await expect(flight(page)).toBeVisible()
    const { x, y, width, height } = (await page.locator('#skip').boundingBox())!
    // The view buttons and the time are there as soon as the flight is over.
    for (const [dx, dy] of [[0.1, 0.5], [0.5, 0.5], [0.9, 0.9]]) {
      if (await flight(page).isHidden()) {
        // Loading it again would lead back to the view that the page keeps in the browser's history.
        await page.evaluate(() => localStorage.clear())
        await page.goto('about:blank')
        await page.goto('/')
      }
      await expect(flight(page)).toBeVisible()
      const at = [{ x: x + dx * width, y: y + dy * height }]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect(flight(page)).toBeHidden()
      await frames(page)
      expect(await mode(page)).toBe('free')
      // Not even one of the buttons that stand there now.
      await expect(title(page)).toHaveText('Solar System')
      await expect(page.locator('#menu')).toBeHidden()
    }
  })

  test('does not get in the way of a link, and waits for the next visit', async ({ page }) => {
    await page.goto('/#at=mars&view=top&km=20000&turn=0,90&card=mars')
    await expect(title(page)).toHaveText('Mars')
    await expect(flight(page)).toBeHidden()
    const damaged = await page.context().newPage()
    await damaged.goto('/#at=mars&view=top')
    await expect(damaged.getByText('Damaged link')).toBeVisible()
    await expect(flight(damaged)).toBeHidden()
    const next = await page.context().newPage()
    await next.goto('/')
    await expect(flight(next)).toBeVisible()
  })

  test('leads from the Sun to Pluto and up to the whole system', async ({ page }) => {
    const maps: string[] = []
    page.on('request', (r) => { if (r.resourceType() === 'fetch' && r.url().includes('.webp')) maps.push(r.url().split('/').pop()!) })
    // WebKit draws without a graphics card here.
    test.slow()
    await page.clock.install({ time: new Date('2026-12-24T12:00:00Z') })
    await page.goto('/')
    await expect(flight(page)).toBeVisible()
    // Otherwise time also runs by itself, and a slow browser misses the start.
    // On its way there, the answer can come later than the moment it names.
    await expect(async () => page.clock.pauseAt(await page.evaluate(() => Date.now() + 600))).toPass()
    expect((await place(page, 'sun')).radius).toBeGreaterThan(200)
    const lines: string[] = []
    const speeds: string[] = []
    /** How well lines, names, and dots can be seen. They go together. */
    const aids = () => page.locator('#labels').evaluate((el) => Number(getComputedStyle(el).opacity))
    await page.locator('#music').focus()
    /** How large each of them became, px. */
    const most = { earth: 0, jupiter: 0, saturn: 0, pluto: 0 }
    // One frame in a tenth of a second is enough to follow it.
    for (let s = 0; s < 400 && await flight(page).isVisible(); s++) {
      const line = (await page.locator('#tour-line').textContent())!
      if (line !== lines.at(-1)) lines.push(line)
      for (const id of ['earth', 'jupiter', 'saturn', 'pluto'] as const) {
        const { radius, visible } = await place(page, id)
        if (visible) most[id] = Math.max(most[id], radius)
      }
      speeds.push((await page.locator('#tour-more').textContent())!)
      expect(await aids()).toBe(0)
      await page.clock.fastForward(100)
    }
    expect(lines).toEqual([
      'The Sun. Its light starts here, and so do we.', 'Faster than light. Nothing real can do that.', 'Earth. Sunlight needs 8 min 8 s to get here.',
      '', 'Jupiter. Sunlight needs 44 min 19 s.', 'Saturn. Sunlight needs 1 h 18 min.',
      'And then almost nothing, for billions of kilometers.', 'Pluto. Sunlight needs 4 h 57 min to get here.',
    ])
    // It begins slower than light.
    expect(speeds.slice(0, 5)).toContainEqual(expect.stringMatching(/^[\d,]+ km\/s, 14\d million km from Earth$/))
    expect(speeds.filter((s) => /^\d\d,000 times the speed of light, [\d.]+ billion km from Earth$/.test(s)).length).toBeGreaterThan(1)
    // Pluto is small, so even the slow swing around it is a true speed.
    expect(speeds.at(-1)).toMatch(/^[\d,]+ km\/s, 5\.46 billion km from Earth$/)
    for (const [id, radius] of Object.entries(most)) expect(radius, id).toBeGreaterThan(150)
    // The end comes by itself, and its buttons go with it, so the keyboard goes on from the title.
    await expect(page.locator('#panel')).toBeFocused()
    // It needs more large maps at once than are kept otherwise. They must not push each other out.
    expect(maps.filter((map, i) => maps.indexOf(map) !== i)).toEqual([])
    expect(maps.length).toBeGreaterThan(8)
    // Only the last body is there at first, and all the rest comes with the view of the whole system.
    await page.clock.runFor(300)
    expect(await aids()).toBe(0)
    await expect(title(page)).toHaveText('Solar System')
    await page.clock.runFor(7000)
    expect(await aids()).toBe(1)
    expect(await mode(page)).toBe('free')
    for (const id of ['sun', 'neptune', 'pluto'] as const) expect((await place(page, id)).visible).toBe(true)
  })

  test('Skip is the first thing the keyboard reaches', async ({ page, browserName }) => {
    await page.goto('/')
    await expect(flight(page)).toBeVisible()
    // Safari only stops at buttons with Option, or after a change of its settings.
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(page.getByRole('button', { name: 'Skip' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(flight(page)).toBeHidden()
  })

  test('its music can be switched off without leaving it', async ({ page }) => {
    await page.goto('/')
    await expect(flight(page)).toBeVisible()
    const music = flight(page).getByRole('button', { name: 'Music' })
    // Off for whoever saves data, like nearly every test, until they ask for it.
    await expect(music).toHaveAttribute('aria-pressed', 'false')
    await music.click()
    await expect(music).toHaveAttribute('aria-pressed', 'true')
    await music.click()
    await expect(music).toHaveAttribute('aria-pressed', 'false')
    await expect(flight(page)).toBeVisible()
  })

  test('can be seen again from the menu, on the date shown', async ({ page }) => {
    await page.goto('/')
    await expect(flight(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await page.evaluate(() => window.app.setTime(20000))
    await openMenu(page, 'Tours')
    await page.getByRole('button', { name: 'From the Sun to Pluto' }).click()
    await expect(flight(page)).toContainText('The Sun. Its light starts here')
    expect(await page.evaluate(() => window.app.t)).toBeCloseTo(20000, 2)
  })
})

test.describe('first visit with reduced motion', () => {
  test.use({ storageState: { cookies: [], origins: [] } })
  test('shows the lines over the whole system, and nothing moves', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('#tour')).toContainText('The solar system, at its true size')
    const view = () => page.evaluate(() => { const { mode, eye, yaw, pitch } = window.app.camera; return { mode, eye: eye.map((km) => Math.round(km / 1e4)), yaw, pitch } })
    const before = await view()
    expect(before.mode).toBe('free')
    await expect(page.locator('#tour')).toContainText('only too small to see', { timeout: 10_000 })
    expect(await view()).toEqual(before)
    // Here, too, a tap gets an answer. It only does not fade.
    const skip = page.locator('#skip')
    await page.mouse.click(300, 300)
    await expect(skip).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    await page.keyboard.press('Escape')
    await expect(page.locator('#tour')).toBeHidden()
  })
})
