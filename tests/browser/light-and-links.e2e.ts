import type { Page } from '@playwright/test'
import { HOLE } from '../../src/center.ts'
import { copyLink, expect, eyeFrom, frames, goTo, length, listenToClipboard, openDetails, openMenu, openSources, search, start, sub, test, title } from './app.ts'

const pose = (page: Page) => page.evaluate(() => {
  const { mode, yaw, pitch, height } = window.app.camera
  return { mode, yaw, pitch, height }
})
/** Returns the moment at which the light leaves. The clock runs from then on, and slow machines only get to the next line much later. */
const flashFrom = async (page: Page, id: 'earth' | 'sun') => {
  await page.evaluate((id) => window.app.select(id), id)
  await openDetails(page)
  await page.evaluate(() => addEventListener('click', () => Object.assign(window, { left: window.app.t }), true))
  await page.getByRole('button', { name: 'Send a flash' }).click()
  await expect(title(page)).toHaveText(id === 'sun' ? 'Flash from the Sun' : 'Flash from Earth')
  return page.evaluate(() => (window as unknown as { left: number }).left)
}
const later = (page: Page, seconds: number) => page.evaluate((s) => window.app.setTime(window.app.t + s / 86400), seconds)

test('a link opens the same free view at the same moment', async ({ page, context }) => {
  await listenToClipboard(page)
  await start(page, 'free')
  await goTo(page, 'saturn')
  await page.keyboard.press('Space')
  await later(page, -400 * 86400)
  await page.keyboard.down('ArrowRight')
  await frames(page, 20)
  await page.keyboard.up('ArrowRight')
  await frames(page, 30)
  const url = await copyLink(page)
  expect(page.url()).toBe(url)
  const [before, eye, t] = [await pose(page), await eyeFrom(page, 'saturn'), await page.evaluate(() => window.app.t)]

  const other = await context.newPage()
  await other.goto(url)
  await other.waitForFunction(() => window.app?.places.length)
  await frames(other)
  await expect(title(other)).toHaveText('Saturn')
  await expect(other.locator('#clock span')).toHaveText('Paused')
  expect(Math.abs(await other.evaluate(() => window.app.t) - t) * 86400).toBeLessThan(0.01)
  const after = await pose(other)
  expect(after.mode).toBe('free')
  expect(Math.abs(after.yaw - before.yaw)).toBeLessThan(1e-4)
  expect(Math.abs(after.pitch - before.pitch)).toBeLessThan(1e-4)
  expect(length(sub(await eyeFrom(other, 'saturn'), eye)) / length(eye)).toBeLessThan(1e-3)
})

test('a link to the present stays in the present, on a screen of another shape', async ({ page, context }) => {
  await listenToClipboard(page)
  await start(page, 'iso')
  await page.keyboard.press('e')
  await page.evaluate(() => window.app.select('jupiter'))
  await frames(page, 20)
  const url = await copyLink(page)
  expect(url).not.toContain('time=')
  const width = (p: Page) => p.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect()
    const [w, h] = innerWidth > 940 ? [innerWidth * 0.9, box('#scale').top] : [innerWidth, box('#panel').top - box('#bar').bottom]
    return (window.app.camera.height / innerHeight) * Math.min(w, h)
  })
  const other = await context.newPage()
  await other.setViewportSize({ width: 390, height: 800 })
  await other.goto(url)
  await other.waitForFunction(() => window.app?.places.length)
  await frames(other)
  await expect(title(other)).toHaveText('Jupiter')
  await expect(other.locator('#away')).toBeHidden()
  expect((await width(other)) / (await width(page))).toBeCloseTo(1, 1)
  expect(Math.cos((await pose(other)).yaw - (await pose(page)).yaw)).toBeCloseTo(1, 6)
})

test('a link into a ride rides on, and a damaged one says so', async ({ page }) => {
  await page.goto('/#at=mars&view=free&km=10&turn=10,5&time=2026-12-23T12:00:00.000Z&speed=10&ride=mars&after=100&ahead')
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText('Sunlight to Mars')
  await expect(page.locator('#panel .elapsed')).toContainText('1 min 4')
  await expect(page.locator('#clock span')).toHaveText('10× real time')
  await expect(page.getByRole('button', { name: 'Look back' })).toBeVisible()
  // Another link in the same tab.
  await page.evaluate(() => { location.hash = '#at=planet9&view=top' })
  await expect(page.locator('#status')).toContainText('Damaged link')
  await page.evaluate(() => { location.hash = '#at=mars&view=top&km=20000&turn=0,90&time=1900-01-01T00:00:00Z' })
  await expect(page.locator('#status')).toContainText('outside the years 1950 to 2100')
})

test('links to what cannot be shown leave a working page', async ({ page }) => {
  const go = (hash: string) => page.evaluate((h) => { location.hash = h }, hash)
  const map = 'view=top&km=4e7&turn=0,90'
  // The first link starts the page, the others arrive while it runs.
  await page.goto(`/#at=voyager1&${map}&time=2020-01-01T00:00:00Z&flash=earth&after=3600`)
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText('Flash from Earth')
  // From a probe to a date before its launch, and to another probe that is not there either.
  await go(`#at=newhorizons&${map}&time=1960-06-01T00:00:00Z`)
  await expect(page.locator('#status')).toContainText('There is no data for New Horizons')
  await expect(page.locator('#clock time')).toContainText('Jun 1, 1960')
  await expect(title(page)).toHaveText('Solar System')
  // A ride that never was, called up during one that is.
  await go(`#at=mars&${map}&time=2026-12-23T12:00:00Z&ride=mars&after=10`)
  await expect(title(page)).toHaveText('Sunlight to Mars')
  await go(`#at=newhorizons&${map}&time=2020-01-01T00:00:00Z&ride=newhorizons&after=1e9`)
  // That light would have left in 1988.
  await expect(page.locator('#status')).toContainText('Before January 19, 2006, New Horizons was still on the ground.')
  await expect(title(page)).toHaveText('Solar System')
  // Light from a probe before its launch: the rest of the view is fine.
  await go(`#at=earth&${map}&time=1977-10-01T00:00:00Z&flash=voyager1&after=1e7`)
  await expect(page.locator('#clock time')).toContainText('Oct 1, 1977')
  await frames(page)
  expect(await page.evaluate(() => Number.isFinite(window.app.camera.height))).toBe(true)
})

test('a link into the middle of a black hole steps back from it, and no view there is finer than the places', async ({ page }) => {
  await start(page)
  for (const [view, turn] of [['top', '0,90'], ['free', '0,0']]) {
    await page.evaluate((hash) => (location.hash = hash), `at=sgra&view=${view}&km=1e-4&turn=${turn}`)
    await frames(page, 20)
    await expect(page.locator('#scale')).not.toContainText('NaN')
  }
  // Nobody gets into its shadow.
  expect(length(await eyeFrom(page, 'sgra'))).toBeGreaterThan(HOLE.shadowKm)
  await page.evaluate(() => (location.hash = 'at=sgra-s2&view=top&km=1000&turn=0,90'))
  await frames(page, 20)
  // 26,990 light-years from the Sun, 64 bits are good to 32 km, and the scale of a pixel should be far above that.
  expect(await page.evaluate(() => window.app.camera.height)).toBeGreaterThan(2e5)
  await page.keyboard.press('h')
  await expect(page.locator('#panel h1')).toHaveText('Solar System')
  await expect(page.locator('#words')).toContainText('1 pixel is')
})

test('a paused view keeps its speed for later', async ({ page }) => {
  await page.goto('/#at=earth&view=top&km=1e9&turn=0,90&time=2026-12-23T12:00:00Z&speed=86400&paused')
  await page.waitForFunction(() => window.app?.places.length)
  await expect(page.locator('#clock span')).toHaveText('Paused')
  await page.keyboard.press('Space')
  await expect(page.locator('#clock span')).toHaveText('1 day per second')
})

test('a flash of light meets the Moon, goes on and ends', async ({ page }) => {
  await start(page)
  const left = await flashFrom(page, 'earth')
  // The Moon after 1.3 seconds at most, the James Webb telescope only after 5.
  await page.keyboard.press('Space')
  await page.evaluate((t) => window.app.setTime(t), left + 1.5 / 86400)
  await expect(page.locator('#panel .far')).toContainText(/Reaches .* in \d/)
  await openDetails(page)
  // Before it, the light meets those that circle Earth. How many of them have a place depends on the day.
  await expect(page.locator('#panel .body > dl')).toContainText(/Moon, [1-6] of /)
  // Another object can be chosen meanwhile. Leaving it leads back to the light.
  await page.evaluate(() => window.app.select('moon'))
  await expect(title(page)).toHaveText('Moon')
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(title(page)).toHaveText('Moon')
  await page.keyboard.press('Escape')
  await expect(title(page)).toHaveText('Flash from Earth')
  await page.evaluate(() => window.app.select('moon'))
  await page.getByRole('button', { name: 'Back to the flash' }).click()
  await expect(title(page)).toHaveText('Flash from Earth')
  await page.keyboard.press('h')
  await expect(title(page)).toHaveText('Flash from Earth')
  await later(page, 3 * 86400)
  await expect(title(page)).toHaveText('Solar System')
  await expect(page.locator('#status')).toContainText('this light has met every object with a marker here')
})

test('the light stays where it left, and time running back takes it away', async ({ page }) => {
  await start(page)
  const left = await flashFrom(page, 'earth')
  await page.keyboard.press('Space')
  await page.evaluate((t) => window.app.setTime(t), left + 7200 / 86400)
  await page.evaluate(() => { window.app.camera.jump(6e9) })
  await frames(page, 20)
  // Two light hours, seen from above, on a screen of 800 px. The circle crosses the row of its center twice.
  const { x, y } = await page.evaluate(() => window.app.places.find((p) => p.id === 'earth')!)
  const radius = (7200 * 299792.458 * 800) / 6e9
  const picture = (await page.screenshot({ clip: { x: x - radius - 12, y: y - 2, width: 24, height: 4 } })).toString('base64')
  const light = await page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data: pixels } = context.getImageData(0, 0, image.width, 1)
    const row = [...Array(image.width).keys()].map((i) => pixels[i * 4])
    return { at: row.indexOf(Math.max(...row)), most: Math.max(...row) }
  }, picture)
  expect(light.most).toBeGreaterThan(150)
  expect(Math.abs(light.at - 12)).toBeLessThan(3)
  await later(page, -9000)
  await expect(title(page)).toHaveText('Earth')
  await expect(page.locator('#status')).toContainText('has not left yet')
})

test('sounds are short, quiet and can be switched off', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.AudioContext
    Object.assign(window, { made: 0 })
    window.AudioContext = class extends Real { constructor() { super(); (window as unknown as { made: number }).made++ } }
  })
  const made = () => page.evaluate(() => (window as unknown as { made: number }).made)
  await start(page)
  expect(await made()).toBe(0)
  await page.click('#menu-button')
  expect(await made()).toBe(1)
  await openMenu(page, 'Settings')
  await page.getByRole('switch', { name: 'Sounds' }).click()
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length)
  await page.click('#menu-button')
  await page.getByRole('button', { name: 'Close' }).click()
  await page.keyboard.press('Space')
  expect(await made()).toBe(0)

  const heard = await page.evaluate(async () => {
    const { SOUNDS, room, strike } = await import('/src/sound.ts' as string) as typeof import('../../src/sound.ts')
    const { MOTIONS, lengthOf } = await import('/src/motion.ts' as string) as typeof import('../../src/motion.ts')
    const all = [
      ...Object.entries(SOUNDS).map(([name, parts]) => ({ name, parts, length: 1 })),
      ...Object.entries(MOTIONS).map(([name, motion]) => ({ name: `icon ${name}`, parts: motion.voice, length: lengthOf(motion) / 1000 })),
    ]
    return Promise.all(all.map(async ({ name, parts, length }) => {
      const ctx = new OfflineAudioContext(1, 44100 * 3, 44100)
      strike(ctx, room(ctx), parts, 0, length)
      const wave = (await ctx.startRendering()).getChannelData(0)
      const loudest = wave.reduce((most, x) => Math.max(most, Math.abs(x)), 0)
      return { name, loudest, end: wave.findLastIndex((x) => Math.abs(x) > 0.003) / 44100 }
    }))
  })
  for (const { name, loudest, end } of heard) {
    const icon = name.startsWith('icon')
    expect(loudest, name).toBeGreaterThan(name === 'hover' || icon ? 0.004 : 0.02)
    // An icon stays below the answer of the button around it.
    expect(loudest, name).toBeLessThan(icon ? 0.08 : 0.4)
    expect(end, name).toBeLessThan(icon ? 1 : 1.7)
  }
})

test('what ends by itself does not close a list that somebody reads', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('earth'))
  await page.keyboard.press('f')
  await expect(title(page)).toHaveText('Flash from Earth')
  await openSources(page)
  await expect(title(page)).toHaveText('Sources')
  await page.evaluate(() => window.app.setTime(window.app.t + 400))
  await frames(page, 20)
  await expect(title(page)).toHaveText('Sources')
  await page.keyboard.press('Escape')
  await expect(title(page)).toHaveText('Earth')
})

test('a link shared on a tour leads to the same stop of the tour', async ({ page, context }) => {
  await listenToClipboard(page)
  await page.goto('/how-big-is-it/')
  await page.waitForFunction(() => window.app?.complete)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('#panel')).toContainText('2 of 8')
  const stop = await page.locator('#panel h1').textContent()
  const link = await copyLink(page)
  expect(link).toMatch(/\/how-big-is-it\/#.*&stop=2$/)
  const other = await context.newPage()
  await other.goto(link)
  await expect(other.locator('#panel')).toContainText('2 of 8')
  await expect(other.locator('#panel h1')).toHaveText(stop!)
  await other.getByRole('button', { name: 'Next' }).click()
  await expect(other.locator('#panel')).toContainText('3 of 8')
  // A stop that the tour does not have leaves the view.
  await other.goto(link.replace('stop=2', 'stop=99'))
  await other.waitForFunction(() => window.app?.complete)
  await expect(other.locator('#panel')).not.toContainText('of 8')
})

test('a link to a stop shows its view, even if the numbers for the text do not arrive', async ({ browser }) => {
  // Without the check of the console, because the browser reports what is missing.
  const page = await browser.newPage()
  await page.route(/ephemeris-rest\.bin$/, (route) => route.abort())
  await page.goto('/how-big-is-it/#at=sun&view=free&km=30000000&turn=0,-30&stop=3')
  await page.waitForFunction(() => window.app?.places.length)
  // The height belongs to whatever is nearest, so it is not exactly that of the link. The whole system would be 400 times as high.
  await expect.poll(() => page.evaluate(() => window.app.camera.height)).toBeLessThan(4e7)
  expect(await page.evaluate(() => window.app.camera.height)).toBeGreaterThan(2e7)
  await expect(page.locator('#panel')).not.toContainText('of 8')
  await page.close()
})

test('somebody picks the day of a birthday, sees where the Sun was, and shares exactly that', async ({ page, context }) => {
  await listenToClipboard(page)
  await start(page, 'free')
  const [clock, form] = [page.locator('#clock'), page.locator('#when')]
  await expect(form).toBeHidden()
  // Who asks for this gets the button for it. Everybody else only sees dates.
  await page.click('#time-button')
  await expect(form).toBeVisible()
  await expect(form.getByRole('button', { name: /^The Sun in/ })).toBeHidden()
  await search(page, 'your real star sign')
  await expect(form.getByLabel('Date')).toBeFocused()
  await form.getByLabel('Date').fill('1990-06-12')
  await form.getByLabel('Time of day').fill('08:15')
  // Most people born on this day are Gemini in a horoscope.
  await form.getByRole('button', { name: 'The Sun in Taurus' }).click()
  await expect(form).toBeHidden()
  await expect(title(page)).toHaveText('Taurus')
  await expect(clock).toContainText('Jun 12, 1990, 08:15')
  await expect(page.locator('#panel')).toContainText('The Sun is in front of it.')
  await expect(page.locator('#labels .label.seen:text-is("Sun")')).toBeVisible()
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('The signs of horoscopes are something else')
  const url = await copyLink(page)
  expect(url).toContain('time=1990-06-12T08:15')
  await expect(page.locator('#status')).toHaveText('Link copied, with this date and time')
  const other = await context.newPage()
  await other.goto(url)
  await expect(title(other)).toHaveText('Taurus', { timeout: 30000 })
  await expect(other.locator('#clock')).toContainText('Jun 12, 1990, 08:15')
  await expect(other.locator('#labels .label.seen:text-is("Sun")')).toBeVisible()
})

test('the form for a date works by keyboard, refuses what has no data, and keeps the view', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'saturn')
  await page.keyboard.press('Space')
  await page.keyboard.press('t')
  const form = page.locator('#when')
  const date = form.getByLabel('Date')
  await expect(date).toBeFocused()
  await date.fill('1949-06-12')
  await page.keyboard.press('Enter')
  await expect(form).toBeVisible()
  await expect(form.getByRole('button', { name: /^The Sun in/ })).toBeHidden()
  await date.fill('1977-09-05')
  await page.keyboard.press('Enter')
  await expect(form).toBeHidden()
  await expect(page.locator('#clock')).toContainText('Sep 5, 1977')
  // Whoever stopped the time still wants it to stand.
  await expect(page.locator('#clock span')).toHaveText('Paused')
  await expect(title(page)).toHaveText('Saturn')
  // Escape closes only the form.
  await page.keyboard.press('t')
  await expect(form).toBeVisible()
  await expect(date).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(form).toBeHidden()
  await expect(title(page)).toHaveText('Saturn')
  // At once, and not only with the next picture, the keys are shortcuts again.
  expect(await page.evaluate(() => {
    const [box, field] = [document.querySelector<HTMLElement>('#when')!, document.querySelector<HTMLElement>('#when input[type="date"]')!]
    box.showPopover()
    field.focus()
    const before = document.activeElement === field
    box.hidePopover()
    return [before, box.contains(document.activeElement)]
  })).toEqual([true, false])
  // A date can be typed into the search, too.
  await page.keyboard.press('/')
  await page.keyboard.type('june 12 1985')
  await expect(page.locator('#search')).toContainText('Go to a date')
  await page.keyboard.press('Enter')
  // It leads there at once, and the form is open for another day of that year.
  await expect(date).toHaveValue('1985-06-12')
  await expect(page.locator('#clock')).toContainText('Jun 12, 1985')
  await page.keyboard.press('Enter')
  await expect(form).toBeHidden()
  await expect(page.locator('#clock')).toContainText('Jun 12, 1985')
})

/** Goes to a date with the form, or to what the Sun stood in front of by then. */
async function toDate(page: Page, day: string, time = '12:00', sign = false) {
  if (sign) await search(page, 'your real star sign')
  else await page.keyboard.press('t')
  const form = page.locator('#when')
  await form.getByLabel('Date').fill(day)
  await form.getByLabel('Time of day').fill(time)
  if (sign) await form.getByRole('button', { name: /^The Sun in/ }).click()
  else await page.keyboard.press('Enter')
  await expect(form).toBeHidden()
}

test('a date leads to its constellation from anywhere, and Back leads to where somebody was', async ({ page }) => {
  await start(page, 'free')
  await page.waitForFunction(() => window.app.complete)
  // On that day, the ISS was not even built.
  await search(page, 'iss')
  await expect(title(page)).toHaveText('ISS')
  await toDate(page, '1990-06-12', '12:00', true)
  await expect(title(page)).toHaveText('Taurus')
  await expect(page.locator('#labels .label.seen:text-is("Sun")')).toBeVisible()
  await expect(page).toHaveURL(/taurus/)
  await page.goBack()
  await expect(title(page)).toHaveText('ISS')
  await expect(page.locator('#clock')).toContainText(String(new Date().getUTCFullYear()))
  // The same for a tour that starts today.
  await page.goto('/#at=cassini&view=free&km=0.1&turn=30,20&card=cassini&time=2010-06-01T00:00:00Z')
  await expect(title(page)).toHaveText('Cassini', { timeout: 30000 })
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^Eight planets/ }).click()
  await expect(title(page)).toHaveText('The Sun')
  await expect.poll(() => page.evaluate(() => Math.hypot(...window.app.eye()))).toBeLessThan(5e8)
})

test('beside a light, the date is only said when it is another one, and nothing there ends it', async ({ page }) => {
  const sign = page.locator('#away')
  await start(page, 'free')
  await page.evaluate(() => window.app.startRide('mars'))
  await expect(title(page)).toHaveText('Sunlight to Mars')
  await frames(page, 10)
  await expect(sign).toBeHidden()
  for (const [width, height] of [[1200, 800], [844, 390], [360, 640]]) {
    await page.setViewportSize({ width, height })
    await page.goto('about:blank')
    await page.goto('/#at=earth&view=free&km=40000&turn=30,20&time=1989-08-25T00:00:00Z')
    // On a phone, the way back to today is behind the clock.
    const today = sign.getByRole('button', { name: 'Back to today' })
    if (width > 360) await expect(today).toBeVisible()
    else await expect(sign).toContainText('Aug 25, 1989')
    await page.evaluate(() => window.app.startRide('mars'))
    await expect(title(page)).toHaveText('Sunlight to Mars')
    await expect(today).toBeHidden()
    await expect(sign).toContainText('Aug 25, 1989')
    await expect(sign).toBeVisible()
    const [a, b] = [(await sign.boundingBox())!, (await page.locator('#scale .flag p').boundingBox())!]
    expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y + 0.1 || b.y + b.height <= a.y + 0.1, `${width} px`).toBe(true)
    // All about time has nothing there that would lead to another date.
    await page.locator('#time-button').click()
    await expect(page.locator('#when').getByRole('group', { name: 'Speed of time' })).toBeVisible()
    for (const other of ['.years', 'form', '.go']) await expect(page.locator(`#when ${other}`)).toBeHidden()
  }
})

test('whoever is at today has no way back to it', async ({ page }) => {
  await start(page, 'free')
  await page.locator('#time-button').click()
  const today = page.locator('#when').getByRole('button', { name: 'Today' })
  await expect(today).toBeDisabled()
  await page.evaluate(() => window.app.setTime(-3500))
  await expect(today).toBeEnabled()
  await today.click()
  await expect(today).toBeDisabled()
  await expect(page.locator('#away')).toBeHidden()
})

test('midnight is on its own day, and nothing is left of a flash or of a tour that ended', async ({ page }) => {
  await start(page, 'free')
  await page.keyboard.press('Space')
  await toDate(page, '1972-07-12', '00:00')
  await expect(page.locator('#clock time')).toHaveText('Jul 12, 1972, 00:00')
  await page.keyboard.press('n')
  await page.keyboard.press('f')
  await expect(title(page)).toHaveText('Flash from the Sun')
  await search(page, 'saturn')
  await expect(page.getByRole('button', { name: 'Back to the flash' })).toBeVisible()
  await toDate(page, '1980-01-01')
  await expect(page.getByRole('button', { name: 'Back to the flash' })).toHaveCount(0)
  await expect(title(page)).toHaveText('Saturn')
  // What only begins like a month leads to what it means, as before.
  await page.keyboard.press('/')
  await page.keyboard.type('juno 2016')
  await expect(page.locator('#search')).toContainText('Juno')
  await expect(page.locator('#search')).not.toContainText('Go to a date')
})

test('the date that somebody picks in the tour of the controls stays', async ({ page }) => {
  await start(page, 'free')
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: /^Views and controls/ }).click()
  for (let i = 0; i < 12 && (await title(page).textContent()) !== 'Time'; i++) await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(title(page)).toHaveText('Time')
  await toDate(page, '1990-06-12')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.locator('#clock')).toContainText('Jun 12, 1990')
})

test('the form for a date makes room on a narrow screen, gives way to what comes next, and names the time zone of that day', async ({ browser }) => {
  const page = await browser.newPage({ timezoneId: 'Europe/Berlin', viewport: { width: 700, height: 800 } })
  await start(page)
  await page.evaluate(() => window.app.select('mars'))
  await openDetails(page)
  await page.keyboard.press('t')
  const form = page.locator('#when')
  const date = form.getByLabel('Date')
  await expect(date).toBeFocused()
  await expect(page.locator('#panel')).toBeHidden()
  await date.fill('2026-01-15')
  await expect(form).toContainText('by your clock (GMT+1)')
  // Voyager 2 at Neptune was in summer.
  await date.fill('1989-08-25')
  await expect(form).toContainText('by your clock (GMT+2)')
  await page.keyboard.press('Control+k')
  await expect(page.locator('#search')).toBeVisible()
  await expect(form).toBeHidden()
  await page.keyboard.press('Escape')
  // Whoever goes on by keyboard leaves it behind.
  await page.keyboard.press('t')
  await expect(date).toBeFocused()
  await form.getByRole('button', { name: 'Today' }).focus()
  await page.keyboard.press('Tab')
  await expect(form).toBeHidden()
  await page.close()
})

test('the button and its key also close the form, and a tap on space does nothing else', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('saturn'))
  await expect(title(page)).toHaveText('Saturn')
  const [clock, form] = [page.locator('#time-button'), page.locator('#when')]
  const date = form.getByLabel('Date')
  await clock.click()
  await expect(form).toBeVisible()
  await date.fill('1985-03-14')
  await clock.click()
  await expect(form).toBeHidden()
  await frames(page, 5)
  await expect(form).toBeHidden()
  await page.keyboard.press('t')
  await expect(date).toBeFocused()
  // Letters belong to the fields. On a button, they are keys again.
  await form.getByRole('button', { name: 'Today' }).focus()
  await page.keyboard.press('t')
  await expect(form).toBeHidden()
  await clock.click()
  await expect(form).toBeVisible()
  await page.mouse.click(300, 250)
  await expect(form).toBeHidden()
  await expect(title(page)).toHaveText('Saturn')
})

test('a date from the search can be confirmed at once, with a second press of Enter', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  await page.keyboard.type('june 12 1985')
  await expect(page.locator('#search')).toContainText('Go to a date')
  // The field has the focus as soon as the form is open, and not only once the browser has told the page about it.
  const focused = await page.evaluate(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    return (document.activeElement as HTMLInputElement).type
  })
  expect(focused).toBe('date')
  await page.keyboard.press('Enter')
  await expect(page.locator('#clock')).toContainText('Jun 12, 1985')
})

test('the time and its sign fit on small screens', async ({ page }) => {
  for (const [width, height] of [[360, 640], [844, 390], [1000, 700]]) {
    await page.setViewportSize({ width, height })
    // Loaded again within a second, the page would still be at the date from before.
    await page.goto('about:blank')
    await start(page)
    // Nobody needs the sign in the present.
    const sign = page.locator('#away')
    await expect(sign).toBeHidden()
    await page.click('#time-button')
    const form = page.locator('#when')
    await expect(form).toBeVisible()
    // It drops into its place.
    await form.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
    const inside = (r: { x: number; y: number; width: number; height: number }) => {
      expect(r.x, `${width} px`).toBeGreaterThanOrEqual(0)
      expect(r.x + r.width, `${width} px`).toBeLessThanOrEqual(width)
      expect(r.y + r.height, `${width} px`).toBeLessThanOrEqual(height)
    }
    inside((await form.boundingBox())!)
    const button = (await page.locator('#time-button').boundingBox())!
    expect((await form.boundingBox())!.y, `${width} px`).toBeGreaterThanOrEqual(button.y + button.height - 0.5)
    expect(await form.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await page.click('#slower')
    await page.keyboard.press('Escape')
    await expect(sign).toContainText('Backward')
    inside((await sign.boundingBox())!)
    const today = sign.getByRole('button', { name: 'Back to today' })
    if (await today.isVisible()) await today.click()
    else {
      await sign.locator('#clock').click()
      await form.getByRole('button', { name: 'Today' }).click()
      await page.keyboard.press('Escape')
    }
    await expect(sign).toBeHidden()
  }
})

test('the line of the years leads through them while the hand is on it', async ({ page }) => {
  await start(page)
  await page.click('#time-button')
  const line = page.locator('#when .years input')
  const box = (await line.boundingBox())!
  const year = () => page.evaluate(() => 2000 + window.app.t / 365.25)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  for (const share of [0.2, 0.9]) {
    // Not every browser knows fractions of a pixel for the mouse, and each pixel is half a year.
    const x = Math.round(box.x + box.width * share)
    await page.mouse.move(x, box.y + box.height / 2, { steps: 4 })
    // The middle of the thumb is below the hand, and at both ends the thumb still lies on the line.
    const thumb = 14
    const there = 1950 + (150 * (x - box.x - thumb / 2)) / (box.width - thumb)
    await expect.poll(async () => Math.abs((await year()) - there)).toBeLessThan(1.5)
  }
  await page.mouse.up()
  // The fields say the same date, and the way back is there.
  await expect(page.locator('#when').getByLabel('Date')).toHaveValue(/^208\d-/)
  await page.locator('#when').getByRole('button', { name: 'Today' }).click()
  await expect.poll(year).toBeLessThan(2050)
  // To both ends, and no further.
  await line.focus()
  await page.keyboard.press('Home')
  await expect.poll(year).toBeLessThan(1950.1)
  // There, time only goes the other way.
  const [slower, faster] = [page.locator('#slower'), page.locator('#faster')]
  await expect(slower).toHaveAttribute('aria-disabled', 'true')
  await expect(faster).not.toHaveAttribute('aria-disabled')
  await page.keyboard.press('End')
  await expect.poll(year).toBeGreaterThan(2099.9)
  await expect(faster).toHaveAttribute('aria-disabled', 'true')
  await expect(slower).not.toHaveAttribute('aria-disabled')
  // A few minutes before the end, there is a way forward again.
  for (let i = 0; i < 3; i++) await slower.click()
  await expect(faster).not.toHaveAttribute('aria-disabled')
  await page.locator('#play').click()
  await expect(page.locator('#status')).not.toHaveClass(/on/)
})
