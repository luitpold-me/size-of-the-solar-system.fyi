/** Downloads a file once and keeps it in `.cache`. Of a huge one, a range of bytes can be enough. */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const CACHE = fileURLToPath(new URL('../.cache/files/', import.meta.url))

export async function download(url: string, bytes?: [first: number, last: number]) {
  const path = CACHE + createHash('sha256').update(bytes ? `${url} ${bytes}` : url).digest('hex').slice(0, 24)
  try {
    return await readFile(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  console.log(`Downloading ${url}`)
  const res = await fetch(url, { signal: AbortSignal.timeout(600_000), headers: { 'User-Agent': 'Mozilla/5.0', ...(bytes && { Range: `bytes=${bytes.join('-')}` }) } })
  if (res.status !== (bytes ? 206 : 200)) throw new Error(`${res.status} ${url}`)
  const file = Buffer.from(await res.arrayBuffer())
  // Some servers report a problem as a web page and still call it a success. None of the sources is one.
  if (file[0] === 0x3c) throw new Error(`Not a file but a page: ${url}`)
  await mkdir(CACHE, { recursive: true })
  // Two scripts may load the same file at once.
  const part = `${path}.${process.pid}`
  await writeFile(part, file)
  await rename(part, path)
  return file
}
