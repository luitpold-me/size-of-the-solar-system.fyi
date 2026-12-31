import { brightness, expect, frames, openDetails, openMenu, start, test, title } from './app.ts'

const label = (name: string) => `#labels .label:text-is("${name}")`
const EARTH = '/#at=earth&view=top&km=1.05e6&turn=0,90&time=2026-12-24T00:00:00Z'

test('the search leads to a border, and its name opens its card', async ({ page }) => {
  await start(page)
  await page.keyboard.press('/')
  await page.keyboard.type('oort')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Oort cloud')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('nobody has ever seen an object there')
  await expect(page.locator(label('Oort cloud'))).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.app.camera.height)).toBeGreaterThan(1e13)

  await page.goto('about:blank')
  await page.goto('/#at=sun&view=top&km=9.6e10&turn=0,90&time=2026-12-24T00:00:00Z')
  await page.waitForFunction(() => window.app?.places.length)
  await page.locator(label('Heliosphere')).click()
  await expect(title(page)).toHaveText('Heliosphere')
  await openDetails(page)
  await expect(page.locator('#panel .body > dl')).toContainText('August 25, 2012, at 122 au')
  await page.keyboard.press('Escape')
  await expect(title(page)).toHaveText('Heliosphere')
  await page.keyboard.press('Escape')
  await expect(page.locator('#title')).toBeHidden()
})

test('an outline is drawn where the model has it, and goes with its option', async ({ page }) => {
  await page.goto(EARTH)
  await page.waitForFunction(() => window.app?.places.length)
  await expect(page.locator(label('Earth’s magnetosphere'))).toBeVisible()
  await frames(page, 20)
  // A name could stand right there.
  await page.addStyleTag({ content: '#labels { opacity: 0; }' })
  // Along a line from Earth toward the Sun: dark inside, a bright rim ten radii out, dark outside.
  const rim = () => page.evaluate(() => {
    const { app } = window
    const { x, y } = app.places.find((p) => p.id === 'earth')!
    const p = app.system.position('earth', app.t)
    const long = Math.hypot(p[0], p[1])
    const px = (10.18 * 6378.14 * innerHeight) / app.camera.height
    // Seen from the north, with the x axis to the right and y up.
    return [0.7, 0.98, 1.4].map((k) => [x - (p[0] / long) * px * k, y + (p[1] / long) * px * k] as [number, number])
  })
  const [inside, edge, outside] = await brightness(page, await rim())
  expect(edge).toBeGreaterThan(inside + 25)
  expect(edge).toBeGreaterThan(outside + 25)

  await openMenu(page, 'Layers')
  await page.getByRole('switch', { name: 'Invisible borders' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator(label('Earth’s magnetosphere'))).toBeHidden()
  await frames(page, 20)
  expect((await brightness(page, await rim()))[1]).toBeLessThan(outside + 10)
  // The one that is chosen is there all the same.
  await page.keyboard.press('/')
  await page.keyboard.type('earth’s mag')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Earth’s magnetosphere')
  await expect(page.locator(label('Earth’s magnetosphere'))).toBeVisible()
})

test('a link opens a border in the free view, and from inside it has no name', async ({ page }) => {
  await page.goto('/#at=jupiter&view=free&km=2.2e7&turn=-45,35&time=2026-12-24T00:00:00Z&card=jupiterfield')
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText('Jupiter’s magnetosphere')
  await expect(page.locator(label('Jupiter’s magnetosphere'))).toBeVisible()
  // Close to Jupiter, looking around: the walls are in view on all sides, but none of them is an outline.
  await page.evaluate(() => window.app.camera.jump(2e6))
  for (let i = 0; i < 8; i++) {
    await page.evaluate(() => { window.app.camera.yaw += Math.PI / 4 })
    await frames(page, 3)
    await expect(page.locator(label('Jupiter’s magnetosphere'))).toBeHidden()
  }
})

test('the haze of the Oort cloud stays on the way in, with its name on the screen', async ({ page }) => {
  for (const km of ['3e13', '6e12', '2e12', '1.2e12']) {
    await page.goto('about:blank')
    await page.goto(`/#at=sun&view=top&km=${km}&turn=0,90&time=2026-12-24T00:00:00Z&card=oort`)
    await page.waitForFunction(() => window.app?.places.length)
    await expect(page.locator(label('Oort cloud')), km).toBeVisible()
    // 6,000 au from the Sun, where all estimates agree, or at the edge of the screen.
    const at = await page.evaluate(() => {
      const { x, y } = window.app.places.find((p) => p.id === 'sun')!
      return [x - Math.min(x - 20, (6000 * 149597870.7 * innerHeight) / window.app.camera.height), y] as [number, number]
    })
    expect((await brightness(page, [at]))[0], km).toBeGreaterThan(20)
  }
})

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('a name leads to the upper right of its outline, as without motion', async ({ page }) => {
    await page.goto('/#at=earth&view=free&km=900000&turn=60,15&time=2026-12-24T00:00:00Z')
    await page.waitForFunction(() => window.app?.places.length)
    const name = page.locator(label('Earth’s magnetosphere'))
    await expect(name).toBeVisible()
    await frames(page, 30)
    const [box, earth] = [(await name.boundingBox())!, await page.evaluate(() => window.app.places.find(({ id }) => id === 'earth')!)]
    expect(box.x).toBeGreaterThan(earth.x)
    expect(box.y).toBeLessThan(earth.y)
  })

  test('a name stays when pointed at, and moves along its outline without jumps', async ({ page }) => {
    await page.goto('/#at=sun&view=free&km=9.6e10&turn=-90,35&time=2026-12-24T00:00:00Z&card=heliosphere')
    await page.waitForFunction(() => window.app?.places.length)
    await page.evaluate(() => { window.app.camera.yaw += Math.PI / 4 })
    const name = page.locator(label('Heliosphere'))
    await expect(name).toBeVisible()
    await page.evaluate(() => {
      const el = [...document.querySelectorAll('#labels .label')].find((e) => e.textContent === 'Heliosphere') as HTMLElement
      const seen: string[] = []
      Object.assign(window, { seen })
      const look = () => { seen.push(el.style.visibility); requestAnimationFrame(look) }
      requestAnimationFrame(look)
    })
    await name.hover()
    await frames(page, 30)
    expect(new Set(await page.evaluate(() => (window as unknown as { seen: string[] }).seen))).toEqual(new Set(['visible']))
    await page.mouse.move(5, 300)

    // Looking around by half a turn. The name leads to a point, and that is what must not jump.
    const steps = await page.evaluate(async () => {
      const i = [...document.querySelectorAll('#labels .label')].findIndex((e) => e.textContent === 'Heliosphere')
      const line = document.querySelectorAll<SVGPathElement>('.leaders g .line')[i]
      const point = () => line.style.display === 'none' ? null : line.getAttribute('d')!.match(/^M(\S+) ([^V]+)V/)!.slice(1).map(Number)
      const steps: number[] = []
      window.app.camera.yaw -= Math.PI / 2
      let before: number[] | null = null
      let last = 0
      for (let n = 0; n < 240; n++) {
        window.app.camera.yaw += Math.PI / 240
        const time = await new Promise<number>(requestAnimationFrame)
        const now = point()
        // It glides in real time, so it may go further in a frame that took longer on a busy computer.
        if (now && before) steps.push(Math.hypot(now[0] - before[0], now[1] - before[1]) / Math.max(1, (time - last) / (1000 / 60)))
        before = now
        last = time
      }
      return steps
    })
    expect(steps.length).toBeGreaterThan(60)
    expect(Math.max(...steps)).toBeLessThan(100)
  })
})
