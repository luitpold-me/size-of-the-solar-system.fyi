/** Downloads a file once and keeps it in `.cache`. Of a huge one, a range of bytes can be enough. */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const CACHE = fileURLToPath(new URL('../.cache/files/', import.meta.url))

const pathOf = (key: string) => CACHE + createHash('sha256').update(key).digest('hex').slice(0, 24)
/** When a file was downloaded, which can be long ago. */
export const downloaded = async (url: string) => (await stat(pathOf(url))).mtime

export async function download(url: string, bytes?: [first: number, last: number], page = false) {
  const path = pathOf(bytes ? `${url} ${bytes}` : url)
  try {
    return await readFile(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  console.log(`Downloading ${url}`)
  // Figshare serves scripts, but none that claims to be a browser.
  const agent = new URL(url).hostname.endsWith('.figshare.com') ? 'node' : 'Mozilla/5.0'
  const res = await fetch(url, { signal: AbortSignal.timeout(600_000), headers: { 'User-Agent': agent, ...(bytes && { Range: `bytes=${bytes.join('-')}` }) } })
  if (res.status !== (bytes ? 206 : 200)) throw new Error(`${res.status} ${url}`)
  const file = Buffer.from(await res.arrayBuffer())
  // Some servers report a problem as a web page and still call it a success.
  if (!page && file[0] === 0x3c) throw new Error(`Not a file but a page: ${url}`)
  await mkdir(CACHE, { recursive: true })
  // Two scripts may load the same file at once.
  const part = `${path}.${process.pid}`
  await writeFile(part, file)
  await rename(part, path)
  return file
}

/** A source that is a web page itself. */
export const downloadPage = async (url: string) => (await download(url, undefined, true)).toString()

const VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-out.max=unlimited&-source='
/** One table of a paper as the archive in Strasbourg keeps it. */
export async function paper(table: string, columns: string[], more = '') {
  const file = (await download(`${VIZIER}${table.replace('+', '%2B')}${columns.map((c) => `&-out=${encodeURIComponent(c)}`).join('')}${more}`)).toString()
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
