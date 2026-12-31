import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { expect, frames, openMenu, place, start, test, title } from './app.ts'

// On a phone, one box at the lower edge has the name, what is chosen, its details, the menu, and the time.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

const box = (page: Page) => page.locator('#title')
const high = async (page: Page) => (await box(page).boundingBox())!.height
const select = (page: Page, id: BodyId) => page.evaluate((id) => window.app.select(id), id)
/** Only the name is left, and the scale beside it. */
const isLow = (page: Page) => expect.poll(() => high(page)).toBe(72)
const isUp = (page: Page) => expect.poll(() => high(page)).toBeGreaterThan(120)

/** A finger that goes from one place to another in some steps. */
async function pull(page: Page, from: string, by: number, ends = true) {
  await page.locator(from).first().evaluate(async (el, { by, ends }) => {
    const { left, width, top } = el.getBoundingClientRect()
    const [x, y] = [left + width / 2, top + 10]
    const finger = (type: string, y: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y }))
    // The browser only captures pointers that it knows itself.
    Element.prototype.setPointerCapture = () => {}
    finger('pointerdown', y)
    for (let i = 1; i <= 5; i++) {
      finger('pointermove', y + (by * i) / 5)
      await new Promise(requestAnimationFrame)
    }
    if (ends) finger('pointerup', y + by)
  }, { by, ends })
}

test('it says what is chosen, then steps back, and a tap on the name brings it back', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  await isUp(page)
  await expect(box(page)).toContainText('from Earth. Light needs')
  const [details, ride] = [box(page).getByRole('button', { name: 'Details' }), box(page).getByRole('button', { name: 'Ride the light' })]
  await expect(details).toBeVisible()
  // After a while without a touch, there is only the name.
  await expect.poll(() => high(page), { timeout: 15_000 }).toBe(72)
  await expect(title(page)).toHaveText('Saturn')
  await expect(details).toBeHidden()
  // The tap does nothing but that, although a button comes out below the finger.
  await title(page).tap()
  await isUp(page)
  await expect(ride).toBeVisible()
  await expect(page.locator('#panel')).toBeHidden()
  await expect(title(page)).toHaveText('Saturn')
  // Whoever has asked for it keeps it, until they touch space.
  await page.waitForTimeout(3500)
  await isUp(page)
  await page.touchscreen.tap(40, 160)
  await isLow(page)
  // It still says what the view shows.
  await expect(title(page)).toHaveText('Saturn')
})

test('a finger pulls it up to the details, and down again', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await isUp(page)
  const panel = page.locator('#panel')
  await pull(page, '#title', -90)
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('Diameter')
  // Only the name again, and nothing in between.
  await pull(page, '#panel header', 160)
  await expect(panel).toBeHidden()
  await isLow(page)
  await pull(page, '#title', -90)
  await isUp(page)
  // Too short to be meant, it goes back to its place.
  const before = (await box(page).boundingBox())!
  await pull(page, '#title', 24, false)
  expect((await box(page).boundingBox())!.y - before.y).toBeCloseTo(24, 0)
  await page.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, isPrimary: true, pointerType: 'touch' })))
  await expect.poll(async () => (await box(page).boundingBox())!.y).toBeCloseTo(before.y, 0)
  await pull(page, '#title', 80)
  await isLow(page)
})

test('the menu and the time can be pulled down, too, and lists still scroll', async ({ page }) => {
  await start(page, 'free')
  for (const [button, sheet] of [['#menu-button', '#menu'], ['#layers-button', '#menu'], ['#time-button', '#when']]) {
    await page.locator(button).tap()
    await expect(page.locator(sheet)).toBeVisible()
    await pull(page, `${sheet} header h1, ${sheet} header h2`, 120)
    await expect(page.locator(sheet), button).toBeHidden()
    await isLow(page)
  }
  await openMenu(page, 'Options')
  await pull(page, '#menu .body', 200)
  await expect(page.locator('#menu')).toBeVisible()
})

test('by keyboard, a button does the same', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  const grip = box(page).getByRole('button', { name: /^Show (more|less)$/ })
  await expect(grip).toHaveAccessibleName('Show less')
  await grip.focus()
  await page.keyboard.press('Enter')
  await isLow(page)
  await expect(grip).toHaveAccessibleName('Show more')
  await expect(grip).toBeFocused()
  await page.keyboard.press('Enter')
  await isUp(page)
  // Nothing folds up below somebody who is in it.
  await page.waitForTimeout(3500)
  await isUp(page)
})

test('what has to say something stays open', async ({ page }) => {
  await start(page, 'free')
  await page.evaluate(() => window.app.startRide('mars'))
  await page.waitForTimeout(5000)
  expect(await high(page)).toBeGreaterThan(160)
  await page.touchscreen.tap(195, 160)
  await frames(page, 10)
  expect(await high(page)).toBeGreaterThan(160)
  await page.keyboard.press('4')
  // Distances and light are not true there, and it says so for as long as it is open.
  await expect(box(page)).toContainText('Not true: distances and light.')
  await page.waitForTimeout(5000)
  await expect(box(page).locator('.far')).toBeVisible()
  // Also while something else is in the place of the box, with the planets still above it.
  for (const button of ['#time-button', '#menu-button']) {
    await page.locator(button).tap()
    await expect(box(page)).toBeHidden()
    await expect(page.locator('#truth')).toHaveText('Not true: distances and light.')
    await expect(page.locator('#truth')).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(box(page).locator('.far')).toBeVisible()
  await expect(page.locator('#truth')).toBeHidden()
})

test('at rest, only icons are left at the upper edge, and a touch brings their words', async ({ page }) => {
  await start(page, 'free')
  const bar = page.locator('#bar')
  await expect(bar).not.toHaveClass(/awake/, { timeout: 15_000 })
  const words = (id: string) => page.locator(`#${id} > :is(small, span)`).evaluate((el) => Number(getComputedStyle(el).opacity))
  for (const id of ['find-button', 'time-button', 'menu-button', 'layers-button']) {
    await expect(page.locator(`#${id} svg`)).toBeVisible()
    await expect.poll(() => words(id), id).toBe(0)
  }
  // What cannot be seen does not take a touch away from space.
  const over = (x: number, y: number) => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('#view, #labels, button')?.id, [x, y])
  expect(await over(160, 26)).toBe('view')
  expect(await over(32, 26)).toBe('find-button')
  await page.locator('#layers-button').tap()
  await expect(bar).toHaveClass(/awake/)
  await expect.poll(() => words('find-button')).toBe(1)
  expect(await over(160, 26)).toBe('find-button')
  await page.locator('#layers-button').tap()
  // A touch on space calms it at once.
  await page.touchscreen.tap(40, 200)
  await expect(bar).not.toHaveClass(/awake/, { timeout: 1500 })
})

test('a line above the name leads back to where somebody was', async ({ page }) => {
  await start(page, 'free')
  const back = box(page).locator('.back')
  await expect(back).toHaveCount(0)
  await select(page, 'saturn')
  await expect(back).toHaveText('Solar System')
  await select(page, 'titan')
  await expect(back).toHaveText('Saturn')
  await expect(back).toHaveAccessibleName('Back to Saturn')
  // The same way does not need a second button.
  await expect(box(page).locator('.up')).toHaveCount(0)
  await back.tap()
  await expect(title(page)).toHaveText('Saturn')
  await expect(back).toHaveText('Solar System')
  // It is still known after the page has loaded again, and forward leads there, too.
  await page.reload()
  await page.waitForFunction(() => window.app?.complete)
  await expect(title(page)).toHaveText('Saturn')
  await expect(back).toHaveText('Solar System')
  await page.goForward()
  await expect(title(page)).toHaveText('Titan')
  await expect(back).toHaveText('Saturn')
})

test('at another date, a sign says so and leads back to today', async ({ page }) => {
  await start(page, 'free')
  const sign = page.locator('#away')
  await expect(sign).toBeHidden()
  await page.evaluate(() => window.app.setTime(-3500))
  await expect(sign).toContainText('Jun 2, 1990')
  // It stands on the drawer, and the way to all about time is a tap on it.
  const [a, b] = [(await sign.boundingBox())!, (await box(page).boundingBox())!]
  expect(a.y + a.height).toBeCloseTo(b.y, 0)
  await sign.locator('#clock').tap()
  await expect(page.locator('#when')).toBeVisible()
  await expect(sign).toBeHidden()
  await page.locator('#time-button').tap()
  await sign.getByRole('button', { name: 'Back to today' }).tap()
  await expect(sign).toBeHidden()
  await expect(page.locator('#clock')).toContainText(String(new Date().getUTCFullYear()))
})

test('what is chosen moves into the room that is left, and stays there when a list covers nearly all of it', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  const middle = async () => (await place(page, 'saturn')).y
  const room = async () => (52 + (await box(page).boundingBox())!.y) / 2
  // Until it has folded up, the ruler takes some of it.
  await expect(page.locator('#scale')).toHaveClass(/small/, { timeout: 15_000 })
  await title(page).tap()
  await isUp(page)
  await expect.poll(async () => Math.abs((await middle()) - (await room()))).toBeLessThan(2)
  // A touch on space sends the box down, but the picture must not slide away below the finger.
  const before = await middle()
  await page.touchscreen.tap(40, 160)
  await isLow(page)
  await frames(page, 20)
  expect(await middle()).toBeCloseTo(before, 0)
  // Where nobody touches it, the view takes the room.
  await select(page, 'saturn')
  await title(page).tap()
  await isUp(page)
  await box(page).getByRole('button', { name: 'Show less' }).tap()
  await isLow(page)
  await expect.poll(async () => Math.abs((await middle()) - (52 + 772) / 2)).toBeLessThan(2)
  await page.locator('#layers-button').tap()
  await frames(page, 20)
  expect(Math.abs((await middle()) - (52 + 772) / 2)).toBeLessThan(2)
  await page.locator('#time-button').tap()
  const top = (await page.locator('#when').boundingBox())!.y
  await expect.poll(async () => Math.abs((await middle()) - (52 + top) / 2)).toBeLessThan(2)
})

test('probes can be switched off, and one that somebody picks is still there', async ({ page }) => {
  await start(page, 'free')
  const seen = () => page.evaluate(() => window.app.places.filter((p) => ['voyager1', 'voyager2', 'pioneer10', 'newhorizons'].includes(p.id)).map((p) => p.id))
  await expect.poll(seen).toContain('voyager1')
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Probes and stations' }).tap()
  await expect.poll(seen).toEqual([])
  await page.locator('#layers-button').tap()
  await select(page, 'voyager1')
  await expect.poll(seen).toEqual(['voyager1'])
})

test('next to what is chosen, everything else steps back', async ({ page }) => {
  await start(page, 'free')
  const aside = () => page.locator('.label.seen.aside').allTextContents()
  await frames(page, 10)
  expect(await aside()).toEqual([])
  await select(page, 'jupiter')
  // Far enough away to see other planets, too.
  await page.evaluate(() => window.app.camera.jump(3e9))
  await frames(page, 30)
  expect(await aside()).toContain('Saturn')
  expect(await aside()).not.toContain('Sun')
  expect(await aside()).not.toContain('Jupiter')
})

test('nothing in space shines through on top of it', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await frames(page, 20)
  const { x, y, width, height } = (await box(page).boundingBox())!
  const over = await page.evaluate(([x, y, width, height]) => {
    // What only shows does not take part in hit tests, so for this it does.
    document.querySelectorAll<SVGElement>('.leaders, .leaders *').forEach((el) => (el.style.pointerEvents = 'all'))
    const found = new Set<string>()
    for (let i = 1; i < 20; i++) for (let j = 1; j < 10; j++) {
      const el = document.elementFromPoint(x + (width * i) / 20, y + (height * j) / 10)
      if (!el?.closest('#title, #scale')) found.add(el?.id || el?.getAttribute('class') || 'nothing')
    }
    return [...found]
  }, [x, y, width, height])
  expect(over).toEqual([])
})

test('loading the page again shows the map at the same size, whether the box is up or down', async ({ page }) => {
  // So low that the free part is less high than it is wide.
  await page.setViewportSize({ width: 375, height: 553 })
  await start(page)
  await select(page, 'mars')
  await isUp(page)
  const size = () => page.evaluate(() => window.app.camera.height)
  await expect.poll(() => page.evaluate(() => window.app.camera.travels)).toBe(false)
  const before = await size()
  for (let i = 0; i < 2; i++) {
    await page.touchscreen.tap(40, 130)
    await isLow(page)
    // Once a second, the view is written down.
    await page.waitForTimeout(1500)
    await page.reload()
    await page.waitForFunction(() => window.app?.complete)
    await expect(title(page)).toHaveText('Mars')
    expect((await size()) / before).toBeCloseTo(1, 2)
  }
})

test('nothing goes away while a finger holds it', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await isUp(page)
  await pull(page, '#title h1', -60, false)
  await page.waitForTimeout(6000)
  await isUp(page)
  await page.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, isPrimary: true, clientY: 0 })))
  await expect(page.locator('#panel')).toBeVisible()
})

test('the box says why a probe is no longer there', async ({ page }) => {
  await start(page, 'free')
  await page.evaluate(() => window.app.setTime((Date.UTC(2017, 8, 14) - Date.UTC(2000, 0, 1, 12)) / 864e5))
  await select(page, 'cassini')
  await expect(title(page)).toHaveText('Cassini')
  // By itself, because a tap on space would let go of it.
  await expect.poll(() => high(page), { timeout: 15_000 }).toBe(72)
  await page.evaluate(() => window.app.setTime((Date.UTC(2017, 8, 16) - Date.UTC(2000, 0, 1, 12)) / 864e5))
  await isUp(page)
  await page.waitForTimeout(5000)
  await expect(box(page).getByText(/burned up/)).toBeVisible()
})

test('a ruler that the system has taken the finger from folds up again', async ({ page }) => {
  await start(page, 'free')
  await page.evaluate(() => window.app.setTime(-3500))
  await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })
  await page.locator('#scale .flag p').evaluate((el) => {
    const finger = (type: string) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: 340, clientY: 800 }))
    finger('pointerdown')
    finger('pointercancel')
  })
  await expect(page.locator('#scale.small')).toHaveCount(0)
  await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })
  await expect(page.locator('#away')).toBeVisible()
})

test('a tablet that is turned upright has a name in its drawer', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 })
  await start(page, 'free')
  await select(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await expect(async () => {
    await page.keyboard.press('Escape')
    await expect(box(page)).toBeHidden({ timeout: 1000 })
  }).toPass()
  await page.setViewportSize({ width: 700, height: 900 })
  await expect(box(page)).toBeVisible()
  await expect(title(page)).not.toBeEmpty()
})

test('the planets side by side say what is not true there, however somebody gets to them', async ({ page }) => {
  await start(page, 'free')
  const says = box(page).getByText('Not true: distances and light.')
  await expect.poll(() => high(page), { timeout: 15_000 }).toBe(72)
  await page.keyboard.press('4')
  await expect(says).toBeVisible()
  // Each planet has its name at the edge, so nothing else may stand there.
  for (const id of ['#scale', '#layers-button']) await expect(page.locator(id)).toBeHidden()
  await page.keyboard.press('3')
  await expect(says).toBeHidden()
  await expect(page.locator('#layers-button')).toBeVisible()
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^Views and controls/ }).click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).toHaveText('Sizes')
  await expect(box(page).getByText('The distances and the light are not true here.')).toBeVisible()
  for (const id of ['#scale', '#layers-button']) await expect(page.locator(id)).toBeHidden()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('#scale')).toBeVisible()
})

test('what a layer has to say is in front of the layers', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'earth')
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Satellites' }).tap()
  const status = page.locator('#status')
  await expect(status).toContainText('not how large', { timeout: 20_000 })
  expect(await status.evaluate((el) => {
    const { left, bottom, width } = el.getBoundingClientRect()
    // Messages let every touch through.
    el.parentElement!.style.pointerEvents = el.style.pointerEvents = 'auto'
    return el.contains(document.elementFromPoint(left + width / 2, bottom - 4))
  })).toBe(true)
})

