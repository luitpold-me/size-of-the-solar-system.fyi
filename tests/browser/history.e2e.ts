import type { Page } from '@playwright/test'
import { expect, frames, openDetails, openMenu, search, start, test, title } from './app.ts'

const path = (page: Page) => page.evaluate(() => location.pathname)
/** Where the eye is, km from what it follows. In the free view, the height only says how far away the nearest surface is. */
const camera = (page: Page) => page.evaluate(() => { const { height, eye, yaw, pitch, mode } = window.app.camera; return { height, away: Math.hypot(...eye), yaw, pitch, mode } })
const steps = (page: Page) => page.evaluate(() => history.length)

test('back and forward lead to the views that somebody left', async ({ page }) => {
  await start(page, 'free')
  const [before, first] = [await steps(page), await camera(page)]
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  // Somebody looks around there.
  await page.evaluate(() => { window.app.camera.yaw += 0.5; window.app.camera.height *= 1.7 })
  await frames(page)
  const saturn = await camera(page)
  await search(page, 'orion')
  await expect(title(page)).toHaveText('Orion')
  expect(await steps(page)).toBe(before + 2)

  await page.goBack()
  await expect(title(page)).toHaveText('Saturn')
  expect(await path(page)).toBe('/saturn/')
  await expect(page).toHaveTitle('Saturn | Size of the Solar System')
  const again = await camera(page)
  expect(again.yaw).toBeCloseTo(saturn.yaw, 4)
  expect(again.away / saturn.away).toBeCloseTo(1, 3)

  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  expect(await path(page)).toBe('/')
  expect((await camera(page)).away / first.away).toBeCloseTo(1, 3)

  await page.goForward()
  await expect(title(page)).toHaveText('Saturn')
  await page.goForward()
  await expect(title(page)).toHaveText('Orion')
  expect(await steps(page)).toBe(before + 2)
})

test('only going somewhere is a step, and moving or closing is none', async ({ page }) => {
  await start(page)
  await search(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  const before = await steps(page)
  // To where they are already.
  await search(page, 'mars')
  await openDetails(page)
  await page.keyboard.press('Escape')
  await page.keyboard.press('2')
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  expect(await steps(page)).toBe(before)
  // The view is still about Mars, so the whole system is the next place.
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Solar System')
  await expect.poll(() => steps(page)).toBe(before + 1)
  // Mars is there again, and still let go of.
  await page.goBack()
  await expect.poll(() => path(page)).toBe('/mars/')
  await expect.poll(() => page.evaluate(() => window.app.camera.goal.height)).toBeLessThan(1e6)
  await expect(page.locator('#panel')).toBeHidden()
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  await expect.poll(() => path(page)).toBe('/')
})

test('the sizes have an address', async ({ page }) => {
  await page.goto('/sizes/')
  await page.waitForFunction(() => window.app?.places.length)
  await expect.poll(async () => (await camera(page)).mode).toBe('row')
  await expect(page).toHaveTitle('Sizes of the planets | Size of the Solar System')
})

test('tours have an address, and each stop is a step', async ({ page }) => {
  await page.goto('/moons-worth-a-visit/')
  await page.waitForFunction(() => window.app?.complete)
  const first = await title(page).textContent()
  expect(await path(page)).toBe('/moons-worth-a-visit/')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).not.toHaveText(first!)
  const second = await title(page).textContent()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).not.toHaveText(second!)
  await page.goBack()
  await expect(title(page)).toHaveText(second!)
  await page.goBack()
  await expect(title(page)).toHaveText(first!)
  // And the tour goes on from there.
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).toHaveText(second!)
})

test('back from the sizes, from a ride, and with the menu open', async ({ page }) => {
  await start(page)
  await search(page, 'jupiter')
  await page.keyboard.press('4')
  await expect.poll(() => path(page)).toBe('/sizes/')
  await page.goBack()
  await expect(title(page)).toHaveText('Jupiter')
  expect((await camera(page)).mode).toBe('top')
  await page.goForward()
  await expect.poll(async () => (await camera(page)).mode).toBe('row')
  await page.goBack()
  await page.evaluate(() => window.app.startRide('saturn'))
  await expect(title(page)).toContainText('Saturn')
  expect(await path(page)).toBe('/')
  await openMenu(page, 'Settings')
  await page.goBack()
  await expect(page.locator('#menu')).toBeHidden()
  await expect(title(page)).toHaveText('Jupiter')
  await page.goForward()
  // The light is still on its way.
  await expect(page.locator('#panel')).toContainText('Saturn')
  expect(await path(page)).toBe('/')
})

test('a ride that has arrived is no step, or nobody would get back', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('earth'))
  await frames(page)
  await page.evaluate(() => window.app.setTime(window.app.t + 0.01))
  await expect(title(page)).toHaveText('Earth')
  await expect(page.locator('#panel > .close')).toHaveAccessibleName('Close')
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  await frames(page, 5)
  await expect(title(page)).toHaveText('Solar System')
})

test('light that has arrived says how long it took, and offers the next ride on the way out', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.setTime(9800))
  const box = page.locator('#panel')
  /** Ends a ride as time would, and gives how many minutes it took. */
  const arrive = async (name: string, called = name) => {
    await expect(title(page)).toHaveText(`Sunlight to ${called}`)
    await page.evaluate(() => window.app.setTime(window.app.t + 1.02))
    await expect(title(page)).toHaveText(name)
    await expect(box.locator('.elapsed small')).toHaveText('from the Sun')
    const [, h = '0', min] = /^(?:(\d+) h )?(\d+) min/.exec((await box.locator('p.elapsed').textContent())!)!
    return Number(h) * 60 + Number(min)
  }
  await page.evaluate(() => window.app.startRide('mars'))
  const mars = await arrive('Mars')
  expect(mars).toBeGreaterThan(10)
  expect(mars).toBeLessThan(15)
  // The next one by the time that light needs, and not where its own is over already.
  await expect(box).toContainText(/Next on the way out is Jupiter\. Sunlight needs \d+ min/)
  await box.getByRole('button', { name: 'Ride to Jupiter' }).click()
  const jupiter = await arrive('Jupiter')
  expect(jupiter).toBeGreaterThan(40)
  expect(jupiter).toBeLessThan(46)
  await expect(box.getByRole('button', { name: 'Ride to Saturn' })).toBeVisible()
  // From a moon, it is not the planet that the moon circles.
  await page.evaluate(() => window.app.startRide('moon'))
  expect(await arrive('Moon', 'the Moon')).toBe(8)
  await expect(box.getByRole('button', { name: 'Ride to Mars' })).toBeVisible()
  // The last one has none ahead, but says how long it took all the same.
  await page.evaluate(() => window.app.startRide('voyager1'))
  expect(await arrive('Voyager 1')).toBeGreaterThan(20 * 60)
  await expect(box.getByRole('button', { name: /^Ride to/ })).toHaveCount(0)
  await expect(box).toContainText('From Earth. Light needs')
  // Something else and back, and it is a planet like any other.
  await page.evaluate(() => window.app.select('earth'))
  await expect(title(page)).toHaveText('Earth')
  await page.evaluate(() => window.app.select('jupiter'))
  await expect(title(page)).toHaveText('Jupiter')
  await expect(box).toContainText('From Earth. Light needs')
  await expect(box.locator('p.elapsed')).toHaveCount(0)
  await expect(box.getByRole('button', { name: 'Ride the light' })).toBeVisible()
})

test('Escape leads one level up in the menu, and out of what somebody has opened directly', async ({ page }) => {
  await start(page, 'free')
  const name = page.locator('#menu h1')
  await openMenu(page, 'Music')
  await expect(name).toHaveText('Music')
  for (const up of ['Settings', 'Menu']) {
    await page.keyboard.press('Escape')
    await expect(name).toHaveText(up)
  }
  // The keyboard goes on at what it has come from.
  await expect(page.locator('#menu [data-section="Settings"]')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toBeHidden()
  // Nobody has come from the list here.
  await page.getByRole('button', { name: 'Take a tour' }).click()
  await expect(name).toHaveText('Tours')
  await expect(page.locator('#menu .back')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toBeHidden()
})

test('the whole system and the first flight are one step each', async ({ page }) => {
  await start(page)
  const before = await steps(page)
  const visit = async (id: string, name: string) => {
    await search(page, id)
    await expect(title(page)).toHaveText(name)
    await page.evaluate(() => { window.app.camera.height *= 1.7 })
    await frames(page)
    return (await camera(page)).height
  }
  const saturn = await visit('saturn', 'Saturn')
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Solar System')
  expect(await steps(page)).toBe(before + 2)
  await page.goBack()
  await expect(title(page)).toHaveText('Saturn')
  expect((await camera(page)).height / saturn).toBeCloseTo(1, 3)

  const mars = await visit('mars', 'Mars')
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /From the Sun to Pluto/ }).click()
  await expect(page.locator('#tour')).toBeVisible()
  await page.waitForTimeout(1500)
  await page.keyboard.press('Escape')
  await expect(page.locator('#tour')).toBeHidden()
  await expect(title(page)).toHaveText('Solar System')
  expect(await steps(page)).toBe(before + 3)
  await page.goBack()
  await expect(title(page)).toHaveText('Mars')
  expect((await camera(page)).height / mars).toBeCloseTo(1, 3)
  // And back in the middle of it.
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /From the Sun to Pluto/ }).click()
  await expect(page.locator('#tour')).toBeVisible()
  await page.goBack()
  await expect(page.locator('#tour')).toBeHidden()
  await expect(title(page)).toHaveText('Mars')
})

test('a place that somebody visits twice is remembered as it was the last time', async ({ page }) => {
  await start(page)
  await search(page, 'saturn')
  await search(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  await page.goBack()
  await expect(title(page)).toHaveText('Saturn')
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  await page.goForward()
  await expect(title(page)).toHaveText('Saturn')
  await page.evaluate(() => { window.app.camera.height *= 3 })
  await frames(page)
  const { height } = await camera(page)
  await search(page, 'neptune')
  await expect(title(page)).toHaveText('Neptune')
  await page.goBack()
  await expect(title(page)).toHaveText('Saturn')
  expect((await camera(page)).height / height).toBeCloseTo(1, 3)

  // A typed link takes the place of what was ahead.
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  await page.evaluate(() => { location.hash = 'at=venus&view=top&km=40000&turn=0,0' })
  await expect(title(page)).toHaveText('Venus')
  await search(page, 'neptune')
  await expect(title(page)).toHaveText('Neptune')
  await page.goBack()
  await expect(title(page)).toHaveText('Venus')
})

test('a step is written down before the camera has arrived', async ({ page, quiet }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/moons-worth-a-visit/')
  await page.waitForFunction(() => window.app?.complete)
  const first = await title(page).textContent()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(title(page)).not.toHaveText(first!)
  const second = await title(page).textContent()
  await frames(page, 2)
  const written = await page.evaluate(() => ({ on: window.app.camera.travels, ...history.state }))
  expect(written).toMatchObject({ on: true, guide: { step: 1 } })
  expect(quiet).toEqual([])
  await page.reload({ waitUntil: 'commit' })
  // Firefox reports maps that were still on their way when the page was left.
  quiet.length = 0
  await page.waitForFunction(() => window.app?.complete)
  await expect(title(page)).toHaveText(second!)
})

test('loading the page again, or coming back from another one, changes nothing', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'titan')
  await expect(title(page)).toHaveText('Titan')
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => { window.app.camera.yaw += 0.7 })
  await frames(page)
  const seen = await camera(page)
  // It is written down once a second.
  await expect.poll(() => page.evaluate((yaw) => Math.abs(Number(/turn=([-\d.]+)/.exec(history.state?.view ?? '')?.[1]) * (Math.PI / 180) - yaw) < 1e-4, seen.yaw)).toBe(true)
  const same = async () => {
    await page.waitForFunction(() => window.app?.complete)
    // WebKit complains about files that are still on their way when a page is left.
    await page.waitForLoadState('networkidle')
    await expect(title(page)).toHaveText('Titan')
    expect((await camera(page)).yaw).toBeCloseTo(seen.yaw, 4)
  }
  await page.reload()
  await same()
  await page.goto('/imprint/')
  await page.goBack()
  await same()
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
})

test('what runs is left for good: its cross leads to where it began, and nothing leads back into it', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  await expect.poll(() => page.evaluate(() => window.app.camera.travels)).toBe(false)
  const { away } = await camera(page)
  const back = page.locator('#panel > .close')
  const leaves = async (name: string) => {
    await expect(back).toHaveAccessibleName(name)
    await back.click()
    await expect(title(page)).toHaveText('Saturn')
    // Exactly as it was, and from here on it is as if the rest had never been.
    await expect.poll(async () => (await camera(page)).away / away).toBeCloseTo(1, 3)
    await expect(back).toHaveAccessibleName('Close')
  }
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(title(page)).toHaveText('Sunlight to Mars')
  await leaves('End the ride')
  await page.keyboard.press('4')
  await expect(title(page)).toHaveText('Sizes')
  await leaves('Close')
  // Several stops are several steps for the browser, and one way out.
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^Moons worth a visit/ }).click()
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next' }).click()
  await leaves('End the tour')
  // To another moment among the stars is a step, too.
  await page.locator('#menu-button').click()
  await page.locator('#menu').getByRole('button', { name: /million years|Stars over time/ }).click()
  await expect(back).toHaveAccessibleName('Back to today', { timeout: 20_000 })
  await page.locator('#ages .track').press('PageUp')
  await page.locator('#ages .track').press('PageUp')
  await leaves('Back to today')
  // Here, the cross only closes the card.
  await back.click()
  await expect(page.locator('#panel')).toBeHidden()
  await expect(page).toHaveURL(/\/saturn\/$/)
})

test('somebody who goes somewhere else during a ride has left it, and the line below the name leads outward from there', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'uranus')
  const before = await steps(page)
  await page.evaluate(() => window.app.startRide('uranus'))
  await expect(title(page)).toHaveText('Sunlight to Uranus')
  await search(page, 'ganymede')
  await expect(title(page)).toHaveText('Ganymede')
  const back = page.locator('#panel > .close')
  const up = page.locator('#panel .up')
  for (const name of ['Jupiter', 'Solar System']) {
    await expect(up).toHaveText(name)
    await up.click()
    await expect(title(page)).toHaveText(name)
  }
  await expect(up).toHaveCount(0)
  // The browser remembers Uranus, Ganymede, Jupiter, and the solar system, but not the ride.
  expect(await steps(page)).toBe(before + 3)
  for (const name of ['Jupiter', 'Ganymede', 'Uranus']) {
    await page.goBack()
    await expect(title(page)).toHaveText(name)
  }
  // The same goes for what runs next: that began where the ride did.
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(title(page)).toHaveText('Sunlight to Mars')
  await page.keyboard.press('4')
  await expect(title(page)).toHaveText('Sizes')
  await back.click()
  await expect(title(page)).toHaveText('Uranus')
})

test('the line below the name always leads to what the object belongs to', async ({ page }) => {
  await start(page, 'free')
  const up = page.locator('#panel .up')
  await search(page, 'iss')
  await expect(title(page)).toHaveText('ISS')
  await expect(up).toHaveText('Earth')
  // Wherever the view is by then.
  await page.evaluate(() => window.app.camera.jump(4e14))
  await frames(page)
  await expect(up).toHaveText('Earth')
  await up.click()
  await expect(title(page)).toHaveText('Earth')
  // A star belongs to its neighbors, and what is in the galaxy to all of it.
  for (const [name, to] of [['sirius', 'Nearest stars'], ['pleiades', 'Stars we can see'], ['sagittarius a*', 'Milky Way']]) {
    await search(page, name)
    await expect(up).toHaveText(to)
    await up.click()
    await expect(title(page)).toHaveText(to)
  }
})

test('what runs inside a tour leads back to its stop, and the tour still to where it began', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'saturn')
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^Moons worth a visit/ }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  const second = await title(page).textContent()
  const back = page.locator('#panel > .close')
  // A ride that arrives leaves the tour waiting.
  await page.evaluate(() => window.app.startRide('earth'))
  await expect(back).toHaveAccessibleName('End the ride')
  await page.evaluate(() => window.app.setTime(window.app.t + 0.01))
  await expect(title(page)).toHaveText('Earth')
  await expect(back).toHaveAccessibleName('Back to the tour')
  await back.click()
  await expect(title(page)).toHaveText(second!)
  // One that somebody leaves leads back there, too.
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(title(page)).toHaveText('Sunlight to Mars')
  await back.click()
  await expect(title(page)).toHaveText(second!)
  await expect(back).toHaveAccessibleName('End the tour')
  await back.click()
  await expect(title(page)).toHaveText('Saturn')
  await expect(back).toHaveAccessibleName('Close')
})

test('the stars over time are a step, also for a constellation, and their cross leads to the date from before', async ({ page }) => {
  await start(page, 'free')
  await page.evaluate(() => window.app.setTime(-7300))
  await search(page, 'orion')
  await expect(title(page)).toHaveText('Orion')
  const back = page.locator('#panel > .close')
  await page.locator('#panel').getByRole('button', { name: 'Stars over time' }).click()
  await expect(page.locator('html.ages')).toHaveCount(1, { timeout: 20_000 })
  await expect(title(page)).toHaveText('Orion')
  // The first one closes its card, and the next one the line of the years.
  await expect(back).toHaveAccessibleName('Close')
  await back.click()
  await expect(title(page)).toHaveText('Stars over time')
  await expect(back).toHaveAccessibleName('Back')
  await back.click()
  await expect(page.locator('html.ages')).toHaveCount(0)
  await expect(title(page)).toHaveText('Orion')
  await expect.poll(() => page.evaluate(() => Math.abs(window.app.t + 7300))).toBeLessThan(1)
  await expect(back).toHaveAccessibleName('Close')
})

test('Escape does what the cross does while a tour waits behind the stars over time', async ({ page }) => {
  await start(page, 'free')
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^The sky in a million years/ }).click()
  await expect(page.locator('#panel .count')).toHaveText(/^1 of/, { timeout: 20_000 })
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('#panel .count')).toHaveText(/^2 of/)
  await page.locator('#ages .track').press('ArrowRight')
  await expect(page.locator('#panel > .close')).toHaveAccessibleName('Back to the tour')
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel .count')).toHaveText(/^2 of/)
  // Today, from among everything about time, ends it for good.
  await page.keyboard.press('n')
  await expect(page.locator('html.ages')).toHaveCount(0)
  await expect(page.locator('#panel .count')).toHaveCount(0)
})

test('without a place before, the way out of what runs leaves no way back into it', async ({ page }) => {
  await page.goto('/stars-over-time/')
  await page.waitForFunction(() => window.app?.complete)
  const back = page.locator('#panel > .close')
  await expect(back).toHaveAccessibleName('Back to today', { timeout: 20_000 })
  await back.click()
  await expect(page.locator('html.ages')).toHaveCount(0)
  await expect(back).toHaveAccessibleName('Close')
  await page.goto('/sizes/')
  await page.waitForFunction(() => window.app?.complete)
  await expect(title(page)).toHaveText('Sizes')
  await back.click()
  await expect(title(page)).toHaveText('Solar System')
  await page.goto('/moons-worth-a-visit/')
  await page.waitForFunction(() => window.app?.complete)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(back).toHaveAccessibleName('End the tour')
  await back.click()
  await expect(page.locator('#panel .count')).toHaveCount(0)
  // The view is still with the moon of that stop, whose card leads to its planet.
  await expect(page.locator('#panel .up')).toHaveText('Jupiter')
})

test('in another language, the line that leads outward is not left in the old one', async ({ page }) => {
  await start(page)
  await search(page, 'saturn')
  await expect(page.locator('#panel .up')).toHaveText('Solar System')
  await page.evaluate(() => localStorage.setItem('settings', JSON.stringify({ intro: false, language: 'vi' })))
  await page.waitForTimeout(1500)
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText('Sao Thổ')
  await expect(page.locator('#panel .up')).toHaveText('Hệ Mặt Trời')
  await page.locator('#panel .up').click()
  await expect(title(page)).toHaveText('Hệ Mặt Trời')
})

test.describe('a link opened in a running page', () => {
  const jupiter = '#at=jupiter&view=top&km=5e6&turn=0,90'
  const saturn = '#at=saturn&view=top&km=5e6&turn=0,90'

  test('counts, even if the page goes somewhere before it has read it', async ({ page }) => {
    await start(page)
    await page.evaluate((link) => {
      location.hash = link
      window.app.select('mars')
    }, jupiter)
    await expect(title(page)).toHaveText('Jupiter')
    await expect(page).toHaveURL(/\/jupiter\//)
    // The way back leads to the start, or to Mars if a picture of it was drawn in between.
    await page.goBack()
    await expect(title(page)).toHaveText(/^(Solar System|Mars)$/)
    await page.goForward()
    await expect(title(page)).toHaveText('Jupiter')
  })

  test('counts, even if the page writes down its view before it has read it', async ({ page }) => {
    // Then nothing tells the page about the link any more.
    await page.addInitScript(() => addEventListener('hashchange', (e) => e.stopImmediatePropagation()))
    await start(page)
    // It has written down something already.
    await page.waitForTimeout(1200)
    await page.evaluate((link) => { location.hash = link }, jupiter)
    await expect(title(page)).toHaveText('Jupiter')
    await page.goBack()
    await expect(title(page)).toHaveText('Solar System')
  })

  test('gives way to the next one', async ({ page }) => {
    await start(page)
    await page.evaluate(([first, second]) => {
      location.hash = first
      location.hash = second
    }, [jupiter, saturn])
    await expect(title(page)).toHaveText('Saturn')
    await page.waitForTimeout(1500)
    await expect(title(page)).toHaveText('Saturn')
  })
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('the way back of the system closes what has opened in the place of a card', async ({ page }) => {
    // A dialog asks the browser for the same gesture, later than the card, and does nothing with it.
    for (const [button, box] of [['#menu-button', '#menu'], ['#time-button', '#when'], ['#layers-button', '#menu']]) {
      await page.goto('about:blank')
      await start(page, 'first')
      test.skip(!(await page.evaluate(() => 'CloseWatcher' in window && matchMedia('(pointer: coarse)').matches)), 'This browser has no such gesture, or no finger in a test.')
      await page.evaluate(() => addEventListener('keydown', (e) => e.stopImmediatePropagation(), { capture: true }))
      await page.locator(button).tap()
      await expect(page.locator(box)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator(box), button).toBeHidden()
      await expect(page.locator('body.shut')).toHaveCount(1)
    }
    // From a part of the menu, it leads to the list first.
    await page.locator('#menu-button').tap()
    await page.locator('#menu [data-section="Settings"]').tap()
    await page.keyboard.press('Escape')
    await expect(page.locator('#menu h1')).toHaveText('Menu')
    await page.keyboard.press('Escape')
    await expect(page.locator('#menu')).toBeHidden()
  })

  test('the way back of the system closes the details first', async ({ page }) => {
    await start(page)
    test.skip(!(await page.evaluate(() => 'CloseWatcher' in window && matchMedia('(pointer: coarse)').matches)), 'This browser has no such gesture, or no finger in a test.')
    await search(page, 'mars')
    await openDetails(page)
    // Esc asks for the same as the button on Android, once our own keys stay out of it.
    await page.evaluate(() => addEventListener('keydown', (e) => e.stopImmediatePropagation(), { capture: true }))
    await page.keyboard.press('Escape')
    await expect(page.locator('body.shut')).toHaveCount(1)
    await expect(title(page)).toHaveText('Mars')
    // And whatever the bar has opened.
    for (const [button, box] of [['#menu-button', '#menu'], ['#layers-button', '#menu'], ['#find-button svg', '#search']]) {
      await page.locator(button).tap()
      await expect(page.locator(box)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator(box)).toBeHidden()
      await expect(title(page)).toHaveText('Mars')
    }
  })
})
