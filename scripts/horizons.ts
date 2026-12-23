/** Minimal client for the JPL Horizons API. */
import { createHash } from 'node:crypto'
import { mkdir, readFile, rmdir, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const API = 'https://ssd.jpl.nasa.gov/api/horizons.api'
/** Everything already downloaded. The path does not depend on where a script is started. */
export const CACHE = fileURLToPath(new URL('../.cache/', import.meta.url))

/** JPL asks for one request at a time. A folder as a lock ensures that across all processes. */
async function alone<T>(work: () => Promise<T>): Promise<T> {
  const lock = `${CACHE}horizons.lock`
  await mkdir(CACHE, { recursive: true })
  for (let tries = 0; !(await mkdir(lock).then(() => true, () => false)); tries++) {
    if (tries === 10) console.log(`Waiting for another script to finish with Horizons. If none is running, delete ${lock}`)
    const age = Date.now() - (await stat(lock).then((s) => s.mtimeMs, () => Date.now()))
    if (age > 600_000) await rmdir(lock).catch(() => {})
    await new Promise((r) => setTimeout(r, 500))
  }
  try {
    return await work()
  } finally {
    await rmdir(lock).catch(() => {})
  }
}

/** Asks JPL every time. For long tables that the caller keeps in a smaller form, see `samples`. */
export const horizons = (params: Record<string, string>) => alone(() => request(params))

/** The same, but keeps the answer, so that JPL gets every question only once. */
export async function answer(params: Record<string, string>): Promise<string[]> {
  const key = createHash('sha1').update(JSON.stringify(params)).digest('hex').slice(0, 16)
  const path = `${CACHE}answers/${key}.txt`
  const cached = await readFile(path, 'utf8').catch(() => null)
  if (cached) return cached.split('\n')
  const lines = await horizons(params)
  await mkdir(`${CACHE}answers`, { recursive: true })
  await writeFile(path, lines.join('\n'))
  return lines
}

/** The data sheet Horizons keeps about a body, as text. */
export async function sheet(target: string): Promise<string> {
  const path = `${CACHE}sheet-${target}.txt`
  const cached = await readFile(path, 'utf8').catch(() => null)
  if (cached) return cached
  return alone(async () => {
    const res = await fetch(`${API}?format=text&COMMAND='${target}'&OBJ_DATA='YES'&MAKE_EPHEM='NO'`)
    const text = await res.text()
    if (!res.ok) throw new Error(`Horizons ${res.status} for ${target}`)
    await writeFile(path, text)
    return text
  })
}

async function request(params: Record<string, string>): Promise<string[]> {
  const url = new URL(API)
  url.searchParams.set('format', 'text')
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, `'${v}'`)
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url)
    const text = await res.text()
    const from = text.indexOf('$$SOE')
    const to = text.indexOf('$$EOE')
    if (res.ok && from >= 0) return text.slice(from + 5, to).trim().split('\n')
    if (attempt === 3 || res.ok) throw new Error(`Horizons ${res.status}: ${text.slice(-800)}`)
    await new Promise((r) => setTimeout(r, 5000 * attempt))
  }
}

export const VECTORS = {
  EPHEM_TYPE: 'VECTORS',
  REF_SYSTEM: 'ICRF',
  REF_PLANE: 'ECLIPTIC',
  OUT_UNITS: 'KM-D',
  VEC_TABLE: '2',
  VEC_CORR: 'NONE',
  CSV_FORMAT: 'YES',
}

export interface State {
  jd: number
  p: [number, number, number]
  v: [number, number, number]
}

export function parseState(line: string): State {
  const c = line.split(',').map((s) => s.trim())
  const n = c.slice(2, 8).map(Number)
  if (n.length !== 6 || n.some(Number.isNaN)) throw new Error(`Bad vector line: ${line}`)
  return { jd: Number(c[0]), p: [n[0], n[1], n[2]], v: [n[3], n[4], n[5]] }
}
