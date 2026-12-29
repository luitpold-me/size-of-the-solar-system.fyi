/** How many planets are known around each star, and what it is called there, from NASA's archive. */
import { download } from './download.ts'
import { OF } from './letters.ts'

/** Direction in radians for the year 2000, motion across the sky in thousandths of an arcsecond per year. */
export interface Host {
  id: string; hip: string; hd: string; ra: number; dec: number; east: number; north: number
  /** Magnitude, in Gaia's light or else for the eye. */
  mag: number; light: 'gaia' | 'eye'
}

/** Not in it: planets that the archive marks as doubted by others. */
const URL = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?format=csv&query=${encodeURIComponent('select hostname,hd_name,hip_name,ra,dec,sy_gaiamag from pscomppars where pl_controv_flag=0')}`
const RAD = Math.PI / 180
/** Radians in the sky. Stars of a pair can be closer, but those have numbers of their own. */
const NEAR = (20 / 3600) * RAD
/** Magnitudes. What the eye sees of a red star is up to so much less than what Gaia sees. */
const [ALIKE, REDDER] = [0.7, 2.5]

/**
 * What the archive calls a host, written as everywhere here: "Gliese 581" for "GJ 581", and "AU Microscopii" for "AU Mic". Nothing where that
 * is short for a Greek letter, or a number of an older release of Gaia, which would only confuse.
 */
export const calledThere = (name: string) => (/^(Gaia DR|[a-z])/.test(name) ? '' : name.replace(/^(GJ|Gl) /, 'Gliese ').replace("'", '’')
  .replace(/ ([A-Z][A-Za-z]{2})( [A-D])?$/, (whole, con, part = '') => (OF[con] ? ` ${OF[con]}${part}` : whole)))

/** `whole` is whether all hosts are in the list. If not, planets of a missing one belong to nobody. */
export async function planetsOf(stars: Host[], whole = true) {
  const [head, ...rows] = (await download(URL)).toString().trim().split('\n').map((line) => line.replaceAll('"', '').split(','))
  if (head.join() !== 'hostname,hd_name,hip_name,ra,dec,sy_gaiamag') throw new Error(`Unexpected columns: ${head}`)
  /** One line for each planet. The number that the archive gives is that of a whole system, where a companion can have some of them. */
  const hosts = new Map<string, { count: number; row: string[] }>()
  for (const row of rows) {
    const host = hosts.get(row[0])
    if (host) host.count++
    else hosts.set(row[0], { count: 1, row })
  }
  const out: Record<string, { count: number; name: string }> = {}
  /** In strips of the sky, because there can be very many. */
  const rowOf = (dec: number) => Math.floor(dec * 500)
  const strips = new Map<number, Host[]>()
  for (const s of stars) {
    const strip = strips.get(rowOf(s.dec))
    if (strip) strip.push(s)
    else strips.set(rowOf(s.dec), [s])
  }
  // Of two so close that both are taken for the same star, it is the first one.
  for (const { count, row: [name, hd, hip, east, north, bright] } of [...hosts.values()].sort((a, b) => (a.row[0] < b.row[0] ? -1 : 1))) {
    // Its directions are for different years between 2000 and 2016.
    const row = rowOf(+north * RAD)
    const near = [row - 1, row, row + 1].flatMap((r) => strips.get(r) ?? []).map((s) => ({ s, away: Math.min(...[0, 15.5, 16].map((years) => {
      const [ra, dec] = [s.ra + (s.east * years * RAD) / 3.6e6 / Math.cos(s.dec), s.dec + (s.north * years * RAD) / 3.6e6]
      return Math.hypot((+east * RAD - ra) * Math.cos(dec), +north * RAD - dec)
    })) })).filter(({ away }) => away < NEAR).sort((a, b) => a.away - b.away)
    const numbered = ({ s }: { s: Host }) => (s.hip && s.hip === hip.replace(/^HIP /, '')) || (s.hd && s.hd === hd.replace(/^HD /, ''))
    // Without a brightness, nobody can tell a companion from the star beside it.
    const fits = ({ s: { mag, light } }: { s: Host }) => (bright ? mag - +bright > -ALIKE && mag - +bright < (light === 'gaia' ? ALIKE : REDDER) : !/ [B-D]$/.test(name))
    // Two stars that share a number are told apart by their places.
    const star = near.find((x) => x.away < NEAR / 10 && fits(x)) ?? near.find((x) => numbered(x) && (!bright || fits(x))) ?? (whole ? near.find(fits) : undefined)
    if (!star) {
      const [other] = near.filter((x) => numbered(x) || x.away < NEAR / 10)
      if (other) console.log(`${name} is not ${other.s.id}, ${((other.away / RAD) * 3600).toFixed(1)}" away and of magnitude ${other.s.mag} instead of ${bright || 'an unknown one'}`)
      continue
    }
    if (out[star.s.id]) {
      if (/ [B-D]$/.test(name)) continue
      throw new Error(`Two hosts for ${star.s.id}: ${out[star.s.id].name} and ${name}`)
    }
    if (star !== near[0]) console.log(`${name} is taken for ${star.s.id}, ${((star.away / RAD) * 3600).toFixed(0)}" away, and not for ${near[0].s.id}`)
    out[star.s.id] = { count, name }
  }
  return out
}
