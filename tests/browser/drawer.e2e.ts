import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { expect, frames, openDetails, openMenu, openSources, place, start, test, title } from './app.ts'

// On a phone, one box at the lower edge has the name, what is chosen, its details, the menu, and the time.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

const box = (page: Page) => page.locator('#title')
const high = async (page: Page) => (await box(page).boundingBox())!.height
const select = (page: Page, id: BodyId) => page.evaluate((id) => window.app.select(id), id)
/** Only the name is left, and the scale beside it. */
const isLow = (page: Page) => expect.poll(() => high(page)).toBeLessThan(75)
const isUp = (page: Page) => expect.poll(() => high(page)).toBeGreaterThan(120)

/** A finger that goes from one place to another in some steps. */
async function pull(page: Page, from: string, by: number, ends = true) {
  await page.locator(from).first().evaluate(async (el, { by, ends }) => {
    const { left, width, top } = el.getBoundingClientRect()
    const [x, y] = [left + width / 2, top + 10]
    const finger = (type: string, y: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y }))
    // The browser only captures pointers that it knows itself.
    Element.prototype.setPointerCapture = () => {}
    finger('pointerdown', y)
    for (let i = 1; i <= 5; i++) {
      finger('pointermove', y + (by * i) / 5)
      await new Promise(requestAnimationFrame)
    }
    if (ends) finger('pointerup', y + by)
  }, { by, ends })
}

test('it says what is chosen, and only somebody who wants that makes it small', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  await isUp(page)
  await expect(box(page)).toContainText('from Earth. Light needs')
  const [details, ride] = [box(page).getByRole('button', { name: 'Details' }), box(page).getByRole('button', { name: 'Ride the light' })]
  await expect(details).toBeVisible()
  // Neither time nor a touch on space does.
  const before = await high(page)
  await page.waitForTimeout(5000)
  await page.mouse.move(60, 200)
  await page.mouse.down()
  await page.mouse.move(90, 230, { steps: 4 })
  await page.mouse.up()
  await page.waitForTimeout(3000)
  expect(await high(page)).toBe(before)
  await expect(title(page)).toHaveText('Saturn')
  await pull(page, '#title', 90)
  await isLow(page)
  await expect(title(page)).toHaveText('Saturn')
  await expect(details).toBeHidden()
  // The tap does nothing but that, although a button comes out below the finger.
  await title(page).tap()
  await isUp(page)
  await expect(ride).toBeVisible()
  await expect(page.locator('#panel')).toBeHidden()
  // What is chosen next has something to say.
  await pull(page, '#title', 90)
  await isLow(page)
  await select(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await isUp(page)
})

test('it keeps its height while time runs', async ({ page }) => {
  await start(page, 'free')
  for (const width of [390, 411]) {
    await page.setViewportSize({ width, height: 844 })
    for (const [id, name] of [['mars', 'Mars'], ['voyager1', 'Voyager 1']] as [BodyId, string][]) {
      await select(page, id)
      await expect(title(page)).toHaveText(name)
      const before = await high(page)
      // The distance goes through all numbers of digits that it can have.
      for (let i = 0; i < 25; i++) {
        await page.evaluate((i) => window.app.setTime(8000 + i * 31.7), i)
        await frames(page, 2)
        expect(await high(page), `${name}, ${width} px, step ${i}`).toBe(before)
      }
    }
  }
})

test('every box begins with the same line, and its way back is a tab on its edge', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  const line = async (tab: string, name: string) => {
    const at = await page.evaluate(([tab, name]) => {
      const [a, b] = [document.querySelector(tab)!, document.querySelector(name)!]
      const box = a.closest('#title, #panel, #menu, #when')!.getBoundingClientRect()
      const [edge, words] = [a.getBoundingClientRect(), b.getBoundingClientRect()]
      // What a finger meets in the middle of the tab.
      const met = document.elementFromPoint(edge.left + edge.width / 2, edge.top + edge.height / 2)
      return { tab: [edge.left, Math.round(edge.bottom - box.top), edge.height], name: [Math.round(words.left), Math.round(words.top + words.height / 2 - box.top)], font: getComputedStyle(b).fontSize, free: a.contains(met) }
    }, [tab, name])
    expect(at.free, tab).toBe(true)
    return at
  }
  // The ruler folds itself away.
  await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })
  const wanted = await line('#title .back', '#title h1')
  // It covers the thin line of the edge.
  expect(wanted).toMatchObject({ tab: [0, 1, 44], font: '28px' })
  await openDetails(page)
  expect(await line('#panel .close', '#panel h1')).toEqual(wanted)
  await page.locator('#menu-button').tap()
  expect(await line('#menu .close', '#menu h1')).toEqual(wanted)
  await page.getByRole('button', { name: /^Settings/ }).tap()
  expect(await line('#menu .back', '#menu h1')).toEqual(wanted)
  await page.locator('#layers-button').tap()
  expect(await line('#menu .close', '#menu h1')).toEqual(wanted)
  await page.locator('#time-button').tap()
  expect(await line('#when .close', '#when h2')).toEqual(wanted)
  // With the ruler unfolded, the tab stands on that. The search fills the screen, so its button stays inside.
  await page.locator('#when .close').tap()
  await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })
  await page.locator('#scale .flag p').tap()
  await expect(page.locator('#scale.small')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => {
    const el = document.querySelector('#title .back')!
    const { left, top, width, height } = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  })).toBe(true)
  await page.locator('#find-button').tap()
  await expect(page.locator('#search > .close')).toBeInViewport({ ratio: 1 })
})

test('the main actions share rows of two, and one that is left over takes a whole row', async ({ page }) => {
  await start(page, 'free')
  const parts = () => box(page).locator('.act > *').evaluateAll((all) => all.map((el) => { const { left, width, height } = el.getBoundingClientRect(); return [Math.round(left), Math.round(width), height] }))
  const half = (390 - 2 * 16 - 8) / 2
  for (const [id, name] of [['sun', 'Sun'], ['earth', 'Earth'], ['titan', 'Titan'], ['voyager1', 'Voyager 1']] as [BodyId, string][]) {
    await select(page, id)
    await expect(title(page)).toHaveText(name)
    const all = await parts()
    expect(all.length, id).toBe({ sun: 1, titan: 2 }[id as string] ?? 3)
    for (const [i, part] of all.entries()) expect(part, `${id} ${i}`).toEqual([i % 2 ? 16 + half + 8 : 16, i % 2 === 0 && i === all.length - 1 ? 390 - 2 * 16 : half, 44])
  }
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(title(page)).toHaveText('Sunlight to Mars')
  for (const [i, part] of (await parts()).entries()) expect(part, `ride ${i}`).toEqual([i % 2 ? 16 + half + 8 : 16, half, 44])
  // Nothing that looks like a button is higher or lower than these.
  const boxes = (within: string) => page.locator(`${within} :is(.looks, .plain, .go, #time)`).filter({ visible: true }).evaluateAll((all) => all.map((el) => [el.ariaLabel ?? el.textContent, (el as HTMLElement).offsetHeight]))
  // On a ride, nobody can look from elsewhere.
  await select(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await page.locator('#layers-button').tap()
  await expect.poll(() => boxes('#menu')).toEqual([['Look from', 44], ['Hide everything but space', 44]])
  await page.locator('#time-button').tap()
  const all = await boxes('#when')
  expect(all.length).toBeGreaterThan(1)
  for (const [name, height] of all) expect(height, String(name)).toBe(44)
})

test('it has room for two lines, so a shorter text changes nothing', async ({ page }) => {
  await start(page, 'free')
  const box = async (km: number, name: string) => {
    await page.evaluate((km) => window.app.camera.jump(km), km)
    await expect(title(page)).toHaveText(name)
    const lines = await page.locator('#title .far').evaluate((el) => {
      const words = document.createRange()
      words.selectNodeContents(el)
      return Math.round(words.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))
    })
    return { lines, high: await high(page) }
  }
  // Wide enough for the first of them in one line, whatever the browser makes of the letters.
  await page.setViewportSize({ width: 430, height: 844 })
  const [near, far, system] = [await box(6e13, 'Nearest stars'), await box(2e15, 'Stars we can see'), await box(1e10, 'Solar System')]
  expect([near.lines, far.lines]).toEqual([1, 2])
  expect([near.high, system.high]).toEqual([far.high, far.high])
})

for (const [language, name] of [['en', 'Sunlight to Uranus'], ['vi', 'Sao Thiên Vương'], ['de', 'Mit dem Licht zum Uranus']]) {
  test(`on a ride, it keeps its height from the Sun to the end, in ${language}`, async ({ page }) => {
    await page.addInitScript((language) => localStorage.setItem('settings', JSON.stringify({ intro: false, language })), language)
    await page.setViewportSize({ width: 360, height: 700 })
    await start(page, 'free')
    await page.evaluate(() => window.app.startRide('uranus'))
    await expect(title(page)).toContainText(name)
    await frames(page, 4)
    const before = await high(page)
    // Just out of the Sun, 59 minutes and some seconds, and more than an hour.
    for (const days of [0.005, 0.036, 0.03]) {
      await page.evaluate((days) => window.app.setTime(window.app.t + days), days)
      await frames(page, 4)
      expect(await high(page), `${days}`).toBe(before)
    }
  })
}

test('the way back to the middle and the scale are one tab on the edge of the box', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'mars')
  await page.evaluate(() => { const { camera } = window.app; camera.slide(0.5, 0.2, camera.away) })
  const center = page.locator('#center')
  await expect(center).toBeVisible()
  await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })
  const at = async (of: string) => (await page.locator(of).boundingBox())!
  await expect.poll(async () => Math.round((await at('#center')).y + 44 - (await at('#title')).y)).toBe(0)
  const [tab, flag] = [await at('#center'), await at('#scale .flag p')]
  expect([tab.x + tab.width - flag.x, flag.x + flag.width - 390, tab.y - flag.y, tab.height - flag.height].map((x) => Math.abs(Math.round(x)))).toEqual([0, 0, 0, 0])
  // Small, the scale is in the box itself, and only the way back stands on its edge.
  await pull(page, '#title', 80)
  await isLow(page)
  await expect.poll(async () => { const [a, b] = [await at('#center'), await at('#title')]; return [Math.round(a.x + a.width), Math.round(a.y + a.height - b.y)] }).toEqual([390, 0])
  await center.tap()
  await expect(center).toBeHidden()
})

test('each object begins with its details folded, whatever was open before', async ({ page }) => {
  await start(page, 'free')
  const panel = page.locator('#panel')
  const open = () => panel.locator('details[open] > summary').allTextContents()
  await select(page, 'mars')
  await openDetails(page)
  expect(await open()).toEqual([])
  await panel.locator('summary', { hasText: 'What you see here' }).tap()
  await expect.poll(open).toEqual(['What you see here'])
  await select(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  await openDetails(page)
  expect(await open()).toEqual([])
  // Only whoever has asked for all values gets them everywhere.
  const values = panel.locator('summary', { hasText: 'Orbit and rotation' })
  await values.tap()
  await panel.getByRole('button', { name: 'More values' }).tap()
  await expect.poll(open).toEqual(['Orbit and rotation'])
  await select(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await openDetails(page)
  await expect.poll(open).toEqual(['Orbit and rotation'])
})

test('a finger pulls it up to the details, and down again', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await isUp(page)
  const panel = page.locator('#panel')
  await pull(page, '#title', -90)
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('Diameter')
  // First, they leave free what they are about. Another pull brings all of them, and a short one down leads back.
  const top = async () => (await panel.boundingBox())!.y
  await expect.poll(async () => (await top()) / 844).toBeCloseTo(0.64, 1)
  const { y, radius } = await place(page, 'saturn')
  expect(await top()).toBeGreaterThan(y + radius)
  await pull(page, '#panel .body', -90)
  await expect.poll(top).toBeLessThan(300)
  await pull(page, '#panel .body', 60)
  await expect(panel).toBeVisible()
  expect(await top()).toBeLessThan(300)
  await pull(page, '#panel header', 90)
  await expect.poll(async () => (await top()) / 844).toBeCloseTo(0.64, 1)
  // Closed, it is as it was before, and small only after another pull.
  await pull(page, '#panel header', 160)
  await expect(panel).toBeHidden()
  await isUp(page)
  await pull(page, '#title', 90)
  await isLow(page)
  await pull(page, '#title', -90)
  await isUp(page)
  // Too short to be meant, it goes back to its place.
  const before = (await box(page).boundingBox())!
  await pull(page, '#title', 24, false)
  expect((await box(page).boundingBox())!.y - before.y).toBeCloseTo(24, 0)
  await page.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, isPrimary: true, pointerType: 'touch' })))
  await expect.poll(async () => (await box(page).boundingBox())!.y).toBeCloseTo(before.y, 0)
  await pull(page, '#title', 80)
  await isLow(page)
})

test('what somebody scrolls to or unfolds brings up all of the details', async ({ page }) => {
  await start(page, 'free')
  const panel = page.locator('#panel')
  const tall = async () => (await panel.boundingBox())!.height
  const open = async (id: BodyId, name: string) => {
    await select(page, id)
    await expect(title(page)).toHaveText(name)
    await openDetails(page)
    await expect.poll(tall).toBeLessThan(320)
  }
  await open('mars', 'Mars')
  await page.mouse.move(200, 760)
  await page.mouse.wheel(0, 120)
  await expect.poll(tall).toBeGreaterThan(420)
  await open('earth', 'Earth')
  await panel.locator('h1').tap()
  await expect.poll(tall).toBeGreaterThan(420)
  await open('saturn', 'Saturn')
  const part = panel.locator('summary').first()
  await part.focus()
  await page.keyboard.press('Enter')
  await expect.poll(tall).toBeGreaterThan(420)
})

test('a folded part of the details is as high as its line', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'mars')
  await openDetails(page)
  const parts = await page.locator('#panel details').evaluateAll((all) => (all as HTMLDetailsElement[]).map((el) => {
    const line = el.querySelector('summary')!
    return { part: line.textContent!, open: el.open, more: Math.round(el.offsetHeight - line.offsetHeight) }
  }))
  expect(parts.length).toBeGreaterThan(2)
  // Its border is all there is besides.
  for (const { part, ...is } of parts) expect(is, part).toEqual({ open: false, more: 1 })
  // And every value has room beside its name.
  const rows = await page.locator('#panel dl:not(details dl) > div').evaluateAll((all) => all.map((el) => ({ row: el.textContent!, height: el.getBoundingClientRect().height, parts: [...el.children].map((c) => Math.round(c.getBoundingClientRect().width)) })))
  expect(rows.length).toBeGreaterThan(3)
  expect(rows.filter(({ height }) => height > 48)).toEqual([])
})

test('on a phone, the lists of the menu lead back to it', async ({ page }) => {
  await start(page, 'free')
  const [menu, back] = [page.locator('#menu'), page.locator('#panel .close')]
  await openSources(page)
  await expect(page.locator('#panel h1')).toHaveText('Sources')
  // A list is about nothing that is in view, so it takes all the room.
  expect((await page.locator('#panel').boundingBox())!.height).toBeGreaterThan(700)
  await back.tap()
  await expect(menu.locator('h1')).toHaveText('Menu')
  await menu.getByRole('button', { name: /^Ride the light/ }).tap()
  await expect(page.locator('#panel')).toBeVisible()
  await back.tap()
  await expect(menu.locator('h1')).toHaveText('Menu')
  await menu.locator('.close').tap()
  await expect(menu).toBeHidden()
  await expect(title(page)).toHaveText('Solar System')
})

test('the menu and the time can be pulled down, too, and lists still scroll', async ({ page }) => {
  await start(page, 'free')
  for (const [button, sheet] of [['#menu-button', '#menu'], ['#layers-button', '#menu'], ['#time-button', '#when']]) {
    await page.locator(button).tap()
    await expect(page.locator(sheet)).toBeVisible()
    await pull(page, `${sheet} header h1, ${sheet} header h2`, 120)
    await expect(page.locator(sheet), button).toBeHidden()
    await isUp(page)
  }
  // Beside them, a tap happens too easily.
  for (const [button, sheet] of [['#menu-button', '#menu'], ['#time-button', '#when']]) {
    await page.locator(button).tap()
    await expect(page.locator(sheet)).toBeVisible()
    // Right above its edge, between the tab that closes it and the flag.
    await page.touchscreen.tap(195, (await page.locator(sheet).boundingBox())!.y - 12)
    await frames(page, 5)
    await expect(page.locator(sheet), button).toBeVisible()
  }
  await openMenu(page, 'Settings')
  await pull(page, '#menu .body', 200)
  await expect(page.locator('#menu')).toBeVisible()
})

test('by keyboard, a button does the same', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  const grip = box(page).getByRole('button', { name: /^Show (more|less)$/ })
  await expect(grip).toHaveAccessibleName('Show less')
  await grip.focus()
  await page.keyboard.press('Enter')
  await isLow(page)
  await expect(grip).toHaveAccessibleName('Show more')
  await expect(grip).toBeFocused()
  await page.keyboard.press('Enter')
  await isUp(page)
})

test('what is not true or calculated is said for as long as it is there, also in the small box', async ({ page }) => {
  await start(page, 'free')
  await page.keyboard.press('4')
  const far = box(page).locator('.far')
  await expect(far).toContainText('Not true: distances and light.')
  await pull(page, '#title', 90)
  await expect(far).toBeHidden()
  await expect(box(page).locator('.brief')).toHaveText('Not true: distances and light.')
  await expect(box(page).locator('.brief')).toBeVisible()
  // Also while something else is in the place of the box, with the planets still above it.
  for (const button of ['#time-button', '#menu-button']) {
    await page.locator(button).tap()
    await expect(box(page)).toBeHidden()
    await expect(page.locator('#truth')).toHaveText('Not true: distances and light.')
    await expect(page.locator('#truth')).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(box(page).locator('.brief')).toBeVisible()
  await expect(page.locator('#truth')).toBeHidden()
  // Nothing about the row has moved for that.
  await title(page).tap()
  await expect(far).toBeVisible()
  await expect(box(page).locator('.brief')).toBeHidden()
})

test('a ride can be made small, and its arrow leads to where it began', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'mars')
  await box(page).getByRole('button', { name: 'Ride the light' }).tap()
  await expect(title(page)).toHaveText('Sunlight to Mars')
  await expect(box(page)).toContainText(/of 1?\d min/)
  await expect(box(page)).toContainText('Arrives in')
  // All about it is there already.
  await expect(box(page).locator('.details')).toHaveCount(0)
  await box(page).getByRole('button', { name: 'Look ahead' }).tap()
  await expect(box(page).getByRole('button', { name: 'Look back' })).toBeVisible()
  await pull(page, '#title', 120)
  await isLow(page)
  await expect(title(page)).toHaveText('Sunlight to Mars')
  await box(page).getByRole('button', { name: 'End the ride' }).tap()
  await expect(title(page)).toHaveText('Mars')
  // From there, the arrow does not lead back into the light.
  await expect(box(page).locator('.back')).toHaveAccessibleName('Back to Solar System')
})

test('at rest, only icons are left at the upper edge, and a touch brings their words', async ({ page }) => {
  await start(page, 'free')
  const bar = page.locator('#bar')
  await expect(bar).not.toHaveClass(/awake/, { timeout: 15_000 })
  const words = (id: string) => page.locator(`#${id} > :is(small, span)`).evaluate((el) => Number(getComputedStyle(el).opacity))
  for (const id of ['find-button', 'time-button', 'menu-button', 'layers-button']) {
    await expect(page.locator(`#${id} svg`)).toBeVisible()
    await expect.poll(() => words(id), id).toBe(0)
  }
  // Their words were beside the icon just now, so a tap there leads to the search, too.
  const over = (x: number, y: number) => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('#view, #labels, button')?.id, [x, y])
  for (const x of [32, 160]) expect(await over(x, 26)).toBe('find-button')
  expect(await over(160, 80)).toBe('view')
  await page.locator('#layers-button').tap()
  await expect(bar).toHaveClass(/awake/)
  await expect.poll(() => words('find-button')).toBe(1)
  await page.locator('#layers-button').tap()
  // A touch on space calms it at once. Where no name stands today, because that would be a choice.
  const [x, y] = await page.evaluate(() => {
    for (let y = 130; y < 560; y += 20) for (let x = 30; x < 300; x += 20) {
      if ([[-15, 0], [15, 0], [0, -15], [0, 15]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy)?.id === 'view')) return [x, y]
    }
    throw new Error('No empty spot')
  })
  await page.touchscreen.tap(x, y)
  await expect(bar).not.toHaveClass(/awake/, { timeout: 1500 })
})

test('an arrow before the name leads one level out, from wherever somebody has come', async ({ page }) => {
  await start(page, 'free')
  const back = box(page).locator('.back')
  await expect(back).toHaveCount(0)
  await select(page, 'saturn')
  await expect(back).toHaveAccessibleName('Back to Solar System')
  await select(page, 'mars')
  await select(page, 'titan')
  await expect(back).toHaveAccessibleName('Back to Saturn')
  await back.tap()
  await expect(title(page)).toHaveText('Saturn')
  await expect(back).toHaveAccessibleName('Back to Solar System')
  await back.tap()
  await expect(title(page)).toHaveText('Solar System')
  await expect(back).toHaveCount(0)
  // Also from moons that are so far out that the view shows more than the big moons at first, from a border, and from a probe.
  for (const [address, name] of [['carpo', 'Jupiter'], ['ymir', 'Saturn'], ['jupiters-magnetosphere', 'Jupiter']]) {
    await page.goto(`/${address}/`)
    await page.waitForFunction(() => window.app?.complete)
    await expect(back, address).toHaveAccessibleName(`Back to ${name}`)
    await back.tap()
    await expect(title(page)).toHaveText(name)
  }
  await page.evaluate(() => window.app.setTime(3700))
  await select(page, 'cassini')
  await expect(back).toHaveAccessibleName('Back to Saturn')
})

test('at another date, the clock says so, and leads back to today', async ({ page }) => {
  await start(page, 'free')
  const sign = page.locator('#away')
  await expect(sign).toBeHidden()
  await page.evaluate(() => window.app.setTime(-3500))
  await expect(sign).toContainText('Jun 2, 1990')
  // It stands beside the icon that opens all about time, and covers nothing.
  const [a, b] = [(await sign.boundingBox())!, (await page.locator('#time-button').boundingBox())!]
  expect(a.x + a.width).toBeCloseTo(b.x, 0)
  expect(a.y).toBe(b.y)
  await sign.locator('#clock').tap()
  await expect(page.locator('#when')).toBeVisible()
  await expect(sign).toBeHidden()
  await page.locator('#when').getByRole('button', { name: 'Today' }).tap()
  await page.locator('#time-button').tap()
  await expect(page.locator('#when')).toBeHidden()
  await expect(sign).toBeHidden()
})

/** The middle of what the box leaves free, below the bar. */
const middle = (page: Page) => page.evaluate(() => {
  const box = ['#panel', '#menu', '#when', '#title'].map((s) => document.querySelector<HTMLElement>(s)!).find((el) => el.offsetHeight > 0)!
  return (document.querySelector('#bar')!.getBoundingClientRect().bottom + innerHeight - box.offsetHeight) / 2
})

test('what is chosen stands in the middle of the room that the box leaves free', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await expect.poll(() => page.evaluate(() => window.app.camera.travels)).toBe(false)
  const y = async () => (await place(page, 'saturn')).y
  const centered = async (what: string) => {
    await frames(page, 6)
    expect(Math.abs((await place(page, 'saturn')).x - 195), what).toBeLessThan(1)
    expect(Math.abs((await y()) - (await middle(page))), what).toBeLessThan(1)
  }
  await centered('up')
  const up = await y()
  await pull(page, '#title', 90)
  await isLow(page)
  await centered('small')
  expect(await y()).toBeGreaterThan(up + 40)
  // The ruler unfolds under the thumb. That is no reason to move anything.
  const small = await y()
  await page.locator('#scale .flag p').tap()
  await expect(page.locator('#scale.small')).toHaveCount(0)
  await frames(page, 6)
  expect(await y()).toBeCloseTo(small, 0)
  await page.locator('#time-button').tap()
  await centered('the time')
  await page.locator('#time-button').tap()
  await openDetails(page)
  await centered('the first details')
  // What covers nearly everything leaves it where it is.
  const before = await y()
  await openMenu(page, 'Settings')
  await frames(page, 6)
  expect(await y()).toBeCloseTo(before, 0)
})

test('a line of text more or less does not move the view', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'mars')
  await expect.poll(() => page.evaluate(() => window.app.camera.travels)).toBe(false)
  await frames(page, 6)
  const [y, tall] = [(await place(page, 'mars')).y, await high(page)]
  await box(page).locator('.far').evaluate((el) => (el.style.paddingBottom = '22px'))
  await page.evaluate(() => dispatchEvent(new Event('resize')))
  await frames(page, 6)
  expect(await high(page)).toBeCloseTo(tall + 22, 0)
  expect((await place(page, 'mars')).y).toBeCloseTo(y, 0)
})

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  test('the middle moves there in one go, without a jump and without turning back', async ({ page }) => {
    await start(page, 'free')
    await select(page, 'mars')
    await expect.poll(() => page.evaluate(() => window.app.camera.travels), { timeout: 15_000 }).toBe(false)
    await page.waitForTimeout(1500)
    const from = (await place(page, 'mars')).y
    const way = await page.evaluate(async () => {
      const all: number[] = []
      document.querySelector<HTMLElement>('#title .details')!.click()
      for (const end = performance.now() + 2500; performance.now() < end;) {
        await new Promise(requestAnimationFrame)
        all.push(window.app.places.find(({ id }) => id === 'mars')!.y)
      }
      return all
    })
    expect(way.at(-1)).toBeCloseTo(await middle(page), 0)
    expect(from - way.at(-1)!).toBeGreaterThan(50)
    for (const [i, y] of way.entries()) if (i) expect(y).toBeLessThan(way[i - 1] + 0.1)
  })

  test('on a ride, somebody sees the way around from the Sun to what is ahead', async ({ page }) => {
    await start(page, 'free')
    await page.evaluate(() => window.app.startRide('mars'))
    await expect(title(page)).toHaveText('Sunlight to Mars')
    const turned = await page.evaluate(async () => {
      const { camera } = window.app
      const { yaw } = camera
      document.querySelectorAll<HTMLElement>('#title .act > button').forEach((el) => { if (el.textContent === 'Look ahead') el.click() })
      const all: number[] = []
      for (const end = performance.now() + 2500; performance.now() < end;) {
        await new Promise(requestAnimationFrame)
        all.push(Math.abs(Math.atan2(Math.sin(camera.yaw - yaw), Math.cos(camera.yaw - yaw))))
      }
      return all
    })
    expect(turned.at(-1)).toBeCloseTo(Math.PI, 2)
    // Not at once, and never back.
    expect(turned.filter((a) => a > 0.2 && a < 2.9).length).toBeGreaterThan(1)
    for (const [i, a] of turned.entries()) if (i) expect(a).toBeGreaterThan(turned[i - 1] - 0.01)
  })
})

test('a box goes no higher than what it has to show, and leaves no gap below it', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'mars')
  /** Holds it high above its place, and says where its edges are then. */
  const lift = async (from: string, on: string) => {
    const before = (await page.locator(on).boundingBox())!
    await pull(page, from, -900, false)
    const { up, ground } = await page.locator(on).evaluate((el) => {
      const { top, bottom } = el.getBoundingClientRect()
      // What it brings along to stand on.
      const shadow = getComputedStyle(el).boxShadow
      return { up: top, ground: bottom + Math.max(0, ...[...shadow.matchAll(/([\d.]+)px/g)].map(([, px]) => Number(px))) }
    })
    await page.evaluate(() => dispatchEvent(new PointerEvent('pointercancel', { pointerId: 7, isPrimary: true, pointerType: 'touch' })))
    expect(ground, on).toBeGreaterThanOrEqual(844)
    return before.y - up
  }
  // To where the first details begin, and from there to where all of them do.
  expect(await lift('#title', '#title')).toBeCloseTo(0.36 * 844 - (await high(page)), -1)
  await openDetails(page)
  const [half, all] = [(await page.locator('#panel').boundingBox())!.height, await page.locator('#panel').evaluate((el) => { el.classList.add('whole'); const { height } = el.getBoundingClientRect(); el.classList.remove('whole'); return height })]
  expect(await lift('#panel header', '#panel')).toBeCloseTo(all - half, -1)
  await page.locator('#panel .close').tap()
  for (const [button, on] of [['#menu-button', '#menu'], ['#time-button', '#when']]) {
    await page.locator(button).tap()
    expect(await lift(`${on} header`, on), on).toBe(0)
  }
})

test('probes can be switched off, and one that somebody picks is still there', async ({ page }) => {
  await start(page, 'free')
  const seen = () => page.evaluate(() => window.app.places.filter((p) => ['voyager1', 'voyager2', 'pioneer10', 'newhorizons'].includes(p.id)).map((p) => p.id))
  await expect.poll(seen).toContain('voyager1')
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Probes and stations' }).tap()
  await expect.poll(seen).toEqual([])
  await page.locator('#layers-button').tap()
  await select(page, 'voyager1')
  await expect.poll(seen).toEqual(['voyager1'])
})

test('next to what is chosen, everything else steps back', async ({ page }) => {
  await start(page, 'free')
  const aside = () => page.locator('.label.seen.aside').allTextContents()
  await frames(page, 10)
  expect(await aside()).toEqual([])
  await page.evaluate(() => window.app.setTime(9800))
  await select(page, 'jupiter')
  // Far enough away to see other planets, too.
  await page.evaluate(() => window.app.camera.jump(3e9))
  await frames(page, 30)
  expect(await aside()).toContain('Mars')
  expect(await aside()).not.toContain('Sun')
  expect(await aside()).not.toContain('Jupiter')
})

test('nothing in space shines through on top of it', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await frames(page, 20)
  const { x, y, width, height } = (await box(page).boundingBox())!
  const over = await page.evaluate(([x, y, width, height]) => {
    // What only shows does not take part in hit tests, so for this it does.
    document.querySelectorAll<SVGElement>('.leaders, .leaders *').forEach((el) => (el.style.pointerEvents = 'all'))
    const found = new Set<string>()
    for (let i = 1; i < 20; i++) for (let j = 1; j < 10; j++) {
      const el = document.elementFromPoint(x + (width * i) / 20, y + (height * j) / 10)
      if (!el?.closest('#title, #scale')) found.add(el?.id || el?.getAttribute('class') || 'nothing')
    }
    return [...found]
  }, [x, y, width, height])
  expect(over).toEqual([])
})

test('loading the page again shows the map at the same size, whether the box is up or down', async ({ page }) => {
  // So low that the free part is less high than it is wide.
  await page.setViewportSize({ width: 375, height: 553 })
  await start(page)
  await select(page, 'mars')
  await isUp(page)
  const size = () => page.evaluate(() => window.app.camera.height)
  await expect.poll(() => page.evaluate(() => window.app.camera.travels)).toBe(false)
  const before = await size()
  for (let i = 0; i < 2; i++) {
    await pull(page, '#title', 90)
    await isLow(page)
    // Once a second, the view is written down.
    await page.waitForTimeout(1500)
    await page.reload()
    await page.waitForFunction(() => window.app?.complete)
    await expect(title(page)).toHaveText('Mars')
    expect((await size()) / before).toBeCloseTo(1, 2)
  }
})

test('nothing goes away while a finger holds it', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'saturn')
  await isUp(page)
  await pull(page, '#title h1', -60, false)
  await page.waitForTimeout(6000)
  await isUp(page)
  await page.evaluate(() => dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, isPrimary: true, clientY: 0 })))
  await expect(page.locator('#panel')).toBeVisible()
})

test('the box says why a probe is no longer there', async ({ page }) => {
  await start(page, 'free')
  await page.evaluate(() => window.app.setTime((Date.UTC(2017, 8, 14) - Date.UTC(2000, 0, 1, 12)) / 864e5))
  await select(page, 'cassini')
  await expect(title(page)).toHaveText('Cassini')
  // Small, it still has a line for that.
  await pull(page, '#title', 90)
  await isLow(page)
  await page.evaluate(() => window.app.setTime((Date.UTC(2017, 8, 16) - Date.UTC(2000, 0, 1, 12)) / 864e5))
  await expect(box(page).getByText(/burned up/)).toBeVisible()
  await title(page).tap()
  await expect(box(page).getByRole('button', { name: /^Go to/ })).toBeVisible()
  await expect(box(page).getByText(/burned up/)).toBeVisible()
})

test('a ruler that the system has taken the finger from folds up again', async ({ page }) => {
  await start(page, 'free')
  await page.evaluate(() => window.app.setTime(-3500))
  await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })
  await page.locator('#scale .flag p').evaluate((el) => {
    const finger = (type: string) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: 340, clientY: 800 }))
    finger('pointerdown')
    finger('pointercancel')
  })
  await expect(page.locator('#scale.small')).toHaveCount(0)
  await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })
  await expect(page.locator('#away')).toBeVisible()
})

test('a tablet that is turned upright has a name in its drawer', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 700 })
  await start(page, 'free')
  await select(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await expect(async () => {
    await page.keyboard.press('Escape')
    await expect(box(page)).toBeHidden({ timeout: 1000 })
  }).toPass()
  await page.setViewportSize({ width: 700, height: 900 })
  await expect(box(page)).toBeVisible()
  await expect(title(page)).not.toBeEmpty()
})

test('the planets side by side say what is not true there, however somebody gets to them', async ({ page }) => {
  await start(page, 'free')
  const says = box(page).locator('.far', { hasText: 'Not true: distances and light.' })
  await pull(page, '#title', 90)
  await isLow(page)
  await page.keyboard.press('4')
  await expect(says).toBeVisible()
  // Each planet has its name at the edge, so nothing else may stand there.
  for (const id of ['#scale', '#layers-button']) await expect(page.locator(id)).toBeHidden()
  // They stand in the middle all the same, and reach neither the edge nor the names.
  for (const id of ['mercury', 'jupiter', 'neptune'] as const) await expect.poll(async () => Math.round((await place(page, id)).x), { message: id, timeout: 10_000 }).toBe(195)
  await expect.poll(async () => (await place(page, 'saturn')).visible, { timeout: 10_000 }).toBe(true)
  const names = (await page.locator('.label', { hasText: /^Saturn$/ }).boundingBox())!
  // Its bright rings are 2.27 times as wide as the planet.
  expect(195 + 2.27 * (await place(page, 'saturn')).radius).toBeLessThan(names.x)
  await page.keyboard.press('3')
  await expect(says).toBeHidden()
  await expect(page.locator('#layers-button')).toBeVisible()
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^Views and controls/ }).click()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).toHaveText('Sizes')
  await expect(box(page).getByText('Distances and light are not true here.')).toBeVisible()
  await pull(page, '#title', 90)
  await expect(page.locator('body.low')).toHaveCount(1)
  await expect(box(page).locator('.brief')).toBeVisible()
  await title(page).tap()
  for (const id of ['#scale', '#layers-button']) await expect(page.locator(id)).toBeHidden()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('#scale')).toBeVisible()
})

// Pluto at the end of the row takes 6% of its height.
for (const [language, width, most] of [['en', 320, 1.4e6], ['en', 430, 1.13e6], ['vi', 360, 1.25e6], ['vi', 412, 1.13e6], ['de', 360, 1.25e6], ['de', 412, 1.13e6]] as const) {
  test(`the planets side by side are as large as a screen of ${width} px allows, in ${language}`, async ({ page }) => {
    await page.addInitScript((language) => localStorage.setItem('settings', JSON.stringify({ intro: false, language })), language)
    await page.setViewportSize({ width, height: 2 * width })
    await start(page, 'free')
    await page.keyboard.press('4')
    await frames(page, 20)
    // How many km the screen shows from top to bottom, for a screen twice as high as it is wide.
    await expect.poll(() => page.evaluate(() => window.app.camera.height), { timeout: 10_000 }).toBeLessThan(most)
    const saturn = await place(page, 'saturn')
    const name = (await page.locator('.label', { hasText: language === 'vi' ? /^Sao Thổ$/ : /^Saturn$/ }).boundingBox())!
    expect(saturn.x + 2.27 * saturn.radius).toBeLessThan(name.x)
    expect(saturn.x - 2.27 * saturn.radius).toBeGreaterThan(0)
    if (language === 'en') expect(Math.abs(saturn.x - width / 2)).toBeLessThan(1)
  })
}

test('the way back to the middle stays on the screen and on the edge of the box, also where there is little room', async ({ page }) => {
  for (const [width, height] of [[320, 410], [195, 420]]) {
    await page.setViewportSize({ width, height })
    await start(page, 'free')
    await select(page, 'mars')
    await page.evaluate(() => { const { camera } = window.app; camera.slide(0.5, 0.2, camera.away) })
    const center = page.locator('#center')
    await expect(center).toBeVisible()
    // Until the ruler has folded up, where there is one.
    await expect.poll(async () => {
      const [a, b] = [(await center.boundingBox())!, (await box(page).boundingBox())!]
      return [a.x >= 0, Math.round(a.x + a.width), Math.round(a.y + a.height - b.y)]
    }, { timeout: 15_000, message: `${width} x ${height}` }).toEqual([true, width, 0])
    // And it stays there when the ruler that nobody sees folds up.
    await expect(page.locator('#scale.small')).toHaveCount(1, { timeout: 15_000 })
    expect(Math.round((await center.boundingBox())!.x + (await center.boundingBox())!.width)).toBe(width)
  }
})

test('what a layer has to say is in front of the layers', async ({ page }) => {
  await start(page, 'free')
  await select(page, 'earth')
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Satellites' }).tap()
  const status = page.locator('#status')
  await expect(status).toContainText('not how large', { timeout: 20_000 })
  expect(await status.evaluate((el) => {
    const { left, bottom, width } = el.getBoundingClientRect()
    // Messages let every touch through.
    el.parentElement!.style.pointerEvents = el.style.pointerEvents = 'auto'
    return el.contains(document.elementFromPoint(left + width / 2, bottom - 4))
  })).toBe(true)
})

