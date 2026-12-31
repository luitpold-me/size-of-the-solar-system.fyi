import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import manifest from '../../src/data/swarm.json' with { type: 'json' }
import { EPOCH, advance, drift } from '../../src/swarm.ts'
import { AU_KM } from '../../src/system.ts'
import { brightness, expect, frames, openDetails, openMenu, place, start, test, title } from './app.ts'

/** Until the worker has sent all parts for the moment that is shown. */
const ready = async (page: Page) => {
  await page.waitForFunction(() => window.app.belts.clouds.every((c) => Math.abs(window.app.t - c.at) <= 31))
  await frames(page)
}

/** Where the calculation has the centaurs, km: at the last step before a moment, and `days` after it. */
function centaurs(step: number, days: number) {
  const file = readFileSync('src/data/swarm.bin')
  const all = new Float32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))
  const count = manifest.groups.find((g) => g.id === 'centaurs')!.shown
  const s = Float64Array.from(all.subarray(-count * 6))
  advance(s, 0, step, { ...manifest, pulls: all.subarray(0, manifest.steps * (3 + 3 * manifest.gm.length)) })
  return Array.from({ length: count }, (_, i) => {
    drift(s, i * 6, days, manifest.sun)
    return [s[i * 6] * AU_KM, s[i * 6 + 1] * AU_KM]
  })
}

test('dots are drawn where the calculation has them, decades away and between its steps', async ({ page }) => {
  // Without the other groups, the centaurs of an open card are the only dots.
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false, belts: false, orbits: false, names: false })))
  await page.goto('/#at=sun&view=top&km=2.4e9&turn=0,90&card=centaurs')
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText('Centaurs')
  await page.keyboard.press('Space')
  // As far from a step as possible. By then, a centaur at 8 au has moved by seven pixels.
  const [step, days] = [-200, 29]
  await page.evaluate((x) => window.app.setTime(x), EPOCH + step * manifest.step + days)
  await ready(page)
  const sun = await place(page, 'sun')
  const px = await page.evaluate(() => innerHeight / window.app.camera.height)
  const spots = (days: number) => centaurs(step, days).map(([x, y]): [number, number] => [sun.x + x * px, sun.y - y * px])
    // Clear of the controls, the title, and the open card.
    .filter(([x, y]) => x > 70 && x < 840 && y > 60 && y < 440)
  expect(spots(days).length).toBeGreaterThan(40)
  // In the middle between four pixels, each of them gets only part of the light.
  const share = (all: number[]) => all.filter((v) => v > 60).length / all.length
  expect(share(await brightness(page, spots(days)))).toBeGreaterThan(0.95)
  expect(share(await brightness(page, spots(0)))).toBeLessThan(0.5)
})

test('a link opens the asteroid belt, and the menu hides the dots', async ({ page }) => {
  await page.goto('/#at=sun&view=top&km=1.15e9&turn=0,90&card=belt')
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText('Asteroid belt')
  await openDetails(page)
  await expect(page.locator('#panel .body > dl')).toContainText(manifest.groups.find((g) => g.id === 'belt')!.known.toLocaleString('en-US'))
  await ready(page)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await frames(page)
  // A circle around the Sun, 2.7 au wide, in the middle of the belt.
  const ring = async () => {
    const sun = await place(page, 'sun')
    const r = 2.7 * AU_KM * await page.evaluate(() => innerHeight / window.app.camera.height)
    const spots = Array.from({ length: 200 }, (_, i): [number, number] => [sun.x + r * Math.cos(i), sun.y + r * Math.sin(i)])
    return (await brightness(page, spots)).filter((v) => v > 40).length
  }
  const full = await ring()
  expect(full).toBeGreaterThan(80)
  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Asteroids and small moons' }).click()
  await page.keyboard.press('Escape')
  await frames(page)
  // Names and lines stay.
  expect(await ring()).toBeLessThan(full / 3)
})

test('without the file of the small bodies, everything else works and says so', async ({ page, quiet }) => {
  await page.route((url) => url.pathname.includes('swarm') && url.pathname.endsWith('.bin') && !/[?&](url|import)/.test(url.search), (r) => r.fulfill({ status: 500 }))
  await start(page)
  await expect(page.locator('#status')).toHaveText('The asteroids and icy bodies could not be loaded.')
  await page.evaluate(() => window.app.select('earth'))
  await expect(title(page)).toHaveText('Earth')
  // Opening a card of theirs is a new try.
  await page.unrouteAll()
  await page.keyboard.press('/')
  await page.keyboard.type('centaurs')
  await page.keyboard.press('Enter')
  await ready(page)
  // The browser itself reports the failed request.
  expect(quiet.splice(0).filter((e) => !e.includes('500'))).toEqual([])
})

test('close to a planet no dots pass for stars', async ({ page }) => {
  // The stars alone, with the dots switched off, are the measure.
  const lights = async (belts: boolean) => {
    await page.evaluate((belts) => localStorage.setItem('settings', JSON.stringify({ intro: false, belts, orbits: false, names: false, band: false })), belts)
    await page.goto('about:blank')
    await page.goto('/#at=earth&view=free&km=40000&turn=45,20&time=2026-06-09T00:00:00Z')
    await page.waitForFunction(() => window.app?.places.length)
    if (belts) await ready(page)
    await frames(page)
    const grid = Array.from({ length: 6000 }, (_, i): [number, number] => [80 + (i % 100) * 7, 80 + Math.floor(i / 100) * 7])
    return (await brightness(page, grid)).filter((v) => v > 40).length
  }
  await start(page)
  const stars = await lights(false)
  expect(Math.abs(await lights(true) - stars)).toBeLessThan(20)
})
