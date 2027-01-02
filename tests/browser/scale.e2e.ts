import type { Page } from '@playwright/test'
import { TAN } from '../../src/camera.ts'
import { drag, expect, eyeFrom, frames, goTo, length, place, start, test, title } from './app.ts'

// The ruler at the lower edge: how much space the screen shows, and a way to change it.

const track = (page: Page) => page.locator('#scale .track')
const flag = (page: Page) => page.locator('#scale .flag p')
/** Free of names, below the lines. */
const LOW = 40
const height = (page: Page) => page.evaluate(() => window.app.camera.height)
const box = async (page: Page) => (await track(page).boundingBox())!
/** The whole length stands for 100 to 10^19 km. */
const DECADES = 17

test('dragging the ruler zooms by the same share everywhere, and the middle stays', async ({ page }) => {
  await start(page)
  const { x, y, width } = await box(page)
  const [before, sun] = [await height(page), await place(page, 'sun')]
  await expect(flag(page)).toContainText('km')
  const at = (await flag(page).boundingBox())!
  // One seventeenth to the right is ten times as much space, wherever the hand began, also on the flag.
  const [from, way] = [Math.round(at.x + 20), Math.round(width / DECADES)]
  await drag(page, [from, at.y + 10], [from + way, at.y + 10])
  await expect.poll(async () => Math.log10((await height(page)) / before)).toBeCloseTo((way * DECADES) / width, 2)
  const after = await place(page, 'sun')
  expect(Math.hypot(after.x - sun.x, after.y - sun.y)).toBeLessThan(1)
  // A tap goes to that size: here 10^6 km.
  await page.mouse.click(x + (width * 4) / DECADES, y + 8)
  await expect.poll(async () => Math.log10(await height(page))).toBeCloseTo(6, 1)
  // Below the smallest and above the largest view nothing happens.
  await drag(page, [x + width / 2, y + 8], [x + 1, y + 8])
  await expect.poll(() => page.evaluate(() => window.app.camera.height / window.app.camera.minHeight)).toBeCloseTo(1, 3)
})

test('the stops on the ruler lead to where they belong, and say which one it is', async ({ page }) => {
  await start(page)
  const stop = (name: string) => page.locator('#scale button', { hasText: name })
  await expect(stop('System')).toHaveAttribute('aria-current', 'true')
  await stop('Galaxy').click()
  await expect(title(page)).toHaveText('Milky Way')
  await expect(stop('Galaxy')).toHaveAttribute('aria-current', 'true')
  await expect(stop('System')).not.toHaveAttribute('aria-current', 'true')
  await stop('Earth').first().click()
  await expect(title(page)).toHaveText('Earth')
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Solar System')
  await page.keyboard.press('g')
  await expect(title(page)).toHaveText('Milky Way')
  // The flag is drawn a moment after the title, and it is as wide as its words.
  await expect(flag(page)).toContainText('light-years')
  await frames(page)
  // A drag that ends on a stop is no tap on it.
  const [from, to] = [(await flag(page).boundingBox())!, (await stop('System').boundingBox())!]
  await drag(page, [from.x + 10, from.y + 10], [to.x + 10, to.y + 5])
  // The view still has the center of the galaxy in its middle.
  await expect(title(page)).not.toHaveText('Solar System')
  expect(await height(page)).toBeGreaterThan(1e11)
})

test('on a phone the ruler moves below the flag, and the system and the galaxy are never far', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  const middle = async () => { const f = (await flag(page).boundingBox())!; return f.x + f.width / 2 }
  // On a busy computer, it has folded up by now.
  if (await page.locator('#scale.small').count()) await flag(page).click()
  await expect.poll(middle).toBeCloseTo(195, 0)
  // After a while, only the flag is left, in the corner. The first touch already moves the ruler that comes out below it.
  await expect(page.locator('#scale')).toHaveClass(/small/, { timeout: 10_000 })
  const { x, y, width: wide } = (await flag(page).boundingBox())!
  expect(x + wide).toBeCloseTo(390, 0)
  const before = await height(page)
  // Pulling the ruler to the left brings the large sizes to the flag, and to the right the small ones.
  await page.mouse.move(x + 100, y + 20)
  await page.mouse.down()
  await page.mouse.move(x + 100 - 88, y + 20, { steps: 8 })
  await expect.poll(async () => Math.log10((await height(page)) / before)).toBeCloseTo(2, 1)
  await expect(page.locator('#scale')).not.toHaveClass(/small/)
  await page.mouse.move(x + 100 - 176, y + 20, { steps: 8 })
  await page.mouse.move(x + 100 - 44, y + 20, { steps: 8 })
  await expect.poll(async () => Math.log10((await height(page)) / before)).toBeCloseTo(1, 1)
  await page.mouse.up()
  await expect.poll(middle).toBeCloseTo(195, 0)
  await expect(page.locator('#scale')).toHaveClass(/small/, { timeout: 10_000 })
  for (const [name, says] of [['Galaxy', 'Milky Way'], ['System', 'Solar System']]) {
    // The touch that unfolds it presses nothing.
    await flag(page).click()
    await page.locator('#scale button', { hasText: name }).click()
    await expect(title(page)).toHaveText(says)
    await frames(page, 20)
  }
})

test('the flag is as wide as its words, and folded up it is still large enough for a finger', async ({ page }) => {
  for (const [width, tall] of [[1200, 800], [390, 844]] as const) {
    await page.setViewportSize({ width, height: tall })
    await page.goto('about:blank')
    await start(page)
    for (const km of [3000, 4e8, 4e9, 4e14, 2e18]) {
      await page.evaluate((km) => window.app.camera.jump(km), km)
      await frames(page, 8)
      // Both at once, because the flag may be on its way to the corner.
      const [b, plate] = await flag(page).evaluate((el) => [el.querySelector('b')!, el].map((e) => { const { x, width } = e.getBoundingClientRect(); return { x, width } }))
      const says = `${await flag(page).textContent()}, ${width} px`
      expect(plate.width - b.width, says).toBeGreaterThan(8)
      expect(b.x - plate.x, says).toBeGreaterThan(4)
      expect(plate.width, says).toBeGreaterThan(103)
      expect(plate.x, says).toBeGreaterThanOrEqual(-1)
      expect(plate.x + plate.width, says).toBeLessThanOrEqual(width + 1)
    }
    const small = page.locator('#scale.small')
    if (width > 940) expect((await flag(page).boundingBox())!.height).toBeCloseTo(36, 0)
    else {
      await expect(small).toHaveCount(1, { timeout: 15_000 })
      await expect.poll(async () => (await flag(page).boundingBox())!.height).toBeGreaterThan(43.5)
    }
  }
})

test('on a phone, arrows say where the ruler goes on', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  await page.evaluate(() => window.app.select('earth'))
  await frames(page, 20)
  // Folded up, it has none.
  await flag(page).click()
  const arrows = () => page.locator('#scale').evaluate((el) => ['::before', '::after'].map((side) => Number(getComputedStyle(el, side).opacity)))
  await expect.poll(arrows).toEqual([1, 1])
  await track(page).focus()
  await page.keyboard.press('Home')
  await expect.poll(arrows).toEqual([0, 1])
  await page.keyboard.press('End')
  await expect.poll(arrows).toEqual([1, 0])
  // They lie on top, and what they darken can still be pressed.
  await page.keyboard.press('Home')
  await expect.poll(arrows).toEqual([0, 1])
  await page.locator('#scale button', { hasText: 'Galaxy' }).click()
  await expect(title(page)).toHaveText('Milky Way')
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
  await expect(track(page)).toHaveAttribute('aria-valuetext', /at Mars, top to bottom$/)
  // Mars fits on the screen, so its rim counts, which is a bit closer than its center.
  const rim = async () => { const far = length(await eyeFrom(page, 'mars')); return far - 3396.2 ** 2 / far }
  const before = await rim()
  expect(Number(await track(page).getAttribute('aria-valuenow'))).toBeCloseTo(Math.log10(2 * TAN * before), 1)
  await track(page).focus()
  await page.keyboard.press('ArrowUp')
  await expect.poll(async () => (await rim()) / before).toBeCloseTo(10 ** 0.1, 2)
  await page.keyboard.press('Home')
  await expect.poll(async () => length(await eyeFrom(page, 'mars')) / 3389.5).toBeLessThan(1.08)
  expect(length(await eyeFrom(page, 'mars')) / 3389.5).toBeGreaterThan(1.04)
  // Down here it is the ground: from 170 km above it, about 140 km from top to bottom.
  await expect.poll(async () => 10 ** Number(await track(page).getAttribute('aria-valuenow'))).toBeLessThan(160)
  // One turn of the wheel is 2.5 times as much ground, so the eye is about 2.5 times as high above it.
  const high = async () => length(await eyeFrom(page, 'mars')) - 3396.2
  const low = await high()
  const { x, y } = await box(page)
  await page.mouse.move(x + 300, y + 8)
  await page.mouse.wheel(0, 400)
  await expect.poll(async () => (await high()) / low).toBeGreaterThan(2.3)
  expect((await high()) / low).toBeLessThan(2.8)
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
      const { x, y, width } = await box(page)
      const at = Math.round((width * 2.5) / DECADES)
      await page.mouse.click(x + at, y + 8)
      await expect.poll(() => page.evaluate(() => window.app.camera.trip)).toBe(false)
      // In the free view, the height that the camera keeps belongs to whatever is nearest, and that can be Phobos.
      const shown = async () => (mode === 'free' ? 2 * TAN * length(await eyeFrom(page, 'mars')) : await height(page))
      await expect.poll(async () => Math.log10(await shown())).toBeCloseTo(2 + (at * DECADES) / width, 2)
      // In the middle of the height, and beside the details, a bit to the right because of the words.
      const free = (await page.locator('#panel').boundingBox())!.x
      await expect.poll(async () => (await place(page, 'mars')).x).toBeCloseTo(free * 0.55, 0)
      expect((await place(page, 'mars')).y).toBeCloseTo(page.viewportSize()!.height / 2, 0)
    })
  }
})

test('a second finger on the scale changes nothing', async ({ page }) => {
  await start(page)
  const before = await height(page)
  await track(page).evaluate((el) => {
    const { left, top, width } = el.getBoundingClientRect()
    // The browser only captures pointers that it knows itself.
    el.parentElement!.setPointerCapture = () => {}
    const finger = (type: string, id: number, share: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, isPrimary: id === 1, pointerType: 'touch', clientX: left + width * share, clientY: top + 8 }))
    finger('pointerdown', 1, 0.7)
    finger('pointerdown', 2, 0.1)
    finger('pointermove', 2, 0.2)
    finger('pointerup', 2, 0.2)
  })
  await frames(page)
  expect(await height(page)).toBe(before)
})

test('names in space keep clear of the flag and the ruler, also after a ride', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('mars'))
  await frames(page)
  await page.keyboard.press('h')
  await expect(track(page)).toHaveRole('slider')
  await page.evaluate(() => window.app.camera.jump(1.25e10))
  await frames(page)
  const [f, sun] = [(await flag(page).boundingBox())!, await place(page, 'sun')]
  // Here the names around the Sun would like to be where the flag is.
  await drag(page, [600, 300], [600 + f.x + 40 - sun.x, 300 + f.y - 16 - sun.y])
  await frames(page, 20)
  expect(Math.abs((await place(page, 'sun')).x - f.x - 40)).toBeLessThan(2)
  const over = await page.evaluate(() => {
    const solid = [...document.querySelectorAll('#scale, #scale .flag p, #panel > *')].map((el) => el.getBoundingClientRect())
    return [...document.querySelectorAll<HTMLElement>('.label:not(.off)')].filter((l) => l.style.visibility === 'visible').filter((l) => {
      const b = l.getBoundingClientRect()
      const middle = (b.top + b.bottom) / 2
      return solid.some((a) => a.left < b.right - 5 && b.left + 5 < a.right && a.top < middle + 7 && middle - 7 < a.bottom)
    }).map((l) => l.textContent)
  })
  expect(over).toEqual([])
})

test('on a phone the flag does not cover what is chosen, on a small one once the box is small', async ({ page }) => {
  for (const [width, tall, small] of [[390, 844, false], [360, 640, true]] as const) {
    await page.setViewportSize({ width, height: tall })
    await page.goto('about:blank')
    await start(page)
    for (const id of ['mars', 'jupiter'] as const) {
      await page.evaluate((id) => window.app.select(id), id)
      if (small) await page.locator('#panel .grip').click()
      // Unfolded, where it takes the most room.
      await flag(page).click()
      await frames(page, 4)
      const [{ x, y, radius }, f] = [await place(page, id), (await flag(page).boundingBox())!]
      expect(radius, id).toBeGreaterThan(50)
      expect(Math.hypot(Math.max(f.x - x, 0), Math.max(f.y - y, 0, y - f.y - f.height)), `${id}, ${width} px`).toBeGreaterThan(radius - 2)
    }
  }
})

test('on a phone the first touch unfolds the ruler, and it folds up again after the last, at once if that is on space', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page, 'free')
  const ruler = page.locator('#scale')
  await page.evaluate(() => window.app.select('saturn'))
  await expect(ruler).toHaveClass(/small/, { timeout: 15_000 })
  await flag(page).hover()
  await page.mouse.down()
  await expect(ruler).not.toHaveClass(/small/)
  await page.mouse.up()
  await expect(ruler).toHaveClass(/small/, { timeout: 15_000 })
  await flag(page).click()
  await expect(ruler).not.toHaveClass(/small/)
  await page.mouse.move(30, 160)
  await page.mouse.down()
  await expect(ruler).toHaveClass(/small/, { timeout: 1500 })
  await page.mouse.up()
  // After a ride, it does not come back unfolded.
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(track(page)).toHaveRole('progressbar')
  await page.locator('#panel > .close').click()
  await expect(track(page)).toHaveRole('slider')
  await expect(ruler).toHaveClass(/small/, { timeout: 1500 })
})

test('during a ride it is the way from the Sun, with what lies on it at its true share', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('jupiter'))
  await expect(track(page)).toHaveRole('progressbar')
  await expect(track(page)).toHaveAttribute('aria-valuetext', /km from the Sun$/)
  const { x, width } = await box(page)
  const names = await page.locator('#scale > p:not(.out)').evaluateAll((all) => all.map((el) => {
    const { left, right } = el.getBoundingClientRect()
    return { name: el.textContent!, x: (left + right) / 2 }
  }))
  const share = (name: string) => (names.find((n) => n.name === name)!.x - x) / width
  // The last name ends where the way does.
  expect(share('Jupiter')).toBeGreaterThan(0.96)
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
        const all = [...document.querySelectorAll<HTMLElement>('#scale .flag p, #scale .stop:not(.out), #find-button > *, #time-button, #menu-button, #layers-button, #panel > :not(.grip)')].filter((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
          .map((el) => {
            // Of a name, only as wide as its words. Beside them is room for the scale of a phone.
            const words = document.createRange()
            words.selectNodeContents(el)
            const [{ top, bottom, left, right }, wide] = [el.getBoundingClientRect(), words.getBoundingClientRect()]
            return { name: el.getAttribute('class') || el.id || el.textContent, r: el.matches('h1') ? { top, bottom, left: wide.left, right: wide.right } : { top, bottom, left, right } }
          })
        const found = all.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map(({ name }) => `${name} is cut off`)
        all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
          if (a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 0.5 && b.r.top < a.r.bottom - 0.5) found.push(`${a.name} on ${b.name}`)
        }))
        return found
      })
      expect(bad, `${km} km`).toEqual([])
    }
  })
}

test('on a phone, the ways to the whole system and to the galaxy are always there', async ({ page }) => {
  for (const [width, height] of [[360, 740], [390, 664], [430, 932]] as const) {
    await page.setViewportSize({ width, height })
    await start(page)
    for (const id of ['earth', 'jupiter', 'sgra'] as const) {
      await page.evaluate((id) => window.app.select(id), id)
      await frames(page, 20)
      for (const key of ['H', 'G']) await expect(page.locator(`#scale .stop[data-key="${key}"]`), `${key} at ${id}, ${width} px`).not.toHaveClass(/\bout\b/)
    }
  }
})

test('the ruler lets go with the hand, also when that has left it at once', async ({ page }) => {
  await start(page)
  const at = (await flag(page).boundingBox())!
  await page.mouse.move(at.x + 30, at.y + 3)
  await page.mouse.down()
  // Up and to the side in one step, off the flag.
  await page.mouse.move(at.x + 90, at.y - 60)
  await page.mouse.up()
  await page.waitForTimeout(500)
  await frames(page)
  const before = await height(page)
  const { x, y, width } = await box(page)
  await page.mouse.move(x + 100, y + LOW)
  await page.mouse.move(x + width - 100, y + LOW, { steps: 5 })
  await page.waitForTimeout(300)
  expect(Math.abs(Math.log(await height(page)) - Math.log(before))).toBeLessThan(0.01)
})
