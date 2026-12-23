/** Downloads a file once and keeps it in `.cache`. */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const CACHE = fileURLToPath(new URL('../.cache/files/', import.meta.url))

export async function download(url: string) {
  const path = CACHE + createHash('sha256').update(url).digest('hex').slice(0, 24)
  try {
    return await readFile(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  console.log(`Downloading ${url}`)
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  const file = Buffer.from(await res.arrayBuffer())
  await mkdir(CACHE, { recursive: true })
  await writeFile(`${path}.part`, file)
  await rename(`${path}.part`, path)
  return file
}
