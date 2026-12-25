/**
 * The pictures that other sites and phones show for a link to this one, and its icons. The first is the app itself,
 * drawn at true scale. Needs the development server (`npm run dev`) and the browser of the tests (`npx playwright install`).
 */
import { chromium } from '@playwright/test'
import sharp from 'sharp'

// Saturn on Cassini's last day, when the Sun stood high above this side of the rings.
const PREVIEW = '#at=saturn&view=free&km=362000&from=72748,53220,-19514&turn=125.0,24&time=2017-09-15T11:55:00.000Z&paused'

const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce', deviceScaleFactor: 2 })
// So small a picture has no room for the names of fifteen moons.
await page.addInitScript(() => localStorage.setItem('settings', '{"intro":false,"names":false}'))
await page.goto(`http://localhost:5173/${PREVIEW}`)
await page.waitForFunction(() => 'app' in window)
await page.addStyleTag({ content: `
  /* They keep their room, because the middle of the view depends on it. */
  :is(#title, #scale, #messages, #deck, #menu-button, #search), :is(#title, #scale, #messages, #deck, #search) * { visibility: hidden !important; }
  /* The name needs a calm ground. */
  #poster { position: fixed; inset: 0; display: flex; flex-direction: column; justify-content: end; padding: 0 64px 56px; background: linear-gradient(15deg, #000 26%, transparent 50%); color: var(--ink); }
  #poster b { margin-left: -4px; font-size: 70px; font-weight: 250; letter-spacing: -0.012em; line-height: 1.15; }
  #poster span { color: var(--light); font-size: 28px; }
` })
await page.evaluate(() => {
  const poster = document.createElement('p')
  poster.id = 'poster'
  poster.innerHTML = '<b>Size of the Solar System</b><span>At true scale. Nothing enlarged, nothing made up.</span>'
  document.body.append(poster)
})
// The map of the planet arrives after the first picture.
await page.waitForLoadState('networkidle')
await page.waitForTimeout(1500)
await sharp(await page.screenshot()).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile('public/preview.jpg')

// Phones round the corners themselves, so the icon fills its square.
const mark = (await page.locator('link[rel=icon]').getAttribute('href'))!.replace(/^data:image\/svg\+xml,/, '')
const svg = decodeURIComponent(mark).replace(/<path[^>]*\/>/, "<rect width='32' height='32'/>")
for (const [size, name] of [[180, 'icon'], [192, 'icon-192'], [512, 'icon-512']] as const) {
  await sharp(Buffer.from(svg), { density: 1200 }).resize(size, size).png({ palette: true }).toFile(`public/${name}.png`)
}
await browser.close()
