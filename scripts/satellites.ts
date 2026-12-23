/** JPL's tables of all known moons: numbers for Horizons, mean orbits, and who found them when. */
import { downloadPage } from './download.ts'

export interface Satellite {
  /** Its number in Horizons, and that of the center of mass of its system. */
  target: string
  center: string
  planet: string
  name: string
  /** Mean time for one turn. */
  days: number
  /** Mean distance, km. */
  a: number
  /** Year of the discovery, or several if it had to be found again, and by whom. */
  year: string
  by: string
}

const CENTERS: Record<string, string> = { Earth: '3', Mars: '4', Jupiter: '5', Saturn: '6', Uranus: '7', Neptune: '8', Pluto: '9' }

const rowsOf = (html: string) => [...html.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) =>
  [...row.matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map(([c]) => c.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()))

/** `XLIII` is 43. */
const roman = (text: string) => [...text].reduce((sum, c, i, all) => {
  const value = (x: string) => ({ I: 1, V: 5, X: 10, L: 50, C: 100 })[x] ?? 0
  return sum + (value(c) < value(all[i + 1]) ? -value(c) : value(c))
}, 0)
/** Long lists are cut after the first name. Those with a year for each name tell a story and stay whole. */
function people(by: string) {
  const names = by.replace(/\b([A-Z])\.? (?=[A-Z][. ])/g, '$1.').replace(/\b([A-Z]) (?=[A-Z][a-z])/g, '$1. ').split(/,? and |[, ]*, /)
  if (by.includes('(') || names.length < 2) return names.join(', ')
  return names.length === 2 ? names.join(' and ') : `${names[0]} and ${names.length - 1} others`
}
const plain = (name: string) => name.replace(/[^a-z0-9]/gi, '').toLowerCase()

/** Every moon with an orbit from JPL. Provisional names are written as astronomers do: S/2004 S 31. */
export async function satellites(): Promise<Satellite[]> {
  const found = new Map<string, { name: string; year: string; by: string }>()
  let planet = ''
  for (const cells of rowsOf(await downloadPage('https://ssd.jpl.nasa.gov/sats/discovery.html'))) {
    if (cells.length === 1) planet = cells[0].match(/Satellites of (?:Dwarf Planet )?(\w+)/)?.[1] ?? planet
    if (cells.length !== 6 || !/^\d{4}/.test(cells[3])) continue
    const [number, name, provisional, year, by] = cells
    const entry = { name: name || provisional.replace(/^S\/(\d{4}) (\w)\s*(\d+)$/, 'S/$1 $2 $3'), year, by: people(by) }
    found.set(plain(provisional), entry)
    if (number) found.set(`${CENTERS[planet]}${String(roman(number)).padStart(2, '0')}`, entry)
  }
  const list = new Map<string, Satellite>()
  for (const cells of rowsOf(await downloadPage('https://ssd.jpl.nasa.gov/sats/elem/'))) {
    if (cells.length !== 20 || !/^\d+$/.test(cells[3])) continue
    const [, of, short, target] = cells
    const entry = found.get(target) ?? found.get(plain(short))
    if (!entry && target !== '301') throw new Error(`No discovery of ${short}`)
    // Puck is in two solutions. The later line is from the one with all inner moons of Uranus.
    list.set(target, { target, center: CENTERS[of], planet: of, name: 'Moon', year: '', by: '', ...entry, days: Number(cells[13]), a: Number(cells[7]) })
  }
  // Rows it cannot read are left out above, so a new layout of the page would go unnoticed.
  if (list.size < 450) throw new Error(`Only ${list.size} moons found: has JPL changed its table?`)
  return [...list.values()]
}
