import type { Page } from '@playwright/test'
import { expect, frames, openMenu, place, search, start, test, title } from './app.ts'

/** The families of all typefaces that were loaded. */
const typefaces = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready
  return [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replaceAll('"', '')))]
})

/** Leaving while a map is on its way makes WebKit report that. */
const settled = (page: Page) => page.waitForLoadState('networkidle')

test('somebody can pick Vietnamese, and the view stays where it is', async ({ page }) => {
  await start(page)
  expect(await typefaces(page)).toEqual(['Oxanium'])
  await search(page, 'uranus')
  await expect(title(page)).toHaveText('Uranus')
  const address = page.url()
  await openMenu(page, 'Options')
  await expect(page.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  await settled(page)
  await page.getByRole('button', { name: 'Tiếng Việt' }).click()
  await expect(title(page)).toHaveText('Sao Thiên Vương')
  expect(page.url()).toBe(address)
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  await expect(page).toHaveTitle('Sao Thiên Vương | Size of the Solar System')
  expect(await typefaces(page)).toEqual(['Saira'])

  // It is kept, and leads back.
  await settled(page)
  await page.reload()
  await expect(title(page)).toHaveText('Sao Thiên Vương')
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Tùy chọn' }).click()
  await settled(page)
  await page.getByRole('button', { name: 'English' }).click()
  await expect(title(page)).toHaveText('Uranus')
  expect(page.url()).toBe(address)
})

test.describe('in a browser set to Vietnamese', () => {
  test.use({ locale: 'vi-VN', viewport: { width: 360, height: 640 } })

  test('the page speaks Vietnamese, and finds names without their marks', async ({ page }) => {
    await start(page)
    await expect(title(page)).toHaveText('Hệ Mặt Trời')
    await expect(page.getByRole('button', { name: 'Tìm một thiên thể' })).toBeVisible()
    await search(page, 'trai dat')
    await expect(title(page)).toHaveText('Trái Đất')
    await search(page, 'jupiter')
    await expect(title(page)).toHaveText('Sao Mộc')
    // Also by the names they have in stories and horoscopes.
    for (const [says, name] of [['dải ngân hà', 'Ngân Hà'], ['sao hôm', 'Sao Kim'], ['hoa tinh', 'Sao Hỏa'], ['bắc đẩu', 'Đại Hùng'], ['jupiter', 'Sao Mộc']]) {
      await search(page, says)
      await expect(title(page), says).toHaveText(name)
    }
    // Links are the same in every language.
    expect(new URL(page.url()).pathname).toBe('/jupiter/')
  })

  test('everything fits on a small phone', async ({ page }) => {
    await start(page)
    const wide = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#title, #title *, #panel, #panel *, #menu .body, #menu .body *, #labels > *, #messages *')]
      .filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 0)
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' || el.getBoundingClientRect().right > innerWidth + 1)
      .map((el) => `${el.tagName} ${el.className} ${el.textContent!.slice(0, 40)}`))
    for (const id of ['earth', 'uranus', 'star-arcturus', 'voyager1'] as const) {
      await page.evaluate((id) => window.app.select(id), id)
      await frames(page, 20)
      await page.getByRole('button', { name: 'Chi tiết' }).click()
      await frames(page, 20)
      expect(await wide(), id).toEqual([])
      await page.keyboard.press('Escape')
    }
    await page.keyboard.press('Escape')
    for (const section of ['Tham quan', 'Nhạc', 'Tùy chọn', 'Điều khiển', 'Góp ý', 'Giới thiệu']) {
      await page.locator('#menu-button').click()
      await page.locator('#menu nav button', { hasText: section }).click()
      expect(await wide(), section).toEqual([])
      await page.keyboard.press('Escape')
    }
    // The longest that the clock can say, with a way back to now.
    for (let i = 0; i < 4; i++) await page.locator('#time button').nth(1).click()
    await expect(page.locator('#clock')).toContainText('Chạy ngược')
    await expect(page.locator('#time button').filter({ visible: true })).toHaveCount(4)
    const buttons = await page.locator('#time button').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ width, right }) => [width, right]))
    expect(Math.min(...buttons.map(([width]) => width))).toBeGreaterThan(35.9)
    expect(Math.max(...buttons.map(([, right]) => right))).toBeLessThan(360.1)
    // In the row, each name is at the height of its planet, so that nobody has to guess.
    await page.keyboard.press('4')
    await expect(title(page)).toHaveText('Kích thước')
    for (const id of ['mercury', 'venus', 'earth', 'mars', 'neptune'] as const) {
      const name = page.locator('#labels').getByText({ mercury: 'Sao Thủy', venus: 'Sao Kim', earth: 'Trái Đất', mars: 'Sao Hỏa', neptune: 'Sao Hải Vương' }[id], { exact: true })
      await expect(name).toBeVisible()
      const box = (await name.boundingBox())!
      expect(Math.abs(box.y + box.height / 2 - (await place(page, id)).y), id).toBeLessThan(6)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await expect.poll(() => page.locator('#labels').getByText('Sao Hải Vương', { exact: true }).evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(390)
  })
})

test('another language of the browser gets English', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: 'de-DE', baseURL, storageState: { cookies: [], origins: [{ origin: baseURL!, localStorage: [{ name: 'settings', value: '{"intro":false}' }] }] } })
  const page = await context.newPage()
  await start(page)
  await expect(title(page)).toHaveText('Solar System')
  await context.close()
})
