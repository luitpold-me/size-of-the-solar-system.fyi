/** How many planets are known around each star, from NASA's archive. */
import { download } from './download.ts'

/** Direction in radians for the year 2000, motion across the sky in thousandths of an arcsecond per year. */
export interface Host { id: string; hip: string; hd: string; ra: number; dec: number; east: number; north: number }

const URL = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=csv&query=${encodeURIComponent('select distinct hostname,sy_pnum,hd_name,hip_name,ra,dec from pscomppars')}`
const RAD = Math.PI / 180
/** Radians in the sky. Stars of a pair can be closer, but those have numbers of their own. */
const NEAR = (20 / 3600) * RAD

export async function planetsOf(stars: Host[]) {
  const [head, ...rows] = (await download(URL)).toString().trim().split('\n').map((line) => line.replaceAll('"', '').split(','))
  if (head.join() !== 'hostname,sy_pnum,hd_name,hip_name,ra,dec') throw new Error(`Unexpected columns: ${head}`)
  const out: Record<string, number> = {}
  for (const [name, count, hd, hip, east, north] of rows) {
    // Its directions are for different years between 2000 and 2016.
    const near = stars.map((s) => ({ s, away: Math.min(...[0, 15.5, 16].map((years) => {
      const [ra, dec] = [s.ra + (s.east * years * RAD) / 3.6e6 / Math.cos(s.dec), s.dec + (s.north * years * RAD) / 3.6e6]
      return Math.hypot((+east * RAD - ra) * Math.cos(dec), +north * RAD - dec)
    })) })).sort((a, b) => a.away - b.away)[0]
    const star = stars.find((s) => s.hip && `HIP ${s.hip}` === hip) ?? stars.find((s) => s.hd && `HD ${s.hd}` === hd) ?? (near.away < NEAR ? near.s : undefined)
    if (!star) continue
    if (out[star.id]) throw new Error(`Two hosts for ${star.id}, one is ${name}`)
    if (star !== near.s || near.away > NEAR) console.log(`${name} is taken for ${star.id}, ${((near.away / RAD) * 3600).toFixed(0)}" from ${near.s.id}`)
    out[star.id] = +count
  }
  return out
}
