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

/** Its sound takes a while to start, and by then the first answer on a slow machine is over. */
const TOO_LATE = 'Firefox is too slow for the first sound there'

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('an icon moves and is heard when the mouse comes, when it is pressed, and by its key', async ({ page }) => {
    await listen(page)
    await start(page)
    // Before the first press, browsers let no page be heard.
    await page.mouse.click(600, 300)
    await pause(page)
    await hush(page)
    await page.hover('#time-button')
    expect(await moving(page, '#time-button')).toBeGreaterThan(0)
    await expect.poll(() => heard(page)).toContain('moves')
    // Once the pointer has left, it comes to rest.
    await page.mouse.move(600, 300)
    await expect.poll(() => moving(page, '#time-button')).toBe(0)
    await page.click('#time-button')
    await pause(page)
    await hush(page)
    await page.keyboard.press('Space')
    // The button shows at once what it does next, and that icon moves.
    await expect(page.locator('#play')).toHaveAttribute('data-icon', 'play')
    expect(await moving(page, '#play')).toBeGreaterThan(0)
    await expect.poll(() => heard(page)).toContain('587')
  })

  test('at both ends of the speeds, slower and faster do nothing and do not answer, but keep the keyboard', async ({ page }) => {
    await listen(page)
    await start(page)
    await page.mouse.click(600, 300)
    await page.click('#time-button')
    const [slower, faster, pace] = [page.locator('#slower'), page.locator('#faster'), page.locator('#moment span')]
    await expect(slower).not.toHaveAttribute('aria-disabled')
    const color = (el: typeof slower) => el.evaluate((el) => getComputedStyle(el).color)
    const white = await color(faster)
    /** Neither by its key, nor below the mouse, nor pressed. */
    const silent = async (button: typeof slower, id: string, key: string, says: string) => {
      await expect(pace).toHaveText(says)
      await expect(button).toHaveAttribute('aria-disabled', 'true')
      await page.mouse.move(600, 300)
      await expect.poll(() => moving(page, id)).toBe(0)
      await page.waitForTimeout(800)
      await hush(page)
      await page.keyboard.press(key)
      expect(await moving(page, id)).toBe(0)
      await button.hover({ force: true })
      expect(await moving(page, id)).toBe(0)
      expect(await color(button)).not.toBe(white)
      await button.click({ force: true })
      expect(await moving(page, id)).toBe(0)
      await pause(page)
      expect(await heard(page)).toBe('')
      await button.focus()
      await page.keyboard.press('Enter')
      await expect(button).toBeFocused()
      await expect(pace).toHaveText(says)
    }
    for (let i = 0; i < 6; i++) await page.keyboard.press('.')
    // The last press that leads somewhere still has its answer, also from the icon.
    await page.waitForTimeout(800)
    await hush(page)
    await page.keyboard.press('.')
    await expect.poll(() => heard(page)).toContain('moves')
    await silent(faster, '#faster', '.', '1 year per second')
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    for (let i = 0; i < 15; i++) await page.keyboard.press(',')
    await expect(faster).not.toHaveAttribute('aria-disabled')
    await page.mouse.move(600, 300)
    await expect.poll(() => color(faster)).toBe(white)
    await silent(slower, '#slower', ',', 'Backward: 1 year per second')
  })

  test('icons that nobody can press stay still', async ({ page }) => {
    await start(page)
    // One in a sentence stands for a button that is elsewhere.
    await page.evaluate(() => window.app.startRide('jupiter'))
    await page.locator('#hint .glyph svg').hover({ force: true })
    expect(await moving(page, '#hint .glyph')).toBe(0)
  })
})

test('with reduced motion, a control answers without a motion', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox' && !!process.env.CI, TOO_LATE)
  await listen(page)
  await start(page)
  await page.click('#layers-button')
  expect(await moving(page, '#layers-button')).toBe(0)
  await expect.poll(() => heard(page)).toContain('392,587')
  await pause(page)
  await page.keyboard.press('Escape')
  await expect.poll(() => heard(page)).toContain('587,392')
})

test('on a phone, the layers are heard when they open and close, once each', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox' && !!process.env.CI, TOO_LATE)
  await page.setViewportSize({ width: 390, height: 800 })
  await listen(page)
  await start(page)
  const [button, looks] = [page.locator('#layers-button'), page.locator('#menu .looks')]
  await button.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => heard(page)).toBe('392,587')
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(looks).toBeVisible()
  await pause(page)
  await hush(page)
  await page.keyboard.press('Escape')
  await expect(looks).toBeHidden()
  await expect.poll(() => heard(page)).toMatch(/587,392$/)
  // Escape closed them and nothing else.
  await expect(button).toBeFocused()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  // The menu has the same place, so one of them gives way to the other, and each button closes what it has opened.
  await button.click()
  await expect(page.locator('#menu h1')).toHaveText('Layers')
  await page.click('#menu-button')
  await expect(page.locator('#menu h1')).toHaveText('Menu')
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await page.click('#menu-button')
  await expect(page.locator('#menu')).toBeHidden()
  // The way to look at space says which one it is.
  await look(page, 'free')
  await button.click()
  await expect(looks.getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'true')
  await expect(looks.getByRole('button', { name: 'From above' })).toHaveAttribute('aria-pressed', 'false')
})

test('switches, folds, lists, and the ruler are heard', async ({ page }) => {
  await listen(page)
  await start(page)
  await openMenu(page, 'Layers')
  await pause(page)
  await hush(page)
  const names = page.getByRole('switch', { name: 'Names and dots' })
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
