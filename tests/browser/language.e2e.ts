import type { Page } from '@playwright/test'
import { closeMenu, expect, frames, openDetails, openMenu, place, search, start, test, title } from './app.ts'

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
  await openMenu(page, 'Settings')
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
  await openMenu(page, 'Settings')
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
    await expect(page.locator('#panel h1')).toHaveText('Earth')
    await page.keyboard.press('Space')
    await openMenu(page, 'Settings')
    const stopped = await page.evaluate(() => window.app.t)
    await page.locator('summary', { hasText: 'Units' }).click()
    await Promise.all([page.waitForEvent('load'), page.getByRole('radiogroup', { name: 'Units' }).locator('label', { hasText: 'US' }).click()])
    await expect(page.locator('#panel')).toContainText('miles')
    await expect(page.locator('#clock')).toContainText('Paused')
    expect(Math.abs((await page.evaluate(() => window.app.t)) - stopped)).toBeLessThan(1e-4)
  })

  test('the clock shows the time of the visitor, with 24 or 12 hours, and units can be changed', async ({ page }) => {
    const clock = page.locator('#clock time')
    const detail = async () => {
      if (!(await page.locator('#panel').isVisible())) await page.evaluate(() => window.app.select('mars'))
      await openDetails(page)
      return page.locator('#panel').innerText()
    }
    await page.goto('/#at=mars&view=top&km=20000&turn=0,90&card=mars&time=2026-07-04T22:05:00Z&paused')
    await page.waitForFunction(() => window.app?.complete)
    await expect(clock).toHaveText('Jul 4, 2026, 18:05')
    // The flag has a length that is easy to read, and screen readers get how much the screen shows.
    const [shown, flag] = [page.locator('#scale .track'), page.locator('#scale .flag')]
    await expect(shown).toHaveAttribute('aria-valuetext', /^21,\d{3} km/)
    await expect(flag).toHaveText('2,000 km')
    expect(await detail()).toContain('6,792.38 km')
    await page.keyboard.press('Escape')
    await openMenu(page, 'Settings')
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
    await expect(shown).toHaveAttribute('aria-valuetext', /^13,\d{3} miles/)
    await expect(flag).toHaveText('1,000 miles')
    const text = await detail()
    expect(text).toContain('4,220.59 miles')
    expect(text).not.toMatch(/\bkm\b/)
    await page.keyboard.press('Escape')
    await openMenu(page, 'Settings')
    await expect(units.row).toContainText('US')
    await settled(page)
    await units.row.click()
    await units.list.getByRole('radio', { name: 'Metric' }).click()
    await expect(shown).toHaveAttribute('aria-valuetext', /^21,\d{3} km/)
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
})

test.describe('in a browser set to German', () => {
  test.use({ locale: 'de-DE' })

  test('the page speaks German, and finds names without their marks, and the English ones', async ({ page }) => {
    await start(page)
    await expect(title(page)).toHaveText('Sonnensystem')
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    expect(await typefaces(page)).toEqual(['Oxanium'])
    for (const [says, name] of [['erde', 'Erde'], ['milchstrasse', 'Milchstraße'], ['grosser wagen', 'Großer Bär'], ['abendstern', 'Venus'], ['neptune', 'Neptun']]) {
      await search(page, says)
      await expect(title(page), says).toHaveText(name)
    }
    expect(new URL(page.url()).pathname).toBe('/neptune/')
    await openDetails(page)
    await expect(page.locator('#panel')).toContainText('49.528 km')
    await page.keyboard.press('Escape')
    await openMenu(page, 'Settings')
    await page.locator('summary', { hasText: 'Sprache (Language)' }).click()
    await expect(page.getByRole('radio', { name: 'Deutsch' })).toBeChecked()
  })
})

// Names and sentences are longer there than in English.
for (const { locale, slowest, longest, sizes, names } of [
  { locale: 'vi-VN', slowest: '−10 ngày mỗi giây', longest: '20.000 năm ánh sáng', sizes: 'Kích thước', names: ['Mặt Trời', 'Sao Thủy', 'Sao Kim', 'Trái Đất', 'Sao Hỏa', 'Sao Mộc', 'Sao Thổ', 'Sao Thiên Vương', 'Sao Hải Vương', 'Sao Diêm Vương'] },
  { locale: 'de-DE', slowest: '−10 Tage pro Sekunde', longest: '20.000 Lichtjahre', sizes: 'Größen', names: ['Sonne', 'Merkur', 'Venus', 'Erde', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptun', 'Pluto'] },
]) {
  test.describe(`on a small phone in ${locale}`, () => {
    test.use({ locale, viewport: { width: 360, height: 640 } })

    test('everything fits', async ({ page }) => {
      await start(page)
      // The room that a finger gets around the number of a source reaches past the edge, unseen.
      await page.addStyleTag({ content: 'sup, #panel dd { margin-right: 0 !important } sup a:last-child { padding-right: 0 !important }' })
      const wide = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#panel, #panel *, #menu .body, #menu .body *, #labels > *, #messages *, #when, #when *, #away, #away *')]
        .filter((el) => !el.closest('.unseen, #spoken') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getBoundingClientRect().width > 0)
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' || el.getBoundingClientRect().right > innerWidth + 1)
        .map((el) => `${el.tagName} ${el.className} ${el.textContent!.slice(0, 40)}`))
      for (const id of ['earth', 'uranus', 'star-arcturus', 'voyager1'] as const) {
        await page.evaluate((id) => window.app.select(id), id)
        await frames(page, 20)
        await openDetails(page)
        await frames(page, 20)
        expect(await wide(), id).toEqual([])
        await page.keyboard.press('Escape')
      }
      await page.keyboard.press('Escape')
      for (const section of ['Tours', 'Music', 'Settings', 'Controls', 'Feedback', 'About', 'Layers'] as const) {
        await openMenu(page, section)
        expect(await wide(), section).toEqual([])
        await closeMenu(page)
      }
      await page.click('#menu-button')
      expect(await wide(), 'the menu').toEqual([])
      await page.keyboard.press('Escape')
      // The longest that the clock can say, with a way back to today.
      await page.click('#time-button')
      for (let i = 0; i < 6; i++) await page.click('#slower')
      expect(await wide(), 'the time').toEqual([])
      await page.keyboard.press('Escape')
      const sign = page.locator('#away')
      await expect(sign).toContainText(slowest)
      expect(await wide(), 'the sign').toEqual([])
      // Between the icons for the search and for the time.
      const [left, right] = [(await page.locator('#find-button svg').boundingBox())!, (await sign.boundingBox())!]
      expect(left.x + left.width).toBeLessThan(right.x)
      // The longest that the scale can say.
      await page.keyboard.press('g')
      const flag = page.locator('#scale .flag p')
      await expect(flag).toHaveText(longest)
      await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 20_000 })
      await frames(page, 10)
      const [length, edge] = await flag.locator('b').evaluate((el) => [el.getBoundingClientRect(), innerWidth] as const)
      expect(length.right).toBeLessThanOrEqual(edge)
      expect(length.left).toBeGreaterThan(edge / 2)
      // In the row, the names stand in a column with room for a finger, in the order of the planets, and lines lead there.
      await page.keyboard.press('4')
      await expect(title(page)).toHaveText(sizes)
      // Each goes to its place when it is drawn next.
      await expect.poll(async () => (await page.locator('#labels').getByText(names[0], { exact: true }).boundingBox())?.x ?? 0).toBeGreaterThan(180)
      const boxes = []
      for (const name of names) {
        // Below the last one stands what it is.
        const label = page.locator('#labels').getByText(name, { exact: name !== names[9] })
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
      expect(from.length).toBe(10)
      expect(Math.min(...from.map(([fx, fy]) => Math.hypot(fx - x - radius, fy - y)))).toBeLessThan(8)
      await page.setViewportSize({ width: 390, height: 844 })
      await expect.poll(() => page.locator('#labels').getByText(names[8], { exact: true }).evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(390)
    })
  })
}

test('another language of the browser gets English', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: 'fr-FR', baseURL, storageState: { cookies: [], origins: [{ origin: baseURL!, localStorage: [{ name: 'settings', value: '{"intro":false}' }] }] } })
  const page = await context.newPage()
  await start(page)
  await expect(title(page)).toHaveText('Solar System')
  await context.close()
})

for (const language of ['vi', 'de']) {
  test(`every short word below an icon has room in ${language}`, async ({ page }) => {
    await page.addInitScript((language) => localStorage.setItem('settings', JSON.stringify({ language, intro: false })), language)
    await start(page)
    for (const [width, height] of [[1280, 800], [360, 661], [600, 400]]) {
      await page.setViewportSize({ width, height })
      await frames(page)
      const tight = await page.locator('#bar [data-icon]').filter({ visible: true }).evaluateAll((all) => all.filter((el) => {
        const [box, word] = [el.getBoundingClientRect(), el.querySelector('small, span')!.getBoundingClientRect()]
        return word.left < box.left || word.right > box.right || word.left < 0 || word.right > innerWidth
      }).map((el) => el.textContent))
      expect(tight).toEqual([])
    }
  })
}
