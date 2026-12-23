import { drag, expect, eyeFrom, frames, goTo, length, place, start, sub, test } from './app.ts'

const EARTH = 6378

test('dragging turns around the body in focus and keeps the distance', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const [eye, spot] = [await eyeFrom(page, 'earth'), await place(page, 'earth')]
  await drag(page, [200, 200], [320, 200])
  const [eye2, spot2] = [await eyeFrom(page, 'earth'), await place(page, 'earth')]
  expect(length(eye2) / length(eye)).toBeCloseTo(1, 3)
  expect(length(sub(eye2, eye)) / length(eye)).toBeGreaterThan(0.2)
  expect(Math.hypot(spot2.x - spot.x, spot2.y - spot.y)).toBeLessThan(1)
})

test('dragging the whole system turns it around the point under the pointer', async ({ page }) => {
  await start(page, 'free')
  await frames(page, 30)
  await page.mouse.move(700, 480)
  await page.mouse.down()
  const mark = () => page.evaluate(() => {
    const el = document.querySelector('#pivot')!
    const { left, top, width } = el.getBoundingClientRect()
    return { on: el.classList.contains('on'), x: left + width / 2, y: top + width / 2 }
  })
  for (const x of [740, 800, 860]) {
    await page.mouse.move(x, 440, { steps: 4 })
    await frames(page, 4)
    const m = await mark()
    expect(m.on).toBe(true)
    // The first few pixels only tell a drag from a click.
    expect(Math.hypot(m.x - 700, m.y - 480)).toBeLessThan(8)
  }
  await page.mouse.up()
})

test('the options reverse the direction of a drag, each axis on its own', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const pose = () => page.evaluate(() => [window.app.camera.yaw, window.app.camera.pitch])
  const turned = async () => {
    const [yaw, pitch] = await pose()
    await drag(page, [200, 200], [300, 240])
    const [yaw2, pitch2] = await pose()
    await drag(page, [300, 240], [200, 200])
    return [Math.sign(yaw2 - yaw), Math.sign(pitch2 - pitch)]
  }
  const reverse = async (name: string) => {
    await page.click('#menu-button')
    await page.getByRole('switch', { name }).click()
    await page.keyboard.press('Escape')
    await frames(page)
  }
  const normal = await turned()
  expect(normal).toEqual([-1, 1])
  await reverse('Reverse left and right')
  expect(await turned()).toEqual([1, 1])
  await reverse('Reverse up and down')
  expect(await turned()).toEqual([1, -1])
})

test('the wheel goes to the surface and no further, and out again', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const { x, y } = await place(page, 'earth')
  await page.mouse.move(x, y)
  const above = async () => length(await eyeFrom(page, 'earth')) - EARTH
  const before = await above()
  const wheel = async (steps: number, by: number) => {
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, by)
      await frames(page, 1) // otherwise the browser joins them into one
    }
  }
  await wheel(30, -300)
  // The camera stays 5% of the radius above the ground: closer, the maps have no more detail.
  await expect.poll(above).toBeLessThan(EARTH * 0.051)
  expect(await above()).toBeGreaterThan(EARTH * 0.049)
  await wheel(50, 300)
  await expect.poll(above).toBeGreaterThan(before * 2)
})

test('the right button slides, Ctrl looks around in place', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const [spot, forward] = [await place(page, 'earth'), await page.evaluate(() => window.app.camera.basis().forward)]
  await drag(page, [spot.x, spot.y], [spot.x + 100, spot.y + 50], 'right')
  const slid = await place(page, 'earth')
  expect(slid.x - spot.x).toBeGreaterThan(60)
  expect(slid.y - spot.y).toBeGreaterThan(30)
  expect(await page.evaluate(() => window.app.camera.basis().forward)).toEqual(forward)

  const eye = await eyeFrom(page, 'earth')
  await page.keyboard.down('Control')
  await drag(page, [200, 200], [300, 200])
  await page.keyboard.up('Control')
  expect(length(sub(await eyeFrom(page, 'earth'), eye)) / length(eye)).toBeLessThan(1e-3)
  expect(await page.evaluate(() => window.app.camera.basis().forward)).not.toEqual(forward)
})

test('keys fly, stop above the ground and travel along with the planet', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const above = async () => length(await eyeFrom(page, 'earth')) - EARTH
  const before = await above()
  await page.keyboard.down('s')
  await expect.poll(above).toBeGreaterThan(before * 1.2)
  await page.keyboard.up('s')
  await page.keyboard.down('w')
  await expect.poll(above, { timeout: 15000 }).toBeLessThan(before / 20)
  await page.keyboard.up('w')
  await frames(page, 30)
  const low = await above()
  expect(low).toBeGreaterThan(EARTH * 0.049)
  for (let i = 0; i < 3; i++) await page.keyboard.press('.') // a day per second: Earth moves 2.6 million km
  await page.waitForTimeout(800)
  expect(Math.abs((await above()) - low)).toBeLessThan(Math.max(50, low))
})

test('arrow keys turn the view and plus comes closer', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'mars')
  const eye = await eyeFrom(page, 'mars')
  await page.locator('#view').click({ position: { x: 5, y: 400 } })
  await page.keyboard.down('ArrowRight')
  await expect.poll(async () => length(sub(await eyeFrom(page, 'mars'), eye)) / length(eye)).toBeGreaterThan(0.2)
  await page.keyboard.up('ArrowRight')
  await frames(page)
  const far = length(await eyeFrom(page, 'mars'))
  expect(far / length(eye)).toBeCloseTo(1, 2)
  await page.keyboard.down('+')
  await expect.poll(async () => length(await eyeFrom(page, 'mars'))).toBeLessThan(far * 0.8)
  await page.keyboard.up('+')
})

test('flying away ends at a limit, and home brings the Sun back to the middle', async ({ page }) => {
  await start(page, 'free')
  await page.keyboard.down('Shift')
  await page.keyboard.down('s')
  await page.waitForTimeout(4000)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  const au = length(await eyeFrom(page, 'sun')) / 149597870.7
  expect(au).toBeGreaterThan(100)
  expect(au).toBeLessThan(5000)
  await page.keyboard.press('h')
  await expect.poll(async () => { const { x, y } = await place(page, 'sun'); return Math.hypot(x - 600, y - 400) }).toBeLessThan(3)
})

test('leaving the free view lands on the body it was with', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'jupiter')
  await page.keyboard.press('1')
  await expect.poll(async () => (await place(page, 'jupiter')).visible).toBe(true)
  expect(await page.evaluate(() => window.app.camera.mode)).toBe('top')
})
