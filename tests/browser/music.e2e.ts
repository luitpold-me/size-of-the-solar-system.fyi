import type { Page } from '@playwright/test'
import { ALBUMS } from '../../src/albums.ts'
import { closeMenu, expect, frames, openMenu, start, test } from './app.ts'

test.use({ music: true })

/**
 * Puts tones in the place of the music, because not every browser that runs here can play the real files, and notes which
 * ones the page asks for. WebKit loads music past the tools of Playwright, so all of it happens in the page.
 */
async function listen(page: Page, { seconds = 60, missing = [] }: { seconds?: number; missing?: string[] } = {}) {
  const starts = Object.fromEntries(Object.values(ALBUMS).flatMap(({ tracks }) => tracks.map(({ file, from }) => [file, from])))
  await page.addInitScript(({ seconds, missing, starts }) => {
    // One byte for each sample, to keep them small. At half this rate, WebKit on Linux plays only silence, and with two bytes it often fails to begin in the middle.
    const rate = 8000
    const tone = (hertz: number, seconds: number) => {
      const wave = Uint8Array.from({ length: seconds * rate }, (_, i) => 128 + 31 * Math.sin((2 * Math.PI * hertz * i) / rate))
      const head = new DataView(new ArrayBuffer(44))
      const word = (text: string, at: number) => [...text].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)))
      word('RIFF', 0)
      head.setUint32(4, 36 + wave.byteLength, true)
      word('WAVEfmt ', 8)
      head.setUint32(16, 16, true)
      for (const [at, value] of [[20, 1], [22, 1], [32, 1], [34, 8]]) head.setUint16(at, value, true)
      head.setUint32(24, rate, true)
      head.setUint32(28, rate, true)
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
/** Whether it is switched on. The settings have the switch, and M is its key. */
const isOn = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('settings') ?? '{}').music !== false)
const played = (page: Page) => page.evaluate(() => window.app.played)
/** What is playing, and nothing while it is silent. */
const plays = (page: Page, what: string | RegExp) => (typeof what === 'string' ? expect.poll(() => played(page)).toBe(what) : expect.poll(() => played(page)).toMatch(what))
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
  await plays(page, SYSTEM)
  const [first] = await asked()
  await plays(page, titleOf(first))
  await expect.poll(() => loud(page)).toBeGreaterThan(0.05)
  // Close to a planet, and with the whole system in view, it stays.
  await page.keyboard.press('h')
  await page.evaluate(() => window.app.select('neptune'))
  await frames(page, 10)
  expect(await asked()).toEqual([first])

  await page.keyboard.press('g')
  await plays(page, BEYOND)
  const other = (await asked())[1]
  await page.keyboard.press('h')
  await plays(page, titleOf(first))
  // Also where a star fills the screen.
  await page.evaluate(() => window.app.select('star-sirius'))
  await plays(page, titleOf(other))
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
  await plays(page, `${title} by Stellardrone`)
  const at = await page.evaluate((file) => (window as unknown as { audios: Record<string, HTMLMediaElement> }).audios[file].currentTime, file)
  expect(from).toBeGreaterThan(5)
  expect(at).toBeGreaterThanOrEqual(from)
  expect(at).toBeLessThan(from + 8)
})

test('it can be switched off, and stays off', async ({ page }) => {
  const asked = await listen(page)
  await start(page)
  expect(await isOn(page)).toBe(true)
  // On, but still silent: whoever presses this wants to hear it.
  await page.keyboard.press('m')
  expect(await isOn(page)).toBe(true)
  await expect.poll(() => loud(page)).toBeGreaterThan(0.05)
  await page.keyboard.press('m')
  expect(await isOn(page)).toBe(false)
  await expect.poll(() => loud(page)).toBeLessThan(1e-3)
  await plays(page, '')

  await page.reload()
  await page.waitForFunction(() => window.app?.complete)
  expect(await isOn(page)).toBe(false)
  await page.mouse.click(600, 200)
  await page.keyboard.press('g')
  await frames(page, 20)
  expect(await asked()).toEqual([])
  // By keyboard.
  await page.keyboard.press('m')
  expect(await isOn(page)).toBe(true)
  await plays(page, BEYOND)
  await expect.poll(() => loud(page)).toBeGreaterThan(0.05)
})

test('the settings say what is playing, and their switch and the key say the same', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await listen(page)
  await start(page)
  await openMenu(page, 'Settings')
  const [lever, makers] = [page.getByRole('switch', { name: 'Music' }), page.locator('#menu [data-section="Music"]')]
  await expect(lever).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => loud(page)).toBeGreaterThan(0.05)
  await expect.poll(() => played(page)).not.toBe('')
  await expect(makers).toContainText(await played(page))
  // It looks like the switches around it, and stands directly below the one for the music.
  const shape = (el: Element) => {
    const [{ left, right }, { fontSize, minHeight, padding, borderTopWidth }] = [el.getBoundingClientRect(), getComputedStyle(el)]
    return { left, right, fontSize, minHeight, padding, borderTopWidth, small: getComputedStyle(el.querySelector('small')!).fontSize }
  }
  const sounds = page.getByRole('switch', { name: 'Sounds' })
  expect(await makers.evaluate((el) => [el.previousElementSibling!, el.nextElementSibling!].map((el) => el.getAttribute('aria-label')))).toEqual(['Music', 'Sounds'])
  expect(await makers.evaluate(shape)).toEqual(await sounds.evaluate(shape))
  expect(await makers.evaluate((el) => el.firstElementChild!.getBoundingClientRect().left)).toBe(await sounds.evaluate((el) => el.firstElementChild!.getBoundingClientRect().left))
  expect(await makers.locator('.onward').evaluate((el) => el.getBoundingClientRect().right)).toBe(await sounds.locator('i').evaluate((el) => el.getBoundingClientRect().right))
  await lever.click()
  await expect(lever).toHaveAttribute('aria-checked', 'false')
  await expect.poll(() => loud(page)).toBeLessThan(1e-3)
  await expect(makers).toHaveText('Music and its makers')
  await closeMenu(page)
  await page.keyboard.press('m')
  await openMenu(page, 'Settings')
  await expect(lever).toHaveAttribute('aria-checked', 'true')
})

test('whoever saves data has to ask for it', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
  const asked = await listen(page)
  await start(page)
  await page.mouse.click(600, 200)
  await page.keyboard.press('h')
  await frames(page, 20)
  expect(await asked()).toEqual([])
  // It says so, and one press on the switch is enough.
  const lever = page.getByRole('switch', { name: 'Music' })
  await openMenu(page, 'Music')
  await expect(lever).toHaveAttribute('aria-checked', 'false')
  await lever.click()
  await expect(lever).toHaveAttribute('aria-checked', 'true')
  await plays(page, SYSTEM)
  await lever.click()
  await expect(lever).toHaveAttribute('aria-checked', 'false')
  await plays(page, '')
})

test('one track follows the other, and what is missing is skipped', async ({ page, quiet }) => {
  const { tracks } = ALBUMS.system
  // In the order of the album, so that the test knows which one comes second.
  await page.addInitScript(() => { Math.random = () => 0.999 })
  // Longer than the crossfade, or they would rush by.
  const asked = await listen(page, { seconds: 6, missing: [tracks[1].file] })
  await start(page)
  const titles = await page.evaluateHandle(() => {
    const seen: string[] = []
    const look = () => {
      const { played } = window.app
      if (played && played !== seen.at(-1)) seen.push(played)
      requestAnimationFrame(look)
    }
    look()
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
  await plays(page, '')
  // The click lets go of the name of the view, which has a sound of its own.
  await expect.poll(() => loud(page)).toBeLessThan(0.05)
  await expect(page.locator('#status')).toHaveText('The music could not be loaded.')
  // The other album is there, and plays.
  await page.keyboard.press('g')
  await plays(page, BEYOND)
  // Once the files can be reached again, a press is enough.
  await page.evaluate(() => { (window as unknown as { missing: string[] }).missing.length = 0 })
  await page.keyboard.press('h')
  await expect.poll(async () => {
    await page.mouse.click(600, 200)
    return played(page)
  }, { timeout: 12_000 }).toMatch(SYSTEM)
  expect(await isOn(page)).toBe(true)
  // Firefox has its own words for a file that is none.
  quiet.length = 0
})

test('its volume and its credits are in the menu', async ({ page }) => {
  await listen(page)
  await start(page)
  await page.mouse.click(600, 200)
  await openMenu(page, 'Music')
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
