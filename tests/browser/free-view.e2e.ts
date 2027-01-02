import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { MAX_HEIGHT } from '../../src/camera.ts'
import { closeMenu, drag, expect, eyeFrom, frames, goTo, length, openDetails, openMenu, place, start, sub, test, title } from './app.ts'

const EARTH = 6378
/** The middle above the ruler, px: a bit to the right because of the words, or beside the details. */
const middle = async (page: Page) => [((await page.locator('#panel').boundingBox())?.x ?? 1200) * 0.55, page.viewportSize()!.height / 2]

test('dragging within the brackets turns around what they mark and keeps the distance', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const [eye, spot] = [await eyeFrom(page, 'earth'), await place(page, 'earth')]
  // In a corner of them, beside the globe.
  const [x, y] = [spot.x - spot.radius * 0.95, spot.y - spot.radius * 0.95]
  await drag(page, [x, y], [x + 120, y])
  const [eye2, spot2] = [await eyeFrom(page, 'earth'), await place(page, 'earth')]
  expect(length(eye2) / length(eye)).toBeCloseTo(1, 3)
  expect(length(sub(eye2, eye)) / length(eye)).toBeGreaterThan(0.2)
  expect(Math.hypot(spot2.x - spot.x, spot2.y - spot.y)).toBeLessThan(1)
})

test('dragging beside what is chosen turns around that spot, and a click there lets go of it', async ({ page }) => {
  await start(page, 'free')
  // Before any space station, whose name comes past here every 92 minutes and would get the click.
  await page.evaluate(() => window.app.setTime(-10000))
  await goTo(page, 'earth')
  const [eye, there] = [await eyeFrom(page, 'earth'), await place(page, 'earth')]
  await drag(page, [100, 300], [220, 300])
  const moved = await place(page, 'earth')
  // Earth moves around the spot, so it leaves its place and its distance changes.
  expect(Math.abs(moved.x - there.x)).toBeGreaterThan(15)
  expect(Math.abs(length(await eyeFrom(page, 'earth')) / length(eye) - 1)).toBeGreaterThan(0.01)
  await expect(title(page)).toHaveText('Earth')
  await openDetails(page)

  const before = await eyeFrom(page, 'earth')
  // The first click closes the details, the next one lets go.
  await page.mouse.click(200, 300)
  await expect(page.locator('#panel')).toBeHidden()
  await expect(title(page)).toHaveText('Earth')
  await page.mouse.click(200, 300)
  await expect(page.locator('#panel')).toBeHidden()
  await frames(page, 20)
  // The view stays where it is, and stays without a name while somebody looks around.
  expect(length(sub(await eyeFrom(page, 'earth'), before)) / length(before)).toBeLessThan(1e-3)
  await drag(page, [200, 300], [230, 300])
  await expect(page.locator('#panel')).toBeHidden()
  // Escape does the same.
  await goTo(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(title(page)).toHaveText('Mars')
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(page.locator('#menu')).toBeHidden()
})

// The point has to be on the next picture within half a second.
test('dragging the whole system turns it around the point under the pointer', { tag: '@local' }, async ({ page }) => {
  await start(page, 'free')
  await frames(page, 30)
  await page.mouse.move(700, 480)
  await page.mouse.down()
  const mark = () => page.evaluate(() => {
    const el = document.querySelector('#pivot')!
    const { left, top, width } = el.getBoundingClientRect()
    return { on: el.classList.contains('on'), x: left + width / 2, y: top + width / 2 }
  })
  for (const x of [740, 800, 860]) {
    await page.mouse.move(x, 440, { steps: 4 })
    await frames(page, 4)
    const m = await mark()
    expect(m.on).toBe(true)
    // The first few pixels only tell a drag from a click.
    expect(Math.hypot(m.x - 700, m.y - 480)).toBeLessThan(8)
  }
  await page.mouse.up()
})

test('the settings reverse the direction of a drag, each axis on its own', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const pose = () => page.evaluate(() => [window.app.camera.yaw, window.app.camera.pitch])
  const turned = async () => {
    const [yaw, pitch] = await pose()
    await drag(page, [200, 200], [300, 240])
    const [yaw2, pitch2] = await pose()
    await drag(page, [300, 240], [200, 200])
    return [Math.sign(yaw2 - yaw), Math.sign(pitch2 - pitch)]
  }
  const reverse = async (name: string) => {
    await openMenu(page, 'Settings')
    await page.getByRole('switch', { name }).click()
    await closeMenu(page)
    await frames(page)
  }
  const normal = await turned()
  expect(normal).toEqual([-1, 1])
  await reverse('Turn the other way')
  expect(await turned()).toEqual([1, -1])
})

test('the wheel goes to the surface and no further, and out again', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const { x, y } = await place(page, 'earth')
  await page.mouse.move(x, y)
  const above = async () => length(await eyeFrom(page, 'earth')) - EARTH
  const before = await above()
  const wheel = async (steps: number, by: number) => {
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, by)
      await frames(page, 1) // otherwise the browser joins them into one
    }
  }
  await wheel(30, -300)
  // The camera stays 5% of the radius above the ground: closer, the maps have no more detail.
  await expect.poll(above).toBeLessThan(EARTH * 0.051)
  expect(await above()).toBeGreaterThan(EARTH * 0.049)
  await wheel(50, 300)
  await expect.poll(above).toBeGreaterThan(before * 2)
})

/** Turns the wheel so many steps, each in a frame of its own, and lets it rest, so that the next turn is a new one. */
async function wheel(page: Page, steps: number, by: number) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, by)
    await frames(page, 1)
  }
  await page.waitForTimeout(300)
}
/** The whole system from an angle, on a date on which the planets always stand the same. */
const EMPTY = '/#at=sun&view=free&km=8e9&turn=-45,25&time=2026-12-24T00:00:00Z&paused'
const isBehind = (page: Page) => page.evaluate(() => { const { app } = window; const { forward } = app.camera.basis(); return app.eye().reduce((sum, x, i) => sum + x * forward[i], 0) > 0 })

for (const [where, x, y] of [['right of', 900, 300], ['above', 640, 120], ['left below', 300, 600]] as const) {
  test(`out of empty space, zooming out leads back on the way in, ${where} the Sun`, async ({ page }) => {
    await page.goto(EMPTY)
    await page.waitForFunction(() => window.app?.places.length && window.app.complete)
    const before = [await eyeFrom(page, 'sun'), await place(page, 'sun')] as const
    await page.mouse.move(x, y)
    await wheel(page, 25, -200)
    // Past everything: the Sun is behind, and there is nothing left to see.
    expect(await isBehind(page)).toBe(true)
    await wheel(page, 25, 200)
    const after = [await eyeFrom(page, 'sun'), await place(page, 'sun')] as const
    expect(length(sub(after[0], before[0])) / length(before[0])).toBeLessThan(1e-6)
    expect(Math.hypot(after[1].x - before[1].x, after[1].y - before[1].y)).toBeLessThan(0.1)
  })
}

test('from a star of a constellation, the way back is the way in', async ({ page }) => {
  await page.goto('/orion/')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await expect(title(page)).toHaveText('Orion')
  await frames(page, 20)
  // In time that stands still, or Earth moves on in the meantime.
  await page.keyboard.press('Space')
  const { x, y } = await place(page, 'star-rigel')
  const home = await eyeFrom(page, 'earth')
  await page.mouse.move(x, y)
  await wheel(page, 8, -200)
  expect(length(await eyeFrom(page, 'sun'))).toBeGreaterThan(1e15)
  await wheel(page, 8, 200)
  expect(length(sub(await eyeFrom(page, 'earth'), home)) / length(home)).toBeLessThan(0.01)
})

test('at the edge of the world, the way back begins at once', async ({ page }) => {
  await start(page, 'free')
  await page.keyboard.press('g')
  await frames(page, 20)
  const far = await eyeFrom(page, 'sgra')
  await page.mouse.move(350, 250)
  await wheel(page, 40, -200)
  // Farther than this nobody gets, and whoever tries has not come any further.
  expect(length(await eyeFrom(page, 'sun')) / MAX_HEIGHT).toBeCloseTo(1, 3)
  // What the wheel has turned in vain counts for nothing, so the way back comes past the start.
  let least = Infinity
  for (let i = 0; i < 60 && least > 0.15; i++) {
    await page.mouse.wheel(0, 100)
    await frames(page, 1)
    least = Math.min(least, length(sub(await eyeFrom(page, 'sgra'), far)) / length(far))
  }
  expect(least).toBeLessThan(0.15)
})

test('after a turn in empty space, zooming out goes straight back, until the Sun is in view', async ({ page }) => {
  await page.goto(EMPTY)
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await page.mouse.move(900, 300)
  await wheel(page, 25, -200)
  await page.keyboard.down('Control')
  await drag(page, [600, 300], [700, 340])
  await page.keyboard.up('Control')
  expect(await isBehind(page)).toBe(true)
  const away = length(await eyeFrom(page, 'sun'))
  await page.mouse.move(500, 300)
  await expect(async () => {
    await wheel(page, 2, 200)
    const { x, y, visible } = await place(page, 'sun')
    expect(visible).toBe(true)
    // Everything draws together where the pointer is.
    expect(Math.hypot(x - 500, y - 300)).toBeLessThan(150)
  }).toPass({ timeout: 20_000 })
  expect(length(await eyeFrom(page, 'sun')) / away).toBeLessThan(100)
})

test('the ruler brings back what is behind the eye, and works for a probe', async ({ page }) => {
  await page.goto(EMPTY)
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await page.mouse.move(900, 300)
  await wheel(page, 12, -200)
  expect(await isBehind(page)).toBe(true)
  const pull = async (dx: number) => {
    const { y } = (await page.locator('#scale').boundingBox())!
    await drag(page, [600, y + 6], [600 + dx, y + 6])
  }
  await pull(60)
  await expect.poll(async () => (await place(page, 'sun')).visible).toBe(true)
  await goTo(page, 'voyager1')
  const far = length(await eyeFrom(page, 'voyager1'))
  await pull(60)
  await expect.poll(async () => length(await eyeFrom(page, 'voyager1')) / far).toBeGreaterThan(3)
  await pull(-120)
  await expect.poll(async () => length(await eyeFrom(page, 'voyager1')) / far).toBeLessThan(0.5)
})

test('the right button slides, Ctrl looks around in place', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const [spot, forward] = [await place(page, 'earth'), await page.evaluate(() => window.app.camera.basis().forward)]
  await drag(page, [spot.x, spot.y], [spot.x + 100, spot.y + 50], 'right')
  const slid = await place(page, 'earth')
  expect(slid.x - spot.x).toBeGreaterThan(60)
  expect(slid.y - spot.y).toBeGreaterThan(30)
  expect(await page.evaluate(() => window.app.camera.basis().forward)).toEqual(forward)

  const eye = await eyeFrom(page, 'earth')
  await page.keyboard.down('Control')
  await drag(page, [200, 200], [300, 200])
  await page.keyboard.up('Control')
  expect(length(sub(await eyeFrom(page, 'earth'), eye)) / length(eye)).toBeLessThan(1e-3)
  expect(await page.evaluate(() => window.app.camera.basis().forward)).not.toEqual(forward)
})

test('keys fly, stop above the ground and travel along with the planet', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const above = async () => length(await eyeFrom(page, 'earth')) - EARTH
  const before = await above()
  await page.keyboard.down('s')
  await expect.poll(above).toBeGreaterThan(before * 1.2)
  await page.keyboard.up('s')
  await page.keyboard.down('w')
  await expect.poll(above, { timeout: process.env.CI ? 60_000 : 15_000 }).toBeLessThan(before / 20)
  await page.keyboard.up('w')
  await frames(page, 30)
  const low = await above()
  expect(low).toBeGreaterThan(EARTH * 0.049)
  for (let i = 0; i < 4; i++) await page.keyboard.press('.') // a day per second: Earth moves 2.6 million km
  await page.waitForTimeout(800)
  expect(Math.abs((await above()) - low)).toBeLessThan(Math.max(50, low))
})

test('arrow keys turn the view and plus comes closer', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'mars')
  const eye = await eyeFrom(page, 'mars')
  await page.locator('#view').click({ position: { x: 5, y: 400 } })
  await page.keyboard.down('ArrowRight')
  await expect.poll(async () => length(sub(await eyeFrom(page, 'mars'), eye)) / length(eye)).toBeGreaterThan(0.2)
  await page.keyboard.up('ArrowRight')
  await frames(page)
  const far = length(await eyeFrom(page, 'mars'))
  expect(far / length(eye)).toBeCloseTo(1, 2)
  await page.keyboard.down('+')
  await expect.poll(async () => length(await eyeFrom(page, 'mars'))).toBeLessThan(far * 0.8)
  await page.keyboard.up('+')
})

test('flying away ends at a limit, and home brings the Sun back to the middle', async ({ page }) => {
  await start(page, 'free')
  await page.keyboard.down('Shift')
  await page.keyboard.down('s')
  await page.waitForTimeout(4000)
  await page.keyboard.up('s')
  await page.keyboard.up('Shift')
  const km = length(await eyeFrom(page, 'sun'))
  expect(km).toBeGreaterThan(1e10)
  expect(km / MAX_HEIGHT).toBeLessThan(1.0001)
  await page.keyboard.press('h')
  await expect.poll(async () => { const { x, y } = await place(page, 'sun'); const [mx, my] = await middle(page); return Math.hypot(x - mx, y - my) }).toBeLessThan(3)
})

test('leaving the free view lands on the body it was with', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'jupiter')
  await page.keyboard.press('1')
  await expect.poll(async () => (await place(page, 'jupiter')).visible).toBe(true)
  expect(await page.evaluate(() => window.app.camera.mode)).toBe('top')
})

test('names of what is behind the ground are hidden', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  await page.keyboard.press('Space')
  // The eye 380 km above the ground, looking at the horizon below which the Sun stands. Earth's center is beside the eye.
  const look = (below: number) => page.evaluate(async (below) => {
    const { app } = window
    const unit = (a: number[]) => a.map((x) => x / Math.hypot(...a))
    const sun = unit(app.system.position('earth', app.t).map((x) => -x))
    const side = unit([-sun[1], sun[0], 0])
    const north = [sun[1] * side[2] - sun[2] * side[1], sun[2] * side[0] - sun[0] * side[2], sun[0] * side[1] - sun[1] * side[0]]
    const angle = (below * Math.PI) / 180
    const up = north.map((x, i) => x * Math.cos(angle) - sun[i] * Math.sin(angle))
    const ahead = unit(sun.map((x, i) => x + up[i] * Math.sin(angle)))
    app.camera.look(Math.atan2(-ahead[1], -ahead[0]), Math.asin(-ahead[2]))
    app.camera.setEye(up.map((x) => x * 6378.14 * 1.06) as [number, number, number])
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
    return app.places.find((p) => p.id === 'sun')!.visible
  }, below)
  expect(await look(5)).toBe(true) // the horizon is 19 degrees down from here
  expect(await look(25)).toBe(false)
})

test('a key held while the view goes elsewhere has no say in it, nor later', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  await page.keyboard.down('+')
  await frames(page, 4)
  await page.keyboard.press('h')
  await frames(page, 30)
  await page.keyboard.up('+')
  const far = length(await eyeFrom(page, 'sun'))
  await drag(page, [600, 600], [612, 600])
  await frames(page, 20)
  expect(length(await eyeFrom(page, 'sun')) / far).toBeCloseTo(1, 2)
})

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('a flight in the free view arrives, and the distance counts along', async ({ page }) => {
    await start(page, 'free')
    await goTo(page, 'earth')
    await page.evaluate(() => window.app.select('neptune'))
    await expect(title(page)).toHaveText('Neptune')
    // The flag only has round numbers, so it is the ruler that counts.
    const ruler = page.locator('#scale .track')
    const first = (await ruler.getAttribute('aria-valuetext'))!
    await expect(ruler).not.toHaveAttribute('aria-valuetext', first)
    await expect(ruler).toHaveAttribute('aria-valuetext', /Neptune/, { timeout: 8000 })
    await expect.poll(async () => { const { x, y } = await place(page, 'neptune'); const [mx, my] = await middle(page); return Math.hypot(x - mx, y - my) }, { timeout: process.env.CI ? 60_000 : 8000 }).toBeLessThan(5)
    await expect.poll(() => page.evaluate(() => window.app.camera.flying)).toBe(true)
  })

  test('a drag glides out and comes to rest', async ({ page }) => {
    await start(page, 'free')
    await goTo(page, 'mars')
    const yaw = () => page.evaluate(() => window.app.camera.yaw)
    const before = await yaw()
    await drag(page, [300, 600], [420, 600])
    await page.waitForTimeout(700)
    const after = await yaw()
    expect(Math.abs(after - before)).toBeGreaterThan(0.2)
    await frames(page, 10)
    expect(await yaw()).toBe(after)
  })
})

test('flying straight away from a planet, the title keeps its name in every picture', async ({ page }) => {
  await page.goto('/#at=earth&view=free&km=60000&turn=60,15&time=2026-12-24T00:00:00Z')
  await page.waitForFunction(() => window.app?.places.length)
  const names = await page.evaluate(async () => {
    const { camera } = window.app
    const names = new Set<string | null>()
    for (let i = 0; i < 120; i++) {
      // Exactly straight ahead, the rounding of the digits decides on which side of 1 the cosine ends up.
      camera.look(1 + i * 0.0137, 0.2 + i * 0.0021)
      const { forward } = camera.basis()
      const km = 80_000 * 1.02 ** i
      camera.setEye([-forward[0] * km, -forward[1] * km, -forward[2] * km])
      await new Promise(requestAnimationFrame)
      names.add(document.querySelector('#panel h1')!.textContent)
    }
    return [...names]
  })
  expect(names).toEqual(['Earth'])
})

/** Opens the free view of something, with its card. */
const lookAt = async (page: Page, id: string, km: number, card = id) => {
  await page.goto('about:blank')
  await page.goto(`/#at=${id}&view=free&km=${km}&turn=20,25&card=${card}`)
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await frames(page, 10)
}
/** How many pixels something moves while so many days pass. */
const moves = async (page: Page, id: BodyId, days: number) => {
  const before = await place(page, id)
  await page.evaluate((days) => window.app.setTime(window.app.t + days), days)
  await frames(page, 6)
  const { x, y } = await place(page, id)
  return Math.hypot(x - before.x, y - before.y)
}

test('what somebody has chosen stays where it is on the screen while time runs', async ({ page }) => {
  // A moon stays with its planet, or everything would swing back and forth.
  for (const [id, km, days, stays, card] of [['mars', 6e7, 60, 'mars', 'mars'], ['earth', 1.5e8, 100, 'earth', 'earth'], ['saturn', 1.5e9, 2000, 'saturn', 'saturn'], ['io', 8e8, 400, 'jupiter', 'io'], ['earth', 1.4e6, 10, 'earth', 'earthfield']] as const) {
    await lookAt(page, id, km, card)
    expect(await moves(page, stays, days * 0.3), card).toBeLessThan(3)
    expect(await moves(page, stays, days), card).toBeLessThan(3)
  }
})

test('from so far out that its orbit is in view, the Sun stands still, and beside the Sun as well', async ({ page }) => {
  for (const id of ['mercury', 'mars'] as const) {
    await lookAt(page, id, 1.2e9)
    expect(await moves(page, 'sun', 40), id).toBeLessThan(3)
    const { x, y } = await place(page, id)
    expect(x > 0 && x < 1200 && y > 0 && y < 800, id).toBe(true)
  }
  // On the way to the Sun with Mars still chosen.
  await lookAt(page, 'mars', 6e7)
  await page.evaluate(() => {
    const { camera, system, t } = window.app
    camera.restore('free', 0.4, 0.4, 5e6, system.position('mars', t).map((x) => -x) as [number, number, number])
  })
  const sun = await place(page, 'sun')
  await page.mouse.move(sun.x, sun.y)
  await page.mouse.wheel(0, -60)
  await frames(page, 20)
  await expect(title(page)).toHaveText('Mars')
  expect(await moves(page, 'sun', 3)).toBeLessThan(3)
})

test('without anything chosen, the view stays with the Sun', async ({ page }) => {
  await page.goto('/#at=sun&view=free&km=2000000000&turn=20,40')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await frames(page, 10)
  const [sun, jupiter] = [await place(page, 'sun'), await place(page, 'jupiter')]
  await page.evaluate(() => window.app.setTime(window.app.t + 700))
  await frames(page, 6)
  const [later, moved] = [await place(page, 'sun'), await place(page, 'jupiter')]
  expect(Math.hypot(later.x - sun.x, later.y - sun.y)).toBeLessThan(2)
  expect(Math.hypot(moved.x - jupiter.x, moved.y - jupiter.y)).toBeGreaterThan(60)
})

test('a map cannot be dragged so far that nothing is left of the galaxy', async ({ page }) => {
  await page.goto('/#at=sun&view=top&km=2000000000000000000&turn=0,90')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await page.addStyleTag({ content: '#labels, #panel { pointer-events: none }' })
  for (let i = 0; i < 8; i++) await drag(page, [1100, 300], [120, 300])
  // The hole is in the middle of the disc, which is 120,000 light-years wide.
  const { x } = await place(page, 'sgra')
  const px = await page.evaluate(() => innerHeight / window.app.camera.height)
  expect(x + 60_000 * 9.4607e12 * px).toBeGreaterThan(0)
  // It still moves.
  await drag(page, [300, 300], [700, 300])
  expect((await place(page, 'sgra')).x).toBeGreaterThan(x + 200)
})

test('nor can it on a phone, where the screen is narrow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#at=sun&view=top&km=2000000000000000000&turn=0,90')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await page.addStyleTag({ content: '#labels, #panel { pointer-events: none }' })
  for (let i = 0; i < 10; i++) await drag(page, [360, 300], [20, 300])
  const { x } = await place(page, 'sgra')
  expect(x + 60_000 * 9.4607e12 * (await page.evaluate(() => innerHeight / window.app.camera.height))).toBeGreaterThan(30)
})
