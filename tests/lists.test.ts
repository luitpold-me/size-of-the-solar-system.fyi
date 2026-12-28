import { describe, expect, test } from 'vitest'
import { THINGS, type Thing } from '../src/addresses.ts'
import { STARS, moonsOf, type BodyId } from '../src/bodies.ts'
import { anywhere, around, suggestions, wayOf, waysOf, type Moment, type Section } from '../src/lists.ts'
import { SHELVES, countOf } from '../src/shelves.ts'
import { SolarSystem } from '../src/system.ts'
import { system } from './data.ts'

const at = (date: string): Moment => ({ t: Date.parse(date) / 864e5 - 10957.5, system })
const today = at('2026-12-28')
const all = (sections: Section[]) => sections.flatMap(({ rows }) => rows)
const names = (sections: Section[]) => all(sections).map(({ name }) => name)
const list = (shelf: (typeof SHELVES)[number]['id'], way?: string, m = today) => wayOf({ shelf, way }).sections(m)

describe('shelves', () => {
  test('everything stands on exactly one', () => {
    const ids = SHELVES.flatMap(({ parts }) => parts.flatMap((part) => part.all.map(({ id }) => id)))
    expect(ids).toHaveLength(THINGS.length)
    expect(new Set(ids)).toEqual(new Set(THINGS.map(({ id }) => id)))
  })

  test('no list loses or doubles anything, at any time', () => {
    for (const date of ['1951-01-01', '2004-07-01', '2026-12-28', '2099-06-01']) {
      const m = at(date)
      for (const shelf of SHELVES) for (const way of waysOf({ shelf: shelf.id })) {
        const ids = all(way.sections(m)).map(({ to }) => to)
        expect(ids.length, `${date} ${shelf.id} ${way.id}`).toBe(way.count)
        expect(new Set(ids).size, `${date} ${shelf.id} ${way.id}`).toBe(way.count)
        for (const { name, value, about } of all(way.sections(m))) expect(`${name} ${about} ${value}`).not.toMatch(/NaN|Infinity|null/)
      }
    }
    // The first way to look at a shelf shows all of it, except the zodiac.
    for (const shelf of SHELVES) if (shelf.id !== 'figures') expect(wayOf({ shelf: shelf.id }).count).toBe(countOf(shelf))
  })
})

describe('lists', () => {
  test('moons go by their size, then come those that nobody has measured, and those without a name last', () => {
    const [known, named, nameless] = list('moons')
    // Diameters from the IAU report.
    expect(known.rows.slice(0, 7).map(({ name }) => name)).toEqual(['Ganymede', 'Titan', 'Callisto', 'Io', 'Moon', 'Europa', 'Triton'])
    const sizes = known.rows.map(({ size }) => size![0])
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a))
    expect(named.rows.every(({ name, size }) => !size && !name.startsWith('S/'))).toBe(true)
    expect(nameless.fold).toContain(String(nameless.rows.length))
    expect(nameless.rows.every(({ name }) => /^S\/\d{4} [JSUN] \d+$/.test(name))).toBe(true)
    // Each planet has its own.
    for (const planet of ['earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as BodyId[]) {
      expect(new Set(all(list('moons', planet)).map(({ to }) => to)), planet).toEqual(new Set(moonsOf(planet)))
    }
  })

  test('disks have the scale of the largest in the list', () => {
    const [planets, dwarfs] = list('planets')
    // Equators from the IAU report: Jupiter 71,492 km, Earth 6,378.1 km.
    expect(planets.full).toBeCloseTo(2 * 71492, 0)
    expect(dwarfs.full).toBe(planets.full)
    expect(planets.rows.find(({ name }) => name === 'Earth')!.size![0]).toBeCloseTo(2 * 6378.1, 0)
    for (const [shelf, way] of [['moons', 'all'], ['moons', 'saturn'], ['small', 'all'], ['stars', 'large']] as const) {
      const section = list(shelf, way).find(({ full }) => full)!
      expect(Math.max(...section.rows.map(({ size }) => size![0])), shelf).toBe(section.full)
    }
  })

  test('spacecraft are where they are on that date, and the others are not said to be anywhere', () => {
    const titles = (m: Moment) => new Map(list('craft', undefined, m).map((s) => [s.title, names([s])]))
    const now = titles(today)
    expect(now.get('Leaving the solar system')).toEqual(['Voyager 1', 'Voyager 2', 'Pioneer 10', 'Pioneer 11', 'New Horizons'])
    expect(now.get('Around Earth')).toEqual(['ISS', 'Hubble'])
    expect(now.get('Not there on this date')).toEqual(expect.arrayContaining(['Cassini', 'Galileo', 'MESSENGER']))
    const saturn = list('craft', undefined, at('2010-01-01')).flatMap(({ rows }) => rows).find(({ name }) => name === 'Cassini')!
    expect(saturn.about).toBe('Near Saturn')
    // Cassini flew from October 1997 to September 2017.
    expect(all(list('craft')).find(({ name }) => name === 'Cassini')!.value).toBe('1997 to 2017')
    expect(names(list('craft', undefined, at('1951-01-01')))).toHaveLength(24)
    expect(titles(at('1951-01-01')).get('Not there on this date')).toHaveLength(24)
  })

  test('before the paths of the spacecraft have arrived, nothing is said about them', () => {
    const early = { t: today.t, system: new SolarSystem(new Map()) }
    const sections = wayOf({ shelf: 'craft' }).sections(early)
    expect(sections).toHaveLength(1)
    expect(all(sections)).toHaveLength(24)
    expect(all(sections).every(({ value }) => !/km/.test(value!))).toBe(true)
  })

  test('stars go by their light, their distance, and their size', () => {
    expect(names(list('stars', 'bright')).slice(0, 3)).toEqual(['Sirius', 'Canopus', 'Arcturus'])
    expect(names(list('stars', 'near')).slice(0, 4)).toEqual(['Proxima Centauri', 'Alpha Centauri A', 'Alpha Centauri B', 'Barnard’s Star'])
    expect(names(list('stars', 'large')).slice(0, 2)).toEqual(['Betelgeuse', 'Antares'])
    const orion = names(list('stars', 'figure-ori'))
    expect(orion.slice(0, 2)).toEqual(['Rigel', 'Betelgeuse'])
    expect(orion).toHaveLength(STARS.filter(({ con }) => con === 'Ori').length)
    // It has a button of its own, besides the others.
    expect(waysOf({ shelf: 'stars', way: 'figure-ori' }).map(({ name }) => name)).toEqual(['Orion', 'Brightest', 'Nearest', 'Largest', 'A to Z'])
  })

  test('the zodiac begins with the Ram and has the Serpent Bearer', () => {
    expect(names(list('figures', 'zodiac'))).toEqual(['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpius', 'Ophiuchus', 'Sagittarius', 'Capricornus', 'Aquarius', 'Pisces'])
  })
})

describe('places to start', () => {
  const answer = (about: string, m = today) => suggestions(m).find((row) => row.about === about)?.name
  test('they follow the date', () => {
    expect(answer('Spacecraft farthest from the Sun')).toBe('Voyager 1')
    // Pioneer 10 was ahead until February 1998.
    expect(answer('Spacecraft farthest from the Sun', at('1998-01-01'))).toBe('Pioneer 10')
    expect(answer('Spacecraft farthest from the Sun', at('1998-04-01'))).toBe('Voyager 1')
    // Mars was closest in August 2003, and Venus passed in front of the Sun in June 2012.
    expect(answer('Planet closest to Earth', at('2003-08-27'))).toBe('Mars')
    expect(answer('Planet closest to Earth', at('2012-06-06'))).toBe('Venus')
    expect([answer('Largest moon'), answer('Star closest to the Sun'), answer('Smallest asteroid here')]).toEqual(['Ganymede', 'Proxima Centauri', 'Itokawa'])
    // Nothing had been launched yet.
    expect(suggestions(at('1951-01-01'))).toHaveLength(4)
  })

  test('somewhere is a place that is there and has a name', () => {
    const m = at('1951-01-01')
    for (let i = 0; i < 300; i++) {
      const somewhere = anywhere(m)
      const thing = THINGS.find(({ id }) => id === somewhere)!
      expect(thing.name).not.toMatch(/^S\/\d/)
      if ('look' in thing) expect(system.exists(thing.id, m.t), thing.id).toBe(true)
    }
  })

  test('what is around something comes with a way to all of it', () => {
    const near = (id: Thing['id']) => {
      const found = around(id, today)
      return found && [found.title, ...found.rows.map(({ name }) => name)]
    }
    expect(near('saturn')).toEqual(['Around Saturn', 'Titan', 'Rhea', 'Iapetus', 'Dione', 'All its moons', 'Saturn’s magnetosphere'])
    // From a moon, its neighbors, and from a border, its planet.
    for (const id of ['titan', 'saturnfield'] as const) expect(near(id)).toEqual(near('saturn'))
    expect(near('earth')).toEqual(['Around Earth', 'Moon', 'ISS', 'Hubble', 'Earth’s magnetosphere'])
    for (const id of ['moon', 'iss'] as const) expect(near(id)).toEqual(near('earth'))
    expect(near('mars')).toEqual(['Around Mars', 'Phobos', 'Deimos'])
    expect(near('figure-ori')).toEqual(['Stars of Orion', 'Rigel', 'Betelgeuse', 'Bellatrix', 'Alnilam', 'All its stars with a name'])
    expect(near('star-rigel')).toEqual(near('figure-ori'))
    expect(near('sgra')![0]).toBe('Around Sagittarius A*')
    for (const id of ['sun', 'venus', 'ceres', 'voyager1', 'belt', 'heliosphere', 'galaxy'] as const) expect(near(id), id).toBeNull()
    // Whatever has moons shows all of them, or leads to a list that does.
    for (const planet of ['earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'sgra'] as BodyId[]) {
      const rows = around(planet, today)!.rows
      const link = rows.map(({ to }) => to).find((to) => typeof to !== 'string')
      const shown = new Set(link ? all(wayOf(link).sections(today)).map(({ to }) => to) : rows.map(({ to }) => to))
      for (const moon of moonsOf(planet)) expect(shown.has(moon), moon).toBe(true)
    }
  })
})
