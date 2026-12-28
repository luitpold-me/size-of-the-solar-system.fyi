/**
 * The stars that have no name of their own and go by a number. There are thousands, so each is only a dot until somebody
 * points at it, looks for it, or comes close. Then it becomes an object like all others. Made by scripts/build-catalog.ts.
 */
import { STARS, info, meet, type Body, type BodyId } from './bodies.ts'
import type { SourceId } from './facts.ts'
import { wayOf, type StarTable } from './stars.ts'
import { learn, type Physical, type SolarSystem } from './system.ts'
import { tr } from './words.ts'

type Numbers = [at: number, hip: number, hr: number, hd: number, letter: string, gliese: string, con: string, type: string, planets: number]
/** Radius in km, how far off it may be as a share of it, temperature in kelvin and how far off that may be, color and edge as a place in `looks`, sources as places in theirs, and 1 if it may be two stars, or pulsate. */
type Size = [km: number, off: number, kelvin: number, kelvinOff: number, look: number, size: number, heat: number, doubtful: number]
type Row = Numbers | [...Numbers, dot: 'double' | 'disagree'] | [...Numbers, ...Size]
export interface CatalogFile {
  sizes: SourceId[]
  heats: SourceId[]
  /** Red, green, and blue of the middle, and how each of them fades toward the edge. */
  looks: number[][]
  stars: Row[]
  /** Only the numbers of those with a name. */
  named: [at: number, hip: number, hr: number, hd: number, gliese: string][]
}

/** Whether a link leads to one of these stars, by their short names below. */
export const isNumbered = (link: string) => /(?:^#?|[=&/])(?:hip|hr|gl)-\d/.test(link)
const idOf = ([, hip, hr, , , gliese]: Row) => (hip ? `hip-${hip}` : gliese ? `gl-${gliese.replace(/^Gliese |\s/g, '').toLowerCase()}` : `hr-${hr}`) as BodyId

const numbersOf = (hip: number, hr: number, hd: number, gliese: string) => [gliese, hr && `HR ${hr}`, hip && `HIP ${hip}`, hd && `HD ${hd}`].filter((x) => x) as string[]

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const wordsIn = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter((x) => x)

export class Catalog {
  private readonly file: CatalogFile
  private readonly table: StarTable
  private readonly system: SolarSystem
  private readonly rows = new Map<BodyId, Row>()
  /** Every star with a card, by its place in the table. */
  private readonly ids = new Map<number, BodyId>(STARS.map((s) => [s.at, s.id]))
  private readonly met = new Set<BodyId>()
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
  }

  /** The star at a place in the table, as an object with a card. A few companions have no number, and so no card. */
  at(place: number) {
    const id = this.ids.get(place)
    return id && this.known(id)
  }

  /** The same by its short name, like `hip-418`. */
  known(id: string): BodyId | undefined {
    const row = this.rows.get(id as BodyId)
    if (row && !this.met.has(id as BodyId)) this.greet(id as BodyId, row)
    return row || STARS.some((s) => s.id === id) ? (id as BodyId) : undefined
  }

  private namesOf([, hip, hr, hd, letter, gliese]: Row) {
    // Two stars of a pair can share a letter. Then it is none of their names, but still a way to find them.
    const shared = letter.startsWith('~')
    const numbers = numbersOf(hip, hr, hd, gliese)
    return { name: (!shared && letter) || numbers[0], letter: letter.replace('~', ''), numbers }
  }

  private greet(id: BodyId, row: Row) {
    const [at, , , , , , con, type, planets] = row
    const { name, numbers } = this.namesOf(row)
    const { magnitude, older } = this.table
    this.met.add(id)
    learn(id, this.physicalOf(row, planets))
    const record = `https://simbad.cds.unistra.fr/simbad/sim-id?Ident=${encodeURIComponent((numbers.find((x) => x.startsWith('HIP')) ?? numbers[0]).replace('Gliese', 'GJ'))}`
    meet({ id, name, at, con, mag: magnitude[at] / 1000, article: 'Star', numbers: numbers.join(', '), ...(type && { type }), ...(older[at] === 2 && { across: true }) }, record)
    this.system.add(id, wayOf(id, at, this.table))
  }

  private physicalOf(row: Row, planets: number): Physical {
    const more = planets ? { planets } : {}
    if (row.length === 9) return { ...more, from: {} }
    if (row.length === 10) return { ...more, dot: row[9], from: {} }
    const [km, off, kelvin, kelvinOff, look, size, heat, doubtful] = row.slice(9) as Size
    const [r, g, b, ...edge] = this.file.looks[look]
    return {
      ...more, radii: [km, km, km], from: { size: this.file.sizes[size], heat: this.file.heats[heat] },
      light: { color: [r, g, b], edge, kelvin: [kelvin], off, guess: doubtful ? 'doubtful' : 'plain', ...(kelvinOff && { kelvinOff }) },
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
        return { id: idOf(row), at: row[0], name, numbers, words: letter ? [...wordsIn(letter), row[6].toLowerCase()] : [] }
      }),
    ]
    return this.index.flatMap(({ id, at, name, numbers, words: own }) => {
      const number = numbers.find((x) => (x.startsWith('Gliese') ? ['Gliese', 'GJ', 'Gl'] : [x]).some((short) => wordsIn(x.replace('Gliese', short)).join('') === all))
      if (!number && !(own.length && words.every((w) => own.some((x) => x.startsWith(w))))) return []
      return [{ id, name, kind: number && number !== name ? `${tr('Star')}, ${number}` : 'Star', magnitude: this.table.magnitude[at] }]
    }).sort((a, b) => a.magnitude - b.magnitude)
  }
}
