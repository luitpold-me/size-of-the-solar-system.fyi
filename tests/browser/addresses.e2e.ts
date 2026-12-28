import type { Page } from '@playwright/test'
import { copyLink, expect, frames, listenToClipboard, openDetails, search, start, test, title } from './app.ts'

const path = (page: Page) => page.evaluate(() => location.pathname)
const ready = (page: Page) => page.waitForFunction(() => window.app?.places.length)

test('the address of an object opens it, and then goes along with what is chosen', async ({ page }) => {
  // Somebody who has never been here, but comes for Saturn: no first flight.
  await page.addInitScript(() => localStorage.clear())
  await page.goto('/saturn/')
  await ready(page)
  await expect(title(page)).toHaveText('Saturn')
  await expect(page.locator('#tour')).toBeHidden()
  // Its words are for those without the app, and for search engines, which read the page after the app has started.
  await expect(page.locator('#text')).toBeHidden()
  await expect(page.locator('#text')).toContainText('Diameter')
  await expect(page.locator('#text a[href="titan/"]')).toHaveCount(1)
  expect(await path(page)).toBe('/saturn/')

  for (const [name, address] of [['voyager 1', '/voyager-1/'], ['hydra', '/hydra/'], ['kuiper', '/kuiper-belt/'], ['iss', '/iss/'], ['orion', '/orion/'], ['milky way', '/milky-way/']]) {
    await search(page, name)
    await expect.poll(() => path(page)).toBe(address)
  }
  await expect(page).toHaveTitle('Milky Way | Size of the Solar System')
  await search(page, 'sirius')
  await expect.poll(() => path(page)).toBe('/sirius/')
  await page.keyboard.press('h')
  await expect.poll(() => path(page)).toBe('/')
  await expect(page).toHaveTitle('Size of the Solar System')
})

test('what needs data that is still on its way waits for it', async ({ page }) => {
  let arrive = () => {}
  const wait = new Promise<void>((go) => { arrive = go })
  await page.route(/ephemeris-rest\.bin$/, async (route) => { await wait; await route.continue() })
  await page.goto('/oort-cloud/')
  await expect(page.getByText('Loading small moons')).toBeVisible()
  arrive()
  await expect(title(page)).toHaveText('Oort cloud')
  await openDetails(page)
  await expect(page.locator('#panel')).toContainText('Voyager 1 reaches the inner edge')
})

// The longest name fills its line up to the button. A page of its own for each, because WebKit complains about pictures that it still unpacks when a page is left.
for (const [width, height] of [[360, 640], [390, 844], [844, 390], [1200, 800]]) for (const path of ['/europa/', '/gamma-trianguli-australis/', '/orion/']) {
  test(`nothing lies on top of the button that closes the details, ${width} × ${height}, ${path}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto(path)
    await ready(page)
    await openDetails(page)
    const covered = await page.locator('#panel .close').evaluate((button) => {
      const { x, y, width, height } = button.getBoundingClientRect()
      const spots = [0.1, 0.3, 0.5, 0.7, 0.9].flatMap((u) => [0.1, 0.3, 0.5, 0.7, 0.9].map((v) => [x + u * width, y + v * height]))
      return spots.filter(([a, b]) => !button.contains(document.elementFromPoint(a, b))).length
    })
    expect(covered).toBe(0)
  })
}

test('files are found from every address', async ({ page }) => {
  await page.goto('/jupiter/')
  await ready(page)
  await search(page, 'saturn')
  await expect(title(page)).toHaveText('Saturn')
  const credits = await page.evaluate(() => {
    const a = document.createElement('a')
    a.href = './credits.txt'
    return new URL(a.href).pathname
  })
  expect(credits).toBe('/credits.txt')
})

test('a shared link carries the name of the object, and loading it again changes nothing', async ({ page, context }) => {
  await listenToClipboard(page)
  await start(page, 'free')
  await search(page, 'mars')
  await expect(title(page)).toHaveText('Mars')
  const url = await copyLink(page)
  expect(new URL(url).pathname).toBe('/mars/')
  const other = await context.newPage()
  await other.goto(url)
  await ready(other)
  await frames(other)
  await expect(title(other)).toHaveText('Mars')
  expect(other.url()).toBe(url)
  await other.reload()
  await ready(other)
  expect(other.url()).toBe(url)
  // By then, the browser's history has the view, too.
  await expect.poll(() => other.evaluate(() => history.state?.view ?? '')).toContain('at=mars')
  await other.reload()
  await ready(other)
  await expect(title(other)).toHaveText('Mars')
  expect(other.url()).toBe(url)
})

test('links from before still work', async ({ page }) => {
  const hash = '#at=voyager1&view=top&km=4e7&turn=0,90&card=voyager1'
  await page.goto(`/${hash}`)
  await ready(page)
  await expect(title(page)).toHaveText('Voyager 1')
  await expect(page).toHaveURL(`/voyager-1/${hash}`)
})

test('the short links that the site uses without a connection lead to the object', async ({ page }) => {
  await page.goto('/#io')
  await ready(page)
  await expect(title(page)).toHaveText('Io')
  await expect.poll(() => path(page)).toBe('/io/')
})

test('without 3D, the page can be read', async ({ page, quiet }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/saturn/')
  await expect(page.locator('#status')).toContainText('needs WebGL 2')
  await expect(page.getByRole('heading', { name: 'Saturn', level: 1 })).toBeVisible()
  await expect(page.locator('#bar')).toBeHidden()
  const last = page.locator('#text ol li').last()
  await last.scrollIntoViewIfNeeded()
  await expect(last).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await page.getByRole('link', { name: 'Titan', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Titan', level: 1 })).toBeVisible()
  quiet.length = 0
})

test('the list of all objects leads to them', async ({ page }) => {
  await page.goto('/objects/')
  await page.getByRole('link', { name: 'Enceladus', exact: true }).click()
  await ready(page)
  await expect(title(page)).toHaveText('Enceladus')
})

test('feedback takes along what is in view, and the legal pages are two clicks away', async ({ page }) => {
  await page.goto('/titan/')
  await ready(page)
  await openDetails(page)
  await page.locator('#panel summary').last().click()
  const report = page.getByRole('link', { name: 'Report an error' })
  // Follows the link as far as our side of it goes.
  await report.evaluate((el) => el.addEventListener('click', (e) => e.preventDefault()))
  await report.click()
  const view = new URL((await report.getAttribute('href'))!).searchParams.get('view')!
  expect(view).toContain('/titan/#at=titan')
  await page.keyboard.press('Escape')
  await page.locator('#menu-button').click()
  await page.getByRole('button', { name: 'About', exact: true }).click()
  for (const name of ['Imprint', 'Privacy']) {
    const url = await page.getByRole('link', { name, exact: true }).evaluate((a: HTMLAnchorElement) => a.href)
    const answer = await page.request.get(url, { headers: { accept: 'text/html' } })
    expect(await answer.text()).toContain(`<h1>${name}</h1>`)
  }
})
