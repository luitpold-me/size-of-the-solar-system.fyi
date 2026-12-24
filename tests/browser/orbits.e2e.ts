import { expect, frames, openDetails, start, test, title } from './app.ts'

const label = (name: string) => `#labels .label:text-is("${name}")`

test('the ISS is found, and shows its orbit without a place on it', async ({ page }) => {
  await start(page)
  await expect(page.locator(label('ISS orbit'))).toBeHidden()
  await page.keyboard.press('/')
  await page.keyboard.type('space station')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('ISS')
  await expect(page.locator('#search input')).toHaveValue('ISS')
  await openDetails(page)
  await expect(page.locator('#panel > dl')).toContainText('Above the ground')
  await expect(page.locator('#panel')).toContainText('without its place on it')
  await expect(page.locator(label('ISS orbit'))).toBeVisible()
  // Its name leads to the line, and no dot claims to be the station.
  const marks = await page.evaluate(() => [...document.querySelectorAll('.leaders g')]
    .filter((g) => (g.querySelector('.line') as SVGElement).style.display !== 'none' && getComputedStyle(g).getPropertyValue('--c').trim() === '#ff7d6b')
    .map((g) => (g.querySelector('.dot') as SVGElement).style.display))
  expect(marks.length).toBeGreaterThan(0)
  expect(new Set(marks)).toEqual(new Set(['none']))
  await page.locator(label('Hubble orbit')).click()
  await expect(title(page)).toHaveText('Hubble')
})

test('from the planets side by side, what is missing on a date says so', async ({ page }) => {
  await start(page)
  await page.evaluate(() => window.app.setTime(Date.UTC(1960, 0, 1) / 864e5 - 10957.5))
  for (const [name, why] of [['ISS', 'still on the ground'], ['Cassini', 'still on the ground']]) {
    await page.keyboard.press('4')
    await expect(title(page)).toHaveText('Side by side')
    await page.keyboard.press('/')
    await page.keyboard.type(name)
    await page.keyboard.press('Enter')
    await expect(title(page)).toHaveText(name)
    await expect(page.locator('#title')).toContainText(why)
  }
  // After its end, the way leads to another date than before its start.
  await expect(page.locator('#title .go')).toHaveText('Go to November 1997')
  await page.evaluate(() => window.app.setTime(Date.UTC(2030, 0, 1) / 864e5 - 10957.5))
  await expect(page.locator('#title')).toContainText('burned up')
  await expect(page.locator('#title .go')).toHaveText('Go to August 2017')
})

test('a link opens the card of an orbit, also on a date without data', async ({ page }) => {
  const link = (time: string) => `/#at=earth&view=iso&km=2.4e4&turn=45,35&time=${time}&card=hubble`
  await page.goto(link('2005-06-01T00:00:00Z'))
  await page.waitForFunction(() => window.app?.places.length)
  await expect(title(page)).toHaveText('Hubble')
  await openDetails(page)
  await expect(page.locator('#panel > dl')).toContainText('28.5°')
  await page.evaluate(() => window.app.setTime(-5000))
  await expect(page.locator('#panel')).toContainText('Before April 24, 1990, Hubble was still on the ground.')
  await expect(page.locator(label('Hubble orbit'))).toBeHidden()
  await page.click('#panel .go')
  await expect(page.locator('#panel > dl')).toContainText('Speed around Earth')
  await expect(page.locator(label('Hubble orbit'))).toBeVisible()
})

test('orbits around Earth go with the option for lines and in the far view', async ({ page }) => {
  await page.goto('/#at=earth&view=iso&km=2.4e4&turn=45,35&time=2020-06-01T00:00:00Z')
  await page.waitForFunction(() => window.app?.places.length)
  await expect(page.locator(label('ISS orbit'))).toBeVisible()
  await page.evaluate(() => window.app.camera.jump(1e6))
  await frames(page)
  await expect(page.locator(label('ISS orbit'))).toBeHidden()
  await page.evaluate(() => window.app.camera.jump(2.4e4))
  await expect(page.locator(label('ISS orbit'))).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('switch', { name: 'Orbits and flight paths' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator(label('ISS orbit'))).toBeHidden()
})
