import type { Page } from '@playwright/test'
import { TAN } from '../../src/camera.ts'
import { drag, expect, eyeFrom, frames, goTo, length, place, start, test } from './app.ts'

// The scale at the right edge: how much space the screen shows, and a way to change it.

const track = (page: Page) => page.locator('#scale .track')
const flag = (page: Page) => page.locator('#scale .flag')
const height = (page: Page) => page.evaluate(() => window.app.camera.height)
const box = async (page: Page) => (await track(page).boundingBox())!
/** The whole length stands for 100 to 10^19 km. */
const DECADES = 17

test('dragging the scale zooms by the same share everywhere, and the middle stays', async ({ page }) => {
  await start(page)
  const { x, y, height: long } = await box(page)
  const [before, sun] = [await height(page), await place(page, 'sun')]
  await expect(flag(page)).toContainText('km')
  const at = (await flag(page).boundingBox())!
  // On the flag, one seventeenth up is ten times as much space. It is not the place that counts, but the way.
  // Whole pixels, because some browsers round what the mouse does.
  const [from, way] = [Math.round(at.y + 20), Math.round(long / DECADES)]
  await drag(page, [at.x + 20, from], [at.x + 20, from - way])
  await expect.poll(async () => Math.log10((await height(page)) / before)).toBeCloseTo((way * DECADES) / long, 2)
  const after = await place(page, 'sun')
  expect(Math.hypot(after.x - sun.x, after.y - sun.y)).toBeLessThan(1)
  // A tap goes to that size: here a quarter of the way up, 10^6 km.
  await page.mouse.click(x + 30, y + long * (1 - 4 / DECADES))
  await expect.poll(async () => Math.log10(await height(page))).toBeCloseTo(6, 1)
  // Below the smallest and above the largest view nothing happens.
  await drag(page, [x + 30, y + long / 2], [x + 30, 799])
  await expect.poll(() => page.evaluate(() => window.app.camera.height / window.app.camera.minHeight)).toBeCloseTo(1, 3)
})

test('the scale is a slider for the keyboard and for screen readers', async ({ page }) => {
  await start(page)
  await expect(track(page)).toHaveRole('slider')
  await expect(track(page)).toHaveAccessibleName('Zoom')
  await expect(track(page)).toHaveAttribute('aria-valuetext', /^[\d.]+ billion km from top to bottom$/)
  await track(page).focus()
  const before = await height(page)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect.poll(async () => (await height(page)) / before).toBeCloseTo(10 ** -0.2, 3)
  await page.keyboard.press('PageUp')
  await expect.poll(async () => (await height(page)) / before).toBeCloseTo(10 ** 0.8, 2)
  await expect.poll(async () => Math.abs(Number(await track(page).getAttribute('aria-valuenow')) - Math.log10(await height(page)))).toBeLessThan(0.01)
  for (const [key, end] of [['End', 'maxHeight'], ['Home', 'minHeight']] as const) {
    await page.keyboard.press(key)
    await expect.poll(() => page.evaluate((end) => window.app.camera.height / window.app.camera[end], end)).toBeCloseTo(1, 3)
  }
  // Everywhere else the arrows move the map.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  const low = await height(page)
  await page.keyboard.press('ArrowUp')
  await frames(page)
  // The last bit of the zoom may still be under way.
  expect((await height(page)) / low).toBeCloseTo(1, 3)
})

test('in the free view the scale goes to the ground and no further', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'mars')
  await expect(flag(page)).toContainText('at Mars, top to bottom')
  const before = length(await eyeFrom(page, 'mars'))
  await track(page).focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => length(await eyeFrom(page, 'mars')) / before).toBeCloseTo(10 ** 0.1, 2)
  await page.keyboard.press('Home')
  await expect.poll(async () => length(await eyeFrom(page, 'mars')) / 3389.5).toBeLessThan(1.08)
  expect(length(await eyeFrom(page, 'mars')) / 3389.5).toBeGreaterThan(1.04)
  const { x, y } = await box(page)
  await page.mouse.move(x + 30, y + 100)
  await page.mouse.wheel(0, 400)
  await expect.poll(async () => length(await eyeFrom(page, 'mars')) / 3389.5).toBeGreaterThan(1.2)
})

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  for (const mode of ['iso', 'free'] as const) {
    test(`a tap during a trip changes the size at its end, not the goal, ${mode}`, async ({ page }) => {
      await start(page, mode)
      if (mode === 'free') await expect.poll(() => page.evaluate(() => window.app.camera.flying)).toBe(true)
      await page.evaluate(() => window.app.select('mars'))
      await page.waitForTimeout(900)
      expect(await page.evaluate(() => window.app.camera.trip)).toBe(true)
      const { x, y, height: long } = await box(page)
      await page.mouse.click(x + 30, Math.round(y + long * (1 - 2.5 / DECADES)))
      await expect.poll(() => page.evaluate(() => window.app.camera.trip)).toBe(false)
      // In the free view, the height that the camera keeps belongs to whatever is nearest, and that can be Phobos.
      const shown = async () => (mode === 'free' ? 2 * TAN * length(await eyeFrom(page, 'mars')) : await height(page))
      await expect.poll(async () => Math.log10(await shown())).toBeCloseTo(4.5, 2)
      // In the middle of what the words and the bar leave free.
      await expect.poll(async () => (await place(page, 'mars')).x).toBeCloseTo(660, 0)
      expect((await place(page, 'mars')).y).toBeCloseTo(370, 0)
    })
  }
})

test('a second finger on the scale changes nothing', async ({ page }) => {
  await start(page)
  const before = await height(page)
  await track(page).evaluate((el) => {
    const { left, top, height } = el.getBoundingClientRect()
    // The browser only captures pointers that it knows itself.
    el.parentElement!.setPointerCapture = () => {}
    const finger = (type: string, id: number, share: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, isPrimary: id === 1, pointerType: 'touch', clientX: left + 20, clientY: top + height * share }))
    finger('pointerdown', 1, 0.7)
    finger('pointerdown', 2, 0.1)
    finger('pointermove', 2, 0.2)
    finger('pointerup', 2, 0.2)
  })
  await frames(page)
  expect(await height(page)).toBe(before)
})

test('names in space keep clear of the names on the scale, also after a ride', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('mars'))
  await frames(page)
  await page.keyboard.press('h')
  await expect(track(page)).toHaveRole('slider')
  await page.evaluate(() => window.app.camera.jump(1.25e10))
  await frames(page)
  const mark = page.locator('#scale > p').filter({ visible: true }).first()
  const [{ x, y, height: high }, sun] = [(await mark.boundingBox())!, await place(page, 'sun')]
  // Here the name of the Sun would like to be where that of the scale is.
  await drag(page, [600, 300], [600 + x - 25 - sun.x, 300 + y + high + 22 - sun.y])
  await frames(page, 20)
  expect(Math.abs((await place(page, 'sun')).x - x + 25)).toBeLessThan(2)
  const over = await mark.evaluate((el) => {
    const a = el.getBoundingClientRect()
    return [...document.querySelectorAll<HTMLElement>('.label:not(.off)')].filter((l) => l.style.visibility === 'visible').filter((l) => {
      const b = l.getBoundingClientRect()
      return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
    }).map((l) => l.textContent)
  })
  expect(over).toEqual([])
})

test('on a phone the flag does not cover what is chosen', async ({ page }) => {
  for (const [width, tall] of [[360, 640], [390, 844]]) {
    await page.setViewportSize({ width, height: tall })
    await start(page)
    for (const id of ['mars', 'moon', 'jupiter'] as const) {
      await page.evaluate((id) => window.app.select(id), id)
      await frames(page, 20)
      const [{ x, y, radius }, f] = [await place(page, id), (await flag(page).boundingBox())!]
      expect(radius, id).toBeGreaterThan(50)
      expect(Math.hypot(Math.max(f.x - x, 0), Math.max(f.y - y, 0, y - f.y - f.height)), `${id}, ${width} px`).toBeGreaterThan(radius - 2)
    }
  }
})

test('during a ride it is the way from the Sun, with what lies on it at its true share', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('jupiter'))
  await expect(track(page)).toHaveRole('progressbar')
  await expect(flag(page)).toContainText('from the Sun')
  const { y, height: long } = await box(page)
  const names = await page.locator('#scale > p').evaluateAll((all) => all.filter((el) => el.checkVisibility()).map((el) => {
    const { top, bottom } = el.getBoundingClientRect()
    return { name: el.textContent!, y: (top + bottom) / 2 }
  }))
  const share = (name: string) => 1 - (names.find((n) => n.name === name)!.y - y) / long
  expect(share('Jupiter')).toBeCloseTo(1, 2)
  // Jupiter is 4.95 to 5.46 au from the Sun, Mars 1.38 to 1.67, and Earth 0.98 to 1.02.
  expect(share('Orbit of Earth')).toBeGreaterThan(0.98 / 5.46 - 0.005)
  expect(share('Orbit of Earth')).toBeLessThan(1.02 / 4.95 + 0.005)
  expect(share('Orbit of Mars')).toBeGreaterThan(1.38 / 5.46 - 0.005)
  expect(share('Orbit of Mars')).toBeLessThan(1.67 / 4.95 + 0.005)
  // Dragging it does not zoom, and time moves the flag.
  const now = async () => Number(await track(page).getAttribute('aria-valuenow'))
  await page.evaluate(() => window.app.setTime(window.app.t + 1300 / 86400))
  await expect.poll(now).toBeGreaterThan(0.45)
  await page.keyboard.press('h')
  await expect(track(page)).toHaveRole('slider')
})

for (const [width, tall] of [[1200, 800], [360, 640], [844, 390]]) {
  test(`at every zoom the flag and the names stay on a screen of ${width} x ${tall}, clear of each other`, async ({ page }) => {
    await page.setViewportSize({ width, height: tall })
    await start(page)
    for (let km = 2e6; km < 2.4e17; km *= 3.3) {
      await page.evaluate((km) => window.app.camera.jump(km), km)
      await frames(page, 8)
      const bad = await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>('#scale .flag, #scale > p, #deck, #search, #title .act')].filter((el) => el.checkVisibility({ visibilityProperty: true }))
          .map((el) => ({ name: el.className || el.id || el.textContent, r: el.getBoundingClientRect() }))
        const found = all.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map(({ name }) => `${name} is cut off`)
        all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
          if (a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 0.5 && b.r.top < a.r.bottom - 0.5) found.push(`${a.name} on ${b.name}`)
        }))
        return found.filter((f) => f !== 'deck on search')
      })
      expect(bad, `${km} km`).toEqual([])
    }
  })
}
