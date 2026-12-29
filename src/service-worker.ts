/**
 * Keeps the site on the device, so that it starts without a connection. The build fills in the names of its files.
 * Each has its content in its name: what is here never has to be asked for again, and an update only brings what changed.
 */
/** What the site needs to work, with a small map of every surface. */
declare const NEEDED: string[]
/** The larger maps, the models of spacecraft, the faint stars, and the satellites, kept once somebody has seen them. */
declare const LARGE: string[]
/** What a workflow puts on the server every day, see LIVE in set-files.ts. */
declare const DAILY: string[]

interface Extendable extends Event { waitUntil(work: Promise<unknown>): void }
interface Fetching extends Extendable { request: Request; respondWith(answer: Promise<Response>): void }
// The types of a page and those of a service worker do not go together in one project.
const worker = self as unknown as {
  clients: { claim(): Promise<void> }
  addEventListener(type: 'install' | 'activate', heard: (e: Extendable) => void): void
  addEventListener(type: 'fetch', heard: (e: Fetching) => void): void
}

/** Without an answer for this long, the connection is as good as none. */
const PATIENCE_MS = 4000
const whole = (file: string) => new URL(file, location.href).href
const PAGE = whole('./')
/** What is new every day. */
const daily = new Set(DAILY.map(whole))
/** Pages without the app. */
const TEXTS = ['objects', 'imprint', 'privacy']
const needed = NEEDED.map(whole)
const known = new Set([...needed, ...LARGE.map(whole)])
const store = () => caches.open('files')

async function install() {
  const cache = await store()
  const here = new Set((await cache.keys()).map(({ url }) => url))
  // The page has just loaded most of it, so that comes from what the browser remembers.
  await Promise.all(needed.filter((url) => !here.has(url)).map((url) => cache.add(new Request(url, { cache: 'force-cache', priority: 'low' }))))
  const page = await fetch(PAGE, { cache: 'no-cache' })
  const text = await page.clone().text()
  // While the site is being updated, one of the two can be older. The browser tries again on the next visit.
  if (!page.ok || !needed.some((url) => url.endsWith('.js') && text.includes(url.slice(PAGE.length)))) throw new Error('The page is from another version.')
  await cache.put(PAGE, page)
}

async function clean() {
  const cache = await store()
  for (const request of await cache.keys()) if (request.url !== PAGE && !known.has(request.url) && !daily.has(request.url)) await cache.delete(request)
  await worker.clients.claim()
}

/** The page itself is always asked for, so that nobody stays on an old version. That of an object is the same app, so only one is kept. */
async function page(request: Request, about?: string) {
  const fresh = fetch(request)
  const start = await (await store()).match(PAGE)
  if (!start) return fresh
  const kept = about ? Response.redirect(`${PAGE}#${about}`) : start
  return Promise.race([fresh, new Promise<Response>((go) => setTimeout(() => go(kept), PATIENCE_MS))]).catch(() => kept)
}

async function file(e: Fetching) {
  const cache = await store()
  const kept = await cache.match(e.request.url, { ignoreVary: true })
  if (kept) return kept
  const answer = await fetch(e.request)
  // Without room on the device it is only not kept.
  if (answer.ok) e.waitUntil(cache.put(e.request.url, answer.clone()).catch(() => {}))
  return answer
}

/** Always asked for, and the last one is kept for the time without a connection. */
async function newest(e: Fetching) {
  const cache = await store()
  const fresh = fetch(e.request).then((answer) => {
    if (answer.ok) e.waitUntil(cache.put(e.request.url, answer.clone()).catch(() => {}))
    return answer
  })
  const kept = await cache.match(e.request.url, { ignoreVary: true })
  if (!kept) return fresh
  return Promise.race([fresh.then((answer) => (answer.ok ? answer : kept)), new Promise<Response>((go) => setTimeout(() => go(kept), PATIENCE_MS))]).catch(() => kept)
}

worker.addEventListener('install', (e) => e.waitUntil(install()))
worker.addEventListener('activate', (e) => e.waitUntil(clean()))
worker.addEventListener('fetch', (e) => {
  const url = e.request.url.split(/[?#]/)[0]
  if (e.request.method !== 'GET') return
  const about = url.startsWith(PAGE) && /^([a-z0-9-]+)\/$/.exec(url.slice(PAGE.length))?.[1]
  if (url === PAGE) e.respondWith(page(e.request))
  else if (about && !TEXTS.includes(about)) e.respondWith(page(e.request, about))
  // Also the files of a newer version: its page is here as soon as it is ready, although this worker is still the old one.
  else if (url.startsWith(`${PAGE}assets/`)) e.respondWith(file(e))
  else if (daily.has(url)) e.respondWith(newest(e))
})
