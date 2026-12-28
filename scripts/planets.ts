/** How many planets are known around each star, from NASA's archive. */
import { download } from './download.ts'

/** Direction in radians for the year 2000, motion across the sky in thousandths of an arcsecond per year. */
export interface Host { id: string; hip: string; hd: string; ra: number; dec: number; east: number; north: number }

const URL = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=csv&query=${encodeURIComponent('select distinct hostname,sy_pnum,hd_name,hip_name,ra,dec from pscomppars')}`
const RAD = Math.PI / 180
/** Radians in the sky. Stars of a pair can be closer, but those have numbers of their own. */
const NEAR = (20 / 3600) * RAD

/** `whole` is whether all hosts are in the list. If not, planets of a missing one belong to nobody. */
export async function planetsOf(stars: Host[], whole = true) {
  const [head, ...rows] = (await download(URL)).toString().trim().split('\n').map((line) => line.replaceAll('"', '').split(','))
  if (head.join() !== 'hostname,sy_pnum,hd_name,hip_name,ra,dec') throw new Error(`Unexpected columns: ${head}`)
  const out: Record<string, number> = {}
  /** In strips of the sky, because there can be very many. */
  const rowOf = (dec: number) => Math.floor(dec * 500)
  const strips = new Map<number, Host[]>()
  const [byHip, byHd] = [new Map<string, Host>(), new Map<string, Host>()]
  for (const s of stars) {
    const strip = strips.get(rowOf(s.dec))
    if (strip) strip.push(s)
    else strips.set(rowOf(s.dec), [s])
    if (s.hip && !byHip.has(s.hip)) byHip.set(s.hip, s)
    if (s.hd && !byHd.has(s.hd)) byHd.set(s.hd, s)
  }
  for (const [name, count, hd, hip, east, north] of rows) {
    // Its directions are for different years between 2000 and 2016.
    const row = rowOf(+north * RAD)
    const near = [row - 1, row, row + 1].flatMap((r) => strips.get(r) ?? []).map((s) => ({ s, away: Math.min(...[0, 15.5, 16].map((years) => {
      const [ra, dec] = [s.ra + (s.east * years * RAD) / 3.6e6 / Math.cos(s.dec), s.dec + (s.north * years * RAD) / 3.6e6]
      return Math.hypot((+east * RAD - ra) * Math.cos(dec), +north * RAD - dec)
    })) })).sort((a, b) => a.away - b.away)[0]
    // Two stars that share a number are told apart by their places.
    const star = !whole && near && near.away < NEAR / 10 ? near.s : byHip.get(hip.replace(/^HIP /, '')) ?? byHd.get(hd.replace(/^HD /, '')) ?? (whole && near && near.away < NEAR ? near.s : undefined)
    if (!star) continue
    if (out[star.id]) {
      if (whole) throw new Error(`Two hosts for ${star.id}, one is ${name}`)
      if (/ [B-D]$/.test(name)) continue
    }
    if (star !== near?.s || near.away > NEAR) console.log(`${name} is taken for ${star.id}, ${near ? ((near.away / RAD) * 3600).toFixed(0) : 'more than 400'}" from ${near?.s.id ?? 'any other'}`)
    out[star.id] = +count
  }
  return out
}
