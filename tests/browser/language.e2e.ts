import type { Page } from '@playwright/test'
import { expect, frames, openDetails, openMenu, place, search, start, test, title } from './app.ts'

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
  await page.locator('summary', { hasText: 'Language' }).click()
  await expect(page.getByRole('radio', { name: 'English' })).toBeChecked()
  await settled(page)
  await page.getByRole('radio', { name: 'Tiếng Việt' }).click()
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
  await page.locator('summary', { hasText: 'Ngôn ngữ (Language)' }).click()
  await page.getByRole('radio', { name: 'English' }).click()
  await expect(title(page)).toHaveText('Uranus')
  expect(page.url()).toBe(address)
})

test.describe('far from Greenwich', () => {
  test.use({ timezoneId: 'America/New_York' })

  test('new units leave the time alone, also if somebody has only just stopped it', async ({ page }) => {
    await page.goto('/#at=earth&view=free&km=30000&turn=30,20&time=1999-05-05T00:00:00Z&speed=3600')
    await expect(page.locator('#title h1')).toHaveText('Earth')
    await page.keyboard.press('Space')
    await page.locator('#menu-button').click()
    await page.getByRole('button', { name: 'Options' }).click()
    const stopped = await page.evaluate(() => window.app.t)
    await page.locator('summary', { hasText: 'Units' }).click()
    await Promise.all([page.waitForEvent('load'), page.getByRole('radiogroup', { name: 'Units' }).locator('label', { hasText: 'US' }).click()])
    await expect(page.locator('#title')).toContainText('miles')
    await expect(page.locator('#clock')).toContainText('Paused')
    expect(Math.abs((await page.evaluate(() => window.app.t)) - stopped)).toBeLessThan(1e-4)
  })

  test('the clock shows the time of the visitor, with 24 or 12 hours, and units can be changed', async ({ page }) => {
    const clock = page.locator('#clock time')
    const detail = async () => {
      await openDetails(page)
      return page.locator('#panel').innerText()
    }
    await page.goto('/#at=mars&view=top&km=20000&turn=0,90&card=mars&time=2026-07-04T22:05:00Z&paused')
    await page.waitForFunction(() => window.app?.complete)
    await expect(clock).toHaveText('Jul 4, 2026, 18:05')
    await expect(page.locator('#scale')).toContainText('21,622 km')
    expect(await detail()).toContain('6,792.38 km')
    await page.keyboard.press('Escape')
    await openMenu(page, 'Options')
    const [units, hours] = ['Units', 'Clock'].map((name) => ({ row: page.locator('summary', { hasText: name }), list: page.getByRole('radiogroup', { name }) }))
    await expect(units.row).toContainText('Metric')
    await units.row.click()
    await expect(units.list.getByRole('radio', { name: 'Metric' })).toBeChecked()
    // Only one of them is open.
    await hours.row.click()
    await expect(units.list).toBeHidden()
    // The clock changes at once.
    await expect(hours.row).toContainText('24 hours')
    await hours.list.getByRole('radio', { name: '24 hours' }).focus()
    await page.keyboard.press('ArrowDown')
    await expect(hours.list.getByRole('radio', { name: '12 hours' })).toBeChecked()
    await expect(clock).toHaveText('Jul 4, 2026, 6:05 PM')
    await expect(hours.row).toContainText('12 hours')
    await settled(page)
    await units.row.click()
    await units.list.getByRole('radio', { name: 'US' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-units', 'us')
    await page.waitForFunction(() => window.app?.complete)
    // The view and the clock stay.
    await expect(title(page)).toHaveText('Mars')
    await expect(clock).toHaveText('Jul 4, 2026, 6:05 PM')
    await expect(page.locator('#scale')).toContainText('13,435 miles')
    const text = await detail()
    expect(text).toContain('4,220.59 miles')
    expect(text).not.toMatch(/\bkm\b/)
    await page.keyboard.press('Escape')
    await openMenu(page, 'Options')
    await expect(units.row).toContainText('US')
    await settled(page)
    await units.row.click()
    await units.list.getByRole('radio', { name: 'Metric' }).click()
    await expect(page.locator('#scale')).toContainText('21,622 km')
  })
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
    // The room that a finger gets around the number of a source reaches past the edge, unseen.
    await page.addStyleTag({ content: 'sup { margin-right: 0 !important } sup a:last-child { padding-right: 0 !important }' })
    const wide = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#title, #title *, #panel, #panel *, #menu .body, #menu .body *, #labels > *, #messages *, #playing')]
      .filter((el) => !el.matches('.unseen') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 0)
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
    for (let i = 0; i < 4; i++) await page.locator('#time [data-icon]').nth(1).click()
    await expect(page.locator('#clock')).toContainText('Chạy ngược')
    await expect(page.locator('#time [data-icon]').filter({ visible: true })).toHaveCount(4)
    const buttons = await page.locator('#time [data-icon]').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ width, right }) => [width, right]))
    expect(Math.min(...buttons.map(([width]) => width))).toBeGreaterThan(35.9)
    expect(Math.max(...buttons.map(([, right]) => right))).toBeLessThan(360.1)
    // In the row, the names stand in a column with room for a finger, in the order of the planets, and lines lead there.
    await page.keyboard.press('4')
    await expect(title(page)).toHaveText('Kích thước')
    const boxes = []
    for (const name of ['Mặt Trời', 'Sao Thủy', 'Sao Kim', 'Trái Đất', 'Sao Hỏa', 'Sao Mộc', 'Sao Thổ', 'Sao Thiên Vương', 'Sao Hải Vương']) {
      const label = page.locator('#labels').getByText(name, { exact: true })
      await expect(label).toBeVisible()
      boxes.push((await label.boundingBox())!)
    }
    for (const [i, box] of boxes.entries()) {
      expect(box.x + box.width).toBeLessThanOrEqual(360)
      if (i) expect(box.x).toBeCloseTo(boxes[0].x, 0)
      // Closer than this, a finger would hit two of them. Farther apart, Jupiter's would stand beside Saturn.
      if (i) expect(box.y - boxes[i - 1].y).toBeGreaterThan(27)
    }
    const { x, y, radius } = await place(page, 'earth')
    const from = await page.locator('.leaders .line').evaluateAll((all) => all.filter((el) => (el as SVGElement).style.display === '').map((el) => el.getAttribute('d')!.match(/^M([\d.]+) ([\d.]+)/)!.slice(1).map(Number)))
    expect(from.length).toBe(9)
    expect(Math.min(...from.map(([fx, fy]) => Math.hypot(fx - x - radius, fy - y)))).toBeLessThan(8)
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

test('every short word below an icon has room in Vietnamese', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ language: 'vi', intro: false })))
  await start(page)
  for (const [width, height] of [[1280, 800], [360, 661], [600, 400]]) {
    await page.setViewportSize({ width, height })
    await frames(page)
    const tight = await page.locator('#bar [data-icon]').filter({ visible: true }).evaluateAll((all) => all.filter((el) => {
      const [box, word] = [el.getBoundingClientRect(), el.querySelector('small')!.getBoundingClientRect()]
      return word.left < box.left || word.right > box.right || word.left < 0 || word.right > innerWidth
    }).map((el) => el.textContent))
    expect(tight).toEqual([])
  }
})
