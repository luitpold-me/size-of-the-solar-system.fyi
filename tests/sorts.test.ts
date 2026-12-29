import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { Catalog, type CatalogFile } from '../src/catalog.ts'
import { STARS, info, type BodyId } from '../src/bodies.ts'
import index from '../src/data/faint.json' with { type: 'json' }
import { facts, noteOf } from '../src/facts.ts'
import { DETAILS, SIGNS, TILE, readColumns } from '../src/faint-files.ts'
import { namesOf, unpackTile } from '../src/faint.ts'
import { takeLists, wayOf, type Listed, type StarLists } from '../src/lists.ts'
import { SORTS, hasPlanets, signsOf, sortOf, strangerId, strangerOf, textOf, type Seen, type Sort } from '../src/sorts.ts'
import { LY_KM, physical } from '../src/system.ts'
import { stars, system } from './data.ts'

const read = (name: string) => new Uint8Array(gunzipSync(readFileSync(`src/data/faint/${name}.bin`))).buffer
const file = JSON.parse(readFileSync('src/data/catalog.json', 'utf8')) as CatalogFile
const catalog = new Catalog(file, stars, system)
const lists = JSON.parse(readFileSync('src/data/lists.json', 'utf8')) as StarLists
const signs = readColumns(SIGNS, read('signs')).sign
const naked = catalog.signs()

describe('what a star is called', () => {
  /** Magnitudes, colors, and spectra from SIMBAD, with distances from Hipparcos or Gaia. */
  const plain = (magnitude: number, color: number, type = '', more: Partial<Seen> = {}) => sortOf({ magnitude, color, type, kind: 'plain', sure: true, ...more })
  test('well-known stars are what everybody calls them', () => {
    expect(plain(-0.3, 1.23, 'K1.5III')).toBe('Red giant') // Arcturus
    expect(plain(-0.7, 1.54, 'K5III')).toBe('Red giant') // Aldebaran
    expect(plain(4.81, 0.653, 'G2V')).toBe('Like the Sun')
    expect(plain(4.77, 0.65, 'G2Va')).toBe('Like the Sun') // 18 Scorpii
    expect(plain(15.5, 1.82, 'M5.5Ve')).toBe('Red dwarf') // Proxima
    expect(plain(11.2, -0.03, 'DA2')).toBe('White dwarf') // Sirius B
    expect(plain(14.2, 0.55, 'DZ8')).toBe('White dwarf') // Van Maanen's Star
    expect(plain(-0.5, -0.11, 'B7V')).toBe('Blue star') // Regulus
    expect(plain(-2.7, -0.13, 'B7III')).toBe('Blue giant') // Alcyone, with a class like this
  })
  test('where it is not clear, nothing is said', () => {
    expect(plain(0.6, 0, 'A0V')).toBeNull() // Vega is none of these
    expect(plain(-5.8, 1.85, 'M2Iab')).toBeNull() // Betelgeuse is more than a giant
    expect(plain(6.2, 0.68, 'G8V')).toBeNull()
    // Dust makes a hot star look red, but its spectrum tells.
    expect(plain(-1, 1.4, 'B2')).toBeNull()
    expect(plain(-0.3, 1.23, 'K1.5III', { sure: false })).toBeNull()
    expect(plain(4.81, 0.653, 'G2V', { kind: 'disagree' })).toBeNull()
    expect(plain(4.81, 0.653, 'G2V', { kind: 'doubtful' })).toBeNull()
    expect(plain(4.81, 0.653, 'G2V', { kind: 'double' })).toBe('Double star')
  })

  test('color and brightness alone mostly agree with the class that a spectrum gives', () => {
    const byColor: Partial<Record<Sort, string[]>> = {}
    for (const row of file.stars) {
      const [at, , , , , , , type] = row
      if (stars.error[at] >= 0.2) continue
      const size = /^[^IV]*(Ia|Ib|III|II|IV|V|I)/.exec(type)?.[1]
      const sort = sortOf({ magnitude: stars.look[at * 2] / 1000, color: stars.look[at * 2 + 1] / 1000, kind: 'plain', sure: true })
      if (sort && size) (byColor[sort] ??= []).push(type)
    }
    const share = (sort: Sort, fits: RegExp) => { const types = byColor[sort]!; expect(types.length, sort).toBeGreaterThan(50); return types.filter((type) => fits.test(type)).length / types.length }
    // As known-limits.md says.
    expect(share('Red giant', /^[^IV]*II/)).toBeCloseTo(0.97, 2)
    expect(share('Blue star', /^[^A-Z]*[OB]/)).toBeGreaterThan(0.95)
    expect(share('Like the Sun', /^[^A-Z]*[FG]\d?.*V/)).toBeGreaterThan(0.9)
  })

  test('the file has what the rules say about each star', () => {
    expect(signs).toHaveLength(index.count)
    for (const key of index.first.keys()) expect(signsOf(readColumns(DETAILS, read(`tile-${key}`)), index.types), String(key)).toEqual([...signs.subarray(key * TILE, (key + 1) * TILE)])
    // Nor does anything stand there where the distance is in doubt.
    const unsure = file.stars.filter(([at]) => stars.error[at] > 0.2)
    expect(unsure.length).toBeGreaterThan(20)
    for (const [at] of unsure) expect(naked[at]).toBe(0)
    // Planets are worth more than a word, but not where the distance is in doubt.
    const hosts = file.stars.filter((row) => row[8])
    expect(hosts.filter((row) => hasPlanets(naked[row[0]])).length).toBeGreaterThan(0.95 * hosts.length)
    for (const row of hosts) if (naked[row[0]]) expect(textOf(naked[row[0]])).toMatch(row[8] === 1 ? /^Has 1 planet$/ : new RegExp(`^Has ${row[8]} planets$`))
    // Every word is there, and so many that no view is without one.
    for (const [i, sort] of SORTS.entries()) expect([...signs, ...naked].filter((sign) => sign === i + 1).length, sort).toBeGreaterThan(sort === 'White dwarf' ? 20 : 100)
  })

  test('the words are short and the card says why', () => {
    expect([1, 7, 17, 22].map(textOf)).toEqual(['Red giant', 'Double star', 'Has 1 planet', 'Has 6 planets'])
    expect(strangerOf(strangerId(283000, 22))).toEqual({ at: 283000, sign: 22 })
    expect(strangerOf('star-vega')).toBeNull()
    for (const [i, sort] of SORTS.entries()) {
      const id = catalog.at(naked.indexOf(i + 1))!
      expect(info(id).kind, id).toBe(sort === 'Like the Sun' ? 'Star like the Sun' : sort)
      const why = noteOf(id, system).filter(({ text }) => text.startsWith('It is called'))
      expect(why, id).toHaveLength(sort === 'Double star' ? 0 : 1)
      if (sort === 'Double star') expect(noteOf(id, system).some(({ text }) => text.startsWith('It is really two stars')), id).toBe(true)
      else expect(why[0].text.toLowerCase()).toContain(sort.toLowerCase())
    }
    // Nothing about it on the card of a star with nothing to say, or with a name.
    expect(noteOf('star-arcturus' as BodyId, system).some(({ text }) => text.startsWith('It is called'))).toBe(false)
  })
})

describe('planets', () => {
  const count = (id: string) => physical(id as BodyId)?.planets ?? 0
  test('they belong to one star and not to its companion', () => {
    // 55 Cancri has five planets, and its companion two. The archive says seven for both, and three for Tau Ceti that others doubt.
    expect(count('star-tauceti')).toBe(0)
    expect(count('star-copernicus')).toBe(5)
    expect([count('star-proximacentauri') > 0, count('star-sirius'), count('star-alphacentauria')]).toEqual([true, 0, 0])
    // Small companions have these, and not the stars beside them, which are here. HAT-P-56 is not here at all, and a red giant next to it had its number.
    const names = lists.planets.map(([, name]) => name)
    for (const name of ['HIP 81208 C', 'CD-35 2722 B', 'HAT-P-56']) expect(names, name).not.toContain(name)
    expect(names.filter((name, i) => name && names.indexOf(name) !== i)).toEqual([])
    // Sigma Coronae Borealis is two stars, and only the fainter one has a planet.
    expect(count(catalog.known('hip-79607')!)).toBe(0)
    // These go by the name that everybody knows, and can be found by it.
    for (const [name, link] of [['AU Microscopii', 'hip-102409'], ['16 Cygni B', 'hip-96901'], ['HD 219134', 'hip-114622']]) {
      expect(info(catalog.known(link)!).name).toBe(name)
      expect(catalog.find(name).map((x) => x.id), name).toContain(link)
    }
    expect(catalog.find('au mic')[0]).toMatchObject({ id: 'hip-102409', name: 'AU Microscopii' })
    expect(facts('star-copernicus' as BodyId, 0, system).find(({ label }) => label === 'Known planets')!.value).toBe('5')
  })
})

describe('lists', () => {
  const tiles = index.first.map((_, key) => unpackTile(read(`tile-${key}`)))
  takeLists(lists)
  const nameless = (all: Listed[]) => new Map(all.filter((x) => x.length > 1).map((x) => [x[0], x as Exclude<Listed, [string]>]))

  test('all hosts of planets are on the list, with what their card says', () => {
    const [hosts, seen] = [nameless(lists.planets), new Set<string>()]
    for (const [key, tile] of tiles.entries()) for (const [i, planets] of tile.planets.entries()) if (planets) {
      const { id, name } = namesOf(tile, i, (index.hosts as unknown as Record<string, [string, string]>)[key * TILE + i]?.[0])
      expect(hosts.get(id)?.[6], id).toBe(planets)
      expect(hosts.get(id)![1]).toBe(name)
      const [x, y, z] = tile.table.place.subarray(i * 3, i * 3 + 3)
      expect(hosts.get(id)![3], id).toBeCloseTo(Math.hypot(x, y, z), 1)
      seen.add(id)
    }
    for (const row of file.stars) if (row[8]) {
      const id = catalog.at(row[0])!
      expect(hosts.get(id)?.[6], id).toBe(row[8])
      expect(hosts.get(id)![3], id).toBeCloseTo(catalog.distance(id, 0)! / LY_KM, 1)
      seen.add(id)
    }
    expect(seen.size).toBe(hosts.size)
    const named = STARS.filter(({ id }) => physical(id)?.planets).map(({ id }) => id)
    expect(new Set(lists.planets.filter((x) => x.length === 1).map(([id]) => id))).toEqual(new Set(named))
    expect([...hosts.values()].every(([, name]) => name.length < 26 && !/^Gaia DR|undefined/.test(name))).toBe(true)
  })

  test('the nearest are all that are here, in the right order, and as far as their card says', () => {
    const today = { t: Date.parse('2026-12-28') / 864e5 - 10957.5, system }
    const sections = wayOf({ shelf: 'stars', way: 'near' }).sections(today)
    const rows = sections[0].rows
    const lyOf = (text: string) => Number(/^([\d.]+) light-years/.exec(text)![1])
    const far = rows.map(({ value }) => lyOf(value!))
    expect(far).toEqual([...far].sort((a, b) => a - b))
    // Nothing else is closer than the last one.
    const last = far.at(-1)!
    const closer = [stars, ...tiles.map(({ table }) => table)].map(({ place, count }) => Array.from({ length: count }, (_, i) => Math.hypot(place[i * 3], place[i * 3 + 1], place[i * 3 + 2])).filter((ly) => ly < last - 0.02).length)
    // Two companions have no number, and so no card.
    expect(closer.reduce((a, b) => a + b) - rows.filter(({ value }) => lyOf(value!) < last - 0.02).length).toBeLessThanOrEqual(3)
    for (const [id] of nameless(lists.near)) {
      if (!catalog.known(id)) continue
      const row = rows.find(({ to }) => to === id)
      if (row) expect(facts(id as BodyId, today.t, system).find(({ label }) => label === 'From Earth')!.value.startsWith(row.value!), `${id} ${row.value}`).toBe(true)
    }
    expect(system.distance('star-proximacentauri' as BodyId, 'earth', today.t) / LY_KM).toBeCloseTo(far[0], 3)
    // The list ends with how many more there are.
    expect(sections[1]).toMatchObject({ rows: [], note: expect.stringMatching(/also has 291,\d{3} stars without a name/) })
  })

  test('where the site has a star itself, the list says what its card says, on every date', () => {
    takeLists(lists, (id, t) => catalog.distance(id, t))
    for (const year of [1951, 2026, 2099]) {
      const m = { t: (year - 2000) * 365.25, system }
      for (const way of ['near', 'planets']) for (const { to, value } of wayOf({ shelf: 'stars', way }).sections(m).flatMap(({ rows }) => rows)) {
        const id = catalog.known(to as string)
        if (id) expect(facts(id, m.t, system).find(({ label }) => label === 'From Earth')!.value.startsWith(value!), `${id} ${year} ${value}`).toBe(true)
      }
    }
  })

  test('without the file, the lists say what they are waiting for, or that it did not come', () => {
    takeLists(null)
    // What has been there once stays.
    expect(wayOf({ shelf: 'stars', way: 'near' }).sections({ t: 9800, system })[0].rows).toHaveLength(100)
  })

  test('the most planets come first', () => {
    const [note, ...parts] = wayOf({ shelf: 'stars', way: 'planets' }).sections({ t: 9800, system })
    expect(note.rows).toEqual([])
    const counts = parts.map(({ title }) => (title === 'One planet' ? 1 : Number(title!.split(' ')[0])))
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
    expect(counts.at(-1)).toBe(1)
    expect(hasPlanets(17) && !hasPlanets(7)).toBe(true)
  })
})
