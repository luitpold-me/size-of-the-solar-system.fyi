import type { Page } from '@playwright/test'
import { atRest, closeMenu, drag, expect, frames, look, openDetails, openMenu, openSources, place, search, start, test, title, unfold } from './app.ts'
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

test('time goes on behind the menu, which keeps the settings', async ({ page }) => {
  await start(page)
  const t = () => page.evaluate(() => window.app.t)
  await page.keyboard.press('.')
  // First it closes the card about the view.
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toHaveJSProperty('open', true)
  const before = await t()
  // The page behind does not listen to the keys, or the arrows would move the view while they scroll a list.
  await page.keyboard.press('3')
  await expect.poll(t).toBeGreaterThan(before)
  expect(await page.evaluate(() => window.app.camera.mode)).toBe('top')
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('switch', { name: 'Brighten night sides' }).click()
  await page.keyboard.press('Escape')
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length)
  await openMenu(page, 'Settings')
  const night = page.getByRole('switch', { name: 'Brighten night sides' })
  await expect(night).toHaveAttribute('aria-checked', 'false')
  // One button takes all of it back, and asks nobody to see the first flight again.
  await page.getByRole('button', { name: 'Reset all settings' }).click()
  await expect(night).toHaveAttribute('aria-checked', 'true')
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length)
  await expect(page.locator('#tour')).toBeHidden()
})

test('a key opens the list of rides, starts one and ends it', async ({ page }) => {
  await start(page)
  await page.keyboard.press('l')
  await expect(title(page)).toHaveText('Ride the light')
  await page.keyboard.press('l')
  await expect(title(page)).toHaveText('Solar System')
  // The menu has it, too.
  await page.click('#menu-button')
  await page.locator('#menu').getByRole('button', { name: 'Ride the light' }).click()
  await expect(title(page)).toHaveText('Ride the light')
  await page.locator('.pick', { hasText: 'Mercury' }).click()
  await expect(title(page)).toHaveText('Sunlight to Mercury')
  await openSources(page)
  await expect(title(page)).toHaveText('Sources')
  await page.click('#panel .close')
  await expect(title(page)).toHaveText('Sunlight to Mercury')
  // 230 s of real time, at up to 1000 times the speed
  await expect(page.locator('#panel .far')).toHaveText(/^Arrives in/)
  const faster = page.locator('#panel').getByRole('button', { name: 'Faster' })
  await faster.click()
  await expect(page.locator('#panel .far')).toHaveText(/^10× real time\. Arrives in/)
  for (let i = 0; i < 2; i++) await faster.click()
  await expect(title(page)).toHaveText('Mercury', { timeout: 8000 })
  await expect(page.locator('#panel .runs')).toHaveCount(0)
})

test('on a ride, nothing is slower than light, and nothing faster than 600 times that', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('neptune'))
  const [slower, faster] = ['Slower', 'Faster'].map((name) => page.locator('#panel').getByRole('button', { name }))
  await expect(slower).toHaveAttribute('aria-disabled', 'true')
  await slower.click({ force: true })
  await expect(page.locator('#panel .far')).toHaveText(/^Arrives in/)
  for (let i = 0; i < 3; i++) await faster.click()
  await expect(page.locator('#panel .far')).toHaveText(/^600× real time/)
  await expect(faster).toHaveAttribute('aria-disabled', 'true')
  await expect(slower).not.toHaveAttribute('aria-disabled')
  await slower.click()
  await expect(page.locator('#panel .far')).toHaveText(/^60× real time/)
  await expect(faster).not.toHaveAttribute('aria-disabled')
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
  await expect(page.locator('#panel')).toContainText('was still on the ground')
  await page.evaluate(() => window.app.setTime(window.app.t + 60 * 365.25))
  await expect(page.locator('#panel')).toContainText('from Earth')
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
  // Orbits are half as bright as names, because they only lead the eye.
  expect(await light(-12)).toBeGreaterThan(30)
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
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: /^Names and dots/ }).click()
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
  // The card says what is chosen, so it needs no second name.
  expect(await named(page)).toEqual([])
  // A point, which the brackets show.
  await page.evaluate(() => window.app.select('roadster'))
  await frames(page)
  expect(await named(page)).toEqual([])
  await expect(page.locator('.leaders .brackets')).toBeVisible()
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
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, dots: false, names: false })))
  await start(page)
  const dots = () => page.locator('.leaders .dot').evaluateAll((all) => all.filter((el) => getComputedStyle(el).display !== 'none').length)
  expect(await dots()).toBe(0)
  await page.evaluate(() => { window.app.select('voyager1'); window.app.camera.jump(1e11) })
  await frames(page)
  expect(await dots()).toBe(1)
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: /^Names and dots/ }).click()
  await page.keyboard.press('Escape')
  await frames(page)
  expect(await dots()).toBeGreaterThan(4)
})

test('cards are simple at first, show more for whoever wants it, and keep that', async ({ page }) => {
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
  await openMenu(page, 'Settings')
  await expect(page.locator('#menu h1')).toHaveText('Settings')
  await expect(page.locator('#menu h2')).toHaveText(['Language and units', 'Sound', 'Picture', 'Moving around'])
  await page.getByRole('button', { name: 'Back to the menu' }).click()
  await expect(page.locator('#menu').getByRole('button', { name: 'Settings' })).toBeFocused()
  // What begins the list is what most come for, and all about the site itself ends it.
  await expect(page.locator('#menu h2')).toHaveText(['Explore', 'General', 'This app'])
  await expect(page.locator('#menu .line').first()).toContainText('Settings')
  await expect(page.locator('#menu .body')).toContainText(/Version \d+\.\d+\.\d+/)
  await closeMenu(page)
  await page.evaluate(() => window.app.select('saturn'))
  await expect(card).toContainText('Mass')
  await page.getByRole('button', { name: 'Fewer values' }).click()
  await expect(card).toContainText('From Earth')
  await expect(card).not.toContainText('Mass')
})

test('without names, objects can still be reached by keyboard', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false })))
  await start(page)
  // The names come after the card.
  await page.locator('#panel button').last().focus()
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

test('the date and the way back to today keep clear of the buttons', async ({ page }) => {
  await start(page)
  await page.keyboard.press('.')
  await expect(page.locator('#away')).toBeVisible()
  await page.hover('#menu-button')
  for (const [width, height] of [[1200, 800], [844, 360], [740, 360], [640, 360], [390, 780], [360, 640]]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('#away'), `${width} px`).toBeVisible({ timeout: 20_000 })
    await frames(page, 4)
    const over = await page.evaluate(() => {
      const sign = document.querySelector('#away')!.getBoundingClientRect()
      return ['#find-button svg', '#find-button span', '#time-button', '#menu-button', '#layers-button', '#panel', '#scale .flag p'].filter((s) => {
        const el = document.querySelector(s)!
        if (!el.checkVisibility({ visibilityProperty: true })) return false
        const b = el.getBoundingClientRect()
        return Math.min(b.right, sign.right) - Math.max(b.left, sign.left) > 0.1 && Math.min(b.bottom, sign.bottom) - Math.max(b.top, sign.top) > 0.1
      }).concat(sign.left < 0 || sign.right > innerWidth ? ['the edge'] : [])
    })
    expect(over, `${width} px`).toEqual([])
  }
})

test('the controls never leave the screen or lie on each other', async ({ page }) => {
  await start(page, 'iso')
  await page.keyboard.press('.')
  for (const width of [1440, 1240, 1239, 1100, 1024, 941, 940, 700, 500, 480, 390, 360]) {
    await page.setViewportSize({ width, height: 760 })
    await frames(page, 4)
    const boxes = await page.locator('#time-button, #menu-button, #layers-button, #away, #scale .track, #panel').filter({ visible: true }).evaluateAll((all) => all.map((el) => {
      const { left, right, top, bottom } = el.getBoundingClientRect()
      const last = Math.max(...[...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect().right))
      return { id: el.id, left, right: Math.max(right, last), top, bottom }
    }))
    expect(boxes.map(({ id }) => id), `${width} px`).toEqual(expect.arrayContaining(['time-button', 'layers-button', 'panel']))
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
      const shown = [...document.querySelectorAll<HTMLElement>('#bar button, #clock time, #now, #scale .flag p')]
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
    // With the longest sign beside the ruler.
    await look(page, 'iso')
    for (let i = 0; i < 4; i++) await page.keyboard.press(',')
    await expect(page.locator('#away')).toBeVisible()
    await frames(page, 20)
    expect(await problems()).toEqual([])
    await page.keyboard.press('n')
    await page.keyboard.press('h')
    await page.keyboard.press('l')
    await page.locator('.pick').last().click()
    await frames(page, 30)
    expect(await problems()).toEqual([])
    const free = async () => (await page.locator('#panel').boundingBox())!.y - 52
    expect(await free()).toBeGreaterThan(740 * 0.45)
    await expect(page.locator('#panel p.elapsed')).toContainText(/ of \d/)
    await page.evaluate(() => window.app.select('saturn'))
    await openDetails(page)
    await expect(page.locator('#panel')).toContainText('From Earth')
    // All of it leaves room for the bar. The ruler lies below it and cannot be reached.
    const sheet = (await page.locator('#panel').boundingBox())!
    expect([sheet.x, sheet.width, sheet.y + sheet.height]).toEqual([0, width, 740])
    expect(sheet.y).toBeGreaterThanOrEqual(56)
    expect(await page.evaluate(() => ['#bar', '#panel', '#scale'].map((s) => document.querySelector<HTMLElement>(s)!.inert))).toEqual([false, false, true])
    // By keyboard all the way, or the focus stays where it is.
    await page.locator('#panel > .grip').focus()
    for (let i = 0; i < 20 && !(await page.locator('#panel > .close').evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await expect(page.locator('body.shut')).toHaveCount(1)
    await expect(page.locator('#panel > .grip')).toBeFocused()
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

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  test('the light between Earth and the Moon is where the number above says', async ({ page }) => {
    await page.route(FIRST, () => new Promise(() => {}))
    await page.goto('/')
    await expect(page.locator('#traveled')).toContainText(/\d/)
    // There and back, and measured in the middle of a frame, in which neither of them moves on.
    for (let i = 0; i < 5; i++) {
      const [light, number] = await page.evaluate(() => new Promise<[number, number]>((done) => requestAnimationFrame(() => requestAnimationFrame((ms) => {
        const middle = (el: Element) => { const { left, width } = el.getBoundingClientRect(); return left + width / 2 }
        const [earth, moon] = document.querySelectorAll('.way circle')
        const away = (384_400 * (middle(document.querySelector('.way rect')!) - middle(earth))) / (middle(moon) - middle(earth))
        const km = (ms * 299.792458) % 768_800
        done([away, Math.min(km, 768_800 - km)])
      }))))
      expect(Math.abs(light - number)).toBeLessThan(4000)
      await page.waitForTimeout(430)
    }
  })
})

for (const locale of ['en-US', 'vi-VN', 'de-DE']) {
  test.describe(`the loading screen in ${locale}`, () => {
    test.use({ locale })
    test('stays where it is when the stylesheet and the letters arrive', async ({ page }) => {
      test.slow()
      for (const width of [320, 360, 411, 1280]) {
        let [script, letters] = [() => {}, () => {}]
        const waits = [new Promise<void>((go) => (script = go)), new Promise<void>((go) => (letters = go))]
        const never = new Promise<void>(() => {})
        await page.unrouteAll()
        // While developing, the stylesheet comes with the script.
        await page.route('**/src/main.ts*', async (route) => { await waits[0]; await route.continue() })
        await page.route('**/*.woff2', async (route) => { await waits[1]; await route.continue() })
        await page.route(FIRST, () => never)
        await page.setViewportSize({ width, height: 740 })
        await page.goto('/', { waitUntil: 'commit' })
        await expect(page.locator('#traveled')).toContainText(/\d/)
        /** The upper edge and the height of each part. */
        const parts = () => page.evaluate(() => [...document.querySelectorAll('#loading > *, .way > *, #loading b')].flatMap((el) => { const { top, height } = el.getBoundingClientRect(); return [top, height] }))
        const before = await parts()
        expect(before).toHaveLength(14)
        const same = async () => (await parts()).forEach((at, i) => expect(Math.abs(at - before[i]), `${width} px, value ${i}`).toBeLessThanOrEqual(1))
        script()
        await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--layout'))
        await same()
        letters()
        await page.waitForFunction(() => [...document.fonts].some((f) => f.status === 'loaded') && document.fonts.status === 'loaded')
        await same()
        // After two minutes, the number still has one line, on the screen.
        await page.locator('#traveled').evaluate((el) => { el.id = ''; el.textContent = '35,975,095 km' })
        await same()
        const [left, right] = await page.locator('#loading b').evaluate((el) => { const { left, right } = el.getBoundingClientRect(); return [left, right] })
        expect(left).toBeGreaterThanOrEqual(0)
        expect(right).toBeLessThanOrEqual(width)
      }
    })
  })
}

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
  // Nothing is on its way any more.
  await expect(page.locator('#loading .mark')).toBeVisible()
  await expect(page.locator('#loading .way')).toHaveCount(0)
  quiet.length = 0
})

test('time near the end of a probe: no light, no error, and its card says why', async ({ page }) => {
  await start(page)
  const end = await page.evaluate(() => window.app.system.curve('pioneer10').meta.end)
  await page.evaluate((t) => window.app.setTime(t), end - 0.5)
  await page.evaluate(() => window.app.select('pioneer10'))
  await page.keyboard.press('l')
  await expect(page.locator('.pick', { hasText: 'Pioneer 10' })).toContainText('No data')
  await page.keyboard.press('l')
  await page.locator('#panel').getByRole('button', { name: 'Ride the light' }).click()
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
  await expect(page.locator('#panel')).toContainText('JPL’s data for Pioneer 10 ends in December 2049.')
})

test('a button to another date works during a light ride, and a link keeps the card of what is not there', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('neptune'))
  await page.evaluate(() => window.app.select('cassini'))
  await expect(page.locator('#panel')).toContainText('burned up')
  await page.locator('#panel .go').first().click()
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
  await expect(page.locator('#panel')).toContainText('burned up in Saturn’s atmosphere on September 15, 2017')
  await expect(page.locator('#panel .go').first()).toHaveText('Go to August 2017')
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
  await page.keyboard.press('l')
  const time = page.locator('.pick', { hasText: 'Voyager 1' }).locator('span')
  const before = await time.textContent()
  await page.evaluate(() => window.app.setTime(window.app.t + 3 * 365.25))
  await expect(time).not.toHaveText(before!)
})

test('after a click on a time button, Space pauses', async ({ page }) => {
  await start(page)
  await page.click('#time-button')
  await page.click('#faster')
  await page.keyboard.press('Space')
  await expect(page.locator('#clock span')).toHaveText('Paused')
})

test('the keyboard gets into a panel and back to where it came from', async ({ page }) => {
  await start(page)
  await page.focus('#find-button')
  await page.keyboard.press('l')
  await expect(page.locator('#panel .body')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#panel :focus')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('#find-button')).toBeFocused()
})

test('shortcuts can be switched off', async ({ page }) => {
  await start(page)
  await openMenu(page, 'Settings')
  await page.getByRole('switch', { name: 'Keyboard shortcuts' }).click()
  await closeMenu(page)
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
    // Between the bar and the flag of the ruler.
    await expect.poll(async () => (await place(page, 'saturn')).radius).toBeGreaterThan(30)
    const boxes = (...all: string[]) => page.evaluate((all) => all.map((s) => {
      const { left, right, top, bottom } = document.querySelector(s)!.getBoundingClientRect()
      return { left, right, top, bottom }
    }), all)
    await frames(page, 20)
    const { x, radius } = await place(page, 'saturn')
    const [card, ruler, ...rest] = await boxes('#panel', '#scale', '#find-button svg', '#time-button', '#menu-button', '#layers-button')
    expect(x + radius).toBeLessThan(card.left)
    expect(x - radius).toBeGreaterThan(0)
    expect(card.bottom).toBeLessThanOrEqual(ruler.top + 0.5)
    for (const b of [card, ...rest]) expect(Math.min(b.left, b.top, width - b.right, height - b.bottom)).toBeGreaterThanOrEqual(0)
    // Nor do the controls at the top lie on the words.
    for (const b of rest) expect(b.right <= card.left || b.bottom <= card.top + 0.5).toBe(true)
  })
}

test('with forced colors, everything still shows what is on, and space stays black', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit has no forced colors')
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light', reducedMotion: 'reduce' })
  await start(page)
  const ground = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(await ground('#view')).toBe('rgb(0, 0, 0)')
  await openMenu(page, 'Layers')
  expect(await ground('[data-mode="top"]')).not.toBe(await ground('[data-mode="free"]'))
  await openMenu(page, 'Settings')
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

test('the time closes when the keyboard goes elsewhere, and another key of the bar takes its place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await start(page)
  const [when, menu] = [page.locator('#when'), page.locator('#menu')]
  await page.locator('#time-button').focus()
  await page.keyboard.press('Enter')
  await expect(when).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.locator('#when :focus')).toHaveCount(1)
  await when.getByRole('button', { name: 'Today' }).focus()
  await page.keyboard.press('Tab')
  await expect(when).toBeHidden()
  await page.locator('#time-button').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('v')
  await expect(when).toBeHidden()
  await expect(menu).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
})

test('a button that goes away hands the keyboard on', async ({ page }) => {
  await start(page, 'free')
  await page.evaluate(() => window.app.select('saturn'))
  await expect.poll(async () => (await place(page, 'saturn')).radius).toBeGreaterThan(40)
  await drag(page, [780, 200], [480, 500])
  await page.locator('#center').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#center')).toBeHidden()
  await expect(page.locator('#panel')).toBeFocused()

  await page.evaluate(() => window.app.setTime(window.app.t + 100))
  await expect(page.locator('#now')).toBeVisible()
  await page.locator('#now').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('#away')).toBeHidden()
  await expect(page.locator('#time-button')).toBeFocused()
})

test('buttons begin where the plates above them do, and show what is pressed', async ({ page }) => {
  await start(page)
  for (const [width, height] of [[1280, 800], [390, 780]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.app.select('saturn'))
    await expect(title(page)).toHaveText('Saturn')
    const [name, words, button] = await page.locator('#panel h1, #panel .lead, #panel .act > :first-child').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().left))
    expect(Math.abs(words - button)).toBeLessThan(1)
    expect(Math.abs(name - button)).toBeLessThan(1)
    // What is not white has an outline, because space is black, too.
    expect(await page.locator('#panel .act > button').nth(1).evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('1px')
  }
})

test.describe('what the bar of a phone opens', () => {
  test.use({ viewport: { width: 390, height: 780 } })
  const [menu, layers, time, find] = ['#menu-button', '#layers-button', '#time-button', '#find-button']
  const lens = '#find-button svg'

  test('it comes from the lower edge, one at a time, and its button closes it again', async ({ page }) => {
    await start(page)
    /** Which of them is open, by its button. */
    const opened = (only: string | null) => expect.poll(() => page.evaluate(() => {
      const seen = (s: string) => document.querySelector(s)?.checkVisibility() ?? false
      const reached = (s: string) => { const el = document.querySelector<HTMLElement>(s)!; return !el.inert && el.checkVisibility({ visibilityProperty: true }) }
      return [seen('#menu') && (seen('#menu .looks') ? '#layers-button' : '#menu-button'), seen('#when') && '#time-button', seen('#search') && '#find-button', reached('#panel') && 'the card'].filter(Boolean)
    }), String(only)).toEqual([only ?? 'the card'])
    /** Yellow, like everything that is on. */
    const marked = () => page.locator('#bar > button').evaluateAll((all) => all.filter((el) => getComputedStyle(el).backgroundColor === 'rgb(242, 226, 5)').map((el) => `#${el.id}`))
    await opened(null)
    for (const button of [layers, time, menu, time, layers, menu]) {
      await page.locator(button).click()
      await opened(button)
      await expect.poll(marked).toEqual([button])
      const { x, y, width, height } = (await page.locator(button === time ? '#when' : '#menu').boundingBox())!
      expect([x, width, y + height], button).toEqual([0, 390, 780])
      // The bar stays in use above it. The menu takes the room of the button of the layers, like an open card.
      expect(y, button).toBeGreaterThanOrEqual(button === menu ? 50 : 104)
      await expect(page.locator(layers)).toBeVisible({ visible: button !== menu })
    }
    await page.locator(menu).click()
    await opened(null)
    for (const button of [layers, time]) {
      await page.locator(button).click()
      await opened(button)
      await page.locator(button).click()
      await opened(null)
      await expect.poll(marked).toEqual([])
    }
    // The search needs all of the screen, because the keyboard of the phone comes from below.
    await page.locator(menu).click()
    await page.locator(lens).click()
    await opened(find)
    expect(await page.locator('#search').boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 780 })
    await page.locator('#search .close').click()
    await opened(null)
  })

  test('the keyboard reaches the bar and what is open, and nothing below', async ({ page }) => {
    await start(page)
    /** What cannot be reached. */
    const inert = () => page.evaluate(() => ['#bar', '#labels', '#panel', '#scale'].map((s) => document.querySelector<HTMLElement>(s)!).map((el) => el.inert || !el.checkVisibility({ visibilityProperty: true })))
    for (const [button, box, all] of [[menu, '#menu', false], [layers, '#menu', false], [time, '#when', false], [find, '#search', true]] as const) {
      await page.locator(button).focus()
      await page.keyboard.press('Enter')
      await expect(page.locator(box)).toBeVisible()
      // The time tells the page that it is open a moment later.
      await expect.poll(inert, button).toEqual([all, all, true, true])
      await page.keyboard.press('Escape')
      await expect(page.locator(box)).toBeHidden()
      await expect(page.locator(button)).toBeFocused()
      await expect.poll(inert, button).toEqual([false, false, false, false])
    }
    // From a button that is covered by what it opens.
    await page.keyboard.press('h')
    await unfold(page)
    await page.locator('#panel .go').focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#menu h1')).toHaveText('Tours')
    await page.keyboard.press('Escape')
    // The card that had it is closed by now.
    await expect(page.locator('#panel .grip')).toBeFocused()
  })

  test('the search stays when its field loses the focus, as when the keyboard of a phone goes away', async ({ page }) => {
    await start(page)
    await page.locator(lens).click()
    await page.keyboard.type('mars')
    await page.locator('#search input').evaluate((el: HTMLElement) => el.blur())
    await page.locator('#found li').first().click()
    await expect(title(page)).toHaveText('Mars')
    await expect(page.locator('#search')).toBeHidden()
    // It covers the bar, so there is another way out.
    await page.locator(lens).click()
    await page.locator('#search .close').click()
    await expect(page.locator('#search')).toBeHidden()
    await expect(title(page)).toHaveText('Mars')
    // The way back of the browser leads out of it, too.
    await page.locator(lens).click()
    await page.goBack()
    await expect(title(page)).toHaveText('Solar System')
    await expect(page.locator('#search')).toBeHidden()
  })

  test('a window that becomes wide closes what lay at its lower edge', async ({ page }) => {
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
  test(`every sheet is closed in the same place, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 })
    await start(page)
    await page.evaluate(() => window.app.select('earth'))
    await openDetails(page)
    await closeAtCorner(page, '#panel')
    for (const [button, sheet] of [['#menu-button', '#menu'], ['#layers-button', '#menu'], ['#time-button', '#when']]) await closeAtCorner(page, sheet, () => page.locator(button).click())
  })
}
/** Opens it, if that is still to be done, and closes it where people look for that: at the right of its first line. */
async function closeAtCorner(page: Page, sheet: string, open = async () => {}) {
  await open()
  const [box, close] = [(await page.locator(sheet).boundingBox())!, (await page.locator(`${sheet} .close`).boundingBox())!]
  expect(box.x + box.width - close.x - close.width, sheet).toBeLessThan(16)
  expect(close.y - box.y, sheet).toBeLessThan(box.x === 0 ? 28 : 16)
  await page.locator(`${sheet} .close`).click()
  if (sheet === '#panel' && box.x === 0) await expect(page.locator('body.shut')).toHaveCount(1)
  else await expect(page.locator(sheet)).toBeHidden()
}

test('on a wide screen, the card opens with whatever somebody goes to, also again after it was closed', async ({ page }) => {
  await start(page)
  const panel = page.locator('#panel')
  await expect(title(page)).toHaveText('Solar System')
  await search(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  // Time does not bring it back.
  await page.evaluate(() => window.app.setTime(window.app.t + 300))
  await frames(page)
  await expect(panel).toBeHidden()
  for (const name of ['mars', 'hubble', 'kuiper belt', 'orion']) {
    await search(page, name)
    await expect(panel, name).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel, name).toBeHidden()
  }
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Solar System')
  await expect(panel).toBeVisible()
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
  await expect(panel).not.toHaveClass(/\bwhole\b/)
  await expect(title(page)).toHaveText('Saturn')
})

test('a long name ends before the cross begins', async ({ page }) => {
  await page.setViewportSize({ width: 950, height: 700 })
  await start(page)
  for (const name of ['Psyche (probe)', 'Triangulum Australe', 'Sagittarius A*']) {
    await search(page, name)
    await expect(title(page)).toHaveText(name)
    const [card, cross, words] = await page.evaluate(() => {
      const range = document.createRange()
      range.selectNodeContents(document.querySelector('#panel h1')!)
      return [document.querySelector('#panel')!, document.querySelector('#panel > .close')!, range].map((it) => { const { left, right } = it.getBoundingClientRect(); return { left, right } })
    })
    expect(card.left, name).toBeGreaterThan(500)
    expect(words.right, name).toBeLessThanOrEqual(cross.left)
  }
})

test('the numbers of several sources stand together, and each can be hit', async ({ page }) => {
  await start(page)
  await search(page, 'mars')
  await openDetails(page)
  await page.locator('#panel').getByRole('button', { name: 'Directions' }).click()
  await atRest(page)
  const groups = await page.locator('#panel sup').evaluateAll((all) => all.filter((el) => el.children.length > 2 && el.checkVisibility()).map((el) => [...el.children].map((a) => {
    const range = document.createRange()
    range.selectNodeContents(a)
    const [box, text] = [a.getBoundingClientRect(), range.getBoundingClientRect()]
    return { left: box.left, right: box.right, width: box.width, height: box.height, from: text.left, to: text.right }
  })))
  expect(groups.length).toBeGreaterThan(0)
  for (const group of groups) group.forEach((a, i) => {
    // A single digit is 6 to 6.4 px wide, depending on how the system rounds its letters, and has 3 px on each side.
    expect(a.width).toBeGreaterThanOrEqual(12)
    expect(a.height).toBeGreaterThanOrEqual(24)
    if (!i) return
    // Apart like words, and what can be hit ends where the next begins.
    expect(a.from - group[i - 1].to).toBeGreaterThan(4)
    expect(a.from - group[i - 1].to).toBeLessThan(8)
    expect(a.left).toBeGreaterThanOrEqual(group[i - 1].right - 0.01)
  })
})

test('the sign with the date is as wide in every month, so nothing in it jumps as time runs', async ({ page }) => {
  await start(page)
  await page.keyboard.press('Space')
  const left = () => page.evaluate(() => ['#away', '#now'].map((id) => document.querySelector(id)!.getBoundingClientRect().left))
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

test('the line of the years always shows the year', async ({ page }) => {
  await start(page, 'free')
  await page.keyboard.press('t')
  const line = page.getByRole('slider', { name: 'Year' })
  const year = async () => Math.round(2000 + Number(await line.inputValue()) / 365.25)
  // A date that is typed moves it.
  await page.locator('#when').getByLabel('Date').fill('1977-09-05')
  await expect.poll(year).toBe(1978)
  // A drag that ends where it began is over, too.
  await page.evaluate(() => window.app.setTime(36524))
  const { x, y, width, height } = (await line.boundingBox())!
  await page.mouse.move(x + width - 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width - 60, y + height / 2, { steps: 3 })
  await page.mouse.move(x + width + 20, y + height / 2, { steps: 3 })
  await page.mouse.up()
  await expect.poll(year).toBe(2100)
  await page.locator('#when').getByRole('button', { name: 'Today' }).click()
  await expect.poll(year).toBeLessThan(2090)
  // Afterward, the keys work as anywhere else, and the one that has opened the form closes it.
  await page.mouse.click(x + width / 2, y + height / 2)
  await page.keyboard.press('Space')
  await expect(page.locator('#play')).toHaveAttribute('data-icon', 'play')
  await page.keyboard.press('t')
  await expect(page.locator('#when')).toBeHidden()
  await page.keyboard.press('v')
  await expect(page.locator('#menu')).toBeVisible()
  await page.keyboard.press('v')
  await expect(page.locator('#menu')).toBeHidden()
})

test('the wheel scrolls the time in a low window, and leaves space alone', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 420 })
  await start(page, 'free')
  await page.keyboard.press('t')
  const sheet = page.locator('#when')
  await expect(sheet).toBeVisible()
  const height = () => page.evaluate(() => window.app.camera.height)
  const before = await height()
  await page.mouse.move((await sheet.boundingBox())!.x + 60, 200)
  await page.mouse.wheel(0, 300)
  await expect.poll(() => sheet.evaluate((el) => el.scrollTop)).toBeGreaterThan(40)
  expect((await height()) / before).toBeCloseTo(1, 4)
})

test('the layers stay open while somebody turns the view, and go with everything else', async ({ page }) => {
  await start(page, 'free')
  const [menu, sheet] = [page.locator('#menu'), page.locator('#when')]
  await page.keyboard.press('v')
  await expect(menu).toBeVisible()
  await drag(page, [400, 300], [560, 340])
  await frames(page, 10)
  await expect(menu).toBeVisible()
  await page.mouse.click(400, 300)
  await expect(menu).toBeHidden()
  for (const [button, box] of [['#layers-button', menu], ['#time-button', sheet]] as const) {
    await page.locator(button).click()
    await expect(box).toBeVisible()
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await page.keyboard.press('u')
    await expect(box).toBeHidden()
    await expect(page.locator('body')).toHaveClass(/clean/)
    await page.keyboard.press('Escape')
    await expect(page.locator('body')).not.toHaveClass(/clean/)
  }
})

test('a phone whose page is enlarged to twice its size has room for all of it', async ({ page }) => {
  await page.setViewportSize({ width: 195, height: 390 })
  await start(page, 'free')
  await page.evaluate(() => window.app.select('europa'))
  await expect(title(page)).toHaveText('Europa')
  const [bar, box] = [(await page.locator('#bar').boundingBox())!, (await page.locator('#panel').boundingBox())!]
  expect(box.y).toBeGreaterThanOrEqual(bar.y + bar.height)
  // The name stays large enough to read, also when the ruler has folded up beside it.
  await page.locator('#panel > .close').click()
  await expect(page.locator('body.shut')).toHaveCount(1)
  await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 10_000 })
  expect(await page.locator('#panel h1').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(18)
  await page.click('#time-button')
  for (const id of ['#slower', '#play', '#faster']) {
    const { x, width } = (await page.locator(id).boundingBox())!
    expect(x, id).toBeGreaterThanOrEqual(0)
    expect(x + width, id).toBeLessThanOrEqual(195)
  }
})

test('forced colors still show the line of the years, and from where somebody looks', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await start(page, 'free')
  await page.click('#time-button')
  expect(await page.locator('.years input').evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('gradient')
  await page.click('#layers-button')
  const color = (name: string) => page.locator('.looks').getByRole('button', { name }).evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(await color('3D')).not.toBe(await color('From above'))
})

test('a click on a message makes it go, and what lies below it gets none', async ({ page }) => {
  await start(page, 'first')
  const [hint, status] = [page.locator('#hint'), page.locator('#status')]
  await expect(hint).toHaveClass(/on/)
  // A drag that begins on it turns the view, as if it were not there.
  const { x, y, width, height } = (await hint.boundingBox())!
  const yaw = () => page.evaluate(() => window.app.camera.yaw)
  const before = await yaw()
  await drag(page, [x + width / 2, y + height / 2], [x + width / 2 + 150, y + height / 2])
  expect(Math.abs((await yaw()) - before)).toBeGreaterThan(0.1)
  await expect(hint).toHaveClass(/on/)
  await hint.click()
  await expect(hint).not.toHaveClass(/on/)
  await expect(title(page)).toHaveText('Solar System')
  await page.evaluate(() => window.app.select('earth'))
  await page.locator('#panel .swarm').click()
  await expect(status).toHaveClass(/on/)
  await status.click()
  await expect(status).not.toHaveClass(/on/)
  await expect(title(page)).toHaveText('Earth')
  await expect(page.locator('#panel')).toBeVisible()
  // What has gone lets every click through to space.
  await expect(status).toHaveCSS('pointer-events', 'none')
  await expect(hint).toHaveCSS('pointer-events', 'none')
})
