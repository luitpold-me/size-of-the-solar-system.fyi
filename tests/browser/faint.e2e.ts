import type { Page } from '@playwright/test'
import { brightness, drag, expect, frames, openDetails, openMenu, place, search, start, test, title } from './app.ts'

// Who saves data does not get these stars, and most tests save data. The music would only be in the way here.
const settings = (more = {}) => ({ cookies: [], origins: [{ origin: 'http://localhost:5173', localStorage: [{ name: 'settings', value: JSON.stringify({ intro: false, music: false, ...more }) }] }] })
test.use({ music: true, storageState: settings() })

const LY = 9.4607e12
const label = (page: Page, name: string) => page.locator(`#labels .label.seen:text-is("${name}")`)
/** Names of the files about these stars that the page has asked for, without the development server's modules that only hold their addresses. */
function listen(page: Page) {
  const asked: string[] = []
  page.on('request', (r) => { const [, name] = /\/faint\/([a-z]+(?:-\d+)?)\.bin$/.exec(r.url()) ?? []; if (name) asked.push(name) })
  return asked
}
const words = (page: Page) => page.locator('#title p').first()
/** Out to where the stars are, looking back at the Sun. */
async function leave(page: Page, ly: number) {
  await page.evaluate((km) => window.app.camera.restore('free', 0.6, 0.5, km, [0, 0, 0]), ly * LY)
  await frames(page, 4)
}
const light = (page: Page) => page.evaluate(() => (window.app.sky as unknown as { faintLight: number }).faintLight)

test('whoever stays with the planets gets nothing of the faint stars, and whoever leaves gets their dots once', async ({ page }) => {
  const asked = listen(page)
  await start(page, 'free')
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  await frames(page, 20)
  expect(asked).toEqual([])
  await page.goBack()
  await expect(title(page)).toHaveText('Solar System')
  await leave(page, 1200)
  await expect.poll(() => light(page)).toBe(1)
  expect(asked).toEqual(['dots'])
  await expect(words(page)).toContainText('What binoculars show from Earth.')
  // Back home, the sky is again only that of the naked eye.
  await leave(page, 0.001)
  expect(await light(page)).toBe(0)
  await leave(page, 1200)
  expect(await light(page)).toBe(1)
  expect(asked.filter((name) => name === 'dots')).toHaveLength(1)
  // The switch takes effect at once, in both directions.
  await openMenu(page, 'Options')
  await page.getByRole('switch', { name: /^Faint stars/ }).click()
  await page.keyboard.press('Escape')
  await expect.poll(() => light(page)).toBe(0)
  await expect(words(page)).toContainText('What the naked eye sees from Earth.')
})

test.describe('switched off', () => {
  test.use({ storageState: settings({ faint: false }) })
  test('they do not even load', async ({ page }) => {
    const asked = listen(page)
    await start(page, 'free')
    await leave(page, 1200)
    await frames(page, 30)
    expect(asked).toEqual([])
  })

  test('the one that somebody asks for shines all the same', async ({ page }) => {
    // It has no size, so a dot is all there is to see.
    await page.goto('/#hip-63510')
    await expect(title(page)).toHaveText('HIP 63510')
    // The gray marker would hide what is behind it.
    await page.addStyleTag({ content: '#labels { visibility: hidden }' })
    await leave(page, 0.5)
    await frames(page, 30)
    const { x, y, radius } = await place(page, 'hip-63510')
    expect(radius).toBe(0)
    const [star, beside] = await brightness(page, [[x, y], [x + 12, y + 12]])
    expect(star).toBeGreaterThan(beside + 80)
    expect(await light(page)).toBe(0)
  })
})

test.describe('saving data', () => {
  test.use({ music: false })
  test('they only come for whoever asks for one', async ({ page }) => {
    const asked = listen(page)
    await start(page, 'free')
    await leave(page, 1200)
    await frames(page, 30)
    expect(asked).toEqual([])
    await page.keyboard.press('/')
    await page.keyboard.type('hd 189733')
    await expect(page.locator('#found li')).toHaveText(['HIP 98505Star, HD 189733'])
    await page.keyboard.press('Enter')
    await expect(title(page)).toHaveText('HIP 98505')
    expect(asked).not.toContain('dots')
  })
})

/** A dot of a faint star that a click at this place means, and that nobody has met. */
const stranger = (page: Page) => page.evaluate(() => {
  const { faint } = window.app
  const view = document.querySelector('#view')!
  const met = faint.at.bind(faint)
  let hit: number | null = null
  const at = (x: number, y: number) => {
    hit = null
    view.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', bubbles: true }))
    return hit as number | null
  }
  // Only looks, so that nothing is sent for.
  faint.at = (place) => { hit = place; return undefined }
  try {
    // A star with a name nearby would get the click, from a little farther away than it is pointed at.
    for (let y = 120; y < innerHeight * 0.5; y += 5) for (let x = 500; x < innerWidth - 60; x += 5) {
      const star = at(x, y)
      if (star !== null && [[4, 0], [-4, 0], [0, 4], [0, -4]].every(([right, down]) => at(x + right, y + down) === star) && document.elementFromPoint(x, y) === view) return { x, y }
    }
  } finally { faint.at = met }
  return null
})

test('a click on one that nobody knows yet waits for its card, and opens it', async ({ page }) => {
  let arrive = () => {}
  const wait = new Promise<void>((go) => { arrive = go })
  await start(page, 'free')
  await leave(page, 900)
  await expect.poll(() => light(page)).toBe(1)
  await page.route(/\/tile-\d+\.bin$/, async (route) => { await wait; await route.continue() })
  await frames(page)
  const spot = await stranger(page)
  expect(spot).not.toBeNull()
  await page.mouse.click(spot!.x, spot!.y)
  await expect(page.locator('#status')).toContainText('Loading this star')
  arrive()
  await expect(title(page)).toHaveText(/^(HIP|HD|Gaia DR4) \d+$/)
  await expect(page.locator('#status')).not.toHaveClass('on')
  await expect(words(page)).toContainText('light-years from Earth')
  await expect(page).toHaveURL(/#(hip|hd|gaia)-\d+$/)
})

test('whoever does something else than wait for a star is not taken there', async ({ page }) => {
  let arrive = () => {}
  const wait = new Promise<void>((go) => { arrive = go })
  await start(page, 'free')
  await leave(page, 900)
  await expect.poll(() => light(page)).toBe(1)
  await page.route(/\/tile-\d+\.bin$/, async (route) => { await wait; await route.continue() })
  await frames(page)
  const spot = await stranger(page)
  await page.mouse.click(spot!.x, spot!.y)
  await expect(page.locator('#status')).toHaveClass('on')
  await drag(page, [600, 500], [700, 520])
  await expect(page.locator('#status')).not.toHaveClass('on')
  const come = page.waitForResponse(/\/tile-\d+\.bin$/)
  arrive()
  await come
  await frames(page, 30)
  await expect(title(page)).toHaveText('Stars we can see')
})

test('one is found by its number, is a globe up close, and its link leads back to it', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  await page.waitForFunction(() => window.app.met)
  await page.keyboard.type('hd 209458')
  await expect(page.locator('#found li')).toHaveText(['HIP 108859Star, HD 209458'])
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('HIP 108859')
  await expect(page).toHaveURL(/#hip-108859$/)
  await expect.poll(async () => (await place(page, 'hip-108859')).radius).toBeGreaterThan(50)
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('HD 209458, Gaia DR4')
  await expect(page.locator('#panel')).toContainText('Known planets')
  for (const link of ['/#hip-108859', '/#hd-209458']) {
    await page.goto('about:blank')
    await page.goto(link)
    await expect(title(page)).toHaveText('HIP 108859')
    await expect(page.locator('#status')).not.toContainText('Damaged')
  }
  await page.goto('about:blank')
  await page.goto('/#gaia-1234567890123456789')
  await expect(page.locator('#status')).toContainText('Damaged link')
})

test.describe('with a bad connection', () => {
  // The browser says itself that the files are missing.
  test.use({ quiet: async ({}, use) => use([]) })
  test('the rest works, and it says what is missing', async ({ page }) => {
    await page.route(/\/faint\/.*\.bin$/, (route) => route.abort())
    await start(page, 'free')
    await leave(page, 1200)
    await expect(page.locator('#status')).toContainText('The faint stars could not be loaded.')
    expect(await light(page)).toBe(0)
    await search(page, 'vega')
    await expect(title(page)).toHaveText('Vega')
  })

  test('a link stays what it is until its star arrives, and says each time that it did not', async ({ page }) => {
    let lost = true
    await page.route(/\/faint\/.*\.bin$/, (route) => (lost ? route.abort() : route.continue()))
    await page.goto('/#hip-108859')
    const status = page.locator('#status')
    await expect(status).toContainText('The faint stars could not be loaded.')
    // Once a second, the browser is told what this place looks like.
    await page.waitForTimeout(1500)
    await search(page, 'mars')
    await expect(title(page)).toHaveText('Mars')
    await page.evaluate(() => { document.querySelector('#status')!.textContent = '' })
    await page.goBack()
    await expect(status).toContainText('The faint stars could not be loaded.')
    await page.waitForTimeout(1500)
    lost = false
    await page.reload()
    await expect(title(page)).toHaveText('HIP 108859')
  })
})

test('clusters have a name among the stars, a card, and a place in the lists', async ({ page }) => {
  await start(page, 'free')
  await leave(page, 700)
  await expect(label(page, 'Pleiades')).toBeVisible()
  await search(page, 'm45')
  await expect(title(page)).toHaveText('Pleiades')
  await expect(words(page)).toHaveText('1,721 stars that were born together, 440 light-years from Earth.')
  await expect(page).toHaveURL(/\/pleiades\/$/)
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText(/Age56 to 200 million years/)
  // Among the planets, they have no name.
  await page.keyboard.press('Escape')
  await page.goto('/')
  await page.waitForFunction(() => window.app?.complete)
  await frames(page, 10)
  await expect(label(page, 'Pleiades')).toHaveCount(0)
})

test('the edge of the map shows from outside, keeps its card open, and goes with the other borders', async ({ page }) => {
  await start(page, 'free')
  const name = label(page, 'Here be dragons')
  await expect(name).toHaveCount(0)
  await search(page, 'here be dragons')
  await expect(title(page)).toHaveText('Here be dragons')
  await expect(words(page)).toHaveText('At least nine in ten of the stars shown here are inside.')
  await frames(page, 40)
  await expect(title(page)).toHaveText('Here be dragons')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('copper globe')
  await page.keyboard.press('Escape')
  await search(page, 'milky way')
  await expect(title(page)).toHaveText('Milky Way')
  await expect(name).toBeVisible()
  await openMenu(page, 'Options')
  await page.getByRole('switch', { name: 'Invisible borders' }).click()
  await page.keyboard.press('Escape')
  await expect(name).toHaveCount(0)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })
  test('clusters leave room for the names of the brightest stars', async ({ page }) => {
    await page.goto('/#stars-we-can-see')
    await expect(label(page, 'Sun')).toBeVisible()
    await expect.poll(() => light(page)).toBe(1)
    await frames(page, 30)
    const names = (await page.locator('#labels .label.seen').allTextContents()).filter((name) => name !== 'Sun')
    const clusters = names.filter((name) => /Cluster|Pleiades|Hyades|Beehive|Messier|IC /.test(name))
    expect(clusters.length).toBeGreaterThan(1)
    expect(names.length - clusters.length).toBeGreaterThan(clusters.length)
  })
})
