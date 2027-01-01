import { test as base, expect, type Page } from '@playwright/test'
import type { Body, BodyId } from '../../src/bodies.ts'
import type { Camera } from '../../src/camera.ts'
import type { Vec3 } from '../../src/ephemeris.ts'
import type { Placement } from '../../src/labels.ts'
import type { Faint } from '../../src/faint.ts'
import type { Sky } from '../../src/sky.ts'
import type { SolarSystem } from '../../src/system.ts'

declare global {
  interface Window {
    /** Only in development, see the end of `start` in main.ts. */
    app: { /** What is playing, and who made it. */ played: string; /** What is chosen, and not only in view. */ chosen: BodyId | null; camera: Camera; system: SolarSystem; sky: Sky; faint: Faint; /** Days since J2000. */ t: number; places: Placement[]; /** Whether the paths of the small moons, asteroids and probes are there too. */ complete: boolean; /** The stars without a name that somebody has come across. Null until their numbers are there. */ met: Body[] | null; belts: { clouds: { at: number }[] }; /** Whether the view is one in which they can be seen. */ satellites: { near: boolean }; /** Whose orbits and paths are in memory. */ lines: string[]; radius(id: BodyId): number; select(id: BodyId): void; startRide(id: BodyId): void; setTime(t: number): void; eye(): Vec3 }
  }
}

export { expect }

/** What browsers remark although all is well. */
const REMARKS = [
  // From Chromium when the processor draws, about how slow it is to read a picture back, which only tests do.
  'GL Driver Message',
  // The rest is from Firefox.
  // About every file that it unpacks itself (`DecompressionStream`), and it unpacks them well.
  'execution of microtasks on this page was reordered',
  // About the single empty pixel that three.js puts where a globe has no shadows of its own.
  'TEXTURE_2D level 0 is incurring lazy initialization',
  // About those shadows. On some devices, their edges may be a little harder.
  'Depth texture comparison requests (e.g. `LINEAR`) Filtering, but behavior is implementation-defined',
  // About Playwright's own part in it.
  'chrome://juggler/',
]
/** A file that does not arrive, in the words of Chromium, WebKit and Firefox, and of the site itself, whose name for it Firefox leaves out. */
const LOST = /Failed to fetch|Load failed|reading the Blob argument|NetworkError|Error in input stream|^JSHandle@object$|^Error(: \S+\.bin)?$/

/** Every test fails on an error or a warning in the console, whatever else it looks at. Music only plays with `test.use({ music: true })`. */
export const test = base.extend<{ quiet: string[]; music: boolean; noMusic: void }>({
  music: [false, { option: true }],
  noMusic: [async ({ page, music }, use) => {
    // It would begin with the first press of nearly every test. Whoever saves data has to ask for it.
    if (!music) await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
    await use()
  }, { auto: true }],
  quiet: [async ({ page }, use) => {
    const heard: string[] = []
    // From when a test goes to another page until that is there, the old one can report the files that no longer arrive. Each browser has its own words, and Firefox none.
    let leaving = false
    const [goto, reload] = [page.goto.bind(page), page.reload.bind(page)]
    page.goto = (...to) => { leaving = true; return goto(...to) }
    page.reload = (...how) => { leaving = true; return reload(...how) }
    page.on('domcontentloaded', () => { leaving = false })
    const hear = (text: string) => {
      if (!REMARKS.some((part) => text.includes(part)) && !(leaving && LOST.test(text))) heard.push(text)
    }
    page.on('pageerror', (e) => hear(e.message))
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) hear(m.text()) })
    await use(heard)
    expect(heard).toEqual([])
  }, { auto: true }],
})

/** Most tests look from above, where things stand still in known places. `first` leaves the view as everybody gets it. */
export async function start(page: Page, mode: 'top' | 'free' | 'iso' | 'first' = 'top') {
  await page.goto('/')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  // Without a key, because the first press is an event of its own.
  if (mode === 'top') await page.evaluate(() => { const { camera } = window.app; camera.restore('top', 0, 0, 2 * camera.tan * Math.hypot(...camera.eye), [0, 0, 0]) })
  else if (mode !== 'first') await page.keyboard.press(mode === 'free' ? '3' : '2')
  await frames(page)
}

/** Let the page draw. Motion is reduced in tests, so most things are in place after a few frames. */
export const frames = (page: Page, count = 8) => page.evaluate(async (n) => {
  for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
}, count)

/** Waits until the details have stopped moving. While a part of them slides open, a button can move away between press and release. */
export const atRest = (page: Page) => page.locator('#panel').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)).then(() => {}))

export async function search(page: Page, name: string) {
  await page.keyboard.press('/')
  await page.keyboard.type(name)
  await page.keyboard.press('Enter')
}

export async function goTo(page: Page, id: BodyId) {
  await page.evaluate((id) => window.app.select(id), id)
  await expect.poll(async () => {
    const before = await eyeFrom(page, id)
    await frames(page, 4)
    return length(sub(await eyeFrom(page, id), before)) / length(before)
    // On a busy computer, a flight takes longer.
  }, { timeout: process.env.CI ? 40_000 : 10_000 }).toBeLessThan(1e-3)
}

/** The eye relative to a body, km. */
export const eyeFrom = (page: Page, id: BodyId) => page.evaluate((id) => {
  const { app } = window
  const [eye, body] = [app.eye(), app.system.position(id, app.t)]
  return eye.map((x, i) => x - body[i]) as Vec3
}, id)

/** Where it is on the screen. What has just been chosen has a place with the next picture. */
export async function place(page: Page, id: BodyId) {
  await page.waitForFunction((id) => window.app.places.some((p) => p.id === id), id)
  return page.evaluate((id) => {
    const { x, y, radius, visible } = window.app.places.find((p) => p.id === id)!
    return { x, y, radius, visible: visible && x > 0 && y > 0 && x < innerWidth && y < innerHeight }
  }, id)
}

export async function drag(page: Page, from: [number, number], to: [number, number], button: 'left' | 'right' = 'left') {
  await page.mouse.move(...from)
  await page.mouse.down({ button })
  await page.mouse.move(...to, { steps: 8 })
  await page.mouse.up({ button })
  await frames(page)
}

/** For each point: the brightest value close to it, 0 to 255. Of blue light, or of red. */
export async function brightness(page: Page, points: [number, number][], red = false) {
  const shot = (await page.screenshot()).toString('base64')
  return page.evaluate(async ({ shot, points, red }) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    g.drawImage(image, 0, 0)
    const { data, width } = g.getImageData(0, 0, image.width, image.height)
    return points.map(([x, y]) => {
      let most = 0
      for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) most = Math.max(most, data[((Math.round(y) + i) * width + Math.round(x) + j) * 4 + (red ? 0 : 2)])
      return most
    })
  }, { shot, points, red })
}

/** How many pixels are clearly yellow. The glow of the galaxy, its lines, and nearly all stars are not. */
export async function yellow(page: Page) {
  const shot = (await page.screenshot()).toString('base64')
  return page.evaluate(async (shot) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
    const g = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    g.drawImage(image, 0, 0)
    const { data } = g.getImageData(0, 0, image.width, image.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 90 && data[i + 1] > 1.7 * data[i + 2]) count++
    return count
  }, shot)
}

/** Opens a part of the menu, or the layers beside it, whatever is open. The music is a part of the settings. */
export async function openMenu(page: Page, part: 'Tours' | 'Music' | 'Settings' | 'Controls' | 'Feedback' | 'About' | 'Layers') {
  const menu = page.locator('#menu')
  if (part === 'Layers') {
    if (!(await menu.locator('.looks').isVisible())) await page.click('#layers-button')
    return
  }
  if (!(await menu.isVisible()) || (await menu.locator('.looks').isVisible())) await page.click('#menu-button')
  if (await menu.locator('.back').isVisible()) await menu.locator('.back').click()
  if (part === 'Music') await menu.locator('[data-section="Settings"]').click()
  await menu.locator(`[data-section="${part}"]`).click()
}

/** The list of all sources, which the menu leads to. */
export async function openSources(page: Page) {
  const menu = page.locator('#menu')
  if (!(await menu.isVisible()) || (await menu.locator('.looks').isVisible())) await page.click('#menu-button')
  await menu.getByRole('button', { name: /^Sources/ }).click()
}

/** Out of the menu, whatever part of it is open. Each press leads one level up. */
export async function closeMenu(page: Page) {
  const menu = page.locator('#menu')
  while (await menu.isVisible()) await page.keyboard.press('Escape')
}

/** The largest words on the screen. While something is open, they are at its top. */
export const title = (page: Page) => page.locator('#panel h1:visible, body:not(:has(#panel h1:visible)) #title h1:visible').first()
/** Picks a way to look at space. The map and the 3D view are among the layers, the sizes in the menu, and the tilted view has only a key. */
export async function look(page: Page, way: 'top' | 'iso' | 'free' | 'row') {
  if (way === 'iso') return page.keyboard.press('2')
  if (way === 'row') {
    await page.click('#menu-button')
    return page.locator('#menu').getByRole('button', { name: 'Compare sizes' }).click()
  }
  await openMenu(page, 'Layers')
  await page.locator(`#menu [data-mode="${way}"]`).click()
  await page.click('#layers-button')
}
/** On a phone, only the name may be left. A tap on it brings its buttons, and they stay until somebody touches space. */
export async function unfold(page: Page) {
  await expect(async () => {
    if (await page.locator('body.low').count()) await page.locator('#title h1').click({ timeout: 2000 })
    await expect(page.locator('body.low')).toHaveCount(0)
  }).toPass({ timeout: 20_000 })
}
/** Opens the details of what the title names. They stay open for what is chosen next. On a wide screen they open by themselves with whatever is chosen. */
export async function openDetails(page: Page) {
  const details = page.locator('#title .details')
  // On a phone, there may be only the name, and a tap on that brings the button.
  await expect(async () => {
    if (await page.locator('#panel').isVisible() && (await details.getAttribute('aria-expanded')) === 'true') return
    if (await page.locator('body.low').count()) await page.locator('#title h1').click({ timeout: 2000 })
    await details.click({ timeout: 5000 })
    await expect(page.locator('#panel')).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 20_000 })
}
export const length = (v: Vec3) => Math.hypot(...v)
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

/** Browsers only hand out the clipboard with permissions that differ between them, so the page gets its own. */
export const listenToClipboard = (page: Page) => page.addInitScript(() => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { document.title = text } } })
})
export async function copyLink(page: Page) {
  await page.keyboard.press('c')
  await expect(page).toHaveTitle(/^http/)
  await expect(page.locator('#status')).toContainText('Link copied')
  return page.title()
}
