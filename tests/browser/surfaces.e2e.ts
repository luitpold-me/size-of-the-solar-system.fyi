import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { brightness, closeMenu, expect, goTo, openMenu, start, test } from './app.ts'
import { lightAt, noonOf } from './light.ts'

test('the largest group of sunspots is where NOAA saw it, and other stars have none', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'sun')
  // The time limit includes the looking. Without a graphics card, the Sun up close takes up to a second for each picture.
  await expect.poll(async () => (await lightAt(page, 'sun', 348, -19, 4)) / (await lightAt(page, 'sun', 348, 40, 4)), { timeout: 60_000 }).toBeLessThan(0.97)
  await goTo(page, 'star-proximacentauri')
  expect((await lightAt(page, 'star-proximacentauri', 348, -19)) / (await lightAt(page, 'star-proximacentauri', 348, 40))).toBeCloseTo(1, 2)
})

test.describe('in a small window', () => {
  // Without a graphics card, Earth’s air takes long to draw.
  test.use({ viewport: { width: 800, height: 300 } })
  test('at midnight the cities of India outshine the bright sand of the Sahara, and stay when night sides are as dark as they are', async ({ page }) => {
    // On some days, the orbit of the ISS would cross the places that are measured.
    await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, orbits: false })))
    await start(page, 'free')
    await goTo(page, 'earth')
    const [india, sahara] = [[78, 26], [15, 23]] as const
    const see = async ([east, north]: readonly [number, number], hour: number) => {
      const noon = await noonOf(page, 'earth')
      await page.evaluate((days) => window.app.setTime(window.app.t + days), ((((noon - east + (hour - 12) * 15) % 360) + 360) % 360) / 360)
      return lightAt(page, 'earth', east, north, 4)
    }
    // The map and the lamps arrive a moment later. The time limit includes the looking, which takes seconds on a slow computer.
    const outshines = (one: typeof india | typeof sahara, other: typeof india | typeof sahara, hour: number) =>
      expect.poll(async () => (await see(one, hour)) / (await see(other, hour)), { timeout: 60_000 }).toBeGreaterThan(1.1)
    await outshines(sahara, india, 12)
    // 1.16 to 1.21, depending on the season. Without the lamps, it would be 0.55.
    await outshines(india, sahara, 0)
    await openMenu(page, 'Settings')
    await page.getByRole('switch', { name: 'Brighten night sides' }).click()
    await closeMenu(page)
    // Without the lamps, this is less than 4.
    expect(await see(india, 0)).toBeGreaterThan(8)
  })
})

test('the dark side of Iapetus leads the way around Saturn', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'iapetus')
  const light: Record<string, number> = {}
  for (const [name, east] of [['leading', 270], ['trailing', 90]] as const) {
    // Turn time until the Sun stands above this side. Its day lasts 79 days.
    const off = (((east - (await noonOf(page, 'iapetus'))) % 360) + 360) % 360
    await page.evaluate((days) => window.app.setTime(window.app.t + days), ((360 - off) / 360) * 79.33)
    const left = Math.abs((((await noonOf(page, 'iapetus')) - east + 540) % 360) - 180)
    expect(left).toBeLessThan(10)
    light[name] = await lightAt(page, 'iapetus', east, 0)
  }
  expect(light.trailing).toBeGreaterThan(light.leading * 1.8)
})

/** Lets time pass until the Sun stands above this longitude of a body that turns once in so many days. */
const shine = async (page: Page, id: BodyId, east: number, days: number) => {
  const off = (((((await noonOf(page, id)) - east) % 360) + 360) % 360) / 360
  await page.evaluate((days) => window.app.setTime(window.app.t + days), off * days)
}

/** How light the floor of Stickney is, 9 km wide on Phobos, while the Sun stands 20 degrees high, compared with noon. */
const stickney = async (page: Page) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, night: false })))
  await start(page, 'free')
  await goTo(page, 'phobos')
  await shine(page, 'phobos', 311, 0.3189)
  const noon = await lightAt(page, 'phobos', 311, 1)
  expect(noon).toBeGreaterThan(40)
  await shine(page, 'phobos', 311 + 70, 0.3189)
  return async () => (await lightAt(page, 'phobos', 311, 1)) / noon
}

test('the largest crater of Phobos lies in the shadow of its own rim while the Sun is low', async ({ page }) => {
  await expect.poll(await stickney(page)).toBeLessThan(0.1)
})

test('a shape that does not arrive says so, and the body stays smooth', async ({ page, quiet }) => {
  await page.route((url) => /shape-phobos[^/]*\.bin$/.test(url.pathname) && !/[?&](url|import)/.test(url.search), (r) => r.fulfill({ status: 500 }))
  // It goes again after some seconds, and on a slow computer, the way there takes longer.
  const said = expect(page.locator('#status')).toHaveText('The shape of Phobos could not be loaded.', { timeout: 60_000 })
  const light = await stickney(page)
  await said
  expect(await light()).toBeGreaterThan(0.4)
  quiet.length = 0
})

test('shapes of bodies left behind make room for others, and come back', async ({ page }) => {
  await page.addInitScript(() => {
    // Two buffers of this size hold the corners of a shape with 512 columns, and which way the ground faces there.
    const SIZE = 513 * 257 * 3 * 4
    // The shadows of a body are a picture as wide as this. Its depth is made in another way, and goes with it.
    const WIDE = 1024
    const [alive, pictures, proto] = [new Set<WebGLBuffer>(), new Set<WebGLTexture>(), WebGL2RenderingContext.prototype]
    const shapes = Object.assign(window, { shapes: { sent: 0, kept: () => [alive.size / 2, pictures.size] } }).shapes
    const [bind, data, remove, bindPicture, store, removePicture] = [proto.bindBuffer, proto.bufferData, proto.deleteBuffer, proto.bindTexture, proto.texStorage2D, proto.deleteTexture]
    let bound: WebGLBuffer | null = null
    let picture: WebGLTexture | null = null
    proto.bindTexture = function (target, texture) { picture = texture; bindPicture.call(this, target, texture) }
    proto.texStorage2D = function (target, levels, format, width, height) {
      if (width === WIDE && height === WIDE) pictures.add(picture!)
      store.call(this, target, levels, format, width, height)
    }
    proto.deleteTexture = function (texture) { pictures.delete(texture!); removePicture.call(this, texture) }
    proto.bindBuffer = function (target, buffer) { bound = buffer; bind.call(this, target, buffer) }
    proto.bufferData = function (this: WebGL2RenderingContext, ...all: unknown[]) {
      if ((all[1] as Float32Array | null)?.byteLength === SIZE) shapes.sent += 1 / 2, alive.add(bound!)
      Reflect.apply(data, this, all)
    } as typeof data
    proto.deleteBuffer = function (buffer) { alive.delete(buffer!); remove.call(this, buffer) }
  })
  const shapes = () => page.evaluate(() => { const { sent, kept } = (window as unknown as { shapes: { sent: number; kept: () => number[] } }).shapes; return { sent, kept: kept() } })
  await start(page, 'free')
  const visited: BodyId[] = ['bennu', 'ryugu', 'itokawa', 'eros', 'phobos', 'vesta', 'mimas', 'bennu']
  for (const [i, id] of visited.entries()) {
    await goTo(page, id)
    await expect.poll(async () => (await shapes()).sent, id).toBe(i + 1)
    await page.waitForTimeout(1100)
  }
  // Four, and the one before if it was still in view a moment ago.
  const [bodies, shadows] = (await shapes()).kept
  expect(bodies).toBeLessThan(6)
  expect(shadows).toBeGreaterThan(3)
  expect(shadows).toBeLessThan(6)
})

for (const [name, width, height, size] of [['a desktop', 1200, 800, 4096], ['a phone', 390, 844, 2048]] as const) {
  test(`${name} loads the small map first, then the one of ${size} pixels, and no other`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const asked: string[] = []
    page.on('request', (r) => { asked.push(...(r.url().match(/(?<=ganymede-)\d+(?=\.webp$)/) ?? [])) })
    await start(page, 'free')
    await goTo(page, 'ganymede')
    await lightAt(page, 'ganymede', 0, 0)
    await expect.poll(() => asked).toEqual(['1024', String(size)])
  })
}

test('only the corners of the picture are darker, and the settings turn that off', async ({ page }) => {
  // Nothing but the bright middle of the Sun, from close up.
  const bright = async () => {
    await page.goto('about:blank')
    await page.goto('/#at=sun&view=free&km=250000&turn=60,10&time=2024-05-30T12:00:00Z&paused&card=sun')
    await page.waitForFunction(() => window.app?.places.length)
    await page.waitForLoadState('networkidle')
    await page.keyboard.press('u')
    await expect(page.locator('#bar')).toBeHidden()
    // The way back lies in one of the corners.
    await page.addStyleTag({ content: '#show { visibility: hidden }' })
    await page.waitForTimeout(500)
    return brightness(page, [[600, 400], [600, 60], [280, 400], [900, 560], [4, 4], [1195, 4], [4, 795], [1195, 795]])
  }
  const faded = await bright()
  await page.evaluate(() => localStorage.setItem('settings', '{"intro":false,"corners":false}'))
  const plain = await bright()
  const share = faded.map((x, i) => x / plain[i])
  expect(Math.min(...plain)).toBeGreaterThan(150)
  for (const x of share.slice(0, 4)) expect(x).toBeGreaterThan(0.96)
  for (const x of share.slice(4)) expect(Math.abs(x - 0.7)).toBeLessThan(0.04)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('no part of the picture is darker, not even below the bar', async ({ page }) => {
    await page.goto('/#at=sun&view=free&km=250000&turn=60,10&time=2024-05-30T12:00:00Z&paused&card=sun')
    await page.waitForFunction(() => window.app?.places.length)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('#dusk')).toBeHidden()
    const all = await brightness(page, [[195, 300], [4, 4], [150, 70], [386, 120], [4, 500]])
    expect(Math.min(...all)).toBeGreaterThan(150)
    expect(Math.min(...all) / Math.max(...all)).toBeGreaterThan(0.93)
  })
})
