import type { Page } from '@playwright/test'
import { closeMenu, expect, eyeFrom, frames, goTo, length, look, openDetails, openMenu, place, search, start, sub, test, title } from './app.ts'

// Only Chromium lets a test place real fingers.
test.skip(({ browserName }) => browserName !== 'chromium')
test.use({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })

type Point = [number, number]
/** Moves fingers in a straight line from one set of points to another. */
async function fingers(page: Page, from: Point[], to: Point[], steps = 10) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  await send('touchStart', [from[0]])
  if (from.length > 1) await send('touchStart', from)
  for (let i = 1; i <= steps; i++) {
    await send('touchMove', from.map(([x, y], n) => [x + ((to[n][0] - x) * i) / steps, y + ((to[n][1] - y) * i) / steps]))
    await frames(page, 1)
  }
  await send('touchEnd', [])
  await frames(page)
}

/** Does not wait for frames in between: on a busy computer, a few of them can take longer than there is time for the second tap. */
async function tapTwice(page: Page, [x, y]: Point) {
  const cdp = await page.context().newCDPSession(page)
  for (let i = 0; i < 2; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 0 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await frames(page)
}

/** Goes to a planet and waits until it stands still, in any view. */
/** Until the ruler and the box have folded up by themselves. Then the view takes their room, and what was measured before would be somewhere else. */
const folds = (page: Page) => expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })

async function visit(page: Page, id: 'saturn') {
  await page.evaluate((id) => window.app.select(id), id)
  await folds(page)
  await expect.poll(async () => {
    const before = await place(page, id)
    await frames(page, 4)
    const after = await place(page, id)
    return after.radius > 20 && Math.hypot(after.x - before.x, after.y - before.y, after.radius - before.radius) < 0.01
  }).toBe(true)
}

/** A point far from every dot and name. Where that is depends on the date. */
const emptyPoint = (page: Page) => page.evaluate(() => {
  const names = [...document.querySelectorAll('.label.seen')].map((el) => el.getBoundingClientRect())
  const free = (x: number, y: number) =>
    document.elementFromPoint(x, y)?.id === 'view' &&
    window.app.places.every((p) => !p.visible || Math.hypot(p.x - x, p.y - y) > p.radius + 45) &&
    names.every((b) => x < b.left - 40 || x > b.right + 40 || y < b.top - 25 || y > b.bottom + 25)
  for (let y = 80; y < innerHeight - 200; y += 10) for (let x = 20; x < innerWidth - 20; x += 10) if (free(x, y)) return [x, y] as [number, number]
  throw new Error('There is something everywhere')
})

test('a pinch on the controls never enlarges the page', async ({ page }) => {
  await start(page)
  const zoomed = () => page.evaluate(() => visualViewport!.scale)
  const pinchOn = async (selector: string) => {
    const box = (await page.locator(selector).first().boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await fingers(page, [[x - 15, y], [x + 15, y]], [[x - 120, y], [x + 120, y]])
    expect(await zoomed(), selector).toBe(1)
  }
  for (const s of ['.label:visible', '#time-button', '#layers-button', '#scale .flag p', '#title h1']) await pinchOn(s)
  await page.evaluate(() => window.app.select('earth'))
  await openDetails(page)
  await frames(page, 20)
  await pinchOn('#panel h1')
  await page.locator('#panel .close').tap()
  await page.locator('#menu-button').tap()
  await pinchOn('#menu .body')
})

test('a tap on a planet presses nothing that appears below the finger', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await start(page)
  await page.evaluate(() => addEventListener('click', (e) => { document.body.dataset.hit = (e.target as Element).id }, true))
  for (const id of ['saturn', 'uranus', 'neptune'] as const) {
    await look(page, 'row')
    await frames(page, 20)
    const { x, y } = await place(page, id)
    await fingers(page, [[x, y]], [[x, y]], 0)
    await expect(title(page)).toHaveText(id, { ignoreCase: true })
    await expect(page.locator('body')).toHaveAttribute('data-hit', 'view')
    await page.keyboard.press('h')
    await frames(page)
  }
})

test('one finger turns the free view, a pinch comes closer, two fingers slide and turn', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  const eye = await eyeFrom(page, 'earth')
  await fingers(page, [[80, 250]], [[180, 250]])
  const turned = await eyeFrom(page, 'earth')
  expect(length(turned) / length(eye)).toBeCloseTo(1, 3)
  expect(length(sub(turned, eye)) / length(eye)).toBeGreaterThan(0.1)

  const { x, y } = await place(page, 'earth')
  await fingers(page, [[x - 40, y], [x + 40, y]], [[x - 80, y], [x + 80, y]])
  expect(length(await eyeFrom(page, 'earth')) / length(eye)).toBeLessThan(0.8)

  const before = await place(page, 'earth')
  await fingers(page, [[x - 40, y], [x + 40, y]], [[x - 40, y + 60], [x + 40, y + 60]])
  // The first 14 px only tell what the fingers want.
  expect((await place(page, 'earth')).y - before.y).toBeGreaterThan(30)

  const yaw = () => page.evaluate(() => window.app.camera.yaw)
  const [yaw1, p] = [await yaw(), await place(page, 'earth')]
  await fingers(page, [[p.x - 60, p.y], [p.x + 60, p.y]], [[p.x - 45, p.y - 40], [p.x + 45, p.y + 40]])
  expect(Math.abs((await yaw()) - yaw1)).toBeGreaterThan(0.3)
})

test('fingers that went into empty space and come together bring the Sun back', async ({ page }) => {
  await page.goto('/#at=sun&view=free&km=8e9&turn=-45,25&time=2026-12-24T00:00:00Z&paused')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  // Away from the Sun and everything around it.
  await page.evaluate(() => window.app.camera.look(1.6, 0.9))
  await frames(page)
  const sun = async () => { const { visible } = await place(page, 'sun'); return { visible, far: length(await eyeFrom(page, 'sun')) } }
  const first = await sun()
  expect(first.visible).toBe(false)
  const [near, wide] = [[[170, 300], [220, 300]], [[60, 300], [330, 300]]] as [Point[], Point[]]
  for (let i = 0; i < 4; i++) await fingers(page, near, wide)
  const there = await sun()
  expect(there.visible).toBe(false)
  expect(there.far / first.far).toBeGreaterThan(2)
  for (let i = 0; i < 12 && !(await sun()).visible; i++) await fingers(page, wide, near)
  const back = await sun()
  expect(back.visible).toBe(true)
  expect(back.far).toBeLessThan(there.far * 10)
})

test('a drag that starts on a name moves the map and selects nothing', async ({ page }) => {
  await start(page)
  // Which names find room depends on where the planets are today, and changes with the drag.
  const planet = page.locator('.label:visible', { hasText: /^(Jupiter|Saturn|Uranus|Neptune|Pluto)$/ }).first()
  const box = (await planet.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const sun = await place(page, 'sun')
  await fingers(page, [[x, y]], [[x - 80, y + 40]])
  expect((await place(page, 'sun')).x - sun.x).toBeLessThan(-50)
  await expect(title(page)).toHaveText('Solar System')
  await page.waitForTimeout(400)
  const name = (await planet.textContent())!
  await planet.tap()
  await expect(title(page)).toHaveText(name)
})

test('two fingers do one thing at a time', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'earth')
  await folds(page)
  const now = () => page.evaluate(() => { const { yaw, pitch } = window.app.camera; return { yaw, pitch } })
  const [before, eye, { x, y }] = [await now(), await eyeFrom(page, 'earth'), await place(page, 'earth')]
  // Nobody's fingers come apart without turning a little and moving to one side.
  await fingers(page, [[x - 40, y], [x + 40, y]], [[x - 70, y + 24], [x + 100, y - 10]])
  expect(length(await eyeFrom(page, 'earth')) / length(eye)).toBeLessThan(0.8)
  expect((await now()).yaw).toBeCloseTo(before.yaw, 6)
  expect((await now()).pitch).toBeCloseTo(before.pitch, 6)
  const after = await place(page, 'earth')
  expect(Math.hypot(after.x - x, after.y - y)).toBeLessThan(1)
})

for (const mode of ['top', 'free'] as const) {
  test(`fingers beside the chosen object keep it, in the ${mode} view`, async ({ page }) => {
    await start(page, mode)
    // June 11, 2026, when none of its moons is where the fingers are. One that is would be meant.
    await page.evaluate(() => window.app.setTime(9657.5))
    await visit(page, 'saturn')
    const { x, y, radius } = await place(page, 'saturn')
    // Two fingers that come apart far from it.
    await fingers(page, [[60, y + 150], [110, y + 150]], [[20, y + 150], [180, y + 150]])
    await expect(title(page)).toHaveText('Saturn')
    const after = await place(page, 'saturn')
    expect(after.radius / radius).toBeGreaterThan(1.5)
    expect(Math.hypot(after.x - x, after.y - y)).toBeLessThan(2)
  })
}

for (const mode of ['top', 'free'] as const) {
  test(`a tap beside the chosen object, or on it, lets go of it in the ${mode} view`, async ({ page }) => {
    await start(page, mode)
    const tap = async (at: [number, number]) => fingers(page, [at], [at], 0)
    for (const where of ['beside', 'on it']) {
      await visit(page, 'saturn')
      const { x, y, radius } = await place(page, 'saturn')
      await tap(where === 'beside' ? await emptyPoint(page) : [x, y])
      await expect.poll(() => page.evaluate(() => window.app.chosen), { message: where }).toBe(null)
      // It is still what the view shows, and the box stays as it is.
      await expect(title(page), where).toHaveText('Saturn')
      await expect(page.locator('body'), where).not.toHaveClass(/\blow\b/)
      // The view stays where it is.
      const after = await place(page, 'saturn')
      expect(Math.hypot(after.x - x, after.y - y, after.radius - radius), where).toBeLessThan(2)
    }
    // Another tap chooses it again, and one on something else goes there.
    const { x, y } = await place(page, 'saturn')
    await tap([x, y])
    await expect.poll(() => page.evaluate(() => window.app.chosen)).toBe('saturn')
    // A constellation is no object that could be tapped again.
    await search(page, 'orion')
    await expect(title(page)).toHaveText('Orion')
    await frames(page, 60)
    await tap(await emptyPoint(page))
    await expect(title(page)).not.toHaveText('Orion')
  })
}

test('a tap beside a ride does not end it', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('neptune'))
  await expect(title(page)).toHaveText('Sunlight to Neptune')
  // Until the Sun is no longer all around.
  for (let i = 0; i < 3; i++) await page.locator('#title').getByRole('button', { name: 'Faster' }).tap()
  let beside: Point = [0, 0]
  await expect(async () => { beside = await emptyPoint(page) }).toPass()
  await fingers(page, [beside], [beside], 0)
  await page.waitForTimeout(500)
  await expect(title(page)).toHaveText('Sunlight to Neptune')
})

// On a slow machine, the second tap comes too late.
test('two quick taps come closer, and a single one does not', { tag: '@local' }, async ({ page }) => {
  await start(page)
  await visit(page, 'saturn')
  const { radius } = await place(page, 'saturn')
  const beside = await emptyPoint(page)
  await tapTwice(page, beside)
  await expect.poll(async () => (await place(page, 'saturn')).radius / radius).toBeGreaterThan(1.5)
  // Nothing was let go of, on the object itself neither.
  await page.waitForTimeout(400)
  await expect(title(page)).toHaveText('Saturn')
  const { x, y, radius: closer } = await place(page, 'saturn')
  await tapTwice(page, [x, y])
  await expect.poll(async () => (await place(page, 'saturn')).radius / closer).toBeGreaterThan(1.5)
  await page.waitForTimeout(400)
  await expect(title(page)).toHaveText('Saturn')
  const { radius: now } = await place(page, 'saturn')
  await fingers(page, [beside], [beside], 0)
  await expect.poll(() => page.evaluate(() => window.app.chosen)).toBe(null)
  expect((await place(page, 'saturn')).radius / now).toBeCloseTo(1, 2)
})

test('a button leads back to what somebody has lost', async ({ page }) => {
  const center = page.locator('#center')
  await start(page, 'free')
  await goTo(page, 'saturn')
  await folds(page)
  await expect(center).toBeHidden()
  const [there, eye] = [await place(page, 'saturn'), await eyeFrom(page, 'saturn')]
  await fingers(page, [[80, 250]], [[300, 420]])
  await fingers(page, [[100, 300], [200, 300]], [[180, 460], [280, 460]])
  await expect(center).toBeVisible()
  expect(Math.hypot((await place(page, 'saturn')).x - there.x, (await place(page, 'saturn')).y - there.y)).toBeGreaterThan(80)
  await center.tap()
  await expect(center).toBeHidden()
  await frames(page, 10)
  const [back, eyeNow] = [await place(page, 'saturn'), await eyeFrom(page, 'saturn')]
  expect(Math.hypot(back.x - there.x, back.y - there.y)).toBeLessThan(2)
  expect(length(sub(eyeNow, eye)) / length(eye)).toBeLessThan(0.05)
  // The map has the same way back, and keeps how far somebody has zoomed in.
  await page.keyboard.press('1')
  await visit(page, 'saturn')
  const km = () => page.evaluate(() => window.app.camera.height)
  await fingers(page, [[200, 300]], [[60, 500]])
  await expect(center).toBeVisible()
  const height = await km()
  await center.tap()
  await expect(center).toBeHidden()
  expect((await km()) / height).toBeCloseTo(1, 2)
})

test('beside the planets, every point of the row belongs to the planet at its height', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 661 })
  await start(page)
  const names = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']
  for (const name of names) {
    await look(page, 'row')
    await expect(title(page)).toHaveText('Sizes')
    await frames(page, 20)
    const box = (await page.locator('.label', { hasText: new RegExp(`^${name}$`) }).boundingBox())!
    // Not on the word, but well below its middle, as thumbs do.
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2 + 13)
    await expect(title(page)).toHaveText(name)
  }
  // And the small ones on their own, without hitting their three pixels.
  await look(page, 'row')
  await frames(page, 20)
  const { x, y } = await place(page, 'mars')
  await page.touchscreen.tap(x + 6, y + 6)
  await expect(title(page)).toHaveText('Mars')
})

test('a phone on its side asks to be turned, and a wide window does not', async ({ page }) => {
  await start(page)
  await expect(page.locator('#sideways')).toBeHidden()
  await page.setViewportSize({ width: 800, height: 390 })
  await expect(page.locator('#sideways')).toBeVisible()
  await page.setViewportSize({ width: 1100, height: 800 })
  await expect(page.locator('#sideways')).toBeHidden()
})

test('on a phone, whatever leads somewhere closes the details, which cover everything', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('saturn'))
  await openDetails(page)
  await page.locator('#panel').getByRole('button', { name: 'Send a flash' }).tap()
  await expect(page.locator('#panel')).toBeHidden()
  await expect(title(page)).toHaveText('Flash from Saturn')
})

test('a quick slide with two fingers is no pinch', async ({ page }) => {
  await start(page)
  await visit(page, 'saturn')
  const height = () => page.evaluate(() => window.app.camera.height)
  // Side by side and sideways, the first finger to be told about seems to go away from the other.
  for (const [from, to] of [[[[100, 300], [180, 300]], [[220, 300], [300, 300]]], [[[200, 180], [200, 260]], [[200, 300], [200, 380]]]] as [Point[], Point[]][]) {
    const [before, km] = [await place(page, 'saturn'), await height()]
    await fingers(page, from, to, 3)
    const after = await place(page, 'saturn')
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(60)
    expect((await height()) / km).toBeCloseTo(1, 6)
  }
})

test('fingers that turn first can still zoom a map, and a third one does not end that', async ({ page }) => {
  await start(page)
  await visit(page, 'saturn')
  const height = () => page.evaluate(() => window.app.camera.height)
  const cdp = await page.context().newCDPSession(page)
  const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[], first = 0) => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: first + i })) })
    await frames(page, 1)
  }
  let km = await height()
  await send('touchStart', [[150, 300], [250, 300]])
  for (const y of [290, 280, 268]) await send('touchMove', [[150, 300], [250, y]])
  for (const by of [25, 50, 75, 100]) await send('touchMove', [[150 - by, 300], [250 + by, 268]])
  await send('touchEnd', [])
  await frames(page)
  expect((await height()) / km).toBeLessThan(0.8)

  km = await height()
  await send('touchStart', [[150, 300], [250, 300]])
  await send('touchStart', [[150, 300], [250, 300], [350, 500]])
  // Only the third one is lifted.
  await send('touchEnd', [[350, 500]], 2)
  for (const by of [25, 50, 75]) await send('touchMove', [[150 - by, 300], [250 + by, 300]])
  await send('touchEnd', [])
  await frames(page)
  expect((await height()) / km).toBeLessThan(0.8)
})

test('a pinch on a dot without a name leads to something with a name', async ({ page }) => {
  await start(page)
  // Around the inner planets there are always small ones that find no room for their names.
  await page.evaluate(() => window.app.camera.jump(8e8))
  await frames(page, 20)
  const named = await page.locator('.label.seen').allTextContents()
  const [x, y] = await page.evaluate((named) => {
    const all = window.app.places.filter((p) => p.visible && p.x > 30 && p.x < innerWidth - 30 && p.y > 80 && p.y < innerHeight - 260)
    const isNamed = (id: string) => named.some((name) => name.toLowerCase() === id)
    const bare = all.filter((p) => ['eros', 'itokawa', 'ryugu', 'bennu', 'didymos', 'apophis'].includes(p.id) && !isNamed(p.id))
    // The one farthest from all that have a name.
    const alone = (p: { x: number; y: number }) => Math.min(...all.filter(({ id }) => isNamed(id)).map((o) => Math.hypot(o.x - p.x, o.y - p.y)))
    const [best] = bare.sort((a, b) => alone(b) - alone(a))
    return [best.x, best.y]
  }, named)
  await fingers(page, [[x - 20, y], [x + 20, y]], [[x - 60, y], [x + 60, y]])
  expect(['Solar System', ...named]).toContain(await title(page).textContent())
})

for (const [name, button, sheet] of [['layers', '#layers-button', '#menu'], ['time', '#time-button', '#when']] as const) test(`a tap beside the ${name} neither closes it nor chooses anything`, async ({ page }) => {
  // So high that the Sun, in the middle, has room above the sheet.
  await page.setViewportSize({ width: 390, height: 1700 })
  await start(page)
  await expect(title(page)).toHaveText('Solar System')
  await page.locator(button).tap()
  await expect(page.locator(sheet)).toBeVisible()
  await frames(page, 10)
  const sun = async () => { const { x, y } = await place(page, 'sun'); return [x, y] as const }
  const over = await sun()
  expect(over[1]).toBeLessThan((await page.locator(sheet).boundingBox())!.y - 10)
  await page.touchscreen.tap(...over)
  await page.waitForTimeout(400)
  await expect(page.locator(sheet)).toBeVisible()
  await page.locator(`${sheet} .close`).tap()
  await expect(page.locator(sheet)).toBeHidden()
  await expect(title(page)).toHaveText('Solar System')
  // Now it counts.
  await frames(page, 10)
  await page.touchscreen.tap(...await sun())
  await expect(title(page)).not.toHaveText('Solar System')
})

test('a line between a planet and its name belongs to that planet', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 661 })
  await start(page)
  for (const name of ['Mercury', 'Earth', 'Mars', 'Saturn', 'Neptune']) {
    await look(page, 'row')
    await expect(title(page)).toHaveText('Sizes')
    await frames(page, 20)
    const label = (await page.locator('.label', { hasText: new RegExp(`^${name}$`) }).boundingBox())!
    // The last piece of the line is level with the name.
    await page.touchscreen.tap(label.x - 16, label.y + label.height / 2)
    await expect(title(page)).toHaveText(name)
  }
})

test('from a moon, a button leads to its planet', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 661 })
  await start(page)
  await visit(page, 'saturn')
  await expect(page.locator('#title .up')).toHaveCount(0)
  // From the planet itself, the way back leads there, and a second button would only be in the way.
  await page.evaluate(() => window.app.select('enceladus'))
  await expect(page.locator('#title .back')).toHaveAccessibleName('Back to Saturn')
  await expect(page.locator('#title .up')).toHaveCount(0)
  await page.evaluate(() => window.app.select('mars'))
  await expect(title(page)).toHaveText('Mars')
  await page.evaluate(() => window.app.select('enceladus'))
  await expect(title(page)).toHaveText('Enceladus')
  const up = page.locator('#title').getByRole('button', { name: 'Go to Saturn' })
  await expect(up).toHaveText('Saturn')
  await up.tap()
  await expect(title(page)).toHaveText('Saturn')
})

test('details on a phone close on the way back, and stay when light arrives', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('earth'))
  await frames(page)
  await page.evaluate(() => window.app.select('saturn'))
  await openDetails(page)
  await page.goBack()
  await expect(page.locator('#panel')).toBeHidden()
  await expect(title(page)).toHaveText('Earth')

  await page.evaluate(() => window.app.startRide('moon'))
  await expect(title(page)).toHaveText('Sunlight to the Moon')
  // Somebody reads something else in the meantime.
  await openMenu(page, 'About')
  await page.getByRole('button', { name: 'All sources' }).click()
  await expect(title(page)).toHaveText('Sources')
  await page.evaluate(() => window.app.setTime(window.app.t + 530 / 86400))
  await expect(page.locator('#status')).toContainText('this light reaches the Moon')
  await expect(title(page)).toHaveText('Sources')
  // The arrow leads to where this list was opened, and from there out of the menu.
  await page.locator('#panel .close').tap()
  await expect(page.locator('#menu h1')).toHaveText('About')
  await closeMenu(page)
  await expect(title(page)).toHaveText('Moon')
})

test('the way back to the middle keeps clear of the ruler and of the other buttons', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ language: 'vi', intro: false })))
  await page.setViewportSize({ width: 360, height: 661 })
  await start(page, 'free')
  const center = page.locator('#center')
  // On the narrow one, the third button of a moon goes to a line of its own. On the wide one, all three stand beside this button.
  for (const [id, width] of [['saturn', 360], ['enceladus', 360], ['saturn', 412], ['enceladus', 412]] as const) {
    await page.setViewportSize({ width, height: 661 })
    await goTo(page, id)
    await fingers(page, [[80, 200]], [[300, 320]])
    await expect(center).toBeVisible()
    const box = (await center.boundingBox())!
    for (const other of await page.locator('#title, #scale .flag p, #scale .stop:not(.out), #layers-button').filter({ visible: true }).all()) {
      // Folded up, the ruler has no stops.
      if (await other.evaluate((el) => el.matches('.small .stop'))) continue
      const b = (await other.boundingBox())!
      expect(b.x + b.width <= box.x || b.y + b.height <= box.y || b.y >= box.y + box.height, `${id} at ${width} px: ${await other.textContent()}`).toBe(true)
    }
    expect(await center.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await center.tap()
    await expect(center).toBeHidden()
  }
})

/** Saturn from above, and what has a name around it. Where the moons are depends on the minute. */
async function amongMoons(page: Page) {
  await start(page)
  await visit(page, 'saturn')
  const saturn = await place(page, 'saturn')
  const moons = await page.evaluate(() => {
    const names = new Set([...document.querySelectorAll('.label.seen')].map((el) => el.textContent!.toLowerCase()))
    return window.app.places.filter((p) => p.id !== 'saturn' && names.has(p.id)).map(({ x, y }) => ({ x, y }))
  })
  const free = moons.filter((p) => Math.hypot(p.x - saturn.x, p.y - saturn.y) - saturn.radius > 50 && p.x > 60 && p.x < 330 && p.y > 60 && p.y < 540)
  /** How far a point is from Saturn's edge, and from the closest moon. */
  const from = (x: number, y: number) => ({ edge: Math.hypot(x - saturn.x, y - saturn.y) - saturn.radius, moon: Math.min(...moons.map((p) => Math.hypot(p.x - x, p.y - y))) })
  const spread = async ([x, y]: Point) => {
    await fingers(page, [[x - 20, y], [x + 20, y]], [[x - 50, y], [x + 50, y]])
    await expect(title(page)).toHaveText('Saturn')
    const after = await place(page, 'saturn')
    expect(after.radius / saturn.radius).toBeGreaterThan(1.5)
    return Math.hypot(after.x - saturn.x, after.y - saturn.y)
  }
  return { saturn, free, from, spread }
}

test('fingers between the chosen object and a closer one keep the chosen one', async ({ page }) => {
  const { saturn, free, from, spread } = await amongMoons(page)
  // Closer to a moon than to the planet, which counts as six times as close. No other moon may be right there.
  const between = free.flatMap((p) => [0.6, 0.65, 0.7, 0.55].map((share): Point => {
    const far = Math.hypot(p.x - saturn.x, p.y - saturn.y)
    const at = (saturn.radius + share * (far - saturn.radius)) / far
    return [saturn.x + (p.x - saturn.x) * at, saturn.y + (p.y - saturn.y) * at]
  })).find(([x, y]) => from(x, y).moon < from(x, y).edge && from(x, y).moon > from(x, y).edge / 6 + 4)
  expect(between, 'No point between Saturn and one of its moons').toBeDefined()
  expect(await spread(between!)).toBeLessThan(2)
})

test('fingers right on another object lead there', async ({ page }) => {
  const { free, from, spread } = await amongMoons(page)
  const on = free.find(({ x, y }) => from(x, y).edge > 50)
  expect(on, 'No moon with a name beside Saturn').toBeDefined()
  expect(await spread([on!.x, on!.y])).toBeGreaterThan(20)
})
