import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { build, preview } from 'vite'
import { expect, frames, search, test, title } from './app.ts'

/** Only the finished site keeps itself on the device, so these tests build one. */
// Who saves data keeps nothing.
test.use({ music: true })

test('starts without a connection after the first visit', async ({ page, quiet }, info) => {
  test.setTimeout(process.env.CI ? 300_000 : 100_000)
  const outDir = info.outputPath('site')
  await build({ logLevel: 'error', build: { outDir } })
  const site = await preview({ logLevel: 'error', build: { outDir }, preview: { port: 5200 + info.workerIndex, strictPort: false } })
  const address = `http://localhost:${(site.httpServer.address() as AddressInfo).port}/`
  let silent: Server | undefined
  /** Leaving while a map is on its way makes browsers report that, too. */
  const quietly = () => page.waitForTimeout(1500)
  try {
    await page.addInitScript(() => localStorage.setItem('settings', '{"intro":false,"music":false}'))
    await page.goto(`${address}credits.txt`)
    await page.evaluate(() => caches.open('files').then((c) => c.put('./assets/from-an-old-version.bin', new Response('old'))))
    await page.goto(address)
    await page.evaluate(() => navigator.serviceWorker.ready)
    const kept = () => page.evaluate(async () => (await (await caches.open('files')).keys()).map(({ url }) => url.slice(location.origin.length)))
    await expect.poll(kept).not.toContain('/assets/from-an-old-version.bin')
    expect(await kept()).toContain('/')
    // The faint stars are not part of that. Those that somebody has looked for stay.
    expect((await kept()).filter((name) => /\/(dots|signs|tile|hip|hd)-/.test(name))).toEqual([])
    await search(page, 'hip 108859')
    await expect(page.locator('#found li')).toHaveText(['HD 209458Star, HIP 108859'])
    await page.keyboard.press('Enter')
    await expect(title(page)).toHaveText('HD 209458')
    await expect.poll(async () => (await kept()).filter((name) => /\/(dots|signs|tile|hip|hd)-/.test(name)).map((name) => /\/([a-z]+)-/.exec(name.slice(7))![1])).toEqual(expect.arrayContaining(['dots', 'hip', 'tile']))
    // A newer version is brought here while the old one still runs.
    await page.evaluate(() => caches.open('files').then((c) => c.put('./assets/from-a-newer-version.js', new Response('new'))))

    // First a connection that never answers, as on a train, then none at all.
    await site.close()
    silent = createServer(() => {}).listen(Number(new URL(address).port))
    for (const connection of ['silent', 'none']) {
      if (connection === 'none') {
        silent.closeAllConnections()
        await new Promise((done) => silent!.close(done))
      }
      await page.goto(address, { waitUntil: 'commit' })
      await expect(title(page), connection).toHaveText('Solar System', { timeout: 15_000 })
      await search(page, 'voyager 1')
      await expect(title(page)).toHaveText('Voyager 1')
      // In WebKit, the page never counts as loaded while something still waits for an answer.
      await page.goto(`${address}#hip-108859`, { waitUntil: 'commit' })
      await expect(title(page), connection).toHaveText('HD 209458', { timeout: 15_000 })
      await search(page, 'io')
      await expect(title(page)).toHaveText('Io')
      await frames(page, 60)
      await expect(page.locator('#status')).not.toHaveClass('on')
      await quietly()
      await page.goto(`${address}saturn/`, { waitUntil: 'commit' })
      await expect(title(page), connection).toHaveText('Saturn', { timeout: 15_000 })
      await expect(page).toHaveURL(`${address}saturn/`)
      expect(await page.evaluate(() => fetch('/assets/from-a-newer-version.js').then((r) => r.text()))).toBe('new')
      await quietly()
    }
  } finally {
    silent?.closeAllConnections()
    silent?.close()
    await site.close().catch(() => {})
  }
  // Larger maps were not seen before, and the browser reports that they cannot be loaded now. Firefox gives no text for that.
  quiet.splice(0, quiet.length, ...quiet.filter((message) => !/fetch|load|network|^JSHandle@object$/i.test(message)))
})
