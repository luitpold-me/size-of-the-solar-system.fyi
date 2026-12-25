import type { Page } from '@playwright/test'
import { expect, eyeFrom, frames, goTo, length, openDetails, place, start, sub, test, title } from './app.ts'

// Only Chromium lets a test place real fingers.
test.skip(({ browserName }) => browserName !== 'chromium')
test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })

type Point = [number, number]
/** Moves fingers in a straight line from one set of points to another. */
async function fingers(page: Page, from: Point[], to: Point[], steps = 10) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  await send('touchStart', [from[0]])
  if (from.length > 1) await send('touchStart', from)
  for (let i = 1; i <= steps; i++) {
    await send('touchMove', from.map(([x, y], n) => [x + ((to[n][0] - x) * i) / steps, y + ((to[n][1] - y) * i) / steps]))
    await frames(page, 1)
  }
  await send('touchEnd', [])
  await frames(page)
}

test('a pinch on the controls never enlarges the page', async ({ page }) => {
  await start(page)
  const zoomed = () => page.evaluate(() => visualViewport!.scale)
  const pinchOn = async (selector: string) => {
    const box = (await page.locator(selector).first().boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await fingers(page, [[x - 15, y], [x + 15, y]], [[x - 120, y], [x + 120, y]])
    expect(await zoomed(), selector).toBe(1)
  }
  for (const s of ['.label:visible', '#time', '#views', '#menu-button', '#search', '#scale .track', '#title h1']) await pinchOn(s)
  await page.evaluate(() => window.app.select('earth'))
  await openDetails(page)
  await frames(page, 20)
  await pinchOn('#panel h1')
  await page.locator('#menu-button').tap()
  await pinchOn('#menu header')
  await pinchOn('#menu .body')
})

test('a tap on a planet presses nothing that appears below the finger', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await start(page)
  await page.evaluate(() => addEventListener('click', (e) => { document.body.dataset.hit = (e.target as Element).id }, true))
  for (const id of ['saturn', 'uranus', 'neptune'] as const) {
    await page.locator('#row-button').tap()
    await frames(page, 20)
    const { x, y } = await place(page, id)
    await fingers(page, [[x, y]], [[x, y]], 0)
    await expect(title(page)).toHaveText(id, { ignoreCase: true })
    await expect(page.locator('body')).toHaveAttribute('data-hit', 'view')
    await page.keyboard.press('h')
    await frames(page)
  }
})

test('one finger turns the free view, a pinch comes closer, two fingers slide and turn', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const eye = await eyeFrom(page, 'earth')
  await fingers(page, [[80, 250]], [[180, 250]])
  const turned = await eyeFrom(page, 'earth')
  expect(length(turned) / length(eye)).toBeCloseTo(1, 3)
  expect(length(sub(turned, eye)) / length(eye)).toBeGreaterThan(0.1)

  const { x, y } = await place(page, 'earth')
  await fingers(page, [[x - 40, y], [x + 40, y]], [[x - 80, y], [x + 80, y]])
  expect(length(await eyeFrom(page, 'earth')) / length(eye)).toBeLessThan(0.8)

  const before = await place(page, 'earth')
  await fingers(page, [[x - 40, y], [x + 40, y]], [[x - 40, y + 60], [x + 40, y + 60]])
  expect((await place(page, 'earth')).y - before.y).toBeGreaterThan(40)

  const yaw = () => page.evaluate(() => window.app.camera.yaw)
  const [yaw1, p] = [await yaw(), await place(page, 'earth')]
  await fingers(page, [[p.x - 60, p.y], [p.x + 60, p.y]], [[p.x - 45, p.y - 40], [p.x + 45, p.y + 40]])
  expect(Math.abs((await yaw()) - yaw1)).toBeGreaterThan(0.3)
})

test('a drag that starts on a name moves the map and selects nothing', async ({ page }) => {
  await start(page)
  // Which names find room depends on where the planets are today.
  const names = (await page.locator('.label:visible').allTextContents()).filter((name) => /^(Jupiter|Saturn|Uranus|Neptune|Pluto)$/.test(name))
  expect(names.length).toBeGreaterThan(1)
  const box = (await page.locator('.label:visible', { hasText: names[0] }).boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const sun = await place(page, 'sun')
  await fingers(page, [[x, y]], [[x - 80, y + 40]])
  expect((await place(page, 'sun')).x - sun.x).toBeLessThan(-50)
  await expect(title(page)).toHaveText('Solar System')
  await page.locator('.label:visible', { hasText: names[1] }).tap()
  await expect(title(page)).toHaveText(names[1])
})
