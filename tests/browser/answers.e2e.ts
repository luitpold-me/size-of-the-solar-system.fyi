import type { Page } from '@playwright/test'
import { expect, look, openMenu, start, test } from './app.ts'

/** Notes what is played, by name, and how many icons move. */
const listen = (page: Page) => page.addInitScript(() => {
  const heard: string[] = []
  const Real = window.AudioContext
  Object.assign(window, { heard })
  window.AudioContext = class extends Real {
    createOscillator() {
      const tone = super.createOscillator()
      const set = tone.frequency.setValueAtTime.bind(tone.frequency)
      tone.frequency.setValueAtTime = (hertz, at) => { heard.push(String(Math.round(hertz))); return set(hertz, at) }
      return tone
    }
    createStereoPanner() { heard.push('moves'); return super.createStereoPanner() }
  }
})
const heard = (page: Page) => page.evaluate(() => (window as unknown as { heard: string[] }).heard.join())
const hush = (page: Page) => page.evaluate(() => { (window as unknown as { heard: string[] }).heard.length = 0 })
/** Two answers to one action are kept apart by a moment, which a test would fall short of. */
const pause = (page: Page) => page.waitForTimeout(100)
const moving = (page: Page, control: string) => page.locator(`${control} svg`).evaluate((svg) => svg.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('an icon moves and is heard when the mouse comes, when it is pressed, and by its key', async ({ page }) => {
    await listen(page)
    await start(page)
    await page.click('[data-mode="iso"]')
    await hush(page)
    await page.hover('#light')
    expect(await moving(page, '#light')).toBeGreaterThan(0)
    await expect.poll(() => heard(page)).toContain('moves')
    // It ends what it has begun when the pointer leaves, and then rests.
    await page.mouse.move(600, 300)
    expect(await moving(page, '#light')).toBeGreaterThan(0)
    await expect.poll(() => moving(page, '#light')).toBe(0)
    await hush(page)
    await page.keyboard.press('Space')
    // The button shows at once what it does next, and that icon moves.
    await expect(page.locator('#play')).toHaveAttribute('data-icon', 'play')
    expect(await moving(page, '#play')).toBeGreaterThan(0)
    await expect.poll(() => heard(page)).toContain('587')
  })

  test('icons that nobody can press stay still', async ({ page }) => {
    await start(page)
    await page.evaluate(() => window.app.select('jupiter'))
    await page.locator('#title .glyph svg').first().hover({ force: true })
    expect(await moving(page, '#title .glyph')).toBe(0)
  })
})

test('with reduced motion, a control answers without a motion', async ({ page }) => {
  await listen(page)
  await start(page)
  await page.click('#light')
  expect(await moving(page, '#light')).toBe(0)
  await expect.poll(() => heard(page)).toContain('392,587')
  await pause(page)
  await page.keyboard.press('Escape')
  await expect.poll(() => heard(page)).toContain('587,392')
})

test('on a phone, the list of views is heard when it opens and closes, once each', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await listen(page)
  await start(page)
  await page.focus('#view-button')
  await page.keyboard.press('Enter')
  await expect.poll(() => heard(page)).toBe('392,587')
  await expect(page.locator('#view-button')).toHaveAttribute('aria-expanded', 'true')
  await pause(page)
  await hush(page)
  await page.keyboard.press('Escape')
  await expect(page.locator('#modes')).toBeHidden()
  await expect.poll(() => heard(page)).toMatch(/587,392$/)
  await expect(page.locator('#view-button')).toBeFocused()
  // Escape closed the list and nothing else.
  await expect(page.locator('#menu')).toBeHidden()
  await look(page, 'free')
  await expect(page.locator('#modes')).toBeHidden()
  await expect(page.locator('#view-button')).toHaveAttribute('aria-label', 'View: Free')
  // The list does not stay behind when the window becomes wide.
  await page.click('#view-button')
  await page.setViewportSize({ width: 1200, height: 800 })
  await expect.poll(() => page.locator('#modes').evaluate((el) => el.matches(':popover-open'))).toBe(false)
  await expect(page.locator('[data-mode="top"]')).toBeVisible()
})

test('switches, folds, lists, and the ruler are heard', async ({ page }) => {
  await listen(page)
  await start(page)
  await openMenu(page, 'Options')
  await pause(page)
  await hush(page)
  const names = page.getByRole('switch', { name: 'Names' })
  await names.click()
  await expect.poll(() => heard(page)).toContain('587,392')
  await pause(page)
  await names.click()
  await expect.poll(() => heard(page)).toContain('587,880')
  await pause(page)
  await page.keyboard.press('Escape')
  await pause(page)
  await page.keyboard.press('/')
  await pause(page)
  await hush(page)
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => heard(page)).toContain('1175')
  await page.keyboard.press('Escape')
  await page.locator('#scale .track').focus()
  await pause(page)
  await hush(page)
  await page.keyboard.press('PageUp')
  // One notch, and larger is deeper.
  await expect.poll(() => heard(page)).toMatch(/^\d+$/)
  expect(Number(await heard(page))).toBeLessThan(1175)
})
