import { chromium, type Page } from '@playwright/test'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import { createServer, type Plugin } from 'vite'
import type { SoundName } from '../src/sound.ts'
import { PICTURES } from './trailer/pictures.ts'
import { CUTS, type ShotName } from './trailer/timeline.ts'

/** What the film needs and the app does not have. Every line has to be found, or the film would quietly look different. */
const CHANGES: [file: string, from: string | RegExp, to: string][] = [
  // As sharp as the film asks for. The app stops at 2, for the sake of phones.
  ['/src/scene.ts', 'const ratio = Math.min(2, devicePixelRatio)', 'const ratio = devicePixelRatio'],
  ['/src/scene.ts', 'antialias: devicePixelRatio < 2', 'antialias: true'],
  ['/src/sky.ts', 'const lineDots = () => Math.min(2, devicePixelRatio)', 'const lineDots = () => devicePixelRatio'],
  ['/src/main.ts', 'const screenPx = (px: number) => px * Math.min(2, devicePixelRatio)', 'const screenPx = (px: number) => px * devicePixelRatio'],
  ['/src/maps.ts', "matchMedia('(max-width: 860px), (max-height: 500px)').matches ? 2048 : 4096", '4096'],
  ['/src/main.ts', 'titled(), screen, [...taken, ...lead.boxes], dt)', 'window.filmTitle ? titled() : null, screen, [...taken, ...lead.boxes, ...window.filmBoxes], dt)'],
  ['/src/sound.ts', 'this.start(LATE,', 'window.filmSounds.push([name, up])\n    this.start(LATE,'],
  // Names and lines that fade in when the film wants them.
  ['/src/main.ts', '1.3 + 2 * loop.full, 0, true, f)', '(1.3 + 2 * loop.full) * Math.max(window.filmLoops, aids), 0, true, f)'],
  ['/src/main.ts', 'if (!shown ||', 'if (!shown || (window.filmMoons && !info(of).parent) ||'],
  ['/src/main.ts', 'get t() { return t }', 'get t() { return t }, set aids(x: number) { aids = x }'],
]
const film: Plugin = {
  name: 'film',
  enforce: 'pre',
  transform(code, id) {
    for (const [file, from, to] of CHANGES) {
      if (!id.split('?')[0].endsWith(file)) continue
      if (!code.includes(from as string)) throw new Error(`The film does not find this in ${file} anymore: ${from}`)
      code = code.replace(from, to)
    }
    return code
  },
}

const { values: wants } = parseArgs({ options: { stills: { type: 'string' }, pictures: { type: 'string' }, tall: { type: 'boolean', default: false }, out: { type: 'string', default: '.cache/trailer/trailer.mp4' }, height: { type: 'string', default: '1080' }, fps: { type: 'string', default: '60' } } })
const WORK = '.cache/trailer'
const END = CUTS.galaxy[1]
const [height, fps] = [Number(wants.height), Number(wants.fps)]
/** Names and controls are drawn for a window this high, so that they can still be read when the film is small. The upright film shows a phone. */
const WINDOW = wants.tall ? { width: 405, height: 720 } : { width: 1280, height: 720 }
const PHONE = wants.tall && { isMobile: true, hasTouch: true }

const server = await createServer({ server: { port: 5190, hmr: false, watch: null }, cacheDir: 'node_modules/.vite-trailer', plugins: [film], logLevel: 'warn' })
await server.listen()
const address = server.resolvedUrls!.local[0]
const browser = await chromium.launch({ args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] })
const FILM = '/scripts/trailer/film.ts'
type Film = typeof import('./trailer/film.ts')
const LINKS: Record<ShotName, string> = {
  take: '#at=earth&view=free&km=21000&turn=60,15&time=2026-12-25T16:33:10.000Z',
  voyager: '#at=neptune&view=free&km=150000&turn=150,15&time=1989-08-25T02:02:00.000Z&speed=3600&card=voyager-2',
  orion: 'orion/',
  galaxy: 'sagittarius-a/',
}

async function open(shot: ShotName, viewport = WINDOW): Promise<Page> {
  const page = await browser.newPage({ viewport, deviceScaleFactor: height / WINDOW.height, ...PHONE, timezoneId: 'Asia/Ho_Chi_Minh', locale: 'en-US' })
  const fail = (text: string) => { throw new Error(`${shot}: ${text}`) }
  page.on('pageerror', (e) => fail(e.message))
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) fail(m.text()) })
  await page.addInitScript((borders) => {
    localStorage.setItem('settings', JSON.stringify({ intro: false, dust: false, borders, clock: 'h23' }))
    // Whoever saves data does not get the music of the app.
    Object.assign(window, { filmBoxes: [], filmTitle: false, filmLoops: 0, filmMoons: false, filmSounds: [] })
    Object.defineProperty(navigator, 'connection', { value: { saveData: true } })
    // The arms of the galaxy have their names with the borders of space. Around the Sun, those stay off.
  }, shot === 'galaxy')
  await page.goto(address + LINKS[shot])
  await page.waitForFunction(() => window.app?.complete)
  await page.evaluate(async ([file, shot]) => {
    const film: Film = await import(/* @vite-ignore */ file)
    Object.assign(window, { film })
    await film.prepare(shot)
  }, [FILM, shot] as const)
  return page
}

const heard: { s: number; name: SoundName; up: number }[] = []
/** Goes through a shot and hands over its pictures one by one. Only who goes to the end writes down the sounds, so that each is there once. */
async function run(shot: ShotName, take: (picture: Buffer, frame: number) => void | Promise<void>, wanted: (frame: number) => boolean, until = Infinity) {
  const page = await open(shot)
  const devtools = await page.context().newCDPSession(page)
  const [first, end] = CUTS[shot].map((s) => Math.round(s * fps))
  for (let frame = first; frame < Math.min(end, until); frame++) {
    const { mouse, sounds } = await page.evaluate(([s, seconds]) => (window as unknown as { film: Film }).film.step(s, seconds), [frame / fps, 1 / fps])
    if (wanted(frame)) {
      const { data } = await devtools.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, ...WINDOW, scale: height / WINDOW.height } })
      await take(Buffer.from(data, 'base64'), frame)
    }
    // Pointing at something ticks softly in the app. In the film, only what is clicked is heard.
    for (const [name, up] of sounds) if (until >= end && frame > first && name !== 'hover') heard.push({ s: frame / fps, name, up })
    if (!mouse) continue
    if (PHONE) {
      if (mouse.press) await page.touchscreen.tap(mouse.x, mouse.y)
      continue
    }
    await page.mouse.move(mouse.x, mouse.y)
    if (mouse.press) await page.mouse.click(mouse.x, mouse.y)
  }
  await page.close()
}

const names = Object.keys(CUTS) as ShotName[]

/** Taking a picture is slow, going through a shot is not. So several pages go through a long shot, and each films a part. */
const PART = 7
const PARTS = names.flatMap((shot) => {
  const [first, end] = CUTS[shot].map((s) => Math.round(s * fps))
  const parts = Math.ceil((end - first) / fps / PART)
  const at = (i: number) => first + Math.round(((end - first) * i) / parts)
  return Array.from({ length: parts }, (_, i) => ({ shot, first: at(i), end: at(i + 1) }))
})
/** In 4K, an encoder needs up to 4 GB, and in HD a quarter of that. All parts at once would take the memory of the whole computer. */
const LARGE = height * height * (WINDOW.width / WINDOW.height) > 1920 * 1080
const AT_ONCE = LARGE ? 2 : 5
/** One encoder per part, all with the same settings, so that the film is put together without a second loss. */
async function record({ shot, first, end }: (typeof PARTS)[number]) {
  const file = `${WORK}/${shot}-${first}.mp4`
  const coder = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-preset', LARGE ? 'slow' : 'medium', '-crf', LARGE ? '13' : '16',
    '-g', String(fps * 2), '-bf', '2', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-video_track_timescale', '60000', file], { stdio: ['pipe', 'inherit', 'inherit'] })
  const done = once(coder, 'close')
  await run(shot, async (picture) => { if (!coder.stdin.write(picture)) await once(coder.stdin, 'drain') }, (frame) => frame >= first, end)
  coder.stdin.end()
  const [code] = await done
  if (code !== 0) throw new Error(`ffmpeg could not write ${file}.`)
  return file
}

/** The music comes from the album as FLAC, see docs/data.md. One passage without a cut, and its melody begins with the click on Saturn. */
const MUSIC = 'audio-src/light-years/Stellardrone - Light Years - 04 Light Years.flac'
const RATE = 48000
async function join(files: string[]) {
  const page = await open('take')
  const track = await page.evaluate(([heard, seconds, rate]) => (window as unknown as { film: Film }).film.mix(heard, seconds, rate), [heard, END, RATE] as const)
  await Promise.all([writeFile(`${WORK}/sounds.f32`, Buffer.from(track, 'base64')), writeFile(`${WORK}/shots.txt`, files.map((file) => `file '${resolve(file)}'\n`).join(''))])
  const from = 101.003
  const music = `[1:a]atrim=${from}:${from + END},asetpts=PTS-STARTPTS,volume=-3dB,afade=t=in:d=3,afade=t=out:st=${END - 5}:d=5[track];` +
    `[track][2:a]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.89:level=0,aresample=${RATE}[sound]`
  await promisify(execFile)('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', `${WORK}/shots.txt`, '-i', MUSIC, '-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', `${WORK}/sounds.f32`,
    '-filter_complex', music, '-map', '0:v', '-map', '[sound]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '384k', '-t', String(END), '-movflags', '+faststart', wants.out])
}

/** Still pictures, clean ones and ones with names. `--pictures ''` draws all, or only those with this in their name. */
async function draw(page: Page, name: string, tall: boolean) {
  const { tall: other, ...picture } = PICTURES[name]
  for (const named of tall || picture.title ? [false] : picture.empty ? [true] : [false, true]) {
    await page.evaluate(([picture, named]) => (window as unknown as { film: Film }).film.pose(picture, named), [tall ? { ...picture, ...other } : picture, named] as const)
    await page.screenshot({ path: `${wants.out}/${name}${tall ? '-upright' : named ? '-names' : ''}.png` })
  }
}

if (wants.pictures !== undefined) {
  await mkdir(wants.out, { recursive: true })
  const chosen = Object.keys(PICTURES).filter((name) => name.includes(wants.pictures!))
  // Around the galaxy, the names of its arms are switched on. Two pages for each kind.
  const kinds = [false, true].flatMap((tall) => [false, true].map((far) => ({ tall, far, todo: chosen.filter((name) => (PICTURES[name].of === 'sgra') === far && (!tall || PICTURES[name].tall)) })))
  await Promise.all([...kinds, ...kinds].map(async ({ tall, far, todo }, i) => {
    if (todo.length <= Math.floor(i / kinds.length)) return
    const page = await open(far ? 'galaxy' : 'take', tall ? { width: WINDOW.height, height: WINDOW.width } : WINDOW)
    for (let name = todo.shift(); name; name = todo.shift()) await draw(page, name, tall)
  }))
} else if (wants.stills) {
  await mkdir(wants.out, { recursive: true })
  const frames = new Set(wants.stills.split(',').map((s) => Math.round(Number(s) * fps)))
  await Promise.all(names.filter((name) => [...frames].some((f) => f >= Math.round(CUTS[name][0] * fps) && f < Math.round(CUTS[name][1] * fps))).map((name) =>
    run(name, (picture, frame) => writeFile(`${wants.out}/${(frame / fps).toFixed(2).padStart(5, '0')}.png`, picture), (frame) => frames.has(frame))))
  console.log(heard.map(({ s, name }) => `${s.toFixed(2)} ${name}`).join(', '))
} else {
  await mkdir(WORK, { recursive: true })
  const files: string[] = []
  const todo = PARTS.entries()
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (const [i, part] of todo) files[i] = await record(part) }))
  await join(files)
}
await browser.close()
await server.close()
