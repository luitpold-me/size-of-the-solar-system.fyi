import type { Page } from '@playwright/test'
import { expect, frames, openDetails, openMenu, search, start, test, title } from './app.ts'

const path = (page: Page) => page.evaluate(() => location.pathname)
/** Where the eye is, km from what it follows. In the free view, the height only says how far away the nearest surface is. */
const camera = (page: Page) => page.evaluate(() => { const { height, eye, yaw, pitch, mode } = window.app.camera; return { height, away: Math.hypot(...eye), yaw, pitch, mode } })
const steps = (page: Page) => page.evaluate(() => history.length)

test('back and forward lead to the views that somebody left', async ({ page }) => {
  await start(page, 'free')
  const [before, first] = [await steps(page), await camera(page)]
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  // Somebody looks around there.
  await page.evaluate(() => { window.app.camera.yaw += 0.5; window.app.camera.height *= 1.7 })
  await frames(page)
  const saturn = await camera(page)
  await search(page, 'orion')
  await expect(title(page)).toHaveText('Orion')
  expect(await steps(page)).toBe(before + 2)

  await page.goBack()
  await expect(title(page)).toHaveText('Saturn')
  expect(await path(page)).toBe('/saturn/')
  await expect(page).toHaveTitle('Saturn | Size of the Solar System')
  const again = await camera(page)
  expect(again.yaw).toBeCloseTo(saturn.yaw, 4)
  expect(again.away / saturn.away).toBeCloseTo(1, 3)

  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  expect(await path(page)).toBe('/')
  expect((await camera(page)).away / first.away).toBeCloseTo(1, 3)

  await page.goForward()
  await expect(title(page)).toHaveText('Saturn')
  await page.goForward()
  await expect(title(page)).toHaveText('Orion')
  expect(await steps(page)).toBe(before + 2)
})

test('only going somewhere is a step, and moving or closing is none', async ({ page }) => {
  await start(page)
  await search(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  const before = await steps(page)
  // To where they are already.
  await search(page, 'mars')
  await openDetails(page)
  await page.keyboard.press('Escape')
  await page.keyboard.press('2')
  await page.keyboard.press('Escape')
  await expect(title(page)).not.toHaveText('Mars')
  expect(await steps(page)).toBe(before)
  await page.keyboard.press('h')
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
})

test('the sizes have an address', async ({ page }) => {
  await page.goto('/sizes/')
  await page.waitForFunction(() => window.app?.places.length)
  await expect.poll(async () => (await camera(page)).mode).toBe('row')
  await expect(page).toHaveTitle('Sizes of the planets | Size of the Solar System')
})

test('tours have an address, and each stop is a step', async ({ page }) => {
  await page.goto('/moons-worth-a-visit/')
  await page.waitForFunction(() => window.app?.complete)
  const first = await title(page).textContent()
  expect(await path(page)).toBe('/moons-worth-a-visit/')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).not.toHaveText(first!)
  const second = await title(page).textContent()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).not.toHaveText(second!)
  await page.goBack()
  await expect(title(page)).toHaveText(second!)
  await page.goBack()
  await expect(title(page)).toHaveText(first!)
  // And the tour goes on from there.
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).toHaveText(second!)
})

test('back from the sizes, from a ride, and with the menu open', async ({ page }) => {
  await start(page)
  await search(page, 'jupiter')
  await page.keyboard.press('4')
  await expect.poll(() => path(page)).toBe('/sizes/')
  await page.goBack()
  await expect(title(page)).toHaveText('Jupiter')
  expect((await camera(page)).mode).toBe('top')
  await page.goForward()
  await expect.poll(async () => (await camera(page)).mode).toBe('row')
  await page.goBack()
  await page.evaluate(() => window.app.startRide('saturn'))
  await expect(title(page)).toContainText('Saturn')
  expect(await path(page)).toBe('/')
  await openMenu(page, 'Options')
  await page.goBack()
  await expect(page.locator('#menu')).toBeHidden()
  await expect(title(page)).toHaveText('Jupiter')
  await page.goForward()
  // The light is still on its way.
  await expect(page.locator('#title')).toContainText('Saturn')
  expect(await path(page)).toBe('/')
})

test('a ride that has arrived is no step, or nobody would get back', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('earth'))
  await frames(page)
  await page.evaluate(() => window.app.setTime(window.app.t + 0.01))
  await expect(title(page)).toHaveText('Earth')
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  await frames(page, 5)
  await expect(title(page)).toHaveText('Solar System')
})

test('loading the page again, or coming back from another one, changes nothing', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'titan')
  await expect(title(page)).toHaveText('Titan')
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => { window.app.camera.yaw += 0.7 })
  await frames(page)
  const seen = await camera(page)
  // It is written down once a second.
  await expect.poll(() => page.evaluate((yaw) => Math.abs(Number(/turn=([-\d.]+)/.exec(history.state?.view ?? '')?.[1]) * (Math.PI / 180) - yaw) < 1e-4, seen.yaw)).toBe(true)
  const same = async () => {
    await page.waitForFunction(() => window.app?.complete)
    // WebKit complains about files that are still on their way when a page is left.
    await page.waitForLoadState('networkidle')
    await expect(title(page)).toHaveText('Titan')
    expect((await camera(page)).yaw).toBeCloseTo(seen.yaw, 4)
  }
  await page.reload()
  await same()
  await page.goto('/imprint/')
  await page.goBack()
  await same()
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('the way back of the system closes the details first', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium has it so far.')
    await start(page)
    await search(page, 'mars')
    await openDetails(page)
    await expect(page.locator('#panel')).toBeVisible()
    // Esc asks for the same as the button on Android, once our own keys stay out of it.
    await page.evaluate(() => addEventListener('keydown', (e) => e.stopImmediatePropagation(), { capture: true }))
    await page.keyboard.press('Escape')
    await expect(page.locator('#panel')).toBeHidden()
    await expect(title(page)).toHaveText('Mars')
  })
})
