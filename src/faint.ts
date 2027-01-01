/**
 * The hundreds of thousands of stars that only binoculars show. Where they are arrives once somebody leaves for the stars. Everything
 * else about one comes in a tile with its neighbors in the sky, when somebody points at it, looks for its number, or gets close.
 */
import type { BodyId, Star } from './bodies.ts'
import moments from './data/moments.json'
import { OBLIQUITY } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import { BLOCK, DETAILS, FLAGS, KINDS, MIDDLE, MOTION, NOBODY, SIGNS, TILE, paceStep, placesOf, radiusOf, readColumns, type Index, type Read } from './faint-files.ts'
import type { Answer, Order, Sky } from './faint-worker.ts'
import { seenIn, sortOf } from './sorts.ts'
import type { StarTable } from './stars.ts'
import type { Shelf, Supply } from './supply.ts'
import type { Physical } from './system.ts'
import { tr } from './words.ts'

/** `table` has only its own stars. */
type Tile = Read<typeof DETAILS> & { table: StarTable }
type Found = Pick<Star, 'id' | 'name'> & { kind: string }

/** A link like hip-12345, hd-12345, or gaia-1234567890123456789, whole or as a part of a longer one. That names three things at most: where the camera is, and whose card is open or where a route leads from and to. */
const LINKS = /(?<=^#?|=|\/)(hip|hd|gaia)-(\d{1,19})(?![\da-z-])/gi
export const linksIn = (text: string) => [...new Set([...text.matchAll(LINKS)].map(([link]) => plain(link)))].slice(0, 3)
/** The one way to write a link: small letters, and no zeros before the number. */
const plain = (link: string) => link.toLowerCase().replace(/-0+(?=\d)/, '-')
/** The same as people type it into the search: "HD 12345", "Gaia DR3 1234567890123456789". */
export function linkOf(query: string) {
  const [, name, number] = /^(hip|hd|gaia)(\d{1,19})$/.exec(query.toLowerCase().replace(/[^a-z\d]/g, '').replace(/^gaiae?dr\d/, 'gaia')) ?? []
  return name && `${name}-${Number(number) ? BigInt(number) : 0}`
}

/** Of one star in a tile. Hosts of planets can be known by another name than their first number. */
const gaiaOf = (tile: Tile, i: number) => (BigInt(tile.high[i]) << 32n) | BigInt(tile.low[i])
/** Better known by the number in the catalog of Gliese, by their number in that of Hipparcos. */
const GLIESE: Record<number, string> = { 89825: 'Gliese 710' }
export function namesOf(tile: Tile, i: number, host?: string) {
  const [hip, hd, gaia] = [tile.hip[i], tile.hd[i], gaiaOf(tile, i)]
  const numbers = [GLIESE[hip], hip && `HIP ${hip}`, hd && `HD ${hd}`, `Gaia DR4 ${gaia}`].filter((x) => x) as string[]
  return { id: (hip ? `hip-${hip}` : hd ? `hd-${hd}` : `gaia-${gaia}`) as BodyId, name: host ?? numbers[0], numbers }
}

const wordsIn = (text: string) => text.toLowerCase().split(/[^a-z\d]+/).filter((x) => x)
const squeeze = (text: string) => wordsIn(text).join('')
/** Letters of a name before anybody looks for it. */
const ENOUGH = 4
/** Stands for the list of all names among what could not be looked up. */
const NAMES = ''
/** After this long without another letter, a number is taken as complete. */
const TYPING_MS = 250
const RETRY_MS = 10_000

export interface Hooks {
  /** A star gets a card. It is at place `at` of this table. */
  welcome(star: Star, physical: Physical, record: string, table: StarTable, at: number): void
  /** The dots are there. */
  shine(): void
  /** The speed of a star with a card is known better now, km/s. */
  goes(id: BodyId, speed: Vec3): void
  /** All of them can move through time now. This is how those do that the eye sees. */
  paced(naked: Paces['naked']): void
  /** The motion of these stars is there. */
  moved(from: number, count: number): void
  /** A piece did not arrive. Said once, until one arrives again. */
  failed(): void
}

async function fetched(url: string) {
  const answer = await fetch(new URL(url, document.baseURI))
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  return new Response(answer.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

export function unpackTile(file: ArrayBuffer): Tile {
  const tile = readColumns(DETAILS, file)
  return { ...tile, table: { count: tile.ra.length, ...placesOf(tile), ...waysOf(tile) } }
}
/** Speeds for the travel through time, in fiftieths of a km/s, and how far off each may be. */
export function unpackPaces(file: ArrayBuffer) {
  const { x, y, z, doubt } = readColumns(MOTION, file)
  const pace = new Float32Array(x.length * 3)
  for (let i = 0; i < x.length; i++) {
    const step = paceStep(doubt[i]) * 50
    pace[i * 3] = (x[i] - MIDDLE) * step
    pace[i * 3 + 1] = (y[i] - MIDDLE) * step
    pace[i * 3 + 2] = (z[i] - MIDDLE) * step
  }
  return { pace, doubt: Uint8Array.from(doubt) }
}

/** How the stars of a tile move, as stars.ts has it. */
function waysOf({ x, y, z, error, flags }: Read<typeof DETAILS>) {
  const n = x.length
  const way = new Int16Array(n * 3)
  for (let i = 0; i < n; i++) way.set([x[i] - 32768, y[i] - 32768, z[i] - 32768], i * 3)
  return { way, error: Float32Array.from(error, (e) => e * 1e-4), older: Uint8Array.from(flags, (f) => (f & FLAGS.across ? 2 : 0)), source: new Uint8Array(n) }
}

/** What the travel through time needs to know. */
export interface Paces {
  /** Speeds of all of these stars in fiftieths of a km/s, and how far off each may be, as a step of doubtOf. */
  pace: Float32Array
  doubt: Uint8Array
  /** The same for the stars that the eye sees. */
  naked: { pace: Float32Array; doubt: Uint8Array }
  moments: Moments
}
/** All stars by their numbers, with those that the eye sees first. Years are counted from today. */
export interface Moments { passes: [star: number, years: number, ly: number][]; peaks: [star: number, years: number, magnitude: number][]; /** From which year on. -1 where nobody can say. */ brightest: [from: number, star: number][]; names: Record<number, string> }

export class Faint {
  /** Null until the dots are there. */
  table: StarTable | null = null
  /** What stands on the label of each star, see sorts.ts. */
  signs: Uint32Array | null = null
  grid: Sky['grid'] | null = null
  order: Sky['order'] | null = null
  /** How all of them move over millions of years. */
  paces: Paces | null = null
  private readonly motion: Shelf<Paces>
  private index: Index | null = null
  private readonly dots: Shelf<Sky>
  private readonly labels: Shelf<Uint32Array>
  private readonly tiles: Shelf<Tile>
  private readonly blocks: Shelf<Uint32Array>
  private readonly hooks: Hooks
  /** Who has a card, and where it is in the table of its tile. */
  private readonly met = new Map<BodyId, { table: StarTable; at: number; place: number }>()
  private readonly supply: Supply
  private silent = false
  /** Where the links lead that somebody has asked for. Null: to no star here. */
  private readonly links = new Map<string, BodyId | null>()
  private readonly found = new Map<string, Found | null>()
  /** What could not be looked up, and when that was. The search asks again every second. */
  private readonly lost = new Map<string, number>()
  private typing: ReturnType<typeof setTimeout> | undefined
  /** What the search waits for. */
  private wanted: string | null = null

  constructor(supply: Supply, hooks: Hooks) {
    this.hooks = hooks
    this.supply = supply
    const failed = () => {
      if (!this.silent) hooks.failed()
      this.silent = true
    }
    this.dots = supply.shelf({
      load: async () => {
        const url = await this.fileOf('dots')
        return new Promise<Sky>((there, lost) => {
          const worker = new Worker(new URL('./faint-worker.ts', import.meta.url), { type: 'module' })
          const done = (go: () => void) => { worker.terminate(); go() }
          worker.onerror = ({ message }) => done(() => lost(new Error(message)))
          worker.onmessage = ({ data }: MessageEvent<Answer>) => done(() => ('failed' in data ? lost(new Error(data.failed)) : there(data)))
          worker.postMessage({ file: new URL(url, document.baseURI).href } satisfies Order)
        })
      },
      came: (_, sky) => { this.silent = false; this.lay(sky) }, failed,
    })
    // Without them, the stars are there all the same.
    this.labels = supply.shelf({ load: async () => readColumns(SIGNS, await fetched(await this.fileOf('signs'))).sign, came: (_, signs) => { this.signs = signs } })
    this.tiles = supply.shelf({
      load: async (key) => unpackTile(await fetched(await this.fileOf(`tile-${key}`))), keep: 80,
      came: (key, tile) => { this.silent = false; this.move(+key, tile) }, failed,
    })
    this.motion = supply.shelf({
      load: async (): Promise<Paces> => {
        const [motion, naked] = await Promise.all(['motion', 'naked'].map((name) => this.fileOf(name).then(fetched)))
        return { ...unpackPaces(motion), naked: unpackPaces(naked), moments: moments as unknown as Moments }
      },
      came: (_, paces) => {
        this.silent = false
        this.paces = paces
        for (const [id, { place }] of this.met) this.hooks.goes(id, this.paceOf(place))
        this.pace()
      }, failed,
    })
    this.blocks = supply.shelf({ load: async (key) => readColumns({ at: { bytes: 3 } }, await fetched(await this.fileOf(key))).at, keep: 8, failed })
  }

  private async fileOf(name: string) {
    const { FILES, index } = await import('./faint-addresses.ts')
    this.index = index as unknown as Index
    const file = FILES[`./data/faint/${name}.bin`]
    if (!file) throw new Error(`There is no ${name}`)
    return file
  }

  /** Whoever goes this far may go farther. */
  expect() {
    this.dots.guess('all')
  }
  /** To be asked in every picture that shows them. */
  need() {
    if (this.dots.need('all', Infinity)) this.labels.need('all')
  }

  /** Everything for the travel through time. */
  async bringMotion() {
    await Promise.all([this.dots.bring('all'), this.motion.bring('all')])
    this.labels.need('all')
  }
  /** Whether all of that is there. */
  get moves() {
    return this.table !== null && this.paces !== null
  }
  private pace() {
    if (!this.table || !this.paces) return
    this.table.pace = this.paces.pace
    this.table.doubt = this.paces.doubt
    this.hooks.paced(this.paces.naked)
  }
  /** km/s. */
  private paceOf(place: number): Vec3 {
    const { pace } = this.paces!
    return [pace[place * 3] / 50, pace[place * 3 + 1] / 50, pace[place * 3 + 2] / 50]
  }

  private lay({ place, look, magnitude, grid, order }: Sky) {
    const count = magnitude.length
    this.table = { count, place, look, magnitude, way: new Int16Array(count * 3), error: new Float32Array(count), source: new Uint8Array(count), older: new Uint8Array(count) }
    this.grid = grid
    this.order = order
    this.hooks.shine()
    this.pace()
    // Some tiles can be quicker.
    for (let key = 0; key * TILE < count; key++) {
      const tile = this.tiles.look(`${key}`)
      if (tile) this.move(key, tile)
    }
  }

  /** From then on, these stars are where they are on the date shown. Without this, a dot would stand beside its globe. */
  private move(key: number, { table }: Tile) {
    if (!this.table) return
    const from = key * TILE
    this.table.way.set(table.way, from * 3)
    this.table.error.set(table.error, from)
    this.table.older.set(table.older, from)
    this.hooks.moved(from, table.count)
  }

  /** The star at a place in the table, as an object with a card. Undefined as long as nothing is known about it, which is then sent for. */
  at(place: number): BodyId | undefined {
    const tile = this.tiles.need(`${Math.floor(place / TILE)}`, 1)
    return tile && this.greet(place, tile)
  }
  /** The same for somebody who waits for it. */
  async bring(place: number) {
    return this.greet(place, await this.tiles.bring(`${Math.floor(place / TILE)}`))
  }

  private greet(place: number, tile: Tile) {
    const i = place % TILE
    const [index, { table }] = [this.index!, tile]
    const host = index.hosts[place]?.[0]
    const { id, name, numbers } = namesOf(tile, i, host)
    if (this.met.has(id)) return id
    this.met.set(id, { table, at: i, place })
    const [hip, hd] = [tile.hip[i], tile.hd[i]]
    const type = index.types[tile.type[i]]
    const from: SourceId[] = [...(host ? ['exoplanets'] as const : []), ...(hip ? ['hipparcos'] as const : []), ...(hd ? ['draper'] as const : []), 'dr4']
    // By its place where it only has a number of Gaia's fourth release, which is too new for many lists.
    const [x, y, z] = table.place.subarray(i * 3, i * 3 + 3)
    const [up, north] = [y * Math.cos(OBLIQUITY) - z * Math.sin(OBLIQUITY), y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY)]
    const [ra, dec] = [((Math.atan2(up, x) * 180) / Math.PI + 360) % 360, (Math.asin(north / Math.hypot(x, y, z)) * 180) / Math.PI]
    const ask = hip || hd ? `sim-id?Ident=${encodeURIComponent(numbers[0])}` : `sim-coo?Coord=${encodeURIComponent(`${ra.toFixed(5)} ${dec < 0 ? '' : '+'}${dec.toFixed(5)}`)}&Radius=5&Radius.unit=arcsec`
    this.hooks.welcome({
      id, name, at: place, con: index.cons[tile.con[i]], mag: table.magnitude[i] / 1000, article: 'Star', seen: 'dr4',
      numbers: { text: [...new Set([name, ...numbers])].join(', '), from, type: 'draper' }, ...(type && { type }), ...(tile.flags[i] & FLAGS.across && { across: true }),
    }, this.physicalOf(tile, i), `https://simbad.cfa.harvard.edu/simbad/${ask}`, table, i)
    if (this.paces) this.hooks.goes(id, this.paceOf(place))
    for (const link of [hip && `hip-${hip}`, hd && `hd-${hd}`, `gaia-${gaiaOf(tile, i)}`]) if (link) this.links.set(link, id)
    return id
  }

  /** Where one that has a card is in a table, or null if this is none of these stars. */
  spotOf(id: BodyId | null) {
    return (id && this.met.get(id)) || null
  }

  private physicalOf(tile: Tile, i: number): Physical {
    const { looks, sources, types } = this.index!
    const sort = sortOf(seenIn(tile, tile.table.look, i, types))
    const more = { ...(sort && { sort }), ...(tile.planets[i] && { planets: tile.planets[i] }), ...(tile.flags[i] & FLAGS.unclear && { unclear: true as const }), ...(tile.flags[i] & FLAGS.pulled && { pulled: true as const }), ...(tile.flags[i] & FLAGS.rough && { rough: true as const }) }
    const kind = KINDS[tile.kind[i]]
    if (kind === 'none') return { ...more, from: {} }
    if (kind === 'double') return { ...more, dot: { why: kind, from: ['wds'] }, from: {} }
    if (kind === 'eclipses') return { ...more, dot: { why: kind, from: [sources[tile.size[i]] as SourceId] }, from: {} }
    if (kind === 'disagree') return { ...more, dot: { why: kind, from: ['jmmc', 'dr4'] }, from: {} }
    const km = radiusOf(tile.radius[i])
    const [r, g, b, ...edge] = looks[tile.look[i]]
    return {
      ...more, radii: [km, km, km], from: { size: sources[tile.size[i]] as SourceId, heat: sources[tile.heat[i]] as SourceId },
      light: { color: [r, g, b], edge, kelvin: [tile.kelvin[i]], off: tile.off[i] / 100, ...(tile.kelvinOff[i] && { kelvinOff: tile.kelvinOff[i] * 10 }), guess: kind },
    }
  }

  /** Where a link leads: a place in the table, or -1. */
  private async placeOf(link: string) {
    const [name, number] = link.split('-')
    if (name !== 'gaia') {
      const [block, i] = [Math.floor(+number / BLOCK), +number % BLOCK]
      const { FILES } = await import('./faint-addresses.ts')
      if (!FILES[`./data/faint/${name}-${block}.bin`]) return -1
      const at = (await this.blocks.bring(`${name}-${block}`))[i]
      return at === NOBODY ? -1 : at
    }
    // For the list of which number each tile begins with.
    await this.fileOf('dots')
    const gaia = BigInt(number)
    const key = this.index!.first.findLastIndex((first) => BigInt(first) <= gaia)
    if (key < 0) return -1
    const tile = await this.tiles.bring(`${key}`)
    const i = tile.high.findIndex((_, at) => gaiaOf(tile, at) === gaia)
    return i < 0 ? -1 : key * TILE + i
  }

  /** Whether nobody has looked yet where this link leads. */
  isNew(link: string) {
    return !this.links.has(link)
  }
  /** The star that such a link means, if somebody has met it. */
  known(link: string) {
    return this.links.get(plain(link)) ?? undefined
  }
  /** Looks for the star that a link means, and gets everything about it. */
  async seek(link: string) {
    const place = await this.placeOf(link)
    if (place < 0) this.links.set(link, null)
    else await this.bring(place)
  }

  /** The hosts of planets with a name like this: "TOI-1136", "wasp" for all that were found by that project, or "ds tuc" for DS Tucanae A. */
  hostsBy(query: string): Found[] {
    if (!this.index || squeeze(query).length < ENOUGH) return []
    const [asked, words] = [squeeze(query), wordsIn(query)]
    const fits = (name: string) => squeeze(name).startsWith(asked) || words.every((w) => wordsIn(name).some((x) => x.startsWith(w)))
    return Object.values(this.index.hosts).filter(([name]) => fits(name)).map(([name, link]) => ({ id: link as BodyId, name, kind: 'Star' }))
  }

  /** The star with exactly this number, or those with a name like this. Null while they are being looked for. Calls back once that is settled. */
  find(query: string, settled: () => void): Found[] | null {
    const link = linkOf(query)
    if (!link && (this.index || squeeze(query).length < ENOUGH)) return this.stop(), this.hostsBy(query)
    const found = link && this.found.get(link)
    if (link && found !== undefined) return this.stop(), found ? [found] : []
    const wanted = link ?? NAMES
    // The search asks again and again while it waits.
    if (this.wanted === wanted) return null
    this.stop()
    if (this.supply.now() - (this.lost.get(wanted) ?? -Infinity) < RETRY_MS) return link || /\d/.test(query) ? null : []
    this.wanted = wanted
    const done = (go: () => void) => () => { if (this.wanted === wanted) this.wanted = null; go() }
    // The beginning of a number is often one, too. So nothing is sent for while somebody types.
    this.typing = setTimeout(() => {
      const looked = link ? this.lookUp(link).then((star) => { this.found.set(link, star) }) : this.fileOf('dots').then(() => {})
      looked.then(done(settled), done(() => { this.lost.set(wanted, this.supply.now()); settled() }))
    }, TYPING_MS)
    return null
  }
  /** Nobody looks for that any more. */
  stop() {
    clearTimeout(this.typing)
    this.wanted = null
  }
  private async lookUp(link: string): Promise<Found | null> {
    const place = await this.placeOf(link)
    if (place < 0) return null
    const { id, name, numbers } = namesOf(await this.tiles.bring(`${Math.floor(place / TILE)}`), place % TILE, this.index!.hosts[place]?.[0])
    const asked = numbers.find((x) => linkOf(x) === link)!
    return { id, name, kind: asked === name ? 'Star' : `${tr('Star')}, ${asked}` }
  }
}
