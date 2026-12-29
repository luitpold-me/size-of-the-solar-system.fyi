/** Downloads a file once and keeps it in `.cache`. Of a huge one, a range of bytes can be enough. */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const CACHE = fileURLToPath(new URL('../.cache/files/', import.meta.url))

const pathOf = (key: string) => CACHE + createHash('sha256').update(key).digest('hex').slice(0, 24)
/** When a file was downloaded, which can be long ago. */
export const downloaded = async (url: string) => (await stat(pathOf(url))).mtime

const kept = (key: string) => readFile(pathOf(key)).catch((error: NodeJS.ErrnoException) => {
  if (error.code !== 'ENOENT') throw error
  return null
})
async function keep(key: string, file: Buffer) {
  await mkdir(CACHE, { recursive: true })
  // Two scripts may load the same file at once.
  const part = `${pathOf(key)}.${process.pid}`
  await writeFile(part, file)
  await rename(part, pathOf(key))
  return file
}

export async function download(url: string, bytes?: [first: number, last: number], page = false) {
  const key = bytes ? `${url} ${bytes}` : url
  const here = await kept(key)
  if (here) return here
  console.log(`Downloading ${url}`)
  // Figshare serves scripts, but none that claims to be a browser.
  const agent = new URL(url).hostname.endsWith('.figshare.com') ? 'node' : 'Mozilla/5.0'
  const res = await fetch(url, { signal: AbortSignal.timeout(600_000), headers: { 'User-Agent': agent, ...(bytes && { Range: `bytes=${bytes.join('-')}` }) } })
  if (res.status !== (bytes ? 206 : 200)) throw new Error(`${res.status} ${url}`)
  const file = Buffer.from(await res.arrayBuffer())
  // Some servers report a problem as a web page and still call it a success.
  if (!page && file[0] === 0x3c) throw new Error(`Not a file but a page: ${url}`)
  return keep(key, file)
}

/** A source that is a web page itself. */
export const downloadPage = async (url: string) => (await download(url, undefined, true)).toString()

/** The archive in Strasbourg has copies elsewhere, and not all of them are always there. */
const VIZIER = ['vizier.cfa.harvard.edu', 'vizier.idia.ac.za', 'vizier.cds.unistra.fr'].map((host) => `https://${host}/viz-bin/asu-tsv?-out.max=unlimited&-source=`)
/** One table of a paper as that archive keeps it. */
export async function paper(table: string, columns: string[], more = '') {
  const asks = VIZIER.map((from) => `${from}${table.replace('+', '%2B')}${columns.map((c) => `&-out=${encodeURIComponent(c)}`).join('')}${more}`)
  let file = (await kept(asks[0]))?.toString()
  for (const url of asks) {
    if (file) break
    console.log(`Downloading ${url}`)
    const text = await fetch(url, { signal: AbortSignal.timeout(120_000), headers: { 'User-Agent': 'Mozilla/5.0' } }).then((res) => res.text(), () => '')
    // Without its database, it says so with status 200.
    if (!text.startsWith('#') || /^#INFO\s+Error=/m.test(text)) continue
    file = text
    await keep(asks[0], Buffer.from(text))
  }
  if (!file) throw new Error(`No copy of the archive has ${table} now`)
  const [head, , , ...rows] = file.split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t').map((v) => v.trim()))
  if (head?.join() !== columns.join() || !rows.length) throw new Error(`${table} has changed its form`)
  return rows
}

/** A line of a table, by the names of its columns. */
export type Row = Record<string, string>
export function table(text: string): Row[] {
  const [head, ...rows] = text.trim().split(/\r?\n/).map((line) => [...`${line},`.matchAll(/("[^"]*"|[^,]*),/g)].map((m) => m[1].replaceAll('"', '').trim()))
  return rows.map((row) => {
    if (row.length !== head.length) throw new Error(`Unexpected column count: ${row}`)
    return Object.fromEntries(head.map((name, i) => [name, row[i]]))
  })
}

const pause = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000))
/** Gaia's archive is often too busy to answer at once, and Wikipedia wants no more than a few questions a minute. */
export async function patiently(url: string) {
  for (let left = 8; ; left--) {
    try {
      return (await download(url)).toString()
    } catch (error) {
      if (!left) throw error
      await pause(15)
    }
  }
}
/** Asks ESA's archive of Gaia and Hipparcos. */
export const gaia = async (query: string) => table(await patiently(`https://gea.esac.esa.int/tap-server/tap/sync?REQUEST=doQuery&LANG=ADQL&FORMAT=csv&QUERY=${encodeURIComponent(query)}`))

/** The same table of Gaia's fourth release, without a few columns, at the German Virtual Observatory. Far quicker for large answers. */
export async function gavo(query: string) {
  const key = `gavo ${query}`
  const here = await kept(key)
  if (here) return table(here.toString())
  let text = ''
  for (let left = 12; ; left--) {
    const answer = await fetch('https://dc.g-vo.org/tap/sync', { signal: AbortSignal.timeout(600_000), method: 'POST', body: new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', MAXREC: `${MOST}`, QUERY: query }) })
      .catch((error: Error) => new Response(error.message, { status: 599 }))
    text = await answer.text()
    if (answer.ok) break
    if (!left) throw new Error(`${answer.status} ${text.slice(0, 1000)}`)
    console.log(`${answer.status} from the observatory, again in half a minute`)
    await pause(30)
  }
  const rows = table(text)
  if (rows.length >= MOST) throw new Error('There are more rows than an answer can have')
  console.log(`${rows.length} rows: … ${query.slice(query.indexOf('WHERE'))}`)
  await keep(key, Buffer.from(text))
  return rows
}
/** The most rows that an answer can have. */
const MOST = 1_000_000

const QUEUE = 'https://gea.esac.esa.int/tap-server/tap/async'
/** So many stars at a time come from ESA's archive well within the minute after which it stops. */
const SOME = 2500
/**
 * A few columns of any table there, for certain stars. One question after the other, to leave room for others. What is known already is kept
 * star by star, so that another list of stars only asks for what is new in it.
 */
export async function gaiaOf(from: string, columns: string[], ids: string[]) {
  const key = `stars ${from} ${columns}`
  const known = new Map<string, Row | null>(JSON.parse((await kept(key))?.toString() ?? '[]'))
  const missing = ids.filter((id) => !known.has(id)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
  for (let i = 0; i < missing.length; i += SOME) {
    const some = missing.slice(i, i + SOME)
    for (const id of some) known.set(id, null)
    for (const row of await gaiaJob(`SELECT ${['source_id', ...columns].join(', ')} FROM ${from} WHERE source_id IN (${some.join(', ')})`)) known.set(row.source_id, row)
    if (i % (SOME * 8) === 0 || i + SOME >= missing.length) {
      await keep(key, Buffer.from(JSON.stringify([...known])))
      console.log(`${from}: ${Math.min(missing.length, i + SOME)} of ${missing.length}`)
    }
  }
  return ids.map((id) => known.get(id)).filter((row): row is Row => Boolean(row))
}

/** A job in the queue of ESA's archive, which has no end of questions that want an answer at once. */
export async function gaiaJob(query: string) {
  const here = await kept(`job ${query}`)
  if (here) return table(here.toString())
  for (let left = 12; ; left--) {
    try {
      const wait = { signal: AbortSignal.timeout(120_000) }
      const started = await fetch(QUEUE, { ...wait, method: 'POST', redirect: 'manual', body: new URLSearchParams({ REQUEST: 'doQuery', LANG: 'ADQL', FORMAT: 'csv', PHASE: 'RUN', MAXREC: `${MOST}`, QUERY: query }) })
      const job = started.headers.get('location')
      if (!job) throw new Error(`${started.status} from the queue`)
      let phase = ''
      do {
        await pause(3)
        phase = await (await fetch(`${job}/phase`, { signal: AbortSignal.timeout(30_000) })).text()
      } while (/PENDING|QUEUED|EXECUTING/.test(phase))
      // What it does not understand will not get better.
      if (phase === 'ERROR') throw new TypeError((await (await fetch(`${job}/error`, { signal: AbortSignal.timeout(30_000) })).text()).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 500))
      if (phase !== 'COMPLETED') throw new Error(`The job was ${phase}`)
      const answer = await fetch(`${job}/results/result`, { signal: AbortSignal.timeout(300_000) })
      if (!answer.ok) throw new Error(`${answer.status} for the result`)
      const file = Buffer.from(await answer.arrayBuffer())
      const rows = table(file.toString())
      if (rows.length >= MOST) throw new TypeError('There are more rows than a job can have')
      await keep(`job ${query}`, file)
      return rows
    } catch (error) {
      if (!left || (error instanceof TypeError && !/fetch failed/.test(error.message))) throw error
      console.log(`${(error as Error).message}, again in half a minute`)
      await pause(30)
    }
  }
}
