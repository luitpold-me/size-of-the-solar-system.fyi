import type { Page } from '@playwright/test'
import { drag, expect, frames, look, openDetails, openMenu, place, search, start, test, title } from './app.ts'
import { lightAt, noonOf } from './light.ts'

/** The data itself, not the module of the development server that knows its address. */
const pathsIn = (part: 'first' | 'rest') => (url: URL) => url.pathname.endsWith(`/ephemeris-${part}.bin`) && !url.searchParams.has('import')
const [FIRST, REST] = [pathsIn('first'), pathsIn('rest')]

test('search finds, moves by keyboard and closes', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  await page.keyboard.type('ne')
  await expect(page.locator('#found li').first()).toContainText('Neptune')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Neptune')
  await page.keyboard.press('/')
  await page.keyboard.type('123 l') // digits and letters must not switch the camera
  expect(await page.evaluate(() => window.app.camera.mode)).toBe('top')
  // The first one takes back what was typed.
  await page.keyboard.press('Escape')
  await expect(page.locator('#found')).toBeHidden()
  await expect(page.locator('#search')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#search')).toBeHidden()
  await openDetails(page)
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(title(page)).toHaveText('Neptune')
})

test('the menu stops time, keeps the options and gives time back', async ({ page }) => {
  await start(page)
  const t = () => page.evaluate(() => window.app.t)
  await page.keyboard.press('.')
  // First it lets go of the name of the view.
  await page.keyboard.press('Escape')
  await expect(page.locator('#title')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toHaveJSProperty('open', true)
  const stopped = await t()
  await page.keyboard.press('3') // the page behind does not listen
  await page.waitForTimeout(300)
  expect(await t()).toBe(stopped)
  await page.getByRole('button', { name: 'Options' }).click()
  await page.getByRole('switch', { name: 'Brighten night sides' }).click()
  await page.keyboard.press('Escape')
  await expect.poll(t).toBeGreaterThan(stopped)
  expect(await page.evaluate(() => window.app.camera.mode)).toBe('top')
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length)
  await openMenu(page, 'Options')
  await expect(page.getByRole('switch', { name: 'Brighten night sides' })).toHaveAttribute('aria-checked', 'false')
})

test('the light button opens the list, starts a ride and ends it', async ({ page }) => {
  await start(page)
  const light = page.locator('#light')
  await light.click()
  await expect(title(page)).toHaveText('Ride the light')
  await light.click()
  await expect(page.locator('#panel')).toBeHidden()
  await light.click()
  await page.locator('.pick', { hasText: 'Mercury' }).click()
  await expect(title(page)).toHaveText('Sunlight to Mercury')
  await page.click('#menu-button')
  await page.getByRole('button', { name: 'About' }).click()
  await page.getByRole('button', { name: 'All sources' }).click()
  await expect(title(page)).toHaveText('Sources')
  await page.click('#panel .close')
  await expect(title(page)).toHaveText('Sunlight to Mercury')
  // 230 s of real time, at up to 1000 times the speed
  for (let i = 0; i < 3; i++) await page.click('#faster')
  await expect(title(page)).toHaveText('Mercury', { timeout: 8000 })
  await expect(light).toHaveAttribute('aria-pressed', 'false')
})

test('names stay on the screen and clear of each other while the moons move', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await start(page)
  await page.evaluate(() => window.app.select('uranus'))
  await openDetails(page)
  const faults = await page.evaluate(async () => {
    const found: string[] = []
    for (let minute = 0; minute < 40; minute++) {
      window.app.setTime((Date.UTC(2026, 11, 25, 10, 10) + minute * 60_000) / 864e5 - 10957.5)
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
      const names = [...document.querySelectorAll('.label')].filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .map((el) => ({ name: el.textContent, box: el.getBoundingClientRect() }))
      names.forEach(({ name, box }, i) => {
        if (box.left < -1 || box.right > innerWidth + 1) found.push(`${minute}: ${name} from ${box.left} to ${box.right}`)
        // Their plates are 22 px high, and the rest is for fingers.
        for (const o of names.slice(i + 1)) if (box.left < o.box.right - 1 && box.right > o.box.left + 1 && Math.abs(box.top - o.box.top) < 21) found.push(`${minute}: ${name} on ${o.name}`)
      })
    }
    return found
  })
  expect(faults).toEqual([])
})

test('dates without data are refused', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('voyager1'))
  await expect(title(page)).toHaveText('Voyager 1')
  await page.evaluate(() => window.app.setTime(window.app.t - 60 * 365.25))
  await expect(page.locator('#title')).toContainText('was still on the ground')
  await page.evaluate(() => window.app.setTime(window.app.t + 60 * 365.25))
  await expect(page.locator('#title')).toContainText('from Earth')
  // Where nobody has chosen it, a short message says so.
  await page.evaluate(() => { location.hash = 'at=voyager1&view=top&km=4e7&turn=0,90&time=2026-12-23T12:00:00Z' })
  await expect(page.locator('#clock')).toContainText('Dec 23, 2026')
  await page.evaluate(() => window.app.setTime(window.app.t - 60 * 365.25))
  await expect(page.locator('#status')).toContainText('was still on the ground')
  await page.evaluate(() => window.app.setTime(window.app.t + 200 * 365.25))
  await expect(page.locator('#status')).toContainText('ends in 2100')
  await expect(page.locator('#clock span')).toHaveText('Paused')
})

test('a line shows where a planet has been, and its whole orbit while it is pointed at', async ({ page }) => {
  await start(page)
  await page.keyboard.press('Space')
  await frames(page)
  /** How bright the orbit of Neptune is so many years from now, seen from above. */
  const light = async (years: number) => {
    const { x, y } = await page.evaluate((days) => {
      const { app } = window
      const [px, [a, b]] = [innerHeight / app.camera.height, app.system.position('neptune', app.t + days)]
      const sun = app.places.find((p) => p.id === 'sun')!
      return { x: sun.x + a * px, y: sun.y - b * px }
    }, years * 365.25)
    const shot = (await page.screenshot({ clip: { x: Math.round(x) - 4, y: Math.round(y) - 4, width: 8, height: 8 } })).toString('base64')
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
      context.drawImage(image, 0, 0)
      return Math.max(...context.getImageData(0, 0, image.width, image.height).data.filter((_, i) => i % 4 === 2))
    }, shot)
  }
  expect(await light(-12)).toBeGreaterThan(60)
  expect(await light(-12)).toBeGreaterThan(await light(-40))
  expect(await light(12)).toBeLessThan(12)
  const { x, y } = await place(page, 'neptune')
  await page.mouse.move(x, y)
  await frames(page, 20)
  expect(await light(12)).toBeGreaterThan(40)
  await page.mouse.move(600, 60)
  await frames(page, 20)
  expect(await light(12)).toBeLessThan(12)
})

/** All names on the screen. Without its name, an object is still there for the keyboard. */
const named = (page: Page) => page.locator('.label:not(.off)').evaluateAll((all) => all.filter((el) => getComputedStyle(el).visibility === 'visible').map((el) => el.textContent))

test('names can be switched off, and come back for what is pointed at', async ({ page }) => {
  await start(page)
  expect((await named(page)).length).toBeGreaterThan(4)
  await openMenu(page, 'Options')
  await page.getByRole('switch', { name: /^Names/ }).click()
  await page.keyboard.press('Escape')
  await frames(page)
  expect(await named(page)).toEqual([])
  const { x, y } = await place(page, 'neptune')
  await page.mouse.move(x, y)
  await frames(page)
  expect(await named(page)).toEqual(['Neptune'])
  await page.mouse.click(x, y)
  await expect(title(page)).toHaveText('Neptune')
  await page.mouse.move(5, 400)
  await frames(page)
  // The title leads to what is chosen, so it needs no second name.
  expect(await named(page)).toEqual([])
  // A point, which the brackets show.
  await page.evaluate(() => window.app.select('roadster'))
  await frames(page)
  expect(await named(page)).toEqual([])
  await expect(page.locator('.leaders .brackets')).toBeVisible()
  // Straight up from the name, it has no width, and for the test nothing without a width is visible.
  await expect(page.locator('.leaders .lead')).not.toHaveCSS('display', 'none')
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('the inner solar system names its planets first, and not everything at once', async ({ page }) => {
    await start(page)
    await page.evaluate(() => window.app.camera.jump(9e8))
    await frames(page)
    const all = await named(page)
    for (const name of ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars']) expect(all).toContain(name)
    expect(all.length).toBeLessThanOrEqual(12)
  })
})

test('dots can be switched off, and what is chosen keeps its own', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, dots: false })))
  await start(page)
  const dots = () => page.locator('.leaders .dot').evaluateAll((all) => all.filter((el) => getComputedStyle(el).display !== 'none').length)
  expect(await dots()).toBe(0)
  await page.evaluate(() => { window.app.select('voyager1'); window.app.camera.jump(1e11) })
  await frames(page)
  expect(await dots()).toBe(1)
  await openMenu(page, 'Options')
  await page.getByRole('switch', { name: /^Dots/ }).click()
  await page.keyboard.press('Escape')
  await frames(page)
  expect(await dots()).toBeGreaterThan(4)
})

test('cards are simple at first, and both the card and the menu show more', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('saturn'))
  await openDetails(page)
  const card = page.locator('#panel')
  await expect(card).toContainText('From Earth')
  await expect(card).not.toContainText('Mass')
  await expect(card).not.toContainText(' au)')
  // What a picture changes has to be said in both.
  await expect(card).toContainText('Its bands are the average of each latitude')
  await page.getByRole('button', { name: 'More values' }).focus()
  await page.keyboard.press('Enter')
  await expect(card).toContainText('Mass')
  await expect(card).toContainText(' au)')
  await expect(page.getByRole('button', { name: 'Fewer values' })).toBeFocused()
  await page.evaluate(() => window.app.select('mars'))
  await expect(card).toContainText('Mass')
  await page.keyboard.press('Escape')
  await openMenu(page, 'Options')
  await expect(page.locator('#menu h1')).toHaveText('Options')
  await expect(page.locator('#menu h2')).toHaveText(['App & display', 'View', 'Sound', 'Controls'])
  const details = page.getByRole('switch', { name: 'Detailed cards' })
  await expect(details).toHaveAttribute('aria-checked', 'true')
  await details.click()
  await page.getByRole('button', { name: 'Back to the menu' }).click()
  await expect(page.locator('#menu nav').getByRole('button', { name: 'Options' })).toBeFocused()
  await page.getByRole('button', { name: 'About' }).click()
  await expect(page.locator('#menu .body')).toContainText(/Version \d+\.\d+\.\d+/)
  await page.keyboard.press('Escape')
  await openDetails(page)
  await expect(card).toContainText('From Earth')
  await expect(card).not.toContainText('Mass')
})

test('without names, objects can still be reached by keyboard', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false })))
  await start(page)
  // The names come after the title and its button.
  await page.locator('#title button').last().focus()
  await page.keyboard.press('Tab')
  await frames(page)
  const label = page.locator('.label:focus')
  await expect(label).toHaveCSS('opacity', '1')
  const name = await label.textContent()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText(name!)
})

test('names never overlap, and no line runs through another name', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await start(page, 'iso')
  const bad = await page.evaluate(async () => {
    const { camera } = window.app
    const visible = () => [...document.querySelectorAll<HTMLElement>('.label:not(.off)')].filter((x) => getComputedStyle(x).visibility === 'visible')
    const found: string[] = []
    for (let i = 0; i < 80; i++) {
      camera.height = 1e6 * 10 ** (i / 16)
      camera.yaw += 0.21
      for (let n = 0; n < 2; n++) await new Promise(requestAnimationFrame)
      const names = visible().map((el) => {
        // The box a finger hits is taller than the text.
        const { left, right, top, bottom } = el.getBoundingClientRect()
        const middle = (top + bottom) / 2
        return { name: el.textContent, left: left + 5, right: right - 5, top: middle - 7, bottom: middle + 7 }
      })
      for (const a of names) for (const b of names)
        if (a !== b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) found.push(`${a.name} on ${b.name}`)
      for (const line of document.querySelectorAll<SVGPathElement>('.leaders .line')) {
        if (line.style.display === 'none') continue
        // Its last bit leads to its own name.
        const end = line.getTotalLength() - 14
        for (let s = 0; s < end; s += 2) {
          const { x, y } = line.getPointAtLength(s)
          const hit = names.find((r) => x > r.left && x < r.right && y > r.top && y < r.bottom)
          if (hit) { found.push(`line through ${hit.name}`); break }
        }
      }
    }
    return found
  })
  expect(bad).toEqual([])
})

test('on a phone on its side, the date keeps clear of the buttons', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await start(page)
  await page.keyboard.press('.')
  await expect(page.locator('#now')).toBeVisible()
  for (const width of [844, 740, 640]) {
    await page.setViewportSize({ width, height: 360 })
    await frames(page, 4)
    const gap = await page.evaluate(() => {
      const text = document.createRange()
      // What only screen readers get takes no room.
      text.setStartBefore(document.querySelector('#clock time')!)
      text.setEndAfter(document.querySelector('#clock span')!)
      return document.querySelector('#now svg')!.getBoundingClientRect().left - text.getBoundingClientRect().right
    })
    expect(gap, `${width} px`).toBeGreaterThan(0)
  }
})

test('the controls never leave the screen or lie on each other', async ({ page }) => {
  await start(page, 'iso')
  await page.keyboard.press('.')
  for (const width of [1440, 1240, 1239, 1100, 1024, 941, 940, 700, 500, 480, 390, 360]) {
    await page.setViewportSize({ width, height: 760 })
    await frames(page, 4)
    const boxes = await page.locator('#views, #links, #time, #scale .track').evaluateAll((all) => all.map((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      const last = Math.max(...[...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect().right))
      return { id: el.id, left, right: Math.max(right, last), top, bottom }
    }))
    boxes.forEach((a, i) => {
      expect(a.left, `${width} px`).toBeGreaterThanOrEqual(0)
      expect(a.right, `${width} px`).toBeLessThanOrEqual(width)
      for (const b of boxes.slice(i + 1)) {
        // Neighbors may touch, and browsers round where they do.
        const both = [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)]
        expect(Math.min(...both), `${a.id} and ${b.id}, ${width} px`).toBeLessThan(0.1)
      }
    })
  }
})

for (const width of [360, 390, 412]) {
  test(`everything fits on a phone ${width} px wide, and a ride leaves the view free`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 })
    await start(page)
    const problems = () => page.evaluate(() => {
      const found: string[] = []
      if (document.documentElement.scrollWidth > innerWidth) found.push('page is wider than the screen')
      const shown = [...document.querySelectorAll<HTMLElement>('#bar button:not(#clock), #clock time')]
        .filter((el) => el.offsetWidth && getComputedStyle(el).visibility === 'visible' && !el.closest('#panel'))
        .map((el) => {
          const text = document.createRange()
          text.selectNodeContents(el)
          const icon = el.querySelector('svg')
          const r = (el.matches('button') && icon ? icon : el.matches('time') ? text : el).getBoundingClientRect()
          return { name: el.id || el.ariaLabel || el.tagName, l: r.left, r: r.right, t: r.top, b: r.bottom }
        })
      for (const a of shown) {
        if (a.l < 0 || a.r > innerWidth || a.t < 0 || a.b > innerHeight) found.push(`${a.name} is cut off`)
        for (const b of shown) if (a.name < b.name && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) found.push(`${a.name} covers ${b.name}`)
      }
      return found
    })
    expect(await problems()).toEqual([])
    // Another button to turn the view, and one to come back to now.
    await look(page, 'iso')
    await page.click('#faster')
    await page.click('#view-button')
    await expect(page.locator('#turn')).toBeVisible()
    await frames(page, 20)
    expect(await problems()).toEqual([])
    await page.keyboard.press('Escape')
    await page.keyboard.press('h')
    await page.click('#light')
    await page.locator('.pick').last().click()
    await frames(page, 30)
    expect(await problems()).toEqual([])
    const free = async () => (await page.locator('#title').boundingBox())!.y - 50
    expect(await free()).toBeGreaterThan(740 * 0.45)
    await expect(page.locator('#title .huge')).toBeVisible()
    await openDetails(page)
    await expect(page.locator('#panel')).toContainText('From the Sun')
    // The details cover everything, and nothing below them can be reached.
    expect(await page.locator('#panel').boundingBox()).toEqual({ x: 0, y: 0, width, height: 740 })
    expect(await page.locator('#bar, #title, #scale, #labels').evaluateAll((all) => all.map((el) => (el as HTMLElement).inert))).toEqual([true, true, true, true])
    await page.locator('#panel .close').press('Enter')
    await expect(page.locator('#title .details')).toBeFocused()
  })
}

test('the loading screen shows progress and goes away', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(FIRST, async (route) => { await held; await route.continue() })
  await page.goto('/')
  await expect(page.getByText('Loading the solar system')).toBeVisible()
  const km = () => page.locator('#traveled').evaluate((el) => Number(el.textContent!.replace(/\D/g, '')))
  const first = await km()
  await expect.poll(km).toBeGreaterThan(first)
  release()
  await expect(page.locator('#loading')).toHaveCount(0)
  expect((await place(page, 'sun')).visible).toBe(true)
})

test('a failed download says so', async ({ page, quiet }) => {
  await page.route(FIRST, (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('#status')).toContainText('could not be loaded')
  await expect(page.locator('#loading')).toHaveCount(0)
  quiet.length = 0 // the browser reports the failed download itself
})

/** Opens the page while the small moons, asteroids and probes are still on their way. */
async function early(page: Page, address = '/') {
  let release = () => {}
  const held = new Promise<void>((go) => (release = go))
  await page.route(REST, async (route) => {
    await held
    await route.continue()
  })
  await page.goto(address)
  return release
}

test('the planets do not wait for the small moons and probes, and a wish for one is granted when it is there', async ({ page }) => {
  const release = await early(page)
  await page.waitForFunction(() => window.app?.places.length)
  // Everything that can be done with the planets works. Problems on the way would end up in `quiet`.
  for (const key of ['2', '3', '4', '1', 'Escape', 'Escape']) {
    await page.keyboard.press(key)
    await frames(page)
  }
  for (const name of ['jupiter', 'titan', 'orion', 'sirius', 'oort']) await search(page, name)
  await page.keyboard.press('h')
  await page.keyboard.press('.')
  await frames(page, 20)
  await search(page, 'voyager 1')
  await expect(page.locator('#status')).toContainText('Loading small moons, asteroids, and probes')
  await expect(title(page)).toHaveText('Solar System')
  // The last wish counts.
  await search(page, 'cassini')
  release()
  await expect(title(page)).toHaveText('Cassini')
})

test('who goes on without the probes is not called back', async ({ page }) => {
  const release = await early(page)
  await page.waitForFunction(() => window.app?.places.length)
  await search(page, 'voyager 1')
  await search(page, 'saturn')
  release()
  await page.waitForFunction(() => window.app.complete)
  await frames(page, 20)
  await expect(title(page)).toHaveText('Saturn')
})

test('a link to a probe waits for it behind the loading picture', async ({ page }) => {
  const release = await early(page, '/#at=voyager1&view=top&km=4e7&turn=0,90&card=voyager1')
  await page.waitForTimeout(500)
  await expect(page.getByText('Loading the solar system')).toBeVisible()
  release()
  await expect(title(page)).toHaveText('Voyager 1')
  await expect(page.locator('#loading')).toHaveCount(0)
})

test('probes that did not arrive are asked for again', async ({ page, quiet }) => {
  await page.route(REST, (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('#status')).toContainText('The small moons, asteroids, and probes could not be loaded')
  await page.unroute(REST)
  await search(page, 'voyager 1')
  await expect(title(page)).toHaveText('Voyager 1')
  quiet.length = 0
})

test('a map that does not arrive says so, and the globe stays plain', async ({ page, quiet }) => {
  await page.route('**/textures/io-*.webp', (route) => route.abort())
  await start(page, 'free')
  await page.evaluate(() => window.app.select('io'))
  await expect(page.locator('#status')).toContainText('The picture of Io could not be loaded')
  // Plain means the same light in the middle of the lit half everywhere, not black.
  expect(await lightAt(page, 'io', await noonOf(page, 'io'), 0)).toBeGreaterThan(150)
  expect((await place(page, 'io')).visible).toBe(true)
  quiet.length = 0
})

test('a missing script says so', async ({ page, quiet }) => {
  await page.route('**/src/main.ts*', (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('#loading')).toContainText('could not start')
  quiet.length = 0
})

test('time near the end of a probe: no light, no error, and its card says why', async ({ page }) => {
  await start(page)
  const end = await page.evaluate(() => window.app.system.curve('pioneer10').meta.end)
  await page.evaluate((t) => window.app.setTime(t), end - 0.5)
  await page.evaluate(() => window.app.select('pioneer10'))
  await page.click('#light')
  await expect(page.locator('.pick', { hasText: 'Pioneer 10' })).toContainText('No data')
  await page.click('#light')
  await page.click('#title .go')
  await expect(page.locator('#status')).toContainText('ends before this light would arrive')
  // The camera goes with the Sun again, the card stays with the probe until its data ends.
  await page.evaluate(() => { window.app.camera.jump(5e10) })
  await frames(page)
  const sun = await place(page, 'sun')
  await page.mouse.move(sun.x, sun.y)
  await page.mouse.wheel(0, -10)
  await frames(page)
  await expect(title(page)).toHaveText('Pioneer 10')
  await page.evaluate((t) => window.app.setTime(t), end + 1)
  await expect(page.locator('#title')).toContainText('JPL’s data for Pioneer 10 ends in December 2049.')
})

test('a button to another date works during a light ride, and a link keeps the card of what is not there', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('neptune'))
  await page.evaluate(() => window.app.select('cassini'))
  await expect(page.locator('#title')).toContainText('burned up')
  await page.click('#title .go')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('From Saturn')
  // Neptune's distance and a bit: nothing was thrown out of the solar system.
  expect(await page.evaluate(() => Math.hypot(...window.app.camera.offset))).toBeLessThan(1e10)

  await page.goto('about:blank')
  await page.goto('/#at=sun&view=top&km=1.16e10&turn=0,90&time=2026-12-23T00:00:00Z&card=cassini')
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText('Cassini')
  await page.keyboard.press('c')
  await expect.poll(() => page.url()).toContain('card=cassini')
})

test('a probe that is gone says why and leads back to its flight, first to its planet and then before it', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('cassini'))
  await expect(title(page)).toHaveText('Cassini')
  await expect(page.locator('#title')).toContainText('burned up in Saturn’s atmosphere on September 15, 2017')
  await expect(page.locator('#title .go')).toHaveText('Go to August 2017')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('burned up in Saturn’s atmosphere on September 15, 2017')
  await page.click('#panel .go')
  await expect(page.locator('#panel')).toContainText('From Saturn')
  await expect(page.locator('#panel')).toContainText('Speed around Saturn')
  // The card follows when time goes back to the way there.
  await page.evaluate(() => window.app.setTime(window.app.system.span('cassini').start + 400))
  await expect(page.locator('#panel')).toContainText('Speed relative to the Sun')
  await expect(page.locator('#panel')).not.toContainText('From Saturn')
  // Before its launch it is gone again.
  await page.evaluate(() => window.app.setTime(window.app.system.span('cassini').start - 400))
  await expect(page.locator('#panel')).toContainText('Before October 15, 1997, Cassini was still on the ground.')
  await expect(page.locator('#panel .go')).toHaveText('Go to November 1997')
})

test('the time for a ride follows the clock', async ({ page }) => {
  await start(page)
  await page.click('#light')
  const time = page.locator('.pick', { hasText: 'Voyager 1' }).locator('span')
  const before = await time.textContent()
  await page.evaluate(() => window.app.setTime(window.app.t + 3 * 365.25))
  await expect(time).not.toHaveText(before!)
})

test('after a click on a time button, Space pauses', async ({ page }) => {
  await start(page)
  await page.click('#faster')
  await page.keyboard.press('Space')
  await expect(page.locator('#clock span')).toHaveText('Paused')
})

test('the keyboard gets into a panel and back to where it came from', async ({ page }) => {
  await start(page)
  await page.focus('#light')
  await page.keyboard.press('Enter')
  await expect(page.locator('#panel .body')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#panel :focus')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('#light')).toBeFocused()
})

test('beside open details, no button is hidden from the eye and still there for the keyboard', async ({ page }) => {
  await start(page)
  for (const id of ['mars', 'star-siriusb'] as const) {
    await page.evaluate((id) => window.app.select(id), id)
    if (await page.locator('#panel').isHidden()) await openDetails(page)
    await frames(page, 20)
    const tiny = await page.locator('#panel :is(button, a, summary)').evaluateAll((all) => all.filter((el) => el.checkVisibility() && el.closest('.same')).map((el) => el.textContent))
    expect(tiny, id).toEqual([])
    await expect(page.locator('#panel h1')).toHaveCount(1)
  }
})

test('shortcuts can be switched off', async ({ page }) => {
  await start(page)
  await openMenu(page, 'Options')
  await page.getByRole('switch', { name: 'Keyboard shortcuts' }).click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('3')
  await frames(page)
  expect(await page.evaluate(() => window.app.camera.mode)).toBe('top')
  for (let i = 0; i < 2; i++) await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toHaveJSProperty('open', true)
})

test('real time stays true through a pause of the page', async ({ page }) => {
  await start(page)
  await frames(page)
  const lag = () => page.evaluate(() => Date.now() / 1000 - window.app.t * 86400)
  const before = await lag()
  await page.evaluate(() => { const until = performance.now() + 1500; while (performance.now() < until); })
  await frames(page)
  expect(Math.abs((await lag()) - before)).toBeLessThan(0.1)
})

// The last one is a window of 1440 x 900 enlarged to 200%.
for (const [width, height] of [[667, 375], [740, 360], [844, 390], [720, 450]]) {
  test(`a low window, ${width} x ${height}, shows object and words beside each other`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await start(page)
    await page.evaluate(() => window.app.select('saturn'))
    await expect.poll(async () => (await place(page, 'saturn')).radius).toBeGreaterThan(40)
    const boxes = (...all: string[]) => page.evaluate((all) => all.map((s) => {
      const { left, right, top, bottom } = document.querySelector(s)!.getBoundingClientRect()
      return { left, right, top, bottom }
    }), all)
    for (const words of ['#title', '#panel']) {
      if (words === '#panel') await openDetails(page)
      await frames(page, 20)
      const { x, radius } = await place(page, 'saturn')
      const [text, ruler, ...rest] = await boxes(words, '#scale', '#views', '#links', '#time')
      expect(x - radius, words).toBeGreaterThan(text.right)
      expect(text.bottom, words).toBeLessThanOrEqual(ruler.top + 0.5)
      for (const b of [text, ...rest]) expect(Math.min(b.left, b.top, width - b.right, height - b.bottom)).toBeGreaterThanOrEqual(0)
      // Nor do the controls at the top lie on the words.
      for (const b of rest) expect(b.left >= text.right || b.bottom <= text.top + 0.5, words).toBe(true)
    }
  })
}

test('with forced colors, everything still shows what is on, and space stays black', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit has no forced colors')
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light', reducedMotion: 'reduce' })
  await start(page)
  const ground = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(await ground('#view')).toBe('rgb(0, 0, 0)')
  expect(await ground('[data-mode="top"]')).not.toBe(await ground('[data-mode="free"]'))
  await openMenu(page, 'Options')
  const knob = () => page.locator('.switch i').first().evaluate((el) => getComputedStyle(el, '::before').backgroundColor)
  const on = await knob()
  await page.locator('.switch').first().click()
  expect(await knob()).not.toBe(on)
})

test('the Sun and the center of the galaxy stand out among stars that are only points', async ({ page }) => {
  await start(page)
  const nameOf = (name: string) => page.locator('.label', { hasText: new RegExp(`^${name}$`) }).evaluate((el) => {
    const [r, g, b] = getComputedStyle(el).color.match(/[\d.]+/g)!.map(Number)
    return { light: (r + g + b) / 3, weight: Number(getComputedStyle(el).fontWeight) }
  })
  await page.keyboard.press('g')
  await frames(page, 30)
  const [center, sun] = [await nameOf('Sagittarius A\\*'), await nameOf('Sun')]
  for (const main of [center, sun]) expect(main).toEqual({ light: 255, weight: 600 })
  await page.evaluate(() => window.app.select('star-polaris'))
  await expect(title(page)).toHaveText('Polaris')
  await frames(page, 30)
  // What is chosen is as light as they are, but not bold.
  expect(await nameOf('Polaris')).toEqual({ light: 255, weight: 400 })
  const faint = await page.locator('.label.faint:not(.picked)').filter({ visible: true }).evaluateAll((all) => all.map((el) => getComputedStyle(el)).map(({ color, fontWeight }) => ({ color, fontWeight })))
  expect(faint.length).toBeGreaterThan(3)
  // Muted, but still 4.5 to 1 against black.
  for (const { color, fontWeight } of faint) {
    const [r, , , alpha = 1] = color.match(/[\d.]+/g)!.map(Number)
    expect(r * alpha).toBeGreaterThan(125)
    expect(r * alpha).toBeLessThan(190)
    expect(Number(fontWeight)).toBeLessThan(600)
  }
})

test('only names that are drawn get a blur, because Safari takes seconds for hundreds', async ({ page }) => {
  await page.goto('/#at=voyager1&view=top&km=4e7&turn=0,90&card=voyager1')
  await expect(title(page)).toHaveText('Voyager 1')
  await page.keyboard.press('h')
  await frames(page, 30)
  const [blurred, drawn, all] = await page.locator('.label').evaluateAll((all) => {
    const blurs = (el: Element) => getComputedStyle(el, '::before').backdropFilter.startsWith('blur')
    return [all.filter(blurs), all.filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })), all].map((some) => some.length)
  })
  expect(blurred).toBe(drawn)
  expect(drawn).toBeGreaterThan(4)
  expect(all).toBeGreaterThan(100)
})

test('the list of views closes when the keyboard goes elsewhere or opens something', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await start(page)
  const list = page.locator('#modes')
  const open = async () => {
    await page.locator('#view-button').focus()
    await page.keyboard.press('Enter')
    await expect(list).toBeVisible()
  }
  await open()
  // Along its four ways and the button that hides everything, and then out of it.
  for (let i = 0; i < 5; i++) await page.keyboard.press('Tab')
  await expect(page.locator('#hide')).toBeFocused()
  await expect(list).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(list).toBeHidden()
  await expect(page.locator('#light')).toBeFocused()

  await open()
  await page.keyboard.press('l')
  await expect(list).toBeHidden()
  await expect(title(page)).toHaveText('Ride the light')
  await page.keyboard.press('Escape')
  await open()
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(page.locator('#view-button')).toBeFocused()
})

test('a button that goes away hands the keyboard on', async ({ page }) => {
  await start(page, 'free')
  await page.evaluate(() => window.app.select('saturn'))
  await expect.poll(async () => (await place(page, 'saturn')).radius).toBeGreaterThan(40)
  await drag(page, [780, 200], [480, 500])
  await page.locator('#center').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#center')).toBeHidden()
  await expect(page.locator('#title')).toBeFocused()

  await page.evaluate(() => window.app.setTime(window.app.t + 100))
  await expect(page.locator('#now')).toBeVisible()
  await page.locator('#now').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#play')).toBeFocused()
})

test('buttons begin where the plates above them do, and show what is pressed', async ({ page }) => {
  await start(page)
  for (const [width, height] of [[1280, 800], [390, 780]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.app.select('saturn'))
    await expect(title(page)).toHaveText('Saturn')
    const [name, words, button] = await page.locator('#title .huge, #title .far, #title .act > :first-child').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().left))
    expect(Math.abs(words - button)).toBeLessThan(1)
    expect(Math.abs(name - button)).toBeLessThan(1)
    // What is not white has an outline, because space is black, too.
    expect(await page.locator('#title .details').evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('1px')
    await page.evaluate(() => window.app.startRide('moon'))
    const looks = await page.locator('#title .text').evaluateAll((all) => all.map((el) => [el.ariaPressed, getComputedStyle(el).backgroundColor]))
    expect(looks.find(([on]) => on === 'true')![1]).toBe('rgb(242, 226, 5)')
    expect(looks.find(([on]) => on === 'false')![1]).not.toBe('rgb(242, 226, 5)')
    await page.keyboard.press('Escape')
  }
})

test.describe('what the bar of a phone opens', () => {
  test.use({ viewport: { width: 390, height: 780 } })
  const BAR = 52
  const [menu, find, light, views] = ['#menu-button', '#find-button', '#light', '#view-button']
  const boxes: Record<string, string> = { [menu]: '#menu', [find]: '#search', [light]: '#panel', [views]: '#modes' }

  test('it rises from the bar, one at a time, and its button closes it again', async ({ page }) => {
    await start(page)
    const opened = (only: string | null) => expect.poll(() => page.evaluate((boxes) => Object.entries(boxes).filter(([, box]) => document.querySelector(box)!.checkVisibility()).map(([button]) => button), boxes)).toEqual(only ? [only] : [])
    /** Yellow, like everything that is on. */
    const marked = () => page.locator('#views > button, #light').evaluateAll((all) => all.filter((el) => getComputedStyle(el).backgroundColor === 'rgb(242, 226, 5)').map((el) => `#${el.id}`))
    await opened(null)
    // Every one after every other one.
    for (const button of [menu, find, light, views, menu, light, find, views, light, menu, views, find, menu]) {
      await page.locator(button).click()
      await opened(button)
      await expect.poll(marked).toEqual([button])
      const { x, y, width, height } = (await page.locator(boxes[button]).boundingBox())!
      expect([x, width, y + height], button).toEqual([0, 390, 780 - BAR])
      if (button !== views) expect(y, button).toBe(0)
    }
    for (const button of [menu, find, light, views]) {
      await page.locator(button).click()
      if (button === menu) await opened(null)
      else {
        await opened(button)
        await page.locator(button).click()
        await opened(null)
      }
      await expect.poll(marked).toEqual([])
    }
    expect(await page.evaluate(() => window.app.places.length)).toBeGreaterThan(0)
  })

  test('the keyboard reaches the bar and what is open, and nothing below', async ({ page }) => {
    await start(page)
    for (const button of [menu, find, light]) {
      await page.locator(button).focus()
      await page.keyboard.press('Enter')
      await expect(page.locator(boxes[button])).toBeVisible()
      expect(await page.locator('#time, #title, #scale, #labels').evaluateAll((all) => all.map((el) => (el as HTMLElement).inert)), button).toEqual([true, true, true, true])
      await expect(page.locator('#bar')).toHaveJSProperty('inert', false)
      await page.keyboard.press('Escape')
      await expect(page.locator(boxes[button])).toBeHidden()
      await expect(page.locator(button)).toBeFocused()
      expect(await page.locator('#time, #title, #scale, #labels').evaluateAll((all) => all.map((el) => (el as HTMLElement).inert)), button).toEqual([false, false, false, false])
    }
    // From a button that is covered by what it opens.
    await page.keyboard.press('h')
    await page.locator('#title .go').focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#menu h1')).toHaveText('Tours')
    await page.keyboard.press('Escape')
    await expect(page.locator('#title .go')).toBeFocused()
  })

  test('the search stays when its field loses the focus, as when the keyboard of a phone goes away', async ({ page }) => {
    await start(page)
    await page.locator(find).click()
    await page.keyboard.type('mars')
    await page.locator('#search input').evaluate((el: HTMLElement) => el.blur())
    await page.locator('#found li').first().click()
    await expect(title(page)).toHaveText('Mars')
    await expect(page.locator('#search')).toBeHidden()
    // The keyboard of a phone covers the bar, so there is another way out.
    await page.locator(find).click()
    await page.locator('#search .close').click()
    await expect(page.locator('#search')).toBeHidden()
    await expect(title(page)).toHaveText('Mars')
    // The way back of the browser leads out of it, too.
    await page.locator(find).click()
    await page.goBack()
    await expect(title(page)).toHaveText('Solar System')
    await expect(page.locator('#search')).toBeHidden()
  })

  test('a window that becomes wide closes what lay above the bar', async ({ page }) => {
    await start(page)
    await page.locator(menu).click()
    await page.setViewportSize({ width: 1200, height: 800 })
    await expect(page.locator('#menu')).toBeHidden()
    await page.locator(menu).click()
    await expect(page.locator('#menu')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('#menu')).toBeHidden()
  })
})

for (const width of [390, 1200]) {
  test(`every sheet is closed at its upper right corner, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await start(page)
    await page.evaluate(() => window.app.select('earth'))
    await openDetails(page)
    await closeAtCorner(page, '#panel')
    if (width > 940) await closeAtCorner(page, '#menu', () => page.locator('#menu-button').click())
  })
}
/** Opens it, if that is still to be done, and closes it where people look for that. */
async function closeAtCorner(page: Page, sheet: string, open = async () => {}) {
  await open()
  const [box, close] = [(await page.locator(sheet).boundingBox())!, (await page.locator(`${sheet} .close`).boundingBox())!]
  expect(box.x + box.width - close.x - close.width).toBeLessThan(16)
  expect(close.y - box.y).toBeLessThan(16)
  await page.locator(`${sheet} .close`).click()
  await expect(page.locator(sheet)).toBeHidden()
}

for (const [width, height] of [[390, 780], [1200, 800], [780, 360]]) {
  test(`without the ruler, everything moves down, ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await start(page)
    const [ruler, bottom] = [page.locator('#scale'), async () => { const box = (await page.locator('#title').boundingBox())!; return box.y + box.height }]
    await expect(ruler).toBeVisible()
    const before = await bottom()
    await openMenu(page, 'Options')
    await page.getByRole('switch', { name: 'Scale' }).click()
    await page.keyboard.press('Escape')
    await expect(ruler).toBeHidden()
    expect(await bottom() - before).toBeGreaterThan(45)
    // The middle of the view moves along, and the wheel still zooms.
    await frames(page, 30)
    const sun = await place(page, 'sun')
    expect(sun.y).toBeGreaterThan(height * 0.25)
    expect(sun.y).toBeLessThan(height * 0.6)
    await page.reload()
    await page.waitForFunction(() => window.app?.complete)
    await expect(ruler).toBeHidden()
    await page.click('#light')
    await page.locator('.pick', { hasText: 'Mars' }).click()
    await expect(title(page)).toHaveText('Sunlight to Mars')
    await expect(ruler).toBeHidden()
  })
}

test('on a wide screen, the details open with whatever is chosen, and closed they wait for the next one', async ({ page }) => {
  await start(page)
  const panel = page.locator('#panel')
  await expect(panel).toBeHidden()
  await search(page, 'mars')
  await expect(panel).toBeVisible()
  await expect(page.locator('#title .details')).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await expect(title(page)).toHaveText('Mars')
  await search(page, 'mars')
  await frames(page)
  await expect(panel).toBeHidden()
  for (const name of ['hubble', 'kuiper belt', 'orion']) {
    await search(page, name)
    await expect(panel, name).toBeVisible()
    await page.keyboard.press('Escape')
  }
  await search(page, 'moon')
  await expect(panel).toBeVisible()
  await page.keyboard.press('h')
  await expect(panel).toBeHidden()
  // Without room beside the view, they would cover it.
  await page.setViewportSize({ width: 900, height: 800 })
  // A search that opens before the page knows its new size closes again.
  await frames(page)
  await search(page, 'jupiter')
  await expect(title(page)).toHaveText('Jupiter')
  await frames(page)
  await expect(panel).toBeHidden()
})

test('closed details stay closed on the way back and after a new start, and never cover a tablet that is turned', async ({ page }) => {
  await start(page)
  const panel = page.locator('#panel')
  await search(page, 'saturn')
  await page.locator('#panel .close').click()
  await search(page, 'titan')
  await expect(panel).toBeVisible()
  await page.goBack()
  await expect(title(page)).toHaveText('Saturn')
  await expect(panel).toBeHidden()
  await page.goForward()
  await expect(title(page)).toHaveText('Titan')
  await expect(panel).toBeVisible()
  await page.locator('#panel .close').click()
  // It is written down once a second.
  await expect.poll(() => page.evaluate(() => (history.state as { closed?: boolean }).closed)).toBe(true)
  await page.reload()
  await expect(title(page)).toHaveText('Titan')
  await frames(page)
  await expect(panel).toBeHidden()

  await page.setViewportSize({ width: 1180, height: 820 })
  await frames(page)
  await search(page, 'saturn')
  await expect(panel).toBeVisible()
  await page.setViewportSize({ width: 820, height: 1180 })
  await expect(panel).toBeHidden()
  await expect(title(page)).toHaveText('Saturn')
})

test('the words of a long name end before the details begin', async ({ page }) => {
  await page.setViewportSize({ width: 950, height: 700 })
  await start(page)
  for (const name of ['Psyche (probe)', 'Triangulum Australe', 'Sagittarius A*']) {
    await search(page, name)
    await expect(page.locator('#title h1')).toHaveText(name)
    const [left, right] = await page.evaluate(() => [document.querySelector('#panel')!.getBoundingClientRect().left, Math.max(...[...document.querySelectorAll('#title > *')].map((el) => el.getBoundingClientRect().right))])
    expect(left, name).toBeGreaterThan(500)
    expect(right, name).toBeLessThanOrEqual(left)
  }
})

test('the numbers of several sources stand together, and each can be hit', async ({ page }) => {
  await start(page)
  await search(page, 'sun')
  const groups = await page.locator('#panel sup').evaluateAll((all) => all.filter((el) => el.children.length > 2 && el.checkVisibility()).map((el) => [...el.children].map((a) => {
    const range = document.createRange()
    range.selectNodeContents(a)
    const [box, text] = [a.getBoundingClientRect(), range.getBoundingClientRect()]
    return { left: box.left, right: box.right, width: box.width, height: box.height, from: text.left, to: text.right }
  })))
  expect(groups.length).toBeGreaterThan(0)
  for (const group of groups) group.forEach((a, i) => {
    expect(a.width).toBeGreaterThan(12)
    expect(a.height).toBeGreaterThanOrEqual(24)
    if (!i) return
    // Apart like words, and what can be hit ends where the next begins.
    expect(a.from - group[i - 1].to).toBeGreaterThan(4)
    expect(a.from - group[i - 1].to).toBeLessThan(8)
    expect(a.left).toBeGreaterThanOrEqual(group[i - 1].right - 0.01)
  })
})

test('the clock is as wide in every month, so nothing beside it jumps as time runs', async ({ page }) => {
  await start(page)
  await page.keyboard.press('Space')
  const left = () => page.evaluate(() => ['#clock', '#share', '#slower'].map((id) => document.querySelector(id)!.getBoundingClientRect().left))
  await page.evaluate(() => window.app.setTime(9900))
  await frames(page, 12)
  const before = await left()
  for (const month of Array.from({ length: 12 }, (_, i) => i)) {
    await page.evaluate((t) => window.app.setTime(t), 9900 + 30.4 * month + 0.37 * month)
    await frames(page, 12)
    expect(await left(), `month ${month}`).toEqual(before)
  }
  // With 12 hours, some have one digit and some two.
  await page.evaluate(() => localStorage.setItem('settings', '{"intro":false,"clock":"h12"}'))
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await page.keyboard.press('Space')
  const all = new Set<string>()
  for (const [day, hour] of [[9900, 3], [9900, 10], [9995, 11], [9995, 22], [10130, 9], [10130, 12]] as const) {
    await page.evaluate((t) => window.app.setTime(t), day + hour / 24)
    await frames(page, 12)
    all.add(JSON.stringify(await left()))
  }
  expect([...all]).toHaveLength(1)
})

test('on a phone, the form for a date begins right below the bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await start(page)
  await page.locator('#clock').click()
  await page.locator('#when').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  const [bar, form] = [(await page.locator('#time').boundingBox())!, (await page.locator('#when').boundingBox())!]
  expect(Math.abs(form.y - bar.y - bar.height)).toBeLessThan(1)
})
