import type { Page } from '@playwright/test'
import { closeMenu, expect, openMenu, test } from './app.ts'

/** How many pixels are not black. */
async function lit(page: Page) {
  const shot = (await page.screenshot()).toString('base64')
  return page.evaluate(async (shot) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    g.drawImage(image, 0, 0)
    const { data } = g.getImageData(0, 0, image.width, image.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 12) count++
    return count
  }, shot)
}

/** Shows or hides everything but the picture of space. */
const words = (page: Page, shown: boolean) => page.evaluate((shown) => { for (const el of document.querySelectorAll<HTMLElement>('body > :not(main), main > :not(canvas)')) el.style.display = shown ? '' : 'none' }, shown)

/** A map of an empty place between the planets. */
async function nowhere(page: Page) {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, orbits: false, names: false, dots: false, belts: false, borders: false, corners: false, ...JSON.parse(localStorage.getItem('settings') ?? '{}') })))
  await page.goto('/#at=sun&view=top&km=300000000&turn=0,90')
  await page.waitForFunction(() => window.app?.complete)
  await page.evaluate(() => { const { camera } = window.app; camera.offset = [2e9, 2e9, 0] })
  await words(page, false)
  await page.waitForTimeout(500)
}

/** The most that is lit in a few pictures while the view zooms. */
async function zooming(page: Page) {
  let most = 0
  await page.mouse.move(600, 400)
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 6; j++) await page.mouse.wheel(0, i % 2 ? 60 : -60)
    most = Math.max(most, await lit(page))
  }
  return most
}

test.describe('in motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  test('dust passes by while the view moves, says what it is, and can be switched off', async ({ page }) => {
    await nowhere(page)
    // The stars, which stand still on a map.
    const stars = await lit(page)
    expect(await zooming(page)).toBeGreaterThan(stars + 500)
    await expect.poll(() => lit(page)).toBeLessThan(stars + 100)
    await words(page, true)
    await openMenu(page, 'Settings')
    const option = page.getByRole('switch', { name: 'Effects' })
    await expect(option).toBeChecked()
    await expect(page.locator('#menu')).toContainText('Passing dust when you fly and, on a large screen, darker corners. Neither is real.')
    await option.click()
    await closeMenu(page)
    await words(page, false)
    expect(await zooming(page)).toBeLessThan(stars + 100)
  })
})

test('who asks for less motion sees no dust', async ({ page }) => {
  await nowhere(page)
  const stars = await lit(page)
  expect(await zooming(page)).toBeLessThan(stars + 100)
})
