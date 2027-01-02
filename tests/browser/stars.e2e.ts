import type { Page } from '@playwright/test'
import sharp from 'sharp'
import { STARS } from '../../src/bodies.ts'
import { GLOW, HOLE } from '../../src/center.ts'
import { cross } from '../../src/elements.ts'
import type { Vec3 } from '../../src/ephemeris.ts'
import { CENTER_LY } from '../../src/galactic.ts'
import { FADE_RADII, FULL, GLARE_RADII, SOFT, exposureOf, veilOf } from '../../src/glare.ts'
import { dot, physical, unit } from '../../src/system.ts'
import { atRest, brightness, closeMenu, copyLink, expect, eyeFrom, frames, goTo, length, listenToClipboard, openDetails, openMenu, place, search, start, sub, test, title, yellow } from './app.ts'

const label = (page: Page, name: string) => page.locator(`#labels .label:text-is("${name}")`)
const words = (page: Page) => page.locator('#panel')
const LY = 9.4607304725808e12
const ORION = ['betelgeuse', 'rigel', 'bellatrix', 'saiph', 'alnitak', 'alnilam', 'mintaka'].map((id) => `star-${id}` as const)

/** Where a star stands on the screen, calculated from its place in space, and whether that is in the part above the card, or beside it on a wide screen. */
const spots = (page: Page, ids: readonly string[]) => page.evaluate((ids) => {
  const { app } = window
  const { right, up, forward } = app.camera.basis()
  const [eye, dot] = [app.eye(), (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]]
  const aside = (id: string) => {
    const v = app.system.position(id as 'sun', app.t).map((x, i) => x - eye[i])
    const px = innerHeight / (2 * app.camera.tan * dot(v, forward))
    return { x: dot(v, right) * px, y: -dot(v, up) * px, ahead: dot(v, forward) > 0 }
  }
  // The middle of the view, from any object that the page has a place for.
  const known = app.places.find(({ id, visible }) => visible && aside(id).ahead)!
  const [cx, cy] = [known.x - aside(known.id).x, known.y - aside(known.id).y]
  const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
  const phone = innerWidth <= 600
  const [end, top, bottom] = [!phone && box('#panel').width > 0 ? box('#panel').left : innerWidth, box('#bar').bottom, phone ? box('#panel').top : box('#scale').top]
  return ids.map((id) => {
    const at = aside(id)
    const [x, y] = [cx + at.x, cy + at.y]
    return { x, y, free: at.ahead && x > 0 && x < end && y > top && y < bottom }
  })
}, ids)
/** From a star that is seen up close, step by step out to where the Sun is beside it. */
async function outToSun(page: Page) {
  const go = page.locator('#panel .act > button').first()
  await expect(go).toHaveText(/Zoom out to the Sun|Both stars/)
  if ((await go.innerText()) === 'Both stars') await go.click()
  await expect(go).toHaveText('Zoom out to the Sun')
  await go.click()
  await expect(label(page, 'Sun')).toBeVisible()
}
/** How far the eye is from the Sun, in light-years. */
const away = async (page: Page) => length(await eyeFrom(page, 'sun')) / LY

test('a star is found by its names, and a link leads back to it', async ({ page }) => {
  await listenToClipboard(page)
  await start(page)
  await search(page, 'alpha centauri')
  await expect(title(page)).toHaveText('Alpha Centauri A')
  await expect(words(page)).toContainText('4.34')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('The light we see left it')
  // Its neighbors have names that open their cards.
  await outToSun(page)
  await label(page, 'Sun').click()
  await expect(title(page)).toHaveText('Sun')
  await search(page, 'sirius')
  await expect(title(page)).toHaveText('Sirius')
  await outToSun(page)
  const link = await copyLink(page)
  await page.goto('about:blank')
  await page.goto(link)
  await expect(title(page)).toHaveText('Sirius')
  await expect(label(page, 'Sun')).toBeVisible()
})

test('a star is seen up close first, and a button leads out to the Sun and back in', async ({ page }) => {
  await start(page)
  await search(page, 'vega')
  await expect(title(page)).toHaveText('Vega')
  await expect.poll(async () => (await place(page, 'star-vega')).radius).toBeGreaterThan(50)
  await expect(words(page).getByRole('button', { name: 'Up close' })).toHaveCount(0)
  await frames(page, 20)
  // Other stars with a measured size are light-years away, so nothing has to be done for them.
  expect(await page.evaluate(() => window.app.places.length)).toBeLessThan(10)
  const { x, y, radius } = await place(page, 'star-vega')
  // Lit all over, also next to the title, and sharp at the edge.
  const [middle, left, right, low, near] = await brightness(page, [[x, y], [x - radius * 0.8, y], [x + radius * 0.8, y], [x - radius * 0.3, y + radius * 0.85], [x + radius * 1.15, y]])
  expect(Math.min(middle, left, right, low)).toBeGreaterThan(200)
  expect(near).toBeLessThan(170)
  // The keyboard stays on the button when its words change.
  await words(page).getByRole('button', { name: 'Zoom out to the Sun' }).focus()
  await page.keyboard.press('Enter')
  await expect(label(page, 'Sun')).toBeVisible()
  await expect(words(page).getByRole('button', { name: 'Up close' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(async () => (await place(page, 'star-vega')).radius).toBeGreaterThan(50)
  // Nobody has measured how large this one is well enough, and there is no estimate either.
  await search(page, 'dubhe')
  await expect(title(page)).toHaveText('Dubhe')
  // So it is shown with the Sun.
  await expect(label(page, 'Sun')).toBeVisible()
  await expect(words(page).getByRole('button', { name: 'Up close' })).toHaveCount(0)
  await expect(words(page).getByRole('button', { name: 'Both stars' })).toHaveCount(0)
})

/** Only what the graphics chip draws, as red, green, and blue at each place. */
async function picture(page: Page) {
  const show = (opacity: string) => page.evaluate((opacity) => { for (const el of document.querySelectorAll<HTMLElement>('body > :not(main), main > :not(canvas)')) el.style.opacity = opacity }, opacity)
  await show('0')
  const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  await show('')
  return (x: number, y: number) => x < 0 || y < 0 || x >= info.width || y >= info.height ? null : [0, 1, 2].map((c) => data[(Math.round(y) * info.width + Math.round(x)) * info.channels + c])
}
const middleOf = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1]

test('the light around a star is as strong as calculated, has its color, and is stronger the hotter it is', async ({ page }) => {
  await start(page, 'free')
  const [RADII, SKY] = [[1.15, 1.5, 2, 3], 45]
  const lightOf = async (id: 'star-betelgeuse' | 'star-sirius') => {
    await goTo(page, id)
    await frames(page, 20)
    const { x, y, radius } = await place(page, id)
    const at = await picture(page)
    // The middle one of many points around it, because a star can stand behind any of them.
    const seen = [0.3, ...RADII].map((r) => {
      const points = Array.from({ length: 48 }, (_, i) => at(x + r * radius * Math.cos((i / 24) * Math.PI), y + r * radius * Math.sin((i / 24) * Math.PI))).filter((v) => v !== null)
      return [0, 1, 2].map((c) => middleOf(points.map((v) => v[c])))
    })
    // The same as in the shader, but without the cosine of the angle, which takes less than a tenth here.
    const light = physical(id)!.light!
    const [veil, far] = [veilOf(light), exposureOf(light)]
    const part = (most: number) => 1 - Math.exp(-far * most)
    RADII.forEach((r, k) => {
      const fade = Math.max(0, (r - FADE_RADII) / (GLARE_RADII - FADE_RADII))
      const here = Math.log(r ** 2 / (r ** 2 - 1 + SOFT)) * (1 - fade ** 2 * (3 - 2 * fade))
      const [most, whole] = [Math.max(...veil) * here, 1 + Math.max(...veil) * FULL]
      const linear = part(most) / part(whole)
      const drawn = 255 * (1.055 * linear ** (1 / 2.4) - 0.055)
      // Behind it is the faint light of the Milky Way.
      expect(Math.max(...seen[k + 1]), `${id} at ${r}`).toBeGreaterThan(0.93 * drawn - 2)
      expect(Math.max(...seen[k + 1]), `${id} at ${r}`).toBeLessThan(drawn + SKY * (1 - drawn / 255))
    })
    return seen
  }
  const [cool, hot] = [await lightOf('star-betelgeuse'), await lightOf('star-sirius')]
  for (const [disk] of [cool, hot]) expect(Math.max(...disk)).toBeGreaterThan(245)
  // Overexposed, both disks are whiter than the light around them, which is orange for one and blue for the other.
  const tint = ([r, , b]: number[]) => r / Math.max(b, 1)
  expect(tint(cool[0])).toBeGreaterThan(1.1)
  expect(tint(cool[1])).toBeGreaterThan(1.3 * tint(cool[0]))
  expect(tint(hot[0])).toBeLessThan(1)
  expect(tint(hot[1])).toBeLessThan(0.9 * tint(hot[0]))
  expect(Math.max(...hot[2])).toBeGreaterThan(Math.max(...cool[2]) + 15)
})

test('close to a star, the light around it fades toward the side and has no edge', async ({ page }) => {
  await start(page, 'free')
  await goTo(page, 'star-sirius')
  await page.evaluate(() => {
    const { app } = window
    const eye: [number, number, number] = [1.5 * app.radius('star-sirius'), 0, 0]
    app.camera.setEye(eye)
    // The star is exactly to the left.
    app.camera.turnHead(Math.PI * 1.5 - app.camera.yaw, -app.camera.pitch)
    app.camera.setEye(eye)
  })
  await frames(page, 12)
  const at = await picture(page)
  const { width, height } = page.viewportSize()!
  // Of each column, the middle value, so that single stars do not count.
  const columns = Array.from({ length: width }, (_, x) => middleOf(Array.from({ length: 60 }, (_, i) => at(x, height * (0.3 + i / 150))![2])))
  // On the side of the star there is light, which is gone on the other.
  expect(columns[10]).toBeGreaterThan(columns[width - 10] + 30)
  const steps = columns.slice(4).map((c, i) => Math.abs(c - columns[i]))
  expect(Math.max(...steps)).toBeLessThan(12)
})

test('a star without a name is found by its number, is a globe up close, and has an address', async ({ page }) => {
  await listenToClipboard(page)
  await start(page)
  await page.keyboard.press('/')
  await page.waitForFunction(() => window.app.met)
  await page.keyboard.type('hd 146233')
  await expect(page.locator('#found li')).toHaveText(['18 ScorpiiStar, HD 146233'])
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('18 Scorpii')
  await expect(page).toHaveURL(/\/#hip-79672$/)
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText(/Estimated diameter1\.3 million km, 0\.97 times the Sun, give or take 9\.8%/)
  await expect(page.locator('#panel a', { hasText: '18 Scorpii in SIMBAD' })).toHaveAttribute('href', 'https://simbad.cfa.harvard.edu/simbad/sim-id?Ident=HIP%2079672')
  await expect.poll(async () => (await place(page, 'hip-79672')).radius).toBeGreaterThan(50)
  await frames(page, 20)
  const { x, y, radius } = await place(page, 'hip-79672')
  const [middle, beside] = await brightness(page, [[x, y], [x + radius * 1.3, y]])
  expect(middle).toBeGreaterThan(200)
  expect(beside).toBeLessThan(150)
  // The way back leads to the planets, and ahead again to the star.
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  await page.goForward()
  await expect(title(page)).toHaveText('18 Scorpii')
  const link = await copyLink(page)
  // Those with a name have a number, too.
  await page.keyboard.press('/')
  await page.keyboard.type('hip 677')
  await expect(page.locator('#found li')).toHaveText(['AlpheratzStar, HIP 677'])
  await page.keyboard.press('Escape')
  // A new start, where the numbers have not arrived yet: at the short address, at a full link, and when the page is loaded again.
  for (const to of ['/#hip-79672', link, null]) {
    await page.goto('about:blank')
    if (to) await page.goto(to)
    else {
      await page.goto('/#hip-79672')
      await expect(title(page)).toHaveText('18 Scorpii')
      await frames(page)
      await page.reload()
    }
    await expect(title(page)).toHaveText('18 Scorpii')
    await expect(page.locator('#status')).not.toContainText('Damaged')
  }
  await page.goto('about:blank')
  await page.goto('/#hip-99999999')
  await expect(page.locator('#status')).toContainText('Damaged link')
})

test('a star without a name opens when somebody points at its dot, and there is room to tap beside it', async ({ page }) => {
  await start(page, 'free')
  await page.waitForFunction(() => window.app.met)
  await page.evaluate(() => window.app.camera.restore('free', 0.6, 0.5, 150 * 9.46e12, [0, 0, 0]))
  await frames(page, 20)
  /** The dots that answer to the pointer, on a net over the part of the screen without controls. */
  const found = await page.evaluate(() => {
    const view = document.querySelector('#view')!
    const spots: { x: number; y: number; over: boolean }[] = []
    for (let x = 100; x < innerWidth - 100; x += 7) for (let y = 100; y < innerHeight * 0.55; y += 7) {
      view.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true }))
      spots.push({ x, y, over: view.classList.contains('over') })
    }
    return spots
  })
  const over = found.filter((s) => s.over)
  expect(over.length / found.length).toBeLessThan(0.2)
  // One spot for each dot.
  const dots = over.filter((s, i) => !over.slice(0, i).some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 20))
  expect(dots.length).toBeGreaterThan(5)
  // Those that have become objects because somebody has pointed at them.
  const numbered = await page.evaluate(() => window.app.met!.map((b) => b.name))
  expect(numbered.length).toBeGreaterThan(0)
  let met = ''
  for (const { x, y } of dots) {
    await page.mouse.move(x, y)
    await frames(page, 2)
    // A name or a button can lie over the dot.
    met = (await page.locator('#labels .label.on:visible').allTextContents())[0] ?? ''
    if (numbered.includes(met)) {
      await page.mouse.click(x, y)
      break
    }
  }
  expect(numbered).toContain(met)
  await expect(title(page)).toHaveText(met)
  await expect(words(page)).toContainText('From Earth')
})

test('the search says that the stars without a name are still on their way, and shows them once they are there', async ({ page }) => {
  let arrive = () => {}
  const wait = new Promise<void>((go) => { arrive = go })
  await page.route(/catalog\.json$/, async (route) => { await wait; await route.continue() })
  await start(page)
  await page.keyboard.press('/')
  await page.keyboard.type('hip 418')
  await expect(page.locator('.lists > .note')).toHaveText('The stars without a name are still on their way.')
  await expect(page.locator('#search [role=status]')).toHaveText('The stars without a name are still on their way.')
  arrive()
  await expect(page.locator('#found li')).toHaveText(['HR 9110Star, HIP 418'])
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('HR 9110')
})

test.describe('without the numbers of the stars', () => {
  // The browser says itself that the file is missing.
  test.use({ quiet: async ({}, use) => use([]) })
  test('the small moons are there, and a link to a star says what is missing', async ({ page }) => {
    await page.route(/catalog\.json$/, (route) => route.abort())
    await page.goto('/#hip-418')
    await expect(page.locator('#status')).toContainText('The stars without a name could not be loaded.')
    await page.waitForFunction(() => window.app.complete)
    await search(page, 'pan')
    await expect(title(page)).toHaveText('Pan')
  })
})

test('pointed at in a constellation, a star without a name says which one it is, and a click opens that one', async ({ page }) => {
  await page.goto('/aquarius/')
  await expect(words(page)).toContainText('seen from Earth')
  await page.waitForFunction(() => window.app.met)
  await frames(page, 20)
  /** The first dot that turns out to be a star without a name. */
  const spot = await page.evaluate(() => {
    const view = document.querySelector('#view')!
    for (let x = 100; x < innerWidth - 100; x += 5) for (let y = 100; y < innerHeight * 0.7; y += 5) {
      view.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true }))
      if (window.app.met!.length) return { x, y, name: window.app.met![0].name }
    }
    return null
  })
  expect(spot).not.toBeNull()
  const { x, y, name } = spot!
  await page.mouse.move(5, 300)
  await page.mouse.move(x, y)
  await expect(label(page, name)).toBeVisible()
  await page.mouse.click(x, y)
  await expect(title(page)).toHaveText(name)
})

test('off the screen, the label of a star without a name is not made anew in every picture', async ({ page }) => {
  await page.goto('/#at=hip-79672&view=free&km=1e14&turn=0,20&card=hip-79672')
  await page.waitForFunction(() => window.app?.complete)
  await expect(title(page)).toHaveText('18 Scorpii')
  await page.evaluate(() => window.app.camera.restore('free', 0.3, 0.2, 1e14, [6e14, 9e14, 0]))
  // What is new in this view gets its label once, within the first few pictures.
  await expect.poll(() => page.evaluate(async () => {
    let added = 0
    const watch = new MutationObserver((list) => { for (const { addedNodes } of list) added += addedNodes.length })
    watch.observe(document.querySelector('#labels')!, { childList: true })
    for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
    watch.disconnect()
    return added
  })).toBe(0)
})

test('two stars of a pair circle each other, each with its name and card', async ({ page }) => {
  await page.goto('/#at=star-sirius&view=top&km=1.6e10&turn=0,90&card=star-sirius')
  await page.waitForFunction(() => window.app?.places.length)
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText(/Its partner Sirius B[\d.]+ billion km/)
  await expect(page.locator('#panel')).toContainText('50.1 years')
  // Where both are in sight, they stay so from one to the other.
  await label(page, 'Sirius B').click()
  await expect(title(page)).toHaveText('Sirius B')
  await page.getByRole('button', { name: 'Its partner Sirius' }).click()
  await expect(title(page)).toHaveText('Sirius')
  await page.getByRole('button', { name: 'Its partner Sirius B' }).click()
  await frames(page, 20)
  await expect(label(page, 'Sirius')).toBeVisible()
  // One button leads from the pair out to the Sun, and from there to the star and out again.
  const go = page.locator('#panel .act > button').first()
  await expect(go).toHaveText('Zoom out to the Sun')
  await go.click()
  await expect(label(page, 'Sun')).toBeVisible()
  await expect(go).toHaveText('Up close')
  await go.click()
  await expect.poll(async () => (await place(page, 'star-siriusb')).radius).toBeGreaterThan(50)
  // Up close, the way leads to the other one up close.
  await page.getByRole('button', { name: 'Its partner Sirius' }).click()
  await expect.poll(async () => (await place(page, 'star-sirius')).radius).toBeGreaterThan(50)
  await expect(go).toHaveText('Both stars')
  await go.click()
  await expect(label(page, 'Sirius B')).toBeVisible()
  // One orbit later it is back in the same direction, and in between it was elsewhere.
  const [now, later, back] = await page.evaluate(() => [0, 25, 50.1284].map((years) => {
    const [a, b] = (['star-sirius', 'star-siriusb'] as const).map((id) => window.app.system.position(id, 9854 + years * 365.25))
    return b.map((x, i) => x - a[i]) as [number, number, number]
  }))
  expect(length(sub(back, now)) / length(now)).toBeLessThan(0.001)
  expect(length(sub(later, now)) / length(now)).toBeGreaterThan(0.9)
})

for (const view of ['top', 'iso', 'free'] as const) {
  test(`both stars of a pair shine where they are, seen from ${view}`, async ({ page }) => {
    // Without the markers and the names, which would shine in the same places.
    await page.addInitScript(() => localStorage.setItem('settings', '{"intro":false,"names":false,"dots":false,"orbits":false}'))
    await page.goto(`/#at=star-alphacentauria&view=${view}&km=1.4e10&turn=${view === 'top' ? '0,90' : '45,35'}&card=star-alphacentauria`)
    await page.waitForFunction(() => window.app?.places.length)
    await frames(page, 20)
    const [a, b] = [await place(page, 'star-alphacentauria'), await place(page, 'star-alphacentaurib')]
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(10)
    const lights = await brightness(page, [[a.x, a.y], [b.x, b.y], [(a.x + b.x) / 2, (a.y + b.y) / 2]])
    // The orange tint of B takes away a quarter.
    expect(Math.min(lights[0], lights[1])).toBeGreaterThan(150)
    expect(lights[2]).toBeLessThan(60)
  })
}

test('the card of a star leads to how long it would take to get there', async ({ page }) => {
  await start(page)
  await search(page, 'proxima centauri')
  await openDetails(page)
  await page.locator('#panel').getByRole('button', { name: 'Directions' }).click()
  await expect(title(page)).toHaveText(/^Walking\sfrom Earth\sto Proxima Centauri\stakes 9\d\d million years\.$/)
  await page.locator('#panel summary', { hasText: 'Compare all speeds' }).click()
  await expect(page.locator('#panel')).toContainText(/At light speed299,792 km\/s4\.2\d+ years/)
  await expect(page.locator('#panel')).toContainText(/Like Parker Solar Probe191 km\/s.*6,6\d0 years/)
  await expect(page.locator('#panel')).not.toContainText('Next good launch')
})

test('a constellation looks as from Earth, falls apart, and comes together again', async ({ page }) => {
  await start(page)
  await search(page, 'orion')
  await expect(title(page)).toHaveText('Orion')
  await expect(words(page)).toContainText('The Hunter, seen from Earth.')
  await expect.poll(async () => (await spots(page, ORION)).every((s) => s.free)).toBe(true)
  for (const name of ['Betelgeuse', 'Rigel']) await expect(label(page, name)).toBeVisible()
  // The stars are drawn exactly where their places in space are.
  await frames(page)
  const lights = await brightness(page, (await spots(page, ORION)).map(({ x, y }) => [x, y]))
  for (const light of lights) expect(light).toBeGreaterThan(90)
  // What the screen shows at the distance of Earth says nothing about the sky.
  await expect(page.locator('#scale .flag p')).toBeHidden()

  await page.getByRole('button', { name: 'Pull it apart' }).click()
  await expect(words(page)).toContainText('from elsewhere')
  await expect.poll(async () => (await spots(page, ['sun', ...ORION, 'star-siguai'])).every((s) => s.free)).toBe(true)
  expect(await away(page)).toBeGreaterThan(1000)
  await expect(page.locator('#scale .flag p')).toBeVisible()
  await page.getByRole('button', { name: 'See it from Earth' }).click()
  await expect(words(page)).toContainText('seen from Earth')
  await expect.poll(() => away(page)).toBeLessThan(0.001)
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
})

test('among the planets, no other star has a name or gets in the way of a click', async ({ page }) => {
  const named = () => page.evaluate(() => window.app.places.filter(({ id }) => id.startsWith('star-')).length)
  // Jupiter's moons, with Orion behind them.
  await page.goto('/#at=jupiter&view=free&km=5e6&turn=264,25&time=2026-12-26T12:00:00Z&paused&card=jupiter')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await frames(page, 20)
  const behind = (await spots(page, ORION)).filter((s) => s.free)
  expect(behind.length).toBeGreaterThan(3)
  expect(await named()).toBe(0)
  for (const { x, y } of behind) {
    await page.mouse.click(x, y)
    await frames(page, 4)
    expect(await away(page)).toBeLessThan(0.001)
    // Jupiter is let go of at most, as after any tap beside it.
    await expect(words(page)).not.toContainText(/light-years|Milky Way/)
  }
  await page.getByRole('button', { name: 'Stars we see' }).click()
  await expect.poll(named).toBeGreaterThan(10)
})

test('the card of a constellation lists its stars, nearest first, and says which distance is unknown', async ({ page }) => {
  await start(page)
  await search(page, 'the hunter')
  await expect(words(page)).toContainText('The distance of one more is not well known.')
  await openDetails(page)
  const stars = page.locator('#panel dt button')
  const names = await stars.allTextContents()
  expect(names).toEqual(expect.arrayContaining(['Betelgeuse', 'Rigel', 'Siguai']))
  const far = await page.locator('#panel dl:has(dt button) dd').allTextContents()
  const years = far.filter((x) => x.includes('light-years')).map((x) => parseFloat(x.replaceAll(',', '')))
  expect(years.length).toBeGreaterThan(5)
  expect(years).toEqual([...years].sort((a, b) => a - b))
  // Also for the keyboard, because nothing else reaches the stars in the picture.
  await stars.getByText('Betelgeuse', { exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Betelgeuse')
})

test('a map view says nothing about how a constellation looks, and the tour goes on from there', async ({ page }) => {
  await start(page)
  await search(page, 'orion')
  await expect(words(page)).toContainText('seen from Earth')
  // From above, all is flat and there is no eye.
  await page.keyboard.press('1')
  await expect(words(page)).not.toContainText('seen from Earth')
  await expect(words(page)).not.toContainText('elsewhere')
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: 'What constellations really are' }).click()
  await expect(title(page)).toHaveText('Leo')
  await page.keyboard.press('1')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(title(page)).toHaveText('Leo from the side')
  await expect.poll(async () => (await spots(page, ['sun', 'star-regulus', 'star-denebola', 'star-etaleonis'])).every((s) => s.free)).toBe(true)
})

test('looking away from a constellation or zooming out leaves a way back', async ({ page }) => {
  await start(page)
  await search(page, 'orion')
  const back = page.getByRole('button', { name: 'See it from Earth' })
  await expect(page.getByRole('button', { name: 'Pull it apart' })).toBeVisible()
  await expect(back).toBeHidden()
  await page.mouse.move(300, 300)
  await page.mouse.down()
  await page.mouse.move(1100, 300, { steps: 5 })
  await page.mouse.up()
  await expect(back).toBeVisible()
  await expect(words(page)).not.toContainText('seen from Earth')
  await back.click()
  await expect(words(page)).toContainText('seen from Earth')
  // Earth is right behind the eye, so out leads around it and never into the ground, wherever the pointer is.
  const height = async () => length(await eyeFrom(page, 'earth'))
  for (const at of ['beside', 'on a star', 'in the middle']) {
    await search(page, 'orion')
    await expect.poll(async () => (await spots(page, ORION)).every((s) => s.free)).toBe(true)
    await frames(page, 20)
    const [star] = await spots(page, ORION)
    const { x, y } = at === 'on a star' ? star : at === 'beside' ? { x: 760, y: 200 } : await page.evaluate(() => ({ x: innerWidth / 2, y: innerHeight / 2 }))
    await page.mouse.move(x, y)
    let least = Infinity
    let seen = false
    for (let i = 0; i < 40 && !seen; i++) {
      const before = await height()
      await page.mouse.wheel(0, 100)
      await frames(page, 2)
      least = Math.min(least, await height())
      expect(await height(), at).toBeLessThan(before * 2.5)
      const earth = await place(page, 'earth')
      seen = earth.visible && earth.radius < 100
    }
    // Then it is in front, as somebody sees it who has stepped back from it.
    expect(seen, at).toBe(true)
    expect(least, at).toBeGreaterThan(2 * 6378)
  }
})

test('links keep a constellation, from Earth and pulled apart', async ({ page }) => {
  await listenToClipboard(page)
  await start(page)
  await search(page, 'leo')
  await expect(title(page)).toHaveText('Leo')
  for (const pulled of [false, true]) {
    if (pulled) await page.getByRole('button', { name: 'Pull it apart' }).click()
    await expect(words(page)).toContainText(pulled ? 'elsewhere' : 'seen from Earth')
    await frames(page, 20)
    const before = [await eyeFrom(page, 'sun'), ...(await spots(page, ['star-regulus', 'star-denebola'])).map(({ x, y }) => [x, y, 0])]
    const link = await copyLink(page)
    await page.goto('about:blank')
    await page.goto(link)
    await page.waitForFunction(() => window.app?.places.length)
    await expect(title(page)).toHaveText('Leo')
    await expect(words(page)).toContainText(pulled ? 'elsewhere' : 'seen from Earth')
    await expect.poll(async () => {
      const [eye, ...stars] = [await eyeFrom(page, 'sun'), ...(await spots(page, ['star-regulus', 'star-denebola'])).map(({ x, y }) => [x, y, 0])]
      const off = stars.map((s, i) => Math.hypot(s[0] - before[i + 1][0], s[1] - before[i + 1][1]))
      return Math.max(...off, (100 * Math.hypot(...eye.map((x, i) => x - before[0][i]))) / length(eye))
    }).toBeLessThan(1)
    if (pulled) return
    await page.evaluate(() => { document.title = '' })
  }
})

test('an option draws all constellations with their names, and a name opens the card', async ({ page }) => {
  await start(page)
  await search(page, 'orion')
  // First its card, and then what is chosen.
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(label(page, 'Orion')).toHaveCount(0)
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Constellations' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('#menu')).toBeHidden()
  await label(page, 'Orion').click()
  await expect(title(page)).toHaveText('Orion')
})

test('the tour of the constellations goes from Earth to the whole galaxy', async ({ page }) => {
  await start(page)
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: 'What constellations really are' }).click()
  const next = page.getByRole('button', { name: 'Next', exact: true })
  await expect(title(page)).toHaveText('Leo')
  await expect(label(page, 'Regulus')).toBeVisible()
  await expect(label(page, 'Eta Leonis')).toBeVisible()
  expect(await away(page)).toBeLessThan(0.001)
  for (const [name, far] of [['Leo from the side', true], ['The Big Dipper', false], ['Orion', false], ['Orion from the side', true], ['Ophiuchus', false], ['All the stars we see', null], ['The galaxy around them', null]] as const) {
    await next.click({ timeout: 5000 })
    await expect(title(page)).toHaveText(name)
    if (far !== null) await expect.poll(async () => (await away(page)) > 100).toBe(far)
  }
  await page.getByRole('button', { name: 'Finish' }).click()
  await expect(title(page)).toHaveText('Solar System')
  // The planets are back, and look as wide as always.
  await expect(label(page, 'Neptune')).toBeVisible()
})

test('no lines of constellations meet in the middle of the screen', async ({ page }) => {
  // Those that lead behind the eye did, but only on some graphics cards. Nothing else is in the way here.
  const off = Object.fromEntries(['intro', 'music', 'orbits', 'dots', 'belts', 'band', 'borders', 'dust', 'names'].map((key) => [key, false]))
  await page.addInitScript((settings) => localStorage.setItem('settings', settings), JSON.stringify({ ...off, figures: true }))
  await start(page, 'free')
  await page.addStyleTag({ content: 'body > :not(main), main > :not(canvas) { opacity: 0 !important }' })
  /** Whether a line is in the very middle. */
  const isLit = async () => {
    const { data, info } = await sharp(await page.screenshot()).greyscale().raw().toBuffer({ resolveWithObject: true })
    const [x, y] = [info.width / 2, info.height / 2]
    return [-2, -1, 0, 1].some((dy) => [-2, -1, 0, 1].some((dx) => data[((y + dy) * info.width + x + dx) * info.channels] > 20))
  }
  const met: string[] = []
  // The closer the view, the fewer digits were left. Here it is close to nothing at all.
  for (const [yaw, pitch] of Array.from({ length: 12 }, (_, i) => 0.1 + (i * Math.PI) / 6).flatMap((yaw) => [[yaw, 0.6], [yaw, 0], [yaw, -0.5]])) {
    await page.evaluate(([yaw, pitch]) => window.app.camera.restore('free', yaw, pitch, 1e5, [7e8, 2e8, 1e8]), [yaw, pitch])
    await frames(page, 5)
    if (await isLit()) met.push(`${yaw}, ${pitch}`)
  }
  // A real line or a star may be there a few times.
  expect(met.length, met.join(' | ')).toBeLessThan(6)
})

test('up close to a star of a constellation, its lines are still there', async ({ page }) => {
  const off = Object.fromEntries(['intro', 'music', 'orbits', 'belts', 'band', 'borders', 'dust'].map((key) => [key, false]))
  await page.addInitScript((settings) => { if (location.protocol !== 'about:') localStorage.setItem('settings', settings) }, JSON.stringify({ ...off, figures: true }))
  await page.goto('/#at=star-sirius&view=free&km=100000000000&turn=100,-20')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await page.addStyleTag({ content: 'body > :not(main), main > :not(canvas) { opacity: 0 !important }' })
  await frames(page, 20)
  // They lead to stars hundreds of times as far from the eye. Closer than its partner, there is nothing else around it.
  const { x, y } = await place(page, 'star-sirius')
  const { data, info } = await sharp(await page.screenshot()).greyscale().raw().toBuffer({ resolveWithObject: true })
  const lit = Array.from({ length: 180 }, (_, i) => Math.max(...[13, 14, 15].map((r) => data[(Math.round(y + r * Math.sin((i * Math.PI) / 90)) * info.width + Math.round(x + r * Math.cos((i * Math.PI) / 90))) * info.channels])) > 25)
  expect(lit.filter((on, i) => on && ![1, 2, 3, 4, 5].some((back) => lit[(i + 180 - back) % 180])).length).toBeGreaterThan(1)
})

test('the Big Dipper stands out from the rest of the Great Bear', async ({ page }) => {
  const bear = STARS.filter(({ con }) => con === 'UMa')
  const dipper = ['Alioth', 'Alkaid', 'Dubhe', 'Megrez', 'Merak', 'Mizar', 'Phecda']
  const named = async () => (await page.locator('#labels .label.seen').allTextContents()).filter((name) => bear.some((s) => s.name === name)).sort()
  /** The light of a line between two stars, wherever no other star shines through it. */
  const line = async (a: string, b: string) => {
    const [p, q] = await spots(page, [a, b])
    const lights = await brightness(page, [0.3, 0.4, 0.5, 0.6, 0.7].map((k): [number, number] => [p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k]))
    return (lights.sort((a, b) => a - b)[2] / 255) ** 2.2
  }
  const legs = () => line('star-alkaphrah', 'star-thetaursaemajoris')
  await start(page)
  // The boxes behind names would cover the lines.
  await page.addStyleTag({ content: '#labels { visibility: hidden }' })
  await search(page, 'ursa major')
  await expect.poll(async () => (await named()).length).toBeGreaterThan(8)
  // The lines come out of the dark within a second, and are compared once they have.
  await expect.poll(async () => {
    const before = await legs()
    await page.waitForTimeout(150)
    return Math.abs((await legs()) / before - 1)
  }, { timeout: 20000 }).toBeLessThan(0.02)
  const [handle, leg] = [await line('star-alioth', 'star-megrez'), await legs()]
  expect(Math.abs(handle - leg)).toBeLessThan(0.4 * handle)
  await openMenu(page, 'Tours')
  await page.getByRole('button', { name: 'What constellations really are' }).click()
  for (const name of ['Leo from the side', 'The Big Dipper']) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await expect(title(page)).toHaveText(name)
  }
  await expect.poll(named).toEqual(dipper)
  // Without a graphics card, a single picture takes longer than the usual limit.
  const patient = { timeout: 20000 }
  await expect.poll(() => line('star-alioth', 'star-megrez'), patient).toBeGreaterThan(1.25 * handle)
  await expect.poll(legs, patient).toBeLessThan(0.5 * leg)
  // The next one is whole again.
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(title(page)).toHaveText('Orion')
  await expect(page.locator('#labels .label.seen:text-is("Betelgeuse")')).toHaveCount(1)
  await expect(page.locator('#labels .label.seen:text-is("Rigel")')).toHaveCount(1)
  await expect.poll(() => line('star-betelgeuse', 'star-alnitak'), patient).toBeGreaterThan(0.7 * leg)
})

test.describe('in motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })
  const still = (page: Page) => expect.poll(() => page.evaluate(() => window.app.camera.travels), { timeout: 15000 }).toBe(false)
  async function onTheWayOut(page: Page) {
    await start(page)
    await search(page, 'leo')
    await still(page)
    await page.getByRole('button', { name: 'Pull it apart' }).click()
    await page.waitForTimeout(1000)
  }
  test('the scale used on the way out changes how much is seen, not where', async ({ page }) => {
    await onTheWayOut(page)
    await page.locator('#scale .track').focus()
    await page.keyboard.press('ArrowUp')
    await still(page)
    // In the middle of Leo, not at the Sun.
    expect(await away(page)).toBeGreaterThan(500)
  })
  test('another choice on the way out ends the turn', async ({ page }) => {
    await onTheWayOut(page)
    await search(page, 'sun')
    await expect(title(page)).toHaveText('Sun')
    const turn = () => page.evaluate(() => window.app.camera.yaw)
    const yaw = await turn()
    await still(page)
    expect(length(await eyeFrom(page, 'sun'))).toBeLessThan(1e8)
    expect(await turn()).toBeCloseTo(yaw, 2)
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  /** Turns the phone, and waits until the page knows. Until then the old size answers, and turning closes a search that is open. */
  const turn = async (page: Page, width: number, height: number) => {
    await page.setViewportSize({ width, height })
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(width)
    await frames(page)
  }
  test('large constellations fit from Earth and from the side', async ({ page }) => {
    await start(page)
    for (const [name, stars] of [['Orion', [...ORION, 'star-siguai']], ['Carina', ['canopus', 'miaplacidus']], ['Ursa Major', ['alkaid', 'dubhe', 'merak', 'taniaaustralis']], ['Leo', ['regulus', 'denebola', 'etaleonis']]] as const) {
      const ids = stars.map((id) => (id.startsWith('star-') ? id : `star-${id}`))
      await search(page, name)
      await expect(title(page)).toHaveText(name)
      await expect.poll(async () => (await spots(page, ids)).every((s) => s.free), name).toBe(true)
      await page.getByRole('button', { name: 'Pull it apart' }).click()
      await expect.poll(async () => (await spots(page, ['sun', ...ids])).every((s) => s.free), `${name} pulled apart`).toBe(true)
      // On its side, the phone has them next to each other. Turned back, above each other.
      await turn(page, 844, 390)
      await page.getByRole('button', { name: 'See it from Earth' }).click()
      await page.getByRole('button', { name: 'Pull it apart' }).click()
      await expect.poll(async () => (await spots(page, ['sun', ...ids])).every((s) => s.free), `${name} on a phone on its side`).toBe(true)
      await turn(page, 390, 844)
      await expect.poll(async () => (await spots(page, ['sun', ...ids])).every((s) => s.free), `${name} on a turned phone`).toBe(true)
    }
  })
})

test('the Milky Way stands behind the stars where it belongs, and can be switched off', async ({ page }) => {
  await start(page, 'free')
  /** Turns the eye to a point in the sky, given by right ascension and declination, and says how bright it is there and 14 degrees to both sides. */
  const look = async (ra: number, dec: number) => {
    const points = await page.evaluate(([ra, dec]) => {
      const { camera } = window.app
      const [tilt, rad] = [23.4392911 * (Math.PI / 180), Math.PI / 180]
      const [x, y, z] = [Math.cos(dec * rad) * Math.cos(ra * rad), Math.cos(dec * rad) * Math.sin(ra * rad), Math.sin(dec * rad)]
      const to = [x, y * Math.cos(tilt) + z * Math.sin(tilt), z * Math.cos(tilt) - y * Math.sin(tilt)]
      camera.look(Math.atan2(-to[1], -to[0]), Math.asin(-to[2]))
      const { right, up, forward } = camera.basis()
      const [a, b, c] = [right, up, forward].map((axis) => axis[0] * to[0] + axis[1] * to[1] + axis[2] * to[2])
      const px = innerHeight / 2 / camera.tan
      // The middle of the view: of what the card leaves free.
      const [cx, cy] = [(document.querySelector('#panel')!.getBoundingClientRect().left || innerWidth) / 2, innerHeight / 2]
      return [0, -14, 14].map((aside) => [cx + (a / c) * px + Math.tan(aside * rad) * px, cy - (b / c) * px] as [number, number])
    }, [ra, dec])
    await frames(page)
    return brightness(page, points)
  }
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('#labels, #signs')) el.style.visibility = 'hidden' })
  // The picture is loaded after the start. Its clouds are orange, and `brightness` measures blue.
  await expect.poll(async () => (await look(269, -30))[0]).toBeGreaterThan(45)
  const [cloud, ...beside] = await look(80.894, -69.756)
  expect(cloud).toBeGreaterThan(2 * Math.max(...beside))
  await openMenu(page, 'Settings')
  await page.getByRole('switch', { name: 'Glow of the Milky Way' }).click()
  await closeMenu(page)
  expect((await look(269, -30))[0]).toBeLessThan(30)
})

test('the Milky Way from outside has its glow, its dots, and a card, and the way back leads to the planets', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'milky way')
  await expect(title(page)).toHaveText('Milky Way')
  for (const name of ['Sun', 'Perseus Arm']) await expect(label(page, name)).toBeVisible()
  // In the whole galaxy, single stars would all stand in one spot.
  expect(await page.evaluate(() => window.app.places.filter(({ id }) => id.startsWith('star-')).length)).toBe(0)
  // The circle has no card of its own, so its name opens that of the galaxy.
  await label(page, 'Nearly all stars we see').click()
  await expect(page.locator('#panel')).toContainText('Cepheids, pulsating stars3,342')
  await page.keyboard.press('Escape')
  await label(page, 'Perseus Arm').click()
  await expect(title(page)).toHaveText('Perseus Arm')
  await expect(page).toHaveURL(/\/perseus-arm\/$/)
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('Measured places in it41')
  await page.locator('#panel').getByRole('button', { name: 'Milky Way' }).click()
  await expect(title(page)).toHaveText('Milky Way')
  // Closes the card, then lets go of the galaxy.
  for (let i = 0; i < 2; i++) await page.keyboard.press('Escape')
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Invisible borders' }).click()
  await page.keyboard.press('Escape')
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('body > :not(main), main > :not(canvas)')) el.style.opacity = '0' })
  // Straight down on the disc, from 200,000 light-years above its center.
  const up = 200_000
  const px = await page.evaluate(async (up) => {
    const { camera } = window.app
    const { CENTER, GALACTIC } = await import('/src/galactic.ts' as string) as typeof import('../../src/galactic.ts')
    const north = GALACTIC[2]
    camera.look(Math.atan2(north[1], north[0]), Math.asin(north[2]))
    camera.setEye(CENTER.map((c, i) => (c + north[i] * up) * 9.4607304725808e12) as [number, number, number])
    // How the direction to the Sun, and the one it is heading for, lie on the screen, in pixels for each light-year.
    const { right, up: high } = camera.basis()
    const scale = innerHeight / 2 / camera.tan / up
    return [0, 1].map((axis) => [right, high].map((side) => side.reduce((sum, v, i) => sum + v * GALACTIC[axis][i], 0) * scale))
  }, up)
  await frames(page, 20)
  // The dots of thousands of cepheids.
  expect(await yellow(page)).toBeGreaterThan(300)
  const sun = await place(page, 'sun')
  /** How much of full light comes from places so many kpc from the center, at angles counted from the Sun toward where it is heading. */
  const light = async (kpc: number, angles: number[]) => {
    const ly = kpc * 3261.56
    const values = await brightness(page, angles.map((angle) => {
      const [ahead, aside] = [CENTER_LY - ly * Math.cos((angle * Math.PI) / 180), ly * Math.sin((angle * Math.PI) / 180)]
      return [sun.x + px[0][0] * ahead + px[1][0] * aside, sun.y - px[0][1] * ahead - px[1][1] * aside] as [number, number]
    }))
    const middle = values.sort((a, b) => a - b)[values.length >> 1]
    return ((middle / 255 + 0.055) / 1.055) ** 2.4
  }
  // Behind the center, as far from it as the Sun, there are the discs alone. Their formula, added up from below to above, has
  // 52 solar masses for each square parsec, and the color of the glow has 84% blue.
  const mass = 1.3719 * Math.exp(-8.277 / 2 - 2.4 / 8.277) + 0.92391 * Math.exp(-8.277 / 2.8 - 2.4 / 8.277)
  const behind = (await light(8.277, [130, 145, 160, 175, 190, 205, 220])) / (0.838 * (1 - Math.exp(-mass / 2)))
  expect(behind).toBeGreaterThan(0.85)
  expect(behind).toBeLessThan(1.15)
  // The near end of the bar is on the side that the Sun is heading for.
  const [near, other] = [await light(3, [22, 25, 28, 31, 34]), await light(3, [-22, -25, -28, -31, -34])]
  expect(near).toBeGreaterThan(1.5 * other)
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('body > *, main > *')) el.style.opacity = '' })
  await page.getByRole('button', { name: 'System', exact: true }).click()
  await expect(title(page)).toHaveText('Solar System')
  await expect(label(page, 'Neptune')).toBeVisible()
})

test('the line of the chosen arm stands out, and coming close to something lets go of it', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'perseus arm')
  await expect(title(page)).toHaveText('Perseus Arm')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('How steeply it winds8.7 to 10.3°')
  await page.keyboard.press('Escape')
  await atRest(page)
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('body > :not(main), main > :not(canvas)')) el.style.opacity = '0' })
  await frames(page, 5)
  const sun = await place(page, 'sun')
  const light = async (id: string) => {
    const points = await page.evaluate(async ({ id, sun }) => {
      const { camera, eye } = window.app
      const { armOf } = await import('/src/arms.ts' as string) as typeof import('../../src/arms.ts')
      const { right, up, forward } = camera.basis()
      const from = eye()
      const flat = (p: ArrayLike<number>) => {
        const [x, y, z] = [right, up, forward].map((side) => side.reduce((sum, v, i) => sum + v * (p[i] * 9.4607304725808e12 - from[i]), 0))
        return [(x / z) * (innerHeight / 2 / camera.tan), (-y / z) * (innerHeight / 2 / camera.tan)]
      }
      const zero = flat([0, 0, 0])
      return armOf(id)!.points.map((p) => flat(p).map((v, axis) => v - zero[axis] + [sun.x, sun.y][axis]) as [number, number]).filter(([x, y]) => x > 5 && y > 5 && x < innerWidth - 5 && y < innerHeight - 5)
    }, { id, sun })
    expect(points.length).toBeGreaterThan(20)
    const values = (await brightness(page, points)).sort((a, b) => a - b)
    return values[values.length >> 1]
  }
  expect(await light('trace-perseus')).toBeGreaterThan(1.4 * await light('trace-outer'))
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('body > *, main > *')) el.style.opacity = '' })
  await page.keyboard.press('1')
  await frames(page, 5)
  const close = await place(page, 'sun')
  await page.mouse.move(close.x, close.y)
  await expect(async () => {
    await page.mouse.wheel(0, -400)
    await expect(title(page)).not.toHaveText('Perseus Arm', { timeout: 200 })
  }).toPass({ timeout: 10_000 })
  expect(await page.evaluate(() => window.app.camera.height / 9.4607304725808e12)).toBeLessThan(10_000)
})

test('far out, the galaxy takes the place of what was chosen, and from here, it has no name in the sky that would lead there', async ({ page }) => {
  await start(page)
  await search(page, 'earth')
  await expect(title(page)).toHaveText('Earth')
  await page.getByRole('slider', { name: 'Zoom' }).press('End')
  await expect(title(page)).toHaveText('Milky Way')
  await page.getByRole('button', { name: 'System', exact: true }).click()
  await expect(title(page)).toHaveText('Solar System')
  await page.keyboard.press('3')
  await page.evaluate(async () => {
    const { CENTER } = await import('/src/galactic.ts' as string) as typeof import('../../src/galactic.ts')
    // A bit to the side, because the Sun is in the middle of the view.
    window.app.camera.look(Math.atan2(-CENTER[1], -CENTER[0]) + 0.25, Math.asin(-CENTER[2] / Math.hypot(...CENTER)))
  })
  // The names of constellations stand in the same sky.
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Constellations' }).click()
  await page.keyboard.press('Escape')
  await expect(label(page, 'Scorpius')).toBeVisible()
  await expect(label(page, 'Milky Way').filter({ visible: true })).toHaveCount(0)
  await page.keyboard.press('g')
  await expect(title(page)).toHaveText('Milky Way')
  // Which of them have room depends on the way there.
  await expect.poll(() => page.locator('#labels .label').filter({ hasText: / Arm$/, visible: true }).count()).toBeGreaterThan(2)
})

test('in the galaxy, a hand holds its plane, a small map of a far place is not the Solar System, and zooming in ends at the black hole', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'milky way')
  await expect(label(page, 'Perseus Arm')).toBeVisible()
  /** Where a point of the disc is on the screen, far from any name. */
  const at = () => page.evaluate(async () => {
    const [{ outward }, { toView }] = await Promise.all(['/src/galactic.ts', '/src/camera.ts'].map((file) => import(file as string))) as [typeof import('../../src/galactic.ts'), typeof import('../../src/camera.ts')]
    const { camera, places, eye } = window.app
    const px = (p: [number, number, number]) => {
      const v = toView(p, eye(), camera.basis())
      return [v[0], -v[1]].map((x) => (x / v[2] / camera.tan) * (innerHeight / 2))
    }
    const [sun, spot] = [px([0, 0, 0]), px(outward(75, 0, 30_000 * 9.4607304725808e12))]
    const { x, y } = places.find(({ id }) => id === 'sun')!
    return { x: x + spot[0] - sun[0], y: y + spot[1] - sun[1] }
  })
  const before = await at()
  await page.mouse.move(before.x, before.y)
  await page.mouse.down()
  await page.mouse.move(before.x + 90, before.y + 40, { steps: 4 })
  await page.mouse.up()
  await frames(page)
  const after = await at()
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(4)

  // One light-year high, 21,000 light-years away.
  await page.keyboard.press('1')
  await page.keyboard.press('h')
  await page.evaluate(() => window.app.camera.restore('top', 0, Math.PI / 2, 1e13, [2e17, 0, 0]))
  await frames(page, 20)
  await expect(title(page)).toHaveText('Milky Way')
  await expect(page.locator('#words')).toContainText(/1 pixel is [\d.]+ billion km/)

  // Around the black hole, as after a first step of zooming at it. What fills the screen is still the galaxy.
  await page.evaluate(() => (location.hash = 'at=sgra&view=top&km=9e17&turn=0,90&card=galaxy'))
  await expect(label(page, 'Sagittarius A*')).toBeVisible()
  await frames(page, 20)
  await expect(title(page)).toHaveText('Milky Way')
  const { x, y } = await place(page, 'sgra')
  await page.mouse.move(x, y)
  await expect(async () => {
    await page.mouse.wheel(0, -900)
    await expect(title(page)).toHaveText('Sagittarius A*', { timeout: 100 })
  }).toPass()
})

/** Compares what is drawn around the black hole with the calculated pictures, each point with its own line of sight. */
async function glowIsRight(page: Page) {
  const { size, tilts, reach } = GLOW
  const { data } = await sharp(`src/textures/glow-${size * tilts}.webp`).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const { basis, tan } = await page.evaluate(() => ({ basis: window.app.camera.basis(), tan: window.app.camera.tan }))
  const [middle, eye] = [await place(page, 'sgra'), await eyeFrom(page, 'sgra')]
  const { height } = page.viewportSize()!
  // The orbit of a star can cross the gas, so the points are many.
  const points = Array.from({ length: 24 }, (_, i) => [[90, 200][i % 2] * Math.cos(i * 0.26), [90, 200][i % 2] * Math.sin(i * 0.26)])
  const wanted = points.map(([x, y]) => {
    const [across, high] = [(2 * tan * x) / height, (-2 * tan * y) / height]
    const back = unit(basis.forward.map((v, i) => -(v + across * basis.right[i] + high * basis.up[i])) as Vec3)
    // Where the line comes closest, in radii of the horizon: to the right and up as the pictures have it.
    const close = eye.map((v, i) => (v - back[i] * dot(eye, back)) / HOLE.horizonKm) as Vec3
    const right = unit(cross(HOLE.axis, back))
    const north = dot(HOLE.axis, back)
    const at = [dot(close, right), -dot(close, cross(back, right)) * Math.sign(north)].map((v) => Math.floor(((v + reach) / (2 * reach)) * size))
    const tilt = (Math.acos(Math.abs(north)) / (Math.PI / 2)) * (tilts - 1)
    const [first, share] = [Math.min(Math.floor(tilt), tilts - 2), tilt - Math.min(Math.floor(tilt), tilts - 2)]
    const red = [first, first + 1].map((tile) => data[(at[1] * size * tilts + tile * size + at[0]) * 3])
    return red[0] * (1 - share) + red[1] * share
  })
  const drawn = await brightness(page, points.map(([x, y]) => [middle.x + x, middle.y + y]), true)
  const off = drawn.map((v, i) => Math.abs(v - wanted[i])).sort((a, b) => a - b)
  expect(off[17]).toBeLessThan(12)
  // One side is clearly brighter than the other.
  expect(Math.max(...wanted) - Math.min(...wanted)).toBeGreaterThan(60)
}

test('from the whole galaxy, the way leads to the black hole in its center, and the stars race around it', async ({ page }) => {
  await start(page, 'free')
  await search(page, 'milky way')
  await expect(label(page, 'Sagittarius A*')).toBeVisible()
  await page.getByRole('button', { name: 'To the center' }).click()
  await expect(title(page)).toHaveText('Sagittarius A*')
  // Up close at once, like the Sun. One button leads out to the surrounding stars, then to the Sun, and back in.
  const step = page.locator('#panel .act > button').first()
  await expect(step).toHaveText('Surrounding stars')
  await step.click()
  for (const name of ['S2', 'S38', 'S9']) await expect(label(page, name)).toBeVisible()
  await expect(step).toHaveText('Zoom out to the Sun')
  await step.click()
  await expect(label(page, 'Sun')).toBeVisible()
  await expect(step).toHaveText('Up close')
  await step.click()
  await expect(step).toHaveText('Surrounding stars')
  // In a black sky, its light, as calculated for whoever looks from here.
  await frames(page, 20)
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('body > :not(main), main > :not(canvas)')) el.style.opacity = '0' })
  await glowIsRight(page)
  // From the other side of the plane in which the gas turns.
  await page.evaluate((axis) => {
    const { camera } = window.app
    const { height } = camera
    const below = axis.map((x) => -x)
    camera.look(Math.atan2(below[1], below[0]) + 0.5, Math.asin(below[2]) + 0.4)
    camera.offset = [0, 0, 0]
    camera.height = height
  }, HOLE.axis)
  await frames(page, 20)
  await glowIsRight(page)
  await page.evaluate(() => { for (const el of document.querySelectorAll<HTMLElement>('body > *, main > *')) el.style.opacity = '' })
  // On to one of its stars, which goes around in 16 years.
  await search(page, 'S0-2')
  await expect(title(page)).toHaveText('S2')
  await expect(label(page, 'Sagittarius A*')).toBeVisible()
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('One orbit takes 16.1 years.')
  // Close to the black hole, the star still holds the camera, so its orbit is what shows now.
  await expect(page.locator('#panel').getByRole('button', { name: 'Zoom out to the Sun' })).toBeVisible()
  const from = () => page.evaluate(() => { const { system, t } = window.app; return system.distance('sgra-s2' as never, 'sgra', t) })
  await page.evaluate(() => window.app.setTime(6713))
  await expect.poll(from).toBeLessThan(18e9)
  await page.evaluate(() => window.app.setTime(6713 + 8 * 365.25))
  await expect.poll(from).toBeGreaterThan(290e9)
  await expect(page.locator('#panel')).toContainText('Next time closestIn 2034')
  // Back at the planets, nothing of it is left.
  await page.keyboard.press('Escape')
  await page.keyboard.press('h')
  await expect(label(page, 'Neptune')).toBeVisible()
  await expect(label(page, 'Sagittarius A*')).toBeHidden()
})
