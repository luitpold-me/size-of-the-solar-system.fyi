import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { atRest, copyLink, expect, frames, listenToClipboard, openDetails, openMenu, place, start, test, title } from './app.ts'

const clock = (page: Page) => page.locator('#clock')
const moments = (page: Page) => page.getByText('Moments of its flight')
const now = (page: Page) => page.evaluate(() => window.app.t)
const distance = (page: Page, a: BodyId, b: BodyId) => page.evaluate(([a, b]) => window.app.system.distance(a, b, window.app.t), [a, b] as const)
const NEPTUNE = /Passes Neptune/

async function tour(page: Page, name: string) {
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name }).click()
}
const goTo = async (page: Page, id: BodyId) => {
  await page.evaluate((id) => window.app.select(id), id)
  await frames(page)
}
const back = (page: Page) => page.getByRole('button', { name: 'Back', exact: true })
const stop = (page: Page) => page.locator('#panel .count')
const toTour = (page: Page) => page.getByRole('button', { name: 'Back to the tour' })
const next = (page: Page) => page.getByRole('button', { name: 'Next' })

test('a moment on the card of a probe leads to that place and date', async ({ page }) => {
  await start(page)
  await goTo(page, 'voyager2')
  await openDetails(page)
  await expect(page.getByRole('button', { name: NEPTUNE })).toBeHidden()
  await moments(page).click()
  await expect(page.locator('#panel .pick')).toHaveCount(8)
  await page.getByRole('button', { name: NEPTUNE }).focus()
  await page.keyboard.press('Enter')
  // With reduced motion, time stands still at the moment itself.
  await expect(clock(page)).toContainText('Aug 25, 1989, 03:55')
  await expect(clock(page)).toContainText('Paused')
  expect(await distance(page, 'voyager2', 'neptune')).toBeLessThan(29300)
  await expect.poll(async () => (await place(page, 'voyager2')).visible && (await place(page, 'neptune')).visible).toBe(true)
  // The card stays, with the list open and the focus on the button.
  await expect(title(page)).toHaveText('Voyager 2')
  await expect(page.getByRole('button', { name: NEPTUNE })).toBeFocused()
  await page.getByRole('button', { name: /Leaves Earth/ }).click()
  await expect(clock(page)).toContainText('Aug 20, 1977')
  await expect.poll(async () => (await place(page, 'earth')).visible).toBe(true)
})

test.describe('in motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  // Without a measured mass, the camera must not leave with the probe.
  for (const [passed, id] of [['Pluto', 'pluto'], ['Arrokoth', 'arrokoth']] as const) test(`New Horizons flies past, and the camera stays with ${passed}`, async ({ page }) => {
    // On the flat map, nothing travels.
    await start(page, 'free')
    await goTo(page, 'newhorizons')
    await openDetails(page)
    await moments(page).click()
    await page.getByRole('button', { name: `Passes ${passed}` }).click()
    // Time stands still until the camera has arrived. The probe is there a few seconds later, so nobody may look away for long.
    const often = { intervals: [100] }
    const begun = await now(page)
    await expect.poll(async () => (await now(page)) - begun, often).not.toBe(0)
    const started = await now(page)
    await expect.poll(async () => (await now(page)) - started, often).toBeGreaterThan(0)
    const [body, probe] = [await place(page, id), await place(page, 'newhorizons')]
    const least = await distance(page, 'newhorizons', id)
    // Both come closer first, and then part.
    await expect.poll(async () => (await distance(page, 'newhorizons', id)) / least, { timeout: 20_000 }).toBeLessThan(0.8)
    await expect.poll(async () => (await distance(page, 'newhorizons', id)) / least, { timeout: 20_000 }).toBeGreaterThan(0.9)
    const [still, moved] = [await place(page, id), await place(page, 'newhorizons')]
    expect(Math.hypot(still.x - body.x, still.y - body.y)).toBeLessThan(5)
    expect(Math.hypot(moved.x - probe.x, moved.y - probe.y)).toBeGreaterThan(100)
  })
})

test('what comes after JPL’s data was made is called planned', async ({ page }) => {
  await start(page)
  await goTo(page, 'juice')
  await openDetails(page)
  await moments(page).click()
  await expect(page.getByRole('button', { name: /Passes Venus/ })).not.toContainText('planned')
  await expect(page.getByRole('button', { name: /third time/ })).toContainText('planned, within')
  await goTo(page, 'jupiter')
  await expect(moments(page)).toHaveCount(0)
})

test('a tour goes from stop to stop by keyboard, and ends at the whole system', async ({ page, browserName }) => {
  await start(page)
  await tour(page, 'How big is it?')
  await expect(title(page)).toHaveText('Earth and the Moon')
  await expect(stop(page)).toHaveText('1 of 8')
  await expect(page.locator('#panel')).toBeFocused()
  await expect(back(page)).toBeDisabled()
  // Safari only stops at buttons with Option, or after a change of its settings.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  if (!(await next(page).evaluate((el) => el === document.activeElement))) await next(page).focus()
  for (const name of ['The Sun', 'Jupiter', 'Neptune', 'Up and down', 'Voyager 1', 'The heliosphere', 'The Oort cloud']) {
    await page.keyboard.press('Enter')
    await expect(title(page)).toHaveText(name)
    await expect(page.locator('#panel .go')).toBeFocused()
  }
  await expect(page.locator('.label', { hasText: 'Oort cloud' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Solar System')
  await expect(page.locator('#hint')).toHaveText('More tours are in the menu.')
  await expect.poll(async () => (await place(page, 'neptune')).visible).toBe(true)
})

test('the tour of the controls shows every view, points at what it explains, and can be left for a while', async ({ page }) => {
  await start(page)
  await tour(page, 'Views and controls')
  const framed = () => page.locator('.here').evaluateAll((all) => all.filter((el) => (el as HTMLElement).offsetWidth).map((el) => el.closest('[id]')!.id))
  const mode = () => page.evaluate(() => window.app.camera.mode)
  const stops: [string, string, string[]][] = [
    ['Names and dots', 'free', []], ['Moving around', 'free', []], ['Layers', 'top', ['layers-button']], ['Sizes', 'row', ['menu-button']],
    ['The scale', 'free', ['scale']], ['Time', 'free', ['time-button']], ['Light', 'free', []], ['Search and menu', 'free', ['find-button', 'menu-button']],
  ]
  for (const [i, [name, way, controls]] of stops.entries()) {
    await expect(title(page)).toHaveText(name)
    await expect(stop(page)).toHaveText(`${i + 1} of 8`)
    await expect.poll(mode).toBe(way)
    await expect.poll(framed).toEqual(controls)
    if (i < 7) await next(page).click()
  }
  // Back through all of them, also with the browser.
  await back(page).click()
  await expect(title(page)).toHaveText('Light')
  await page.goBack()
  await expect(title(page)).toHaveText('Search and menu')
  // The planets side by side have a stop here, so they do not end the tour.
  await page.keyboard.press('4')
  await expect(title(page)).toHaveText('Sizes')
  await expect(stop(page)).toHaveText('4 of 8')
  await goTo(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await expect.poll(framed).toEqual([])
  await toTour(page).click()
  await expect(title(page)).toHaveText('Sizes')
  await expect.poll(mode).toBe('row')
  await page.getByRole('button', { name: 'End the tour' }).click()
  await expect(stop(page)).toHaveCount(0)
  await expect.poll(framed).toEqual([])
  // Everything is as it was before the tour.
  await expect(title(page)).toHaveText('Solar System')
  await expect.poll(mode).toBe('top')
})

test('the stop about sizes stays with the planets side by side', async ({ page }) => {
  await start(page)
  await tour(page, 'Views and controls')
  const mode = () => page.evaluate(() => window.app.camera.mode)
  const again = page.getByRole('button', { name: 'Back to the tour' })
  // Before the menu has closed, keys belong to it.
  await expect(title(page)).toHaveText('Names and dots')
  await expect(page.locator('#menu')).toBeHidden()
  for (const [key, way] of [['1', 'top'], ['2', 'iso'], ['3', 'free'], ['4', 'free'], ['h', 'free']]) {
    if (await again.count()) await again.click()
    else await page.keyboard.press('4')
    await expect(title(page)).toHaveText('Sizes')
    await expect(stop(page)).toHaveText('4 of 8')
    await page.keyboard.press(key)
    await expect.poll(mode).toBe(way)
    await expect(title(page)).not.toHaveText('Sizes')
    await expect(page.locator('.here')).toHaveCount(0)
    await expect(again).toBeVisible()
  }
  await again.click()
  await page.keyboard.press('Escape')
  await expect(stop(page)).toHaveCount(0)
  await expect.poll(mode).toBe('top')
  await expect(page.getByRole('button', { name: 'Take a tour' })).toBeVisible()
})

test('a stop shows only what its text is about', async ({ page }) => {
  // For a day or so in each month, the Moon is behind the words, and then it has no name.
  await page.clock.setSystemTime(new Date('2026-12-24T12:00:00Z'))
  await start(page)
  const shown = () => page.locator('.label.seen').allTextContents()
  // For now: what happened when this does not start, which it sometimes does not in Chromium on GitHub.
  await page.evaluate(() => {
    const log: string[] = []
    Object.assign(window, { log })
    const note = (what: string) => log.push(`${Math.round(performance.now())} ${what}`)
    for (const type of ['pointerdown', 'pointerup', 'click', 'close', 'cancel', 'toggle', 'popstate', 'hashchange', 'keydown', 'focusin', 'resize']) addEventListener(type, (e) => note(`${type} ${e.target instanceof Element ? `${e.target.tagName}#${e.target.id}.${e.target.className} ${e.target.textContent.slice(0, 20)}` : ''}`), true)
    let last = performance.now()
    const step = () => {
      const now = performance.now()
      if (now - last > 700) note(`no picture for ${Math.round(now - last)}`)
      last = now
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    new MutationObserver(() => note(`title ${document.querySelector('#panel h1')!.textContent}`)).observe(document.querySelector('#panel header')!, { childList: true, subtree: true, characterData: true })
  })
  await tour(page, 'How big is it?')
  try { await expect(title(page)).toHaveText('Earth and the Moon') }
  catch (e) {
    console.log('TOUR', await page.evaluate(() => JSON.stringify([(window as any).log, (document.querySelector('#menu') as HTMLDialogElement).open, document.body.className, location.href, history.state, document.querySelector('#messages')!.textContent, document.querySelector('#panel')!.textContent.slice(0, 200), window.app.t, Date.now(), performance.now()])))
    throw e
  }
  await frames(page, 20)
  console.log('TOUR ok', await page.evaluate(() => JSON.stringify((window as any).log)))
  await expect.poll(async () => (await shown()).sort()).toEqual(['Earth', 'Moon'])
  await next(page).click()
  await expect(title(page)).toHaveText('The Sun')
  await frames(page, 20)
  const names = await shown()
  expect(names).toEqual(expect.arrayContaining(['Mercury', 'Venus', 'Earth', 'Sun']))
  for (const other of [/magnetosphere/i, /Solar Orbiter/, /Parker/, /Juice/, /Ulysses/]) expect(names.join()).not.toMatch(other)
})

test('the tour with Voyager 2 travels through time, and waits while another card is open', async ({ page }) => {
  await start(page)
  await tour(page, 'Four planets')
  await expect(clock(page)).toContainText('Aug 20, 1977')
  await next(page).click()
  await expect(clock(page)).toContainText('Jul 9, 1979, 22:29')
  await goTo(page, 'io')
  await expect(title(page)).toHaveText('Io')
  await toTour(page).click()
  await expect(title(page)).toHaveText('Jupiter')
  await expect(clock(page)).toContainText('Jul 9, 1979, 22:29')
  await next(page).click()
  await expect(clock(page)).toContainText('Aug 26, 1981')
  await back(page).click()
  await expect(title(page)).toHaveText('Jupiter')
  await page.keyboard.press('Escape')
  await expect(stop(page)).toHaveCount(0)
  await goTo(page, 'io')
  await expect(toTour(page)).toHaveCount(0)
})

test('a tour survives what somebody does in between', async ({ page }) => {
  await start(page)
  await tour(page, 'How big is it?')
  for (let i = 0; i < 5; i++) await next(page).click()
  await expect(title(page)).toHaveText('Voyager 1')
  // Before its launch, there is no Voyager 1. The way back leads to the present.
  await page.evaluate(() => window.app.setTime(-12000))
  await expect(title(page)).toHaveText('Voyager 1')
  await expect(page.locator('#panel')).toContainText('Go to')
  await toTour(page).click()
  await expect(stop(page)).toHaveText('6 of 8')
  expect(await now(page)).toBeGreaterThan(9000)
  // A flash of light and a ride come first, then the tour is back.
  await page.keyboard.press('f')
  await expect(title(page)).toContainText('Flash from')
  await page.evaluate(() => window.app.select('mars'))
  await expect(title(page)).toHaveText('Mars')
  await page.getByRole('button', { name: 'Back to the flash' }).click()
  await expect(title(page)).toContainText('Flash from')
  await page.getByRole('button', { name: 'End the flash' }).click()
  await expect(stop(page)).toHaveText('6 of 8')
  // The planets side by side end it.
  await page.keyboard.press('4')
  await expect(title(page)).toHaveText('Sizes')
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Solar System')
})

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  test('time waits for the camera, runs through the moment, and slows down again', async ({ page }) => {
    test.slow()
    await start(page)
    await page.evaluate(() => window.app.select('voyager2'))
    await openDetails(page)
    await moments(page).click()
    await atRest(page)
    await page.getByRole('button', { name: NEPTUNE }).click()
    await expect(clock(page)).toContainText('10 minutes per second')
    const first = await now(page)
    await frames(page, 3)
    expect(await now(page)).toBe(first)
    const passed: number[] = []
    await expect.poll(async () => {
      passed.push(await distance(page, 'voyager2', 'neptune'))
      return page.locator('#clock span').textContent()
    }, { timeout: 60000, intervals: [100] }).toBe('')
    // First closer, then away again.
    const least = Math.min(...passed)
    expect(passed[0]).toBeGreaterThan(least * 1.3)
    expect(passed.at(-1)).toBeGreaterThan(least * 1.3)
  })

  test('time runs fast only at the stop about time', async ({ page }) => {
    test.slow()
    await start(page)
    const late = async () => Math.abs((await now(page)) - (Date.now() / 864e5 - 10957.5))
    const toTime = async () => {
      await tour(page, 'Views and controls')
      for (let i = 0; i < 5; i++) await next(page).click()
      await expect(title(page)).toHaveText('Time')
      await expect(clock(page)).toContainText('1 day per second')
      await expect.poll(late).toBeGreaterThan(0.5)
    }
    await toTime()
    await next(page).click()
    await expect(page.locator('#clock span')).toBeEmpty()
    expect(await late()).toBeLessThan(0.01)
    await toTime()
    await page.keyboard.press('Escape')
    await expect(page.locator('#clock span')).toBeEmpty()
    expect(await late()).toBeLessThan(0.01)
    await toTime()
    await page.evaluate(() => { location.hash = '#/sizes/' })
    await expect(stop(page)).toHaveCount(0)
    await expect(page.locator('#clock span')).toBeEmpty()
    expect(await late()).toBeLessThan(0.01)
  })

  test('a link made during a moment does not run on', async ({ page, context }) => {
    test.slow()
    await listenToClipboard(page)
    await start(page)
    await page.evaluate(() => window.app.select('voyager2'))
    await openDetails(page)
    await moments(page).click()
    await atRest(page)
    await page.getByRole('button', { name: NEPTUNE }).click()
    await expect(clock(page)).toContainText('10 minutes per second')
    const other = await context.newPage()
    await other.goto(await copyLink(page))
    await expect(title(other)).toHaveText('Voyager 2')
    await expect(other.locator('#clock span')).toBeEmpty()
    await expect(clock(other)).toContainText('Aug 25, 1989, 04:')
  })

  test('at its last known place, a probe stays', async ({ page }) => {
    test.slow()
    await start(page)
    await page.evaluate(() => window.app.select('dart'))
    await page.evaluate(() => window.app.setTime(window.app.system.span('dart').end - 1))
    await page.evaluate(() => window.app.select('dart'))
    await openDetails(page)
    await moments(page).click()
    await atRest(page)
    await page.getByRole('button', { name: /hits Dimorphos/ }).click()
    await expect(clock(page)).toContainText('Paused', { timeout: 60000 })
    await expect(title(page)).toHaveText('DART')
    expect(await distance(page, 'dart', 'didymos')).toBeLessThan(1500)
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true })
  // One page for each: WebKit allows 100 changes of the history in ten seconds, which nobody but a test makes.
  for (const [name, stops] of [['Views and controls', 8], ['How big is it?', 8], ['Four planets', 7], ['Moons worth', 8], ['Eight planets', 10]] as const) {
    test(`text and buttons of every stop fit, and leave room for what they are about: ${name}`, async ({ page }) => {
      await start(page)
      await tour(page, name)
      for (let i = 0; i < stops; i++) {
        await frames(page, 3)
        const box = (await page.locator('#panel').boundingBox())!
        expect(box.y + box.height, `${name}, stop ${i + 1}`).toBeCloseTo(640, 0)
        expect(await page.locator('#panel').evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]), `${name}, stop ${i + 1}`).toEqual([0, 0])
        expect(box.y, `${name}, stop ${i + 1}`).toBeGreaterThan(640 * 0.29)
        await page.locator('#panel .go').tap()
      }
      await expect(title(page)).toHaveText('Solar System')
    })
  }
})
