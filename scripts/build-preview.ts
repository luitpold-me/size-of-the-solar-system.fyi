/**
 * The pictures that other sites and phones show for links to this one, and its icons. The pictures are the app itself,
 * drawn at true scale. Needs the development server (`npm run dev`) and the browser of the tests (`npx playwright install`).
 * `npm run data:preview saturn orion` draws only these.
 */
import { mkdir } from 'node:fs/promises'
import { chromium, type Page } from '@playwright/test'
import sharp from 'sharp'
import { runnerImport } from 'vite'
import type { Thing } from '../src/addresses.ts'
import { basisOf } from '../src/camera.ts'
import { fromUnix } from '../src/time.ts'

// Node alone does not read the data files the way the app imports them.
const { SITE, THINGS, addressOf } = (await runnerImport<typeof import('../src/addresses.ts')>('./src/addresses.ts')).module

const DEG = Math.PI / 180
// Saturn on Cassini's last day, when the Sun stood high above this side of the rings.
const SATURN = '#at=saturn&view=free&km=362000&from=72748,53220,-19514&turn=125.0,24&time=2017-09-15T11:55:00.000Z&paused'

// The only maps of the moons of Uranus show the side that the Sun lit when Voyager 2 was there. Today it lights the other one.
const VOYAGER = '1986-01-24T18:00:00.000Z'
const WHEN: Partial<Record<Thing['id'], string>> = { miranda: VOYAGER, ariel: VOYAGER, umbriel: VOYAGER, titania: VOYAGER, oberon: VOYAGER }

const only = process.argv.slice(2)
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
async function open(orbits = true) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce', deviceScaleFactor: 2 })
  // So small a picture has no room for the names of fifteen moons.
  await page.addInitScript((orbits) => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false, orbits })), orbits)
  return page
}

async function draw(page: Page, path: string, name: string, words: string, file: string) {
  await page.goto('about:blank')
  await page.goto(`http://localhost:5173/${path}`)
  await page.waitForFunction(() => window.app?.complete)
  await page.addStyleTag({ content: `
    #scale, #messages, #menu-button, #search { display: none !important; }
    /* The app centers what it shows in the room above these two, so they go below the picture. */
    #title, #deck { inset: 100% auto auto 0 !important; }
    /* The name needs a calm ground. */
    #poster { position: fixed; inset: 0; display: flex; flex-direction: column; justify-content: end; padding: 0 64px 56px; background: radial-gradient(ellipse 760px 330px at 0 100%, #000 30%, transparent); color: var(--ink); }
    #poster b { margin-left: -4px; font-size: 70px; font-weight: 250; letter-spacing: -0.012em; line-height: 1.15; }
    #poster span { color: var(--light); font-size: 28px; }
  ` })
  await page.evaluate(([name, words]) => {
    const poster = document.createElement('p')
    poster.id = 'poster'
    for (const [tag, text] of [['b', name], ['span', words]]) poster.appendChild(document.createElement(tag)).textContent = text
    document.body.append(poster)
  }, [name, words])
  // Maps arrive after the first picture.
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1200)
  await sharp(await page.screenshot()).resize(1200, 630).jpeg({ quality: 76, mozjpeg: true }).toFile(`public/${file}`)
}

/** A globe on the right, most of its lit side toward us. */
async function globe(page: Page, id: Thing['id']) {
  const time = WHEN[id]
  const t = fromUnix((time ? Date.parse(time) : Date.now()) / 1000)
  const [radius, x, y] = await page.evaluate(([id, t]) => [window.app.radius(id as 'sun'), ...window.app.system.position(id as 'sun', t)], [id, t] as const)
  const [yaw, pitch] = [Math.atan2(-y, -x) + 42 * DEG, 14 * DEG]
  const km = (2 * radius) / 0.66
  const aside = basisOf({ yaw, pitch }).right.map((r) => -r * km * 0.42)
  return `#at=${id}&view=free&km=${km}&from=${aside.join(',')}&turn=${yaw / DEG},${pitch / DEG}${time ? `&time=${time}&paused` : ''}`
}
/** The path of a probe that leaves, with the planets around the Sun. */
const leaving = (page: Page, id: Thing['id']) => page.evaluate((id) => {
  const { system, t } = window.app
  return `#at=sun&view=top&km=${system.distance(id as 'voyager1', 'sun', t) * 2.3}&turn=0,90&card=${id}`
}, id)

const MAPPED = new Set(['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'phobos', 'jupiter', 'io', 'europa', 'ganymede', 'callisto', 'mimas', 'enceladus', 'tethys', 'dione', 'rhea',
  'titan', 'iapetus', 'phoebe', 'uranus', 'miranda', 'ariel', 'umbriel', 'titania', 'oberon', 'neptune', 'triton', 'pluto', 'charon', 'ceres', 'vesta', 'eros'])
const todo = THINGS.filter(({ id }) => !only.length || only.includes(addressOf(id))).flatMap((thing) => {
  const { id } = thing
  const how = id === 'saturn' ? async () => SATURN : MAPPED.has(id) ? globe : 'leaving' in thing && thing.leaving ? leaving
    : !('look' in thing) && !['iss', 'hubble'].includes(id) || id === 'sgra' ? async () => addressOf(id) + '/' : null
  return how ? [{ thing, how }] : []
})
await mkdir('public/previews', { recursive: true })
if (!only.length) await draw(await open(), SATURN, SITE, 'At true scale. Nothing enlarged, nothing made up.', 'preview.jpg')
await Promise.all(Array.from({ length: 4 }, async () => {
  // Around a globe, the orbits of everything else are only noise.
  const [plain, lines] = [await open(false), await open()]
  for (const page of [plain, lines]) {
    await page.goto('http://localhost:5173/')
    await page.waitForFunction(() => window.app?.complete)
  }
  for (let next = todo.pop(); next; next = todo.pop()) {
    const { id, name } = next.thing
    const page = next.how === globe ? plain : lines
    await draw(page, await next.how(page, id), name, `${SITE}, at true scale`, `previews/${addressOf(id)}.jpg`)
  }
}))

if (!only.length) {
  const page = await open()
  await page.goto('http://localhost:5173/')
  // Phones round the corners themselves, so the icon fills its square.
  const mark = (await page.locator('link[rel=icon]').getAttribute('href'))!.replace(/^data:image\/svg\+xml,/, '')
  const svg = decodeURIComponent(mark).replace(/<path[^>]*\/>/, "<rect width='32' height='32'/>")
  for (const [size, name] of [[180, 'icon'], [192, 'icon-192'], [512, 'icon-512']] as const) {
    await sharp(Buffer.from(svg), { density: 1200 }).resize(size, size).png({ palette: true }).toFile(`public/${name}.png`)
  }
}
await browser.close()
