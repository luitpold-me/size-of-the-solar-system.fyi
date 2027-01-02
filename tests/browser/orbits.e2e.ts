import type { Page } from '@playwright/test'
import { gzipSync } from 'node:zlib'
import near from '../../src/data/near.json' with { type: 'json' }
import orbiters from '../../src/data/orbiters.json' with { type: 'json' }
import { packSwarm, type ElementSet } from '../../src/set-files.ts'
import { expect, frames, openDetails, openMenu, search, start, test, title } from './app.ts'

const label = (name: string) => `#labels .label:text-is("${name}")`
const DAY = 864e5
/** Days since J2000, good to a minute. */
const at = (date: number) => date / DAY - 10957.5
const measured = near.find(({ id }) => id === 'iss@earth')!.measured!
/** On this day, there is everything: places, and the list of satellites. */
const TODAY = orbiters.made * 1000
const link = (time: number, card = 'earth', km = 2.4e4) => `/#at=earth&view=iso&km=${km}&turn=45,35&time=${new Date(time).toISOString()}&card=${card}&paused`
async function open(page: Page, address: string) {
  await page.goto(address)
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
}

test('the ISS is found, is seen up close first, and its path leads to Earth', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  await page.keyboard.type('space station')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('ISS')
  await expect.poll(() => page.evaluate(() => window.app.camera.height)).toBeLessThan(0.2)
  await openDetails(page)
  await expect(page.locator('#panel .body > dl')).toContainText('Above the ground')
  await page.locator('#panel .path').click()
  await expect.poll(() => page.evaluate(() => window.app.camera.height)).toBeGreaterThan(1e4)
  await expect(title(page)).toHaveText('ISS')
  await page.locator('#panel .path').click()
  await expect.poll(() => page.evaluate(() => window.app.camera.height)).toBeLessThan(0.2)
})

test('a station grows: its card leads to the days on which something new arrived', async ({ page }) => {
  await open(page, link(TODAY, 'mir'))
  await expect(page.locator('#panel')).toContainText('burned up')
  await page.locator('#panel .go').click()
  await openDetails(page)
  const moments = page.locator('#panel').getByRole('button', { name: /Spektr/ })
  if (!(await moments.isVisible())) await page.locator('#panel summary', { hasText: 'Moments' }).click()
  await moments.click()
  await expect.poll(() => page.evaluate(() => window.app.camera.height)).toBeLessThan(0.1)
  expect(Math.abs(await page.evaluate(() => window.app.t) - at(Date.UTC(1995, 5, 2, 12)))).toBeLessThan(0.1)
  await expect(title(page)).toHaveText('Mir')
})

test('two weeks after the last measurement, only the orbits are left, and half a year later nothing', async ({ page }) => {
  await open(page, link(TODAY, 'iss'))
  await page.evaluate((t) => window.app.setTime(t), measured + 40)
  await expect(page.locator('#panel')).toContainText('Its place on the orbit is only known here until')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('without its place on it')
  // How the orbits turn until then depends on the last measurement, and not every name has room beside the words.
  const other = page.locator('#labels .label', { hasText: /^(Hubble|Tiangong) orbit$/ }).filter({ visible: true }).first()
  await expect(other).toBeVisible()
  // Their names lead to the line, and no dot claims to be a station.
  const marks = await page.evaluate(() => [...document.querySelectorAll('.leaders g')]
    .filter((g) => (g.querySelector('.line') as SVGElement).style.display !== 'none' && getComputedStyle(g).getPropertyValue('--c').trim() === '#d9cf4a')
    .map((g) => (g.querySelector('.dot') as SVGElement).style.display))
  expect(marks.length).toBeGreaterThan(0)
  expect(new Set(marks)).toEqual(new Set(['none']))
  const name = (await other.textContent())!.replace(' orbit', '')
  await other.click()
  await expect(title(page)).toHaveText(name)
  await page.evaluate((t) => window.app.setTime(t), measured + 200)
  await expect(page.locator('#panel')).toContainText('only known here until')
  await expect(page.locator(label('Hubble orbit'))).toBeHidden()
})

test('from the planets side by side, what is missing on a date says so', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.setTime(Date.UTC(1960, 0, 1) / 864e5 - 10957.5))
  for (const [name, why] of [['ISS', 'still on the ground'], ['James Webb', 'still on the ground'], ['Cassini', 'still on the ground']]) {
    await page.keyboard.press('4')
    await expect(title(page)).toHaveText('Sizes')
    await page.keyboard.press('/')
    await page.keyboard.type(name)
    await page.keyboard.press('Enter')
    await expect(title(page)).toHaveText(name)
    await expect(page.locator('#panel')).toContainText(why)
  }
  // After its end, the way leads to another date than before its start.
  await expect(page.locator('#panel .go')).toHaveText('Go to November 1997')
  await page.evaluate(() => window.app.setTime(Date.UTC(2030, 0, 1) / 864e5 - 10957.5))
  await expect(page.locator('#panel')).toContainText('burned up')
  await expect(page.locator('#panel .go')).toHaveText('Go to August 2017')
})

test('a link opens the card of what circles Earth, also on a date without data', async ({ page }) => {
  await open(page, link(Date.UTC(2005, 5, 1), 'hubble'))
  await expect(title(page)).toHaveText('Hubble')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('28.5°')
  await page.evaluate(() => window.app.setTime(-5000))
  await expect(page.locator('#panel')).toContainText('Before April 24, 1990, Hubble was still on the ground.')
  await page.click('#panel .go')
  await expect(page.locator('#panel .body > dl')).toContainText('Speed around Earth')
})

test('orbits around Earth go with the option for lines and in the far view', async ({ page }) => {
  await open(page, link(Date.UTC(2020, 5, 1)))
  await page.evaluate((t) => window.app.setTime(t), measured + 40)
  await expect(page.locator(label('ISS orbit'))).toBeVisible()
  await page.evaluate(() => window.app.camera.jump(1e6))
  await frames(page)
  await expect(page.locator(label('ISS orbit'))).toBeHidden()
  await page.evaluate(() => window.app.camera.jump(2.4e4))
  await expect(page.locator(label('ISS orbit'))).toBeVisible()
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Orbits and flight paths' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator(label('ISS orbit'))).toBeHidden()
})

const swarm = (page: Page) => page.locator('#panel .swarm')
const status = (page: Page) => page.locator('#status')

test('the button beside Earth’s name shows all satellites, and each has a card and a link', async ({ page }) => {
  await open(page, link(TODAY))
  await expect(swarm(page)).toHaveAttribute('aria-pressed', 'false')
  await swarm(page).click()
  await expect(status(page)).toContainText('active satellites. The dots show')
  await expect(swarm(page)).toHaveAttribute('aria-pressed', 'true')
  await frames(page, 20)
  // Somewhere on the disk of Earth, there is one below the pointer.
  const found = await page.evaluate(() => { const { x, y } = window.app.places.find(({ id }) => id === 'earth')!; return { x, y } })
  const names = page.locator('#labels .label.on')
  for (let i = 0; i < 40; i++) {
    await page.mouse.move(found.x + 5 * i - 60, found.y + 3 * i - 40)
    await frames(page, 2)
    if ((await names.count()) && !/^(Earth|ISS|Hubble|Tiangong)$/.test((await names.first().textContent())!)) break
  }
  const name = (await names.first().textContent())!
  await page.mouse.down()
  await page.mouse.up()
  await expect(title(page)).toHaveText(name)
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('Number in the catalog')
  await expect(page).toHaveURL(/#sat-\d+$/)
  // The view stays as it was. Loading the page again leads back to the same one, although it is only in the list.
  await page.waitForTimeout(1200)
  await page.reload()
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText(name)
})

test('the wheel over a dot keeps Earth in the middle, and what the pointer has passed leaves nothing behind', async ({ page }) => {
  await open(page, link(TODAY))
  await swarm(page).click()
  await expect(status(page)).toContainText('active satellites. The dots show')
  const { x, y } = await page.evaluate(() => window.app.places.find(({ id }) => id === 'earth')!)
  const met = () => page.evaluate(() => window.app.lines.filter((name) => name.startsWith('sat-')).length)
  let seen = 0
  for (let i = 0; i < 24 && seen < 4; i++) {
    await page.mouse.move(x + 6 * i - 70, y + 3 * i - 40)
    await frames(page, 2)
    if (!(await met())) continue
    seen++
    await page.mouse.wheel(0, seen % 2 ? 60 : -60)
    await frames(page, 2)
    expect(await met()).toBeLessThan(3)
  }
  expect(seen).toBeGreaterThan(2)
  await expect(title(page)).toHaveText('Earth')
  await expect(page).not.toHaveURL(/at=sat-/)
  await page.mouse.move(5, 5)
  await expect.poll(met).toBe(0)
})

test('by keyboard, the search switches them on and finds one by its name, and the line below the name leads to Earth', async ({ page }) => {
  await start(page)
  await search(page, 'satellites around')
  await expect(status(page)).toContainText('active satellites. The dots show')
  await expect(title(page)).toHaveText('Earth')
  await expect(swarm(page)).toHaveAttribute('aria-pressed', 'true')
  await search(page, 'calsphere 1')
  await expect(title(page)).toHaveText('CALSPHERE 1')
  await page.locator('#panel').getByRole('button', { name: 'Earth', exact: true }).click()
  await expect(title(page)).toHaveText('Earth')
})

test('from far away, the search leads to a satellite, also with Earth still chosen', async ({ page }) => {
  await open(page, '/#at=earth&view=free&km=90000&turn=30,20&card=earth')
  await swarm(page).click()
  await expect(status(page)).toContainText('active satellites. The dots show', { timeout: 20000 })
  await page.evaluate(() => window.app.camera.jump(1.5e8))
  await frames(page)
  await expect(title(page)).toHaveText('Earth')
  await search(page, 'calsphere 1')
  await expect(title(page)).toHaveText('CALSPHERE 1')
  await expect.poll(() => page.evaluate(() => window.app.camera.height), { timeout: 20000 }).toBeLessThan(1e6)
})

test('a link to a satellite that has left the list leads to Earth', async ({ page }) => {
  await open(page, '/#sat-1')
  await expect(status(page)).toContainText('not in the list of active ones')
  await expect(title(page)).toHaveText('Earth')
  await page.goto('about:blank')
  await open(page, link(TODAY, 'sat-1'))
  await expect(status(page)).toContainText('not in the list of active ones')
  await expect(title(page)).toHaveText('Earth')
  await expect.poll(() => page.evaluate(() => window.app.camera.height)).toBeLessThan(5e4)
})

test('without a place for the satellites, it says why', async ({ page }) => {
  await open(page, link(Date.UTC(1980, 5, 1)))
  await swarm(page).click()
  await expect(status(page)).toContainText('only how many objects were tracked around Earth: 5,')
  await page.evaluate(() => window.app.setTime(Date.UTC(1950, 5, 1) / 864e5 - 10957.5))
  await expect(status(page)).toContainText('There were no satellites yet.')
  await page.evaluate(() => window.app.setTime(Date.UTC(2050, 5, 1) / 864e5 - 10957.5))
  await expect(status(page)).toContainText('only known here until')
  await page.evaluate((t) => window.app.setTime(t), at(TODAY))
  await expect(status(page)).toContainText('active satellites. The dots show')
  for (let i = 0; i < 3; i++) await page.keyboard.press('.')
  await expect(status(page)).toContainText('time runs too fast')
  // The option in the menu is the same switch.
  await openMenu(page, 'Layers')
  const option = page.getByRole('switch', { name: 'Satellites' })
  await expect(option).toHaveAttribute('aria-checked', 'true')
  await option.click()
  await page.keyboard.press('Escape')
  await expect(swarm(page)).toHaveAttribute('aria-pressed', 'false')
  // Away from Earth, nothing is loaded for them.
  await page.evaluate(() => window.app.camera.jump(1e7))
  await frames(page)
  await openMenu(page, 'Layers')
  await option.click()
  await expect(status(page)).toContainText('can be seen around Earth')
})

test.describe('orbits from today', () => {
  const later = measured + 3
  const orbit = (epoch: number): ElementSet => ({ from: epoch, epoch, turns: 15.49, ex: 0.0004, ey: 0.0002, tilt: 51.63, node: 120, along: 200, drag: 0.0002 })

  test('they are used once the server has them', async ({ page }) => {
    await page.route('**/live/near-1.json', (route) => route.fulfill({ json: { made: orbiters.made + 3 * 86400, sets: { iss: [orbit(later)] } } }))
    const list = { made: orbiters.made + 3 * 86400, numbers: Int32Array.of(99001), names: ['TEST 1'], launches: ['2026-001A'], sets: [orbit(later)] }
    await page.route('**/live/satellites-1.bin', (route) => route.fulfill({ body: Buffer.from(gzipSync(packSwarm(list))), contentType: 'application/octet-stream' }))
    await open(page, link(TODAY, 'iss'))
    // Without them, there would only be its orbit by then.
    await expect.poll(() => page.evaluate((t) => window.app.system.exists('iss', t), measured + 16)).toBe(true)
    // Not before all of its files are there, or Safari reports those that no longer arrive.
    await open(page, link(TODAY + 2 * DAY))
    await page.reload()
    await page.waitForFunction(() => window.app?.places.length && window.app.complete)
    await swarm(page).click()
    await expect(status(page)).toContainText(/^1 active satellites/)
  })

  test('a link to the ISS waits for them, also up close and long after the site was made', async ({ page }) => {
    await page.route('**/live/near-1.json', async (route) => {
      await new Promise((go) => setTimeout(go, 400))
      await route.fulfill({ json: { made: orbiters.made + 20 * 86400, sets: { iss: [orbit(measured + 19), orbit(measured + 20)] } } })
    })
    await open(page, `/#at=iss&view=free&km=0.15&turn=45,20&time=${new Date((measured + 21 + 10957.5) * DAY).toISOString()}&card=iss&paused`)
    await expect(title(page)).toHaveText('ISS')
    expect(await page.evaluate(() => window.app.camera.height)).toBeLessThan(1)
    await expect(page.locator('#panel')).toContainText('above the ground')
  })

  test('without them, or with damaged ones, those that came along are used', async ({ page }) => {
    await page.route('**/live/near-1.json', (route) => route.fulfill({ json: { made: 1, sets: { iss: [{ epoch: 'soon' }], hubble: 5 } } }))
    await page.route('**/live/satellites-1.bin', (route) => route.fulfill({ body: Buffer.from(gzipSync(Buffer.from('nothing'))), contentType: 'application/octet-stream' }))
    await open(page, link(TODAY))
    await swarm(page).click()
    await expect(status(page)).toContainText(`${orbiters.active.toLocaleString('en-US')} active satellites`)
    expect(await page.evaluate((t) => window.app.system.exists('iss', t), measured + 16)).toBe(false)
  })
})
