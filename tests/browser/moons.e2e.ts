import type { Page } from '@playwright/test'
import moons from '../../src/data/moons.json' with { type: 'json' }
import type { BodyId } from '../../src/bodies.ts'
import { brightness, expect, frames, openDetails, place, start, test, title } from './app.ts'

/** Where the moons without a size have to be in a view straight from above, px. */
async function spots(page: Page, planet: BodyId) {
  const center = await place(page, planet)
  const ids = moons.filter((m) => m.planet.toLowerCase() === planet).map((m) => m.id as BodyId)
  const all = await page.evaluate(({ ids, planet }) => {
    const { app } = window
    const px = innerHeight / app.camera.height
    const from = app.system.position(planet, app.t)
    return ids.map((id) => {
      const p = app.system.position(id, app.t)
      return { id, x: (p[0] - from[0]) * px, y: (from[1] - p[1]) * px }
    })
  }, { ids, planet })
  return all.map(({ id, x, y }) => ({ id, x: center.x + x, y: center.y + y }))
}

test('small moons are dots at their true places, and open their card', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, orbits: false, names: false })))
  await page.goto('/#at=saturn&view=top&km=5e7&turn=0,90&time=2026-06-09T00:00:00Z')
  await page.waitForFunction(() => window.app?.places.length && window.app.complete)
  await page.keyboard.press('Space')
  // The picture gets darker below the icons.
  await page.addStyleTag({ content: '#dusk { display: none }' })
  await frames(page)
  const free = (await spots(page, 'saturn')).filter(({ x, y }) => x > 80 && x < 1000 && y > 60 && y < 440)
  expect(free.length).toBeGreaterThan(60)
  // They come a few at a time, which takes longer on a busy computer. The clock is paused, so their places stay.
  await expect.poll(async () => {
    const light = await brightness(page, free.map(({ x, y }) => [x, y]))
    return light.filter((v) => v > 60).length / light.length
  }, { timeout: 20_000 }).toBeGreaterThan(0.95)
  // One that has no other nearby.
  const lone = free.find((a) => (free.every((b) => a === b || Math.hypot(a.x - b.x, a.y - b.y) > 40)))!
  await page.mouse.click(lone.x + 3, lone.y - 3)
  await expect(title(page)).toHaveText(moons.find((m) => m.id === lone.id)!.name)
  await openDetails(page)
  await expect(page.locator('#panel .body > dl')).toContainText('Not measured yet')
})

test('a moon is only shown for the years JPL has data for', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.select('daphnis'))
  await expect(title(page)).toHaveText('Daphnis')
  await expect(page.locator('#title')).toContainText('JPL’s data for Daphnis ends in January 2018.')
  await openDetails(page)
  await expect(page.locator('#panel dl')).toHaveCount(0)
  await page.click('#panel .go')
  await expect(page.locator('#clock time')).toContainText('2017')
  await expect(page.locator('#panel')).toContainText('From Saturn')
})

test('a moon whose data ends leaves the view at its planet, also after a jump to now', async ({ page }) => {
  const link = (time: string) => `/#at=daphnis&view=top&km=1e6&turn=0,90&time=${time}&speed=86400&card=daphnis`
  await page.goto(link('2018-01-12T00:00:00Z'))
  await page.waitForFunction(() => window.app?.places.length)
  await expect(page.locator('#title')).toContainText('JPL’s data for Daphnis ends in January 2018.')
  const stays = async () => {
    await expect(title(page)).toHaveText('Daphnis')
    expect(await page.evaluate(() => window.app.camera.height)).toBeLessThan(2e6)
    expect((await place(page, 'saturn')).visible).toBe(true)
  }
  await stays()
  await page.goto('about:blank')
  await page.goto(link('2015-01-01T00:00:00Z'))
  await expect(title(page)).toHaveText('Daphnis')
  await page.keyboard.press('n')
  await expect(page.locator('#title')).toContainText('JPL’s data for Daphnis ends in January 2018.')
  await expect(page.locator('#clock time')).toContainText(String(new Date().getUTCFullYear()))
  await stays()
})

test('after a jump in time, all small moons are back within a second', async ({ page }) => {
  // Names have a dark ground, and some moons are always behind one.
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, orbits: false, names: false })))
  await page.goto('/#at=saturn&view=top&km=5e7&turn=0,90&time=2026-06-09T00:00:00Z&paused')
  await page.waitForFunction(() => window.app?.places.length)
  await page.addStyleTag({ content: '#dusk { display: none }' })
  await frames(page, 60)
  await page.evaluate(() => window.app.setTime(-15000))
  await frames(page, 60)
  const seen = (await spots(page, 'saturn')).filter(({ x, y }) => x > 80 && x < 1000 && y > 90 && y < 440)
  const light = await brightness(page, seen.map(({ x, y }) => [x, y]))
  expect(light.filter((v) => v > 60).length / light.length).toBeGreaterThan(0.95)
})
