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
