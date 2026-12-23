/** Minimal client for the JPL Horizons API. One request at a time, as JPL asks. */
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api'

export async function horizons(params: Record<string, string>): Promise<string[]> {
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
    await new Promise((r) => setTimeout(r, 2000 * attempt))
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
