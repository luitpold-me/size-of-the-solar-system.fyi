import type { Page } from '@playwright/test'
import { ALBUMS } from '../../src/albums.ts'
import { expect, frames, openMenu, start, test } from './app.ts'

test.use({ music: true })

/**
 * Puts tones in the place of the music, because not every browser that runs here can play the real files, and notes which
 * ones the page asks for. WebKit loads music past the tools of Playwright, so all of it happens in the page.
 */
async function listen(page: Page, { seconds = 60, missing = [] }: { seconds?: number; missing?: string[] } = {}) {
  const starts = Object.fromEntries(Object.values(ALBUMS).flatMap(({ tracks }) => tracks.map(({ file, from }) => [file, from])))
  await page.addInitScript(({ seconds, missing, starts }) => {
    const rate = 8000
    const tone = (hertz: number, seconds: number) => {
      const wave = Int16Array.from({ length: seconds * rate }, (_, i) => 8000 * Math.sin((2 * Math.PI * hertz * i) / rate))
      const head = new DataView(new ArrayBuffer(44))
      const word = (text: string, at: number) => [...text].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)))
      word('RIFF', 0)
      head.setUint32(4, 36 + wave.byteLength, true)
      word('WAVEfmt ', 8)
      head.setUint32(16, 16, true)
      for (const [at, value] of [[20, 1], [22, 1], [32, 2], [34, 16]]) head.setUint16(at, value, true)
      head.setUint32(24, rate, true)
      head.setUint32(28, rate * 2, true)
      word('data', 36)
      head.setUint32(40, wave.byteLength, true)
      return URL.createObjectURL(new Blob([head, wave], { type: 'audio/wav' }))
    }
    const nothing = URL.createObjectURL(new Blob(['no music'], { type: 'text/plain' }))
    const asked: string[] = []
    const audios: Record<string, HTMLMediaElement> = {}
    const src = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src')!
    Object.defineProperty(HTMLMediaElement.prototype, 'src', { ...src, set(url: string) {
      const [file, start] = url.split('music/')[1].split('#')
      if (!asked.includes(file)) asked.push(file)
      audios[file] = this
      // Each lasts so long from where it starts.
      src.set!.call(this, missing.includes(file) ? nothing : `${tone(file.startsWith('system') ? 220 : 330, starts[file] + seconds)}#${start}`)
    } })
    // Listens in at the way to the speaker.
    const connect = AudioNode.prototype.connect as (...to: unknown[]) => AudioNode
    const ears: AnalyserNode[] = []
    AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) {
      if (to[0] instanceof AudioDestinationNode) {
        const ear = this.context.createAnalyser()
        ears.push(ear)
        connect.call(this, ear)
      }
      return connect.apply(this, to)
    } as typeof AudioNode.prototype.connect
    const loud = () => Math.max(0, ...ears.map((ear) => {
      const wave = new Float32Array(ear.fftSize)
      ear.getFloatTimeDomainData(wave)
      return ear.context.state === 'running' ? Math.max(...wave.map(Math.abs)) : 0
    }))
    Object.assign(window, { asked, audios, loud, missing })
  }, { seconds, missing, starts })
  return () => page.evaluate(() => (window as unknown as { asked: string[] }).asked)
}
const loud = (page: Page) => page.evaluate(() => (window as unknown as { loud(): number }).loud())
const button = (page: Page) => page.getByRole('button', { name: 'Music', exact: true })
const line = (page: Page) => page.locator('#playing')
/** Which track of an album comes first is up to chance. */
const [SYSTEM, BEYOND] = [/^.+ by Stellardrone$/, /^.+ by Chris Zabriskie$/]
const titleOf = (file: string) => Object.values(ALBUMS).flatMap(({ by, tracks }) => tracks.filter((t) => t.file === file).map((t) => `${t.title} by ${by}`))[0]

test('music begins with the first press, and another album plays among the stars', async ({ page }) => {
  const asked = await listen(page)
  await start(page)
  await page.mouse.move(600, 300)
  await frames(page, 30)
  expect(await asked()).toEqual([])
  await page.mouse.click(600, 200)
  await expect(line(page)).toHaveText(SYSTEM)
  const [first] = await asked()
  await expect(line(page)).toHaveText(titleOf(first))
  await expect.poll(() => loud(page)).toBeGreaterThan(0.05)
  // Close to a planet, and with the whole system in view, it stays.
  await page.keyboard.press('h')
  await page.evaluate(() => window.app.select('neptune'))
  await frames(page, 10)
  expect(await asked()).toEqual([first])

  await page.keyboard.press('g')
  await expect(line(page)).toHaveText(BEYOND)
  const other = (await asked())[1]
  await page.keyboard.press('h')
  await expect(line(page)).toHaveText(titleOf(first))
  // Also where a star fills the screen.
  await page.evaluate(() => window.app.select('star-sirius'))
  await expect(line(page)).toHaveText(titleOf(other))
  // Each goes on where it was, so nothing else had to be loaded.
  expect(await asked()).toEqual([first, other])
})

test('a track that begins almost silent is played from where it can be heard', async ({ page }) => {
  // In the order of the album.
  await page.addInitScript(() => { Math.random = () => 0.999 })
  await listen(page)
  await start(page)
  await page.mouse.click(600, 200)
  const [{ file, title, from }] = ALBUMS.system.tracks
  await expect(line(page)).toHaveText(`${title} by Stellardrone`)
  const at = await page.evaluate((file) => (window as unknown as { audios: Record<string, HTMLMediaElement> }).audios[file].currentTime, file)
  expect(from).toBeGreaterThan(5)
  expect(at).toBeGreaterThanOrEqual(from)
  expect(at).toBeLessThan(from + 8)
})

test('it can be switched off, and stays off', async ({ page }) => {
  const asked = await listen(page)
  await start(page)
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  // On, but still silent: whoever presses this wants to hear it.
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => loud(page)).toBeGreaterThan(0.05)
  await button(page).click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => loud(page)).toBeLessThan(1e-3)
  await expect(line(page)).toBeHidden()

  await page.reload()
  await page.waitForFunction(() => window.app?.complete)
  await expect(button(page)).toHaveAttribute('aria-pressed', 'false')
  await page.mouse.click(600, 200)
  await page.keyboard.press('g')
  await frames(page, 20)
  expect(await asked()).toEqual([])
  // By keyboard.
  await page.keyboard.press('m')
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(line(page)).toHaveText(BEYOND)
  await expect.poll(() => loud(page)).toBeGreaterThan(0.05)
})

test('on a phone, the button in the bar and the switch in the menu above it say the same', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await listen(page)
  await start(page)
  await openMenu(page, 'Music')
  const lever = page.getByRole('switch', { name: 'Music' })
  await expect(lever).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => loud(page)).toBeGreaterThan(0.05)
  await button(page).click()
  await expect(lever).toHaveAttribute('aria-checked', 'false')
  await lever.click()
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
})

test('what is playing hangs from the button of the music', async ({ page }) => {
  await listen(page)
  await start(page)
  await page.mouse.click(600, 200)
  await expect(line(page)).toHaveText(SYSTEM)
  const boxes = async () => {
    const [name, at] = await Promise.all([line(page).boundingBox(), button(page).boundingBox()])
    return { name: name!, at: at!, middle: at!.x + at!.width / 2 }
  }
  const wide = await boxes()
  expect(wide.name.y).toBeGreaterThan(wide.at.y + wide.at.height)
  expect(wide.name.y - wide.at.y - wide.at.height).toBeLessThan(24)
  expect(wide.middle - wide.name.x - wide.name.width).toBeCloseTo(14, 0)
  // On a phone the bar is below, so it stands above.
  await page.setViewportSize({ width: 390, height: 780 })
  await frames(page, 20)
  const phone = await boxes()
  expect(phone.name.y + phone.name.height).toBeLessThanOrEqual(phone.at.y + 1)
  expect(phone.name.x).toBeGreaterThanOrEqual(0)
  expect(phone.name.x + phone.name.width).toBeLessThanOrEqual(391)
  // It lies on the ruler and makes room for who needs that.
  await page.mouse.move(60, phone.name.y + 10)
  await page.mouse.down()
  await expect(line(page)).toBeHidden()
  await page.mouse.up()
})

test('whoever saves data has to ask for it', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
  const asked = await listen(page)
  await start(page)
  await page.mouse.click(600, 200)
  await page.keyboard.press('h')
  await frames(page, 20)
  expect(await asked()).toEqual([])
  await button(page).click()
  await expect(line(page)).toHaveText(SYSTEM)
})

test('one track follows the other, and what is missing is skipped', async ({ page, quiet }) => {
  const { tracks } = ALBUMS.system
  // In the order of the album, so that the test knows which one comes second.
  await page.addInitScript(() => { Math.random = () => 0.999 })
  // Longer than the crossfade, or they would rush by.
  const asked = await listen(page, { seconds: 6, missing: [tracks[1].file] })
  await start(page)
  const titles = await line(page).evaluateHandle((el) => {
    const seen: string[] = []
    new MutationObserver(() => el.textContent && el.textContent !== seen.at(-1) && seen.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true })
    return seen
  })
  await page.mouse.click(600, 200)
  await expect.poll(async () => (await titles.jsonValue()).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(3)
  expect((await titles.jsonValue()).slice(0, 3)).toEqual([0, 2, 3].map((i) => `${tracks[i].title} by Stellardrone`))
  // Never more than the next one.
  expect((await asked()).length).toBeLessThanOrEqual(5)
  // Firefox has its own words for a file that is none.
  quiet.length = 0
})

test('an album that is missing stays silent, and the other one plays', async ({ page, quiet }) => {
  const asked = await listen(page, { missing: ALBUMS.system.tracks.map(({ file }) => file) })
  await start(page)
  await page.mouse.click(600, 200)
  await expect.poll(async () => (await asked()).length).toBe(ALBUMS.system.tracks.length)
  await expect(line(page)).toBeHidden()
  expect(await loud(page)).toBeLessThan(0.05)
  await expect(page.locator('#status')).toHaveText('The music could not be loaded.')
  // The other album is there, and plays.
  await page.keyboard.press('g')
  await expect(line(page)).toHaveText(BEYOND)
  // Once the files can be reached again, a press is enough.
  await page.evaluate(() => { (window as unknown as { missing: string[] }).missing.length = 0 })
  await page.keyboard.press('h')
  await expect.poll(async () => {
    await page.mouse.click(600, 200)
    return line(page).textContent()
  }, { timeout: 12_000 }).toMatch(SYSTEM)
  await expect(button(page)).toHaveAttribute('aria-pressed', 'true')
  // Firefox has its own words for a file that is none.
  quiet.length = 0
})

test('its volume and its credits are in the menu', async ({ page }) => {
  await listen(page)
  await start(page)
  await page.mouse.click(600, 200)
  await line(page).click()
  const menu = page.locator('#menu')
  await expect(menu.getByRole('heading', { name: 'Music' })).toBeVisible()
  for (const { title, by, site, tracks } of Object.values(ALBUMS)) {
    await expect(menu).toContainText(`From the album “${title}” by ${by}`)
    for (const t of tracks) await expect(menu).toContainText(`“${t.title}” by ${by}`)
    await expect(menu.locator(`a[href^="${site}"]`).first()).toBeVisible()
  }
  await expect(menu.getByRole('link', { name: 'Creative Commons Attribution 4.0' })).toHaveCount(2)

  const slider = menu.getByRole('slider', { name: 'Volume' })
  await expect(slider).toHaveValue('0.35')
  await expect.poll(() => loud(page)).toBeGreaterThan(0.07)
  await slider.focus()
  await page.keyboard.press('Home')
  await expect.poll(() => loud(page)).toBeLessThan(1e-3)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveValue('0.2')
  await page.reload()
  await page.waitForFunction(() => window.app?.complete)
  await openMenu(page, 'Music')
  await expect(slider).toHaveValue('0.2')
})
