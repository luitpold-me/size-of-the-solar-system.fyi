/**
 * Puts two versions side by side for a phone in the same network, to see which one runs more smoothly: `npm run compare`, or with the
 * name of another branch, tag or commit to compare with, `npm run compare v1.14.0`. Both are complete builds, and only the button that
 * measures is added. It flies out to the galaxy and says how long the longest pause between two pictures was.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:http'
import { networkInterfaces, tmpdir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'

const PORT = 5180
const with_ = process.argv[2] ?? 'origin/main'
const home = resolve(import.meta.dirname, '..')
const room = mkdtempSync(join(tmpdir(), 'compare-'))
const git = (...args: string[]) => execFileSync('git', args, { cwd: home, encoding: 'utf8' }).trim()
const build = (from: string, to: string) => execFileSync(process.execPath, [join(home, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', join(room, to), '--emptyOutDir', '--logLevel', 'error'], { cwd: from, stdio: 'inherit' })

/** Runs before the page starts. The first flight would be measured instead of the way out, and only in the version that is opened first. */
function skipFlight() {
  localStorage.setItem('settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('settings') ?? '{}'), intro: false }))
}

/** Runs in the page. Everything in it is its own, and it touches nothing of the site. */
function measure() {
  const button = document.createElement('button')
  button.textContent = 'Measure the way out'
  button.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:99999;padding:12px 16px;border:0;background:#f2e205;color:#000;font:16px/1.4 sans-serif;white-space:pre-line;width:max-content;max-width:90vw'
  document.body.append(button)
  button.onclick = () => {
    button.disabled = true
    button.textContent = 'Measuring for 15 seconds …'
    button.blur()
    const gaps: [at: number, gap: number][] = []
    const begin = performance.now()
    let last = 0
    const next = (now: number) => {
      if (last) gaps.push([now - begin, now - last])
      last = now
      if (now - begin < 15_000) return requestAnimationFrame(next)
      const [way, there] = [gaps.filter(([at]) => at < 10_000), gaps.filter(([at]) => at >= 10_000)]
      const pace = (some: typeof gaps) => Math.round((1000 * some.length) / some.reduce((sum, [, gap]) => sum + gap, 0))
      button.textContent = `Longest pause on the way: ${Math.round(Math.max(...way.map(([, gap]) => gap)))} ms\nOn the way: ${pace(way)} pictures per second\nAt the galaxy: ${pace(there)} pictures per second\nReload the page to measure again.`
    }
    requestAnimationFrame(next)
    dispatchEvent(new KeyboardEvent('keydown', { key: 'g', bubbles: true }))
  }
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
}
const START = (name: string) => `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Compare</title>
<body style="background:#000;color:#fff;font:18px/1.5 sans-serif;padding:24px"><p>Open one, wait until it is there, and tap the yellow button. Then do the same with the other one.</p>
<p><a style="color:#f2e205" href="/before/">Before: ${name.replace(/[&<"]/g, '')}</a></p><p><a style="color:#f2e205" href="/after/">After: this version</a></p></body></html>`

/** Anybody in the network can ask for anything. */
const pathOf = (address: string) => {
  try { return decodeURIComponent(address.split(/[?#]/)[0]) } catch { return '' }
}

const old = join(room, 'source')
const tidy = () => {
  try { git('worktree', 'remove', '--force', old) } catch { /* It was never there, or is gone. */ }
  rmSync(room, { recursive: true, force: true })
}
process.on('exit', tidy)
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => process.exit())

git('worktree', 'add', '--quiet', '--detach', old, with_)
symlinkSync(join(home, 'node_modules'), join(old, 'node_modules'), 'junction')
console.log(`Building ${with_} …`)
build(old, 'before')
console.log('Building this version …')
build(home, 'after')

createServer((request, answer) => {
  const path = pathOf(request.url ?? '/')
  const send = (type: string, body: string | Buffer) => answer.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body)
  if (path === '/') return send(TYPES['.html'], START(with_))
  let file = join(room, path)
  const inside = ['before', 'after'].some((name) => file.startsWith(join(room, name) + sep))
  if (inside && existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!inside || !existsSync(file)) return answer.writeHead(404).end()
  const type = TYPES[extname(file)] ?? 'application/octet-stream'
  if (extname(file) !== '.html') return send(type, readFileSync(file))
  send(type, readFileSync(file, 'utf8').replace(/<head[^>]*>/, (head) => `${head}<script>(${skipFlight.toString()})()</script>`).replace('</body>', `<script>(${measure.toString()})()</script></body>`))
}).listen(PORT, () => {
  const own = Object.values(networkInterfaces()).flat().filter((x) => x?.family === 'IPv4' && !x.internal).map((x) => `http://${x!.address}:${PORT}/`)
  console.log(`\nOn a phone in the same network, open ${own.join(' or ') || 'the address of this computer'}\nHere: http://localhost:${PORT}/\nCtrl+C ends it and cleans up.`)
})
