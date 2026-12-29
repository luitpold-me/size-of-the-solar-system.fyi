/**
 * The stars that have no name of their own and go by a number. There are thousands, so each is only a dot until somebody
 * points at it, looks for it, or comes close. Then it becomes an object like all others. Made by scripts/build-catalog.ts.
 */
import { STARS, info, isStar, meet, type Body, type BodyId, type Star } from './bodies.ts'
import type { SourceId } from './facts.ts'
import { kindOf, signOf, sortOf, type Seen } from './sorts.ts'
import { UNMEASURED } from './star-files.ts'
import { wayOf, type StarTable } from './stars.ts'
import { learn, length, type Physical, type SolarSystem } from './system.ts'
import { tr } from './words.ts'

type Numbers = [at: number, hip: number, hr: number, hd: number, letter: string, gliese: string, con: string, type: string, planets: number]
/** Why there is no size, and whose estimates that concerns. */
type Dot = [why: 'double' | 'disagree', ...from: number[]]
/** Radius in km, how far off it may be as a share of it, temperature in kelvin and how far off that may be, color and edge as a place in `looks`, and who says how large and how hot it is, as places in `sources`. */
type Size = [km: number, off: number, kelvin: number, kelvinOff: number, look: number, size: number, heat: number, kind: 0 | 1 | 2]
/** What `kind` means: an estimate, one that is doubtful because the star may be two, or pulsate, and a measured size. */
const KINDS = ['plain', 'doubtful', undefined] as const
type Row = [...Numbers, ...([] | Dot | Size)]
export interface CatalogFile {
  sources: SourceId[]
  /** Red, green, and blue of the middle, and how each of them fades toward the edge. */
  looks: number[][]
  stars: Row[]
  /** Only the numbers of those with a name. */
  named: [at: number, hip: number, hr: number, hd: number, gliese: string][]
  /** What the hosts of planets are called where that is not one of their numbers, or not the first. */
  hosts: Record<string, string>
}

/** With a distance that can be off by this share, a star may really be a third fainter than it seems, or nearly half as bright again. */
const UNSURE = 0.2

/** Whether a link leads to one of these stars, by their short names below. */
export const isNumbered = (link: string) => /(?:^#?|[=&/])(?:hip|hr|gl|hd|gaia)-\d/i.test(link)
const idOf = ([, hip, hr, , , gliese]: Row) => (hip ? `hip-${hip}` : gliese ? `gl-${gliese.replace(/^Gliese |\s/g, '').toLowerCase()}` : `hr-${hr}`) as BodyId

/** "Gliese 65 A" as people type it: gliese65a, gj65a, gl65a. */
const typed = (number: string) => {
  const own = number.toLowerCase().replace(/[^a-z0-9]/g, '')
  return own.startsWith('gliese') ? [own, own.replace('gliese', 'gj'), own.replace('gliese', 'gl')] : [own]
}
const numbersOf = (hip: number, hr: number, hd: number, gliese: string) => [gliese, hr && `HR ${hr}`, hip && `HIP ${hip}`, hd && `HD ${hd}`].filter((x) => x) as string[]

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const wordsIn = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter((x) => x)

/** Makes a star without a name an object like all others, with a card, an address, and up close a globe. */
export function greet(star: Star, physical: Physical, record: string, table: StarTable, system: SolarSystem, at = star.at) {
  learn(star.id, physical)
  meet({ ...star, kind: kindOf(physical.sort ?? null) }, record)
  system.add(star.id, wayOf(star.id, at, table))
}

export class Catalog {
  private readonly file: CatalogFile
  private readonly table: StarTable
  private readonly system: SolarSystem
  private readonly rows = new Map<BodyId, Row>()
  /** Every star with a card, by its place in the table. */
  private readonly ids = new Map<number, BodyId>(STARS.map((s) => [s.at, s.id]))
  private readonly met = new Set<BodyId>()
  /** Other links that lead to a star: every number of those with a name, and those of Henry Draper. */
  private readonly others = new Map<string, BodyId>()
  /** What the search looks through, made when it is first needed. */
  private index: { id: BodyId; at: number; name: string; numbers: string[]; words: string[] }[] | null = null

  constructor(file: CatalogFile, table: StarTable, system: SolarSystem) {
    this.file = file
    this.table = table
    this.system = system
    for (const row of file.stars) {
      this.rows.set(idOf(row), row)
      this.ids.set(row[0], idOf(row))
    }
    for (const [at, hip, hr, hd] of file.named) {
      if (hip) this.others.set(`hip-${hip}`, this.ids.get(at)!)
      if (hr) this.others.set(`hr-${hr}`, this.ids.get(at)!)
      if (hd) this.others.set(`hd-${hd}`, this.ids.get(at)!)
    }
    // The two stars of a pair can share one. A name comes first, then the brighter star.
    for (const row of file.stars.toSorted((a, b) => table.magnitude[a[0]] - table.magnitude[b[0]])) {
      if (row[3] && !this.others.has(`hd-${row[3]}`)) this.others.set(`hd-${row[3]}`, idOf(row))
    }
  }

  /** The star at a place in the table, as an object with a card. A few companions have no number, and so no card. */
  at(place: number) {
    const id = this.ids.get(place)
    return id && this.known(id)
  }

  /** The same by its short name, like `hip-418`. */
  known(link: string): BodyId | undefined {
    const asked = link.toLowerCase() as BodyId
    const id = this.rows.has(asked) || isStar(asked) ? asked : this.others.get(asked)
    const row = id && this.rows.get(id)
    if (row && !this.met.has(id)) this.welcome(id, row)
    return id
  }

  private namesOf([at, hip, hr, hd, letter, gliese]: Row) {
    // Two stars of a pair can share a letter. Then it is none of their names, but still a way to find them.
    const shared = letter.startsWith('~')
    const numbers = numbersOf(hip, hr, hd, gliese)
    const host = this.file.hosts[at]
    return { name: (!shared && letter) || (host ?? numbers[0]), letter: letter.replace('~', ''), numbers: [...new Set([...(host ? [host] : []), ...numbers])] }
  }

  private welcome(id: BodyId, row: Row) {
    const [at, hip, hr, hd, , gliese, con, type, planets] = row
    const { name, numbers } = this.namesOf(row)
    const { magnitude, older } = this.table
    const from: SourceId[] = [...(hip ? ['hipparcos'] as const : []), ...(hr || hd ? ['brightStars'] as const : []), ...(gliese ? ['neighborSizes'] as const : [])]
    this.met.add(id)
    const record = `https://simbad.cfa.harvard.edu/simbad/sim-id?Ident=${encodeURIComponent((numbers.find((x) => x.startsWith('HIP')) ?? numbers[0]).replace('Gliese', 'GJ'))}`
    const star: Star = { id, name, at, con, mag: magnitude[at] / 1000, article: 'Star', numbers: { text: numbers.join(', '), from, type: hr ? 'brightStars' : 'neighborSizes' }, ...(type && { type }), ...(older[at] === 2 && { across: true }) }
    greet(star, this.physicalOf(row, planets), record, this.table, this.system)
  }

  /** What is known about one of them that says what it is. */
  private seenOf(row: Row): Seen {
    const [at, , , , , , , type] = row
    const rest = row.slice(9) as [] | Dot | Size
    const kind = !rest.length ? 'none' : typeof rest[0] === 'string' ? rest[0] as Dot[0] : KINDS[(rest as Size)[7]] ?? 'measured'
    return { magnitude: this.table.look[at * 2] / 1000, color: this.table.look[at * 2 + 1] / 1000, type, kind, sure: this.table.error[at] < UNSURE && this.table.look[at * 2 + 1] !== UNMEASURED }
  }

  /** What stands on the label of each star, see sorts.ts. Those with a name have that instead. */
  signs() {
    const signs = new Uint8Array(this.table.count)
    for (const row of this.file.stars) signs[row[0]] = signOf(this.seenOf(row), row[8])
    return signs
  }

  /** How far one of them is at a time, km from the Sun, without making it an object. */
  distance(id: string, t: number) {
    const row = this.rows.get(id as BodyId)
    return row && length(wayOf(id, row[0], this.table).position(t))
  }

  private physicalOf(row: Row, planets: number): Physical {
    const sort = sortOf(this.seenOf(row))
    const more = { ...(planets && { planets }), ...(sort && { sort }) }
    const rest = row.slice(9) as [] | Dot | Size
    const { sources, looks } = this.file
    if (!rest.length) return { ...more, from: {} }
    if (typeof rest[0] === 'string') {
      const [why, ...from] = rest as Dot
      return { ...more, dot: { why, from: from.map((i) => sources[i]) }, from: {} }
    }
    const [km, off, kelvin, kelvinOff, look, size, heat, kind] = rest as Size
    const [r, g, b, ...edge] = looks[look]
    return {
      ...more, radii: [km, km, km], from: { size: sources[size], heat: sources[heat] },
      light: { color: [r, g, b], edge, kelvin: [kelvin], off, guess: KINDS[kind], ...(kelvinOff && { kelvinOff }) },
    }
  }

  /** By the whole number, like "HIP 418", or by the beginnings of the words in its name, like "33 pis" or "kap tuc". The brightest come first. */
  find(query: string): Pick<Body, 'id' | 'name' | 'kind'>[] {
    const words = wordsIn(query)
    const all = words.join('')
    if (all.length < 3) return []
    this.index ??= [
      ...this.file.named.map(([at, hip, hr, hd, gliese]) => {
        const id = this.ids.get(at)!
        return { id, at, name: info(id).name, numbers: numbersOf(hip, hr, hd, gliese), words: [] }
      }),
      ...this.file.stars.map((row) => {
        const { name, letter, numbers } = this.namesOf(row)
        return { id: idOf(row), at: row[0], name, numbers, words: [...(letter ? [...wordsIn(letter), row[6].toLowerCase()] : []), ...wordsIn(this.file.hosts[row[0]] ?? '')] }
      }),
    ]
    return this.index.flatMap(({ id, at, name, numbers, words: own }) => {
      const number = /\d/.test(all) && numbers.find((x) => typed(x).includes(all))
      if (!number && !(own.length && words.every((w) => own.some((x) => x.startsWith(w))))) return []
      return [{ id, name, kind: number && number !== name ? `${tr('Star')}, ${number}` : 'Star', magnitude: this.table.magnitude[at] }]
    }).sort((a, b) => a.magnitude - b.magnitude)
  }
}
