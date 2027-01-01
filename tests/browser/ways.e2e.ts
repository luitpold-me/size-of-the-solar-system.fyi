import { drag, expect, frames, look, search, start, test, title } from './app.ts'

// Ways through the app on which visitors got lost.

const height = 'window.app.camera.height'

test('the row of sizes cannot be dragged out of view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await start(page)
  await look(page, 'row')
  await frames(page, 10)
  for (const [from, to] of [[[380, 300], [10, 300]], [[380, 300], [10, 300]], [[200, 500], [200, 60]], [[200, 500], [200, 60]]] as [[number, number], [number, number]][]) await drag(page, from, to)
  await frames(page, 4)
  const seen = await page.evaluate(() => window.app.places.filter((p) => p.x + p.radius > 0 && p.x - p.radius < innerWidth && p.y + p.radius > 0 && p.y - p.radius < innerHeight * 0.6).length)
  expect(seen).toBeGreaterThan(0)
})

test('what is not there on this date is shown where it would be', async ({ page }) => {
  await start(page)
  await search(page, 'Daphnis')
  await expect(title(page)).toHaveText('Daphnis')
  const saturn = await page.evaluate(() => window.app.places.find((p) => p.id === 'saturn')!)
  expect(Math.hypot(saturn.x - 600, saturn.y - 400)).toBeLessThan(400)
  await expect.poll(() => page.evaluate(height)).toBeLessThan(2e7)
})

test('a ride that is left early does not end in the dark', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.startRide('jupiter'))
  await frames(page, 5)
  await page.evaluate(() => window.app.setTime(window.app.t + 10 / 1440))
  await frames(page, 2)
  // With motion, so that the way back takes its time.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.keyboard.press('Escape')
  await frames(page, 1)
  expect(await page.evaluate(height)).toBeGreaterThan(1.4e8)
})

test('of two names that lie over each other for a finger, the closer one is meant', async ({ page }) => {
  await start(page)
  await page.evaluate(async () => {
    const { Labels } = await import('/src/labels.ts' as string) as typeof import('../../src/labels.ts')
    const root = document.createElement('div')
    root.style.cssText = 'position: fixed; inset: 0; z-index: 9; background: #000'
    const style = document.createElement('style')
    // As high as on a phone.
    style.textContent = '.label { height: 44px !important; margin-top: -22px !important; line-height: 44px !important; }'
    document.body.append(root, style)
    const labels = new Labels(root, (id) => { document.body.dataset.picked = id }, () => true)
    const at = (id: 'venus' | 'mars', y: number) => ({ id, x: 100, y, radius: 0, visible: true, name: { x: 200, y } })
    labels.update([at('venus', 200), at('mars', 224)], null, null, { l: 0, r: 1200, t: 0, b: 800 }, [], 0)
  })
  for (const [y, id] of [[200, 'venus'], [210, 'venus'], [214, 'mars'], [224, 'mars']] as const) {
    await page.mouse.click(215, y)
    await expect(page.locator('body')).toHaveAttribute('data-picked', id)
  }
})

test('however many names are new in one picture, the page is laid out for them once', async ({ page }) => {
  await start(page)
  const counted = await page.evaluate(async () => {
    const { Labels } = await import('/src/labels.ts' as string) as typeof import('../../src/labels.ts')
    const { STARS } = await import('/src/bodies.ts' as string) as typeof import('../../src/bodies.ts')
    const root = document.createElement('div')
    document.body.append(root)
    const labels = new Labels(root, () => {}, () => true)
    await document.fonts.ready
    // Reading a width after a change is what makes the browser lay out everything again.
    let [changed, layouts, read] = [false, 0, 0]
    const append = root.append.bind(root)
    root.append = (...nodes) => { changed = true; append(...nodes) }
    const wide = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { ...wide, get(this: HTMLElement) {
      if (root.contains(this)) { read++; if (changed) layouts++; changed = false }
      return wide.get!.call(this) as number
    } })
    const places = STARS.slice(0, 20).map(({ id }, i) => ({ id, x: 100, y: 20 + 30 * i, radius: 0, visible: true }))
    labels.update(places, null, null, { l: 0, r: 1200, t: 0, b: 800 }, [], 0)
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', wide)
    const widths = places.map(({ id }) => labels.widthOf(id))
    root.remove()
    return { layouts, read, widths }
  })
  expect(counted.read).toBe(20)
  expect(counted.layouts).toBe(1)
  expect(Math.min(...counted.widths)).toBeGreaterThan(10)
})
