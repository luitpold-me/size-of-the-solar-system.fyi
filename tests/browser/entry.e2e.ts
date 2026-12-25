import type { Page } from '@playwright/test'
import { brightness, expect, frames, place, start, test, title } from './app.ts'

// How somebody gets in: the planets side by side, and the flight on the first visit.

const PLANETS = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const
/** What the row says about itself. Only there while the planets stand side by side. */
const caption = (page: Page) => page.locator('.row #title .far')
const mode = (page: Page) => page.evaluate(() => window.app.camera.mode)

test.describe('planets side by side', () => {
  for (const [name, width, height] of [['a desktop', 1200, 800], ['a phone', 360, 740], ['a phone on its side', 740, 360]] as const) {
    test(`all planets fit on ${name}, at true size, with nothing in front of them`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await start(page)
      await page.locator('#row-button').click()
      await expect(caption(page)).toContainText('Sizes and tilts are true. Distances and light are not')
      await frames(page, 20)
      const spots = await Promise.all(PLANETS.map((id) => place(page, id)))
      const box = async (selector: string) => (await page.locator(selector).isVisible() ? page.locator(selector).boundingBox() : null)
      const boxes = (await Promise.all(['#menu-button', '#title', '#deck', '#rise', '#search', '#scale .ticks .long:first-child', '#scale .flag'].map(box))).filter((b) => b !== null)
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
    await page.mouse.click(12, 300)
    await expect(title(page)).toHaveText('Sun')
    expect(await mode(page)).toBe('top')
  })

  test('the sky between the planets is black, without any glow of the Sun', async ({ page }) => {
    await start(page)
    await page.keyboard.press('4')
    await frames(page, 20)
    const [mercury, venus] = [await place(page, 'mercury'), await place(page, 'venus')]
    const between = (mercury.x + venus.x) / 2
    expect(Math.max(...await brightness(page, [[between, mercury.y], [between, 150], [mercury.x, 150], [700, 150]]))).toBeLessThan(5)
  })

  for (const [name, width, height] of [['a desktop', 1440, 900], ['a small window', 900, 700], ['a phone on its side', 780, 360]] as const) {
    test(`a panel on ${name} leaves room for the row and its caption`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await start(page)
      await page.keyboard.press('4')
      await frames(page, 20)
      for (const what of ['light', 'sources']) {
        if (what === 'light') await page.locator('#light').click()
        else {
          await page.locator('#menu-button').click()
          await page.getByRole('button', { name: 'About' }).click()
          await page.getByRole('button', { name: 'All sources' }).click()
        }
        await expect(title(page)).toHaveText(what === 'light' ? 'Ride the light' : 'Sources')
        await frames(page, 40)
        const [panel, text] = [(await page.locator('#panel').boundingBox())!, (await caption(page).boundingBox())!]
        expect(text.x >= panel.x + panel.width || text.y + text.height <= panel.y, what).toBe(true)
        for (const id of PLANETS) {
          const { x, y, radius, visible } = await place(page, id)
          expect(visible && (x - radius > panel.x + panel.width || y + radius < panel.y) && y + radius < text.y, `${what} ${id}`).toBe(true)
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
    await expect(flight(page)).toContainText('Earth, at its true size')
    await expect(page.locator('#menu-button')).toBeHidden()
    await expect(page.locator('#deck')).toBeHidden()
    expect(await seen(page)).toBeUndefined()
    // It passes Earth, but is not about Earth: loading the page again starts it again.
    await frames(page, 30)
    expect(new URL(page.url()).pathname).toBe('/')
    await expect(page).toHaveTitle('Size of the Solar System')
    await page.getByRole('button', { name: 'Skip' }).click()
    await expect(flight(page)).toBeHidden()
    await expect(page.locator('#menu-button')).toBeVisible()
    expect(await mode(page)).toBe('top')
    expect(await seen(page)).toBe(false)
    await page.reload()
    await expect(page.locator('#hint')).toContainText('Pick a name')
    await expect(flight(page)).toBeHidden()
  })

  const ways: [string, (page: Page) => Promise<unknown>][] = [
    ['a key', (page) => page.keyboard.press('Escape')], ['the wheel', (page) => page.mouse.wheel(0, 100)], ['a click', (page) => page.mouse.click(300, 300)],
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
      expect(await mode(page)).toBe('top')
      await expect(page.locator('#menu')).toBeHidden()
      if (name.startsWith('a link')) await expect(title(page)).toHaveText('Mars')
    })
  }

  test.describe('with a finger', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
    test('gives way to a tap anywhere', async ({ page }) => {
      await page.goto('/')
      await expect(flight(page)).toBeVisible()
      await frames(page, 10)
      await page.touchscreen.tap(195, 300)
      await expect(flight(page)).toBeHidden()
      expect(await mode(page)).toBe('top')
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
      if (await flight(page).isHidden()) await page.evaluate(() => { localStorage.clear(); location.reload() })
      await expect(flight(page)).toBeVisible()
      const at = [{ x: x + dx * width, y: y + dy * height }]
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await expect(flight(page)).toBeHidden()
      await frames(page)
      expect(await mode(page)).toBe('top')
      await expect(title(page)).toHaveText('Solar System')
      await expect(page.locator('#hint')).toContainText('Pick a name')
    }
  })

  test('does not get in the way of a link, and waits for the next visit', async ({ page }) => {
    await page.goto('/#at=mars&view=top&km=20000&turn=0,90&card=mars')
    await expect(title(page)).toHaveText('Mars')
    await expect(flight(page)).toBeHidden()
    const damaged = await page.context().newPage()
    await damaged.goto('/#at=mars&view=top')
    await expect(damaged.getByText('This link is damaged')).toBeVisible()
    await expect(flight(damaged)).toBeHidden()
    const next = await page.context().newPage()
    await next.goto('/')
    await expect(flight(next)).toBeVisible()
  })

  test('leads from Earth to Pluto and up to the top view', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-24T12:00:00Z') })
    await page.goto('/')
    await expect(flight(page)).toBeVisible()
    await page.clock.runFor(100)
    expect((await place(page, 'earth')).radius).toBeGreaterThan(200)
    const lines: string[] = []
    const speeds: string[] = []
    let pluto = 0
    for (let s = 0; s < 40 && await flight(page).isVisible(); s++) {
      const line = (await page.locator('#tour-line').textContent())!
      if (line !== lines.at(-1)) lines.push(line)
      if (line.startsWith('Pluto')) pluto = Math.max(pluto, (await place(page, 'pluto')).radius)
      speeds.push((await page.locator('#tour-more').textContent())!)
      await page.clock.runFor(1000)
    }
    expect(lines).toHaveLength(4)
    expect(lines[0]).toBe('Earth, at its true size. Let’s fly to Pluto.')
    expect(lines[3]).toBe('Pluto. Sunlight needs 4 h 57 min to get here.')
    expect(speeds[0]).toMatch(/^[\d,]+ km\/s, [\d,]+ km from Earth$/)
    expect(speeds[9]).toMatch(/^2,100 times the speed of light, [\d.]+ billion km from Earth$/)
    // It stands still at Pluto for a while, and says no speed there.
    expect(speeds.at(-1)).toBe('5.46 billion km from Earth')
    expect(pluto).toBeGreaterThan(100)
    await page.clock.runFor(7000)
    expect(await mode(page)).toBe('top')
    for (const id of ['sun', 'neptune', 'pluto'] as const) expect((await place(page, id)).visible).toBe(true)
  })

  test('says so when Earth shows its night side', async ({ page }) => {
    await page.clock.install({ time: new Date('2027-07-15T12:00:00Z') })
    await page.goto('/')
    await expect(flight(page)).toContainText('Earth’s night side, at its true size')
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

  test('can be seen again from the menu, on the date shown', async ({ page }) => {
    await page.goto('/')
    await expect(flight(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await page.evaluate(() => window.app.setTime(20000))
    await page.locator('#menu-button').click()
    await page.getByRole('button', { name: 'Tours' }).click()
    await page.getByRole('button', { name: 'From Earth to Pluto' }).click()
    await expect(flight(page)).toContainText('at its true size')
    expect(await page.evaluate(() => window.app.t)).toBeCloseTo(20000, 2)
  })
})

test.describe('first visit with reduced motion', () => {
  test.use({ storageState: { cookies: [], origins: [] } })
  test('shows the lines over the whole system, and nothing moves', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('#tour')).toContainText('The solar system, at its true size')
    const view = () => page.evaluate(() => { const { mode, height, offset } = window.app.camera; return { mode, height, offset } })
    const before = await view()
    expect(before.mode).toBe('top')
    await expect(page.locator('#tour')).toContainText('only too small to see', { timeout: 10_000 })
    expect(await view()).toEqual(before)
    await page.keyboard.press('Enter')
    await expect(page.locator('#tour')).toBeHidden()
  })
})
