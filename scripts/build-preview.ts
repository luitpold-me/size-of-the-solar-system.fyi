/**
 * The pictures that other sites and phones show for links to this one, those in the README, and the icons. The pictures
 * are the app itself, drawn at true scale. Needs the development server (`npm run dev`) and the browser of the tests (`npx playwright install`).
 * `npm run data:preview saturn orion` draws only these, and `npm run data:preview readme` only those in the README.
 */
import { mkdir } from 'node:fs/promises'
import { chromium, type Page } from '@playwright/test'
import sharp from 'sharp'
import { runnerImport } from 'vite'
import type { Thing } from '../src/addresses.ts'
import type { BodyId } from '../src/bodies.ts'
import { basisOf } from '../src/camera.ts'
import { reachOf } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'

// Node alone does not read the data files the way the app imports them.
const { SITE, THINGS, addressOf } = (await runnerImport<typeof import('../src/addresses.ts')>('./src/addresses.ts')).module

const DEG = Math.PI / 180
// Saturn on Cassini's last day, when the Sun stood high above this side of the rings.
const SATURN = '#at=saturn&view=free&km=362000&from=72748,53220,-19514&turn=125.0,24&time=2017-09-15T11:55:00.000Z&paused'

// The only maps of the moons of Uranus show the side that the Sun lit when Voyager 2 was there. Today it lights the other one.
const VOYAGER = '1986-01-24T18:00:00.000Z'
// The Sun turns its largest group of spots this way. The path of Daphnis is only known until 2018, and this is when Cassini was closest.
const WHEN: Partial<Record<Thing['id'], string>> = { sun: '2024-05-30T12:00:00.000Z', daphnis: '2017-01-16T14:13:00.000Z', miranda: VOYAGER, ariel: VOYAGER, umbriel: VOYAGER, titania: VOYAGER, oberon: VOYAGER }

// With all controls, as a visitor sees it.
const README = {
  'solar-system': '#at=sun&view=iso&km=9500000000&turn=-45,35&time=2026-12-26T12:00:00.000Z&paused',
  'earth-at-night': '#at=earth&view=free&km=21000&turn=60,15&time=2026-12-26T18:00:00.000Z&card=earth&paused',
  'voyager-2-at-neptune': '#at=neptune&view=free&km=150000&turn=150,15&time=1989-08-25T03:20:00.000Z&card=voyager-2&paused',
  'milky-way': '#at=sun&view=top&km=1040680000000000000&card=galaxy&from=-14140000000000000,-253760000000000000,-24850000000000000&turn=-179.977,29.811&time=2026-12-26T12:00:00.000Z&paused',
}

const only = process.argv.slice(2)
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
async function open(orbits = true) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce', deviceScaleFactor: 2 })
  // So small a picture has no room for the names of fifteen moons.
  await page.addInitScript((orbits) => localStorage.setItem('settings', JSON.stringify({ intro: false, names: false, corners: false, orbits })), orbits)
  return page
}

async function draw(page: Page, path: string, name: string, words: string, file: string) {
  await page.goto('about:blank')
  await page.goto(`http://localhost:5173/${path}`)
  await page.waitForFunction(() => window.app?.complete)
  // In so wide a window, the details open by themselves.
  if (await page.locator('#panel').isVisible()) await page.locator('#panel .close').click()
  // Only the title stays, with its line to what it names. The controls keep their room, so that the view stays as it is.
  await page.addStyleTag({ content: `
    #bar, #scale, #messages, #center, #title .act { visibility: hidden !important; }
    #title { bottom: 0 !important; left: 64px !important; }
    #title h1 { font-size: 80px !important; }
    #title .far { font-size: 28px !important; }
    #title .huge, #title .far { background: none !important; box-shadow: none !important; }
    #title .far > * { display: none; }
    #title .far::after { content: ${JSON.stringify(words)}; }
  ` })
  await page.evaluate((name) => {
    document.querySelector('#title h1')!.textContent = name
    dispatchEvent(new Event('resize'))
  }, name)
  // Maps arrive after the first picture.
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1200)
  await sharp(await page.screenshot()).resize(1200, 630).jpeg({ quality: 76, mozjpeg: true }).toFile(`public/${file}`)
}

/** A globe on the right, most of its lit side toward us. The clock stands still, or Phobos would leave the picture within seconds. */
async function globe(page: Page, id: Thing['id']) {
  const time = WHEN[id] ?? new Date().toISOString()
  const t = fromUnix(Date.parse(time) / 1000)
  const [x, y] = await page.evaluate(([id, t]) => window.app.system.position(id as 'sun', t), [id, t] as const)
  const [yaw, pitch] = [Math.atan2(-y, -x) + 42 * DEG, 14 * DEG]
  const km = (2 * reachOf(id as BodyId)) / 0.66
  const aside = basisOf({ yaw, pitch }).right.map((r) => -r * km * 0.42)
  return `#at=${id}&view=free&km=${km}&from=${aside.join(',')}&turn=${yaw / DEG},${pitch / DEG}&time=${time}&paused`
}
/** The path of a probe that leaves, with the planets around the Sun. */
const leaving = (page: Page, id: Thing['id']) => page.evaluate((id) => {
  const { system, t } = window.app
  return `#at=sun&view=top&km=${system.distance(id as 'voyager1', 'sun', t) * 2.3}&turn=0,90&card=${id}`
}, id)

/** Those with a map or a measured shape. */
const GLOBES = new Set(['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'phobos', 'deimos', 'jupiter', 'io', 'europa', 'ganymede', 'callisto', 'mimas', 'enceladus', 'tethys', 'dione', 'rhea',
  'titan', 'iapetus', 'phoebe', 'janus', 'epimetheus', 'prometheus', 'pandora', 'atlas', 'pan', 'daphnis', 'telesto', 'calypso', 'helene', 'uranus', 'miranda', 'ariel', 'umbriel', 'titania', 'oberon', 'neptune', 'triton', 'pluto', 'charon', 'ceres', 'vesta', 'pallas', 'psyche', 'ida', 'eros', 'itokawa', 'ryugu', 'bennu'])
const todo = THINGS.filter(({ id }) => !only.length || only.includes(addressOf(id))).flatMap((thing) => {
  const { id } = thing
  const how = id === 'saturn' ? async () => SATURN : GLOBES.has(id) ? globe : 'leaving' in thing && thing.leaving ? leaving
    : !('look' in thing) && !['iss', 'hubble'].includes(id) || id === 'sgra' ? async () => addressOf(id) + '/' : null
  return how ? [{ thing, how }] : []
})
await mkdir('public/previews', { recursive: true })
if (!only.length) await draw(await open(), SATURN, SITE, 'At true scale, with a source for every value.', 'preview.jpg')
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

if (!only.length || only.includes('readme')) {
  await mkdir('docs/pictures', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', timezoneId: 'UTC' })
  await page.addInitScript(() => localStorage.setItem('settings', JSON.stringify({ intro: false })))
  for (const [name, path] of Object.entries(README)) {
    await page.goto('about:blank')
    await page.goto(`http://localhost:5173/${path}`)
    await page.waitForFunction(() => window.app?.complete)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(2000)
    await sharp(await page.screenshot()).jpeg({ quality: 80, mozjpeg: true }).toFile(`docs/pictures/${name}.jpg`)
  }
}

if (!only.length) {
  for (const [size, name] of [[180, 'icon'], [192, 'icon-192'], [512, 'icon-512']] as const) {
    await sharp('public/icon.svg', { density: 1200 }).resize(size, size).png({ palette: true }).toFile(`public/${name}.png`)
  }
}
await browser.close()
