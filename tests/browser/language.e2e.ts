import type { Page } from '@playwright/test'
import { expect, frames, openMenu, search, start, test, title } from './app.ts'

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
    await page.setViewportSize({ width: 390, height: 844 })
    await page.keyboard.press('4')
    await expect(title(page)).toHaveText('Kích thước')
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
