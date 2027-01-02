import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { expect, frames, openDetails, place, start, test, title, unfold } from './app.ts'

const goTo = async (page: Page, id: BodyId) => {
  await page.evaluate((id) => window.app.select(id), id)
  await frames(page)
}
const signs = (page: Page) => page.locator('.sign.on')
const sun = (page: Page) => page.getByRole('button', { name: /Zoom out until in view: Sun, [\d.]+ .*km/ })

test('far from everything, signs point to the Sun and Earth and lead back into view', async ({ page }) => {
  await start(page)
  await expect(signs(page)).toHaveCount(0)
  await goTo(page, 'newhorizons')
  await expect(sun(page)).toBeVisible()
  // Seen from there, both lie the same way.
  await expect(sun(page)).toContainText(/Earth, [\d.]+ .*km/)
  await expect(signs(page)).toHaveCount(1)
  // It points along the line from the probe to the Sun, which is off the screen.
  const box = (await sun(page).boundingBox())!
  const [probe, goal] = [await place(page, 'newhorizons'), await place(page, 'sun')]
  expect(goal.visible).toBe(false)
  const way = Math.atan2(goal.y - probe.y, goal.x - probe.x)
  expect(Math.cos(Math.atan2(box.y + box.height / 2 - probe.y, box.x + box.width / 2 - probe.x) - way)).toBeGreaterThan(0.999)
  expect(Number.parseFloat(await signs(page).first().locator('i').evaluate((el) => el.style.rotate))).toBeCloseTo(way, 2)

  await sun(page).focus()
  await page.keyboard.press('Enter')
  await frames(page)
  await expect(signs(page)).toHaveCount(0)
  // Where the probe is described.
  await expect(page.locator('#panel')).toBeFocused()
  await expect(title(page)).toHaveText('New Horizons')
  for (const id of ['sun', 'newhorizons'] as const) expect((await place(page, id)).visible, id).toBe(true)
})

test('signs stay away where something else is in view', async ({ page }) => {
  await start(page)
  for (const id of ['mars', 'juno', 'webb', 'vesta'] as const) {
    await goTo(page, id)
    // Up close, nothing else would be in view.
    if (id === 'webb') {
      await page.locator('#panel .path').click()
      await frames(page)
    }
    // In so small a window, the details leave no room beside a long name, and things would lie behind it.
    await page.locator('#panel .close').click()
    await expect(signs(page), id).toHaveCount(0)
  }
  await page.keyboard.press('4')
  await frames(page)
  await expect(signs(page)).toHaveCount(0)
})

test('who drags the map into the void finds the way back', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.camera.pan(30000, 0, innerHeight))
  await expect(sun(page)).toBeVisible()
  await sun(page).click()
  await frames(page)
  expect((await place(page, 'sun')).visible).toBe(true)
  await expect(signs(page)).toHaveCount(0)
})

test('in the free view a sign shows the way to what is behind', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'voyager1')
  await page.evaluate(() => window.app.camera.turnHead(Math.PI, 0))
  await frames(page)
  await expect(sun(page)).toBeVisible()
  await sun(page).click()
  await frames(page)
  for (const id of ['sun', 'voyager1'] as const) expect((await place(page, id)).visible, id).toBe(true)
})

test('a sign tells the distance on the card, also after a drag, and goes once something is in view', async ({ page }) => {
  await start(page)
  await goTo(page, 'voyager1')
  await openDetails(page)
  await page.evaluate(() => { window.app.camera.jump(6e9); window.app.camera.pan(0, -1200, innerHeight) })
  await frames(page)
  const far = await page.locator('#panel dl > div', { hasText: 'From the Sun' }).locator('dd span').innerText()
  await expect(sun(page)).toContainText(`Sun, ${far}`)
  // Now the Sun is in sight, above the middle of the screen.
  await page.evaluate(() => { const { camera, places } = window.app; const sun = places.find((p) => p.id === 'sun')!; camera.pan(400 - sun.x, 60 - sun.y, innerHeight) })
  await frames(page)
  await expect(signs(page)).toHaveCount(0)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 } })
  test('signs fit beside the controls', async ({ page }) => {
    await start(page)
    // Until it has folded up, the flag of the ruler stands where the marks would be.
    await expect(page.locator('#scale')).toHaveClass(/small/, { timeout: 15_000 })
    for (const id of ['newhorizons', 'voyager1', 'voyager2', 'pioneer10'] as const) {
      await goTo(page, id)
      const fits = async (view: string) => {
        await expect(sun(page), view).toBeVisible()
        await expect(sun(page), view).toContainText('Earth, ')
        const sign = (await sun(page).boundingBox())!
        expect(sign.x, view).toBeGreaterThanOrEqual(0)
        expect(sign.x + sign.width, view).toBeLessThanOrEqual(360)
        expect(sign.y, view).toBeGreaterThan(48)
        expect(sign.y + sign.height, view).toBeLessThan((await page.locator('#panel').boundingBox())!.y)
        return sign
      }
      await unfold(page)
      await frames(page)
      const close = await fits(`${id} up close`)
      // It does not lie on the body of the probe, only on its booms.
      const body = await place(page, id)
      expect(body.radius, id).toBeGreaterThan(10)
      expect(body.x + body.radius < close.x || body.x - body.radius > close.x + close.width || body.y + body.radius < close.y || body.y - body.radius > close.y + close.height, id).toBe(true)
      await unfold(page)
      await page.locator('#panel .path').click()
      await frames(page)
      const { x, y, width, height } = await fits(`path of ${id}`)
      // It does not lie on the marks around the probe.
      const marks = (await page.locator('.leaders .brackets').boundingBox())!
      expect(marks.x > x + width || marks.x + marks.width < x || marks.y > y + height || marks.y + marks.height < y, id).toBe(true)
    }
  })

  test('in the free view too, a sign leads to a view with both ends', async ({ page }) => {
    await start(page, 'free')
    await goTo(page, 'voyager1')
    await sun(page).click()
    await frames(page)
    for (const id of ['sun', 'voyager1'] as const) expect((await place(page, id)).visible, id).toBe(true)
  })
})

test.describe('on a phone on its side', () => {
  test.use({ viewport: { width: 844, height: 390 } })
  test('no control covers the end that a sign leads to', async ({ page }) => {
    await start(page)
    for (const id of ['newhorizons', 'voyager1', 'voyager2', 'pioneer10'] as const) {
      await goTo(page, id)
      await sun(page).click()
      await frames(page)
      for (const end of ['sun', id] as const) {
        const { x, y } = await place(page, end)
        expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('canvas, #labels') !== null, [x, y]), `${end}, from ${id}`).toBe(true)
      }
    }
  })
})
