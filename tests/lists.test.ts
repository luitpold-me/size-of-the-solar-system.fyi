import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { THINGS, type Thing } from '../src/addresses.ts'
import { STARS, moonsOf, type BodyId } from '../src/bodies.ts'
import { facts } from '../src/facts.ts'
import { PLACES, anywhere, around, isComing, suggestions, takeLists, wayOf, waysOf, type Moment, type Section, type StarLists } from '../src/lists.ts'
import { SHELVES, countOf } from '../src/shelves.ts'
import { fiveOf } from '../src/spots.ts'
import { SolarSystem } from '../src/system.ts'
import { system } from './data.ts'

const files = JSON.parse(readFileSync('src/data/lists.json', 'utf8')) as StarLists
const at = (date: string): Moment => ({ t: Date.parse(date) / 864e5 - 10957.5, system })
const today = at('2026-12-28')
const all = (sections: Section[]) => sections.flatMap(({ rows }) => rows)
const names = (sections: Section[]) => all(sections).map(({ name }) => name)
const list = (shelf: (typeof SHELVES)[number]['id'], way?: string, m = today) => wayOf({ shelf, way }).sections(m)

test('before they have arrived, the lists that were made in advance say so', () => {
  for (const way of ['near', 'planets']) {
    expect(isComing({ shelf: 'stars', way }), way).toBe(true)
    expect(list('stars', way)).toEqual([{ note: 'This list is still on its way.', rows: [] }])
  }
  expect(isComing({ shelf: 'stars', way: 'bright' })).toBe(false)
  // A file that did not arrive can come later.
  takeLists(null)
  expect(list('stars', 'near')).toEqual([{ note: 'This list could not be loaded. Choose it again for another try.', rows: [] }])
  expect(isComing({ shelf: 'stars', way: 'near' })).toBe(true)
  takeLists(files)
  expect(isComing({ shelf: 'stars', way: 'near' })).toBe(false)
})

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
        // A card about all five spots of a pair is not one more spot.
        const ids = all(way.sections(m)).map(({ to }) => to).filter((to) => typeof to !== 'string' || !fiveOf(to))
        expect(ids.length, `${date} ${shelf.id} ${way.id}`).toBe(way.count)
        expect(new Set(ids).size, `${date} ${shelf.id} ${way.id}`).toBe(way.count)
        for (const { name, value, about } of all(way.sections(m))) expect(`${name} ${about} ${value}`).not.toMatch(/NaN|Infinity|null/)
      }
    }
    // The first way to look at a shelf shows all of it, and every list has as much as is said where it is found.
    for (const shelf of SHELVES) expect(wayOf({ shelf: shelf.id }).count).toBe(countOf(shelf))
    for (const { place, count } of PLACES) expect(wayOf(place).count, JSON.stringify(place)).toBe(count)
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
    const [planets, dwarfs, likely] = list('planets')
    // Equators from the IAU report: Jupiter 71,492 km, Earth 6,378.1 km.
    expect(planets.full).toBeCloseTo(2 * 71492, 0)
    expect(dwarfs.full).toBe(planets.full)
    expect(likely.full).toBe(planets.full)
    expect(names([likely])).toEqual(['Quaoar', 'Gonggong', 'Sedna', 'Orcus'])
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
    // The lowest first.
    expect(now.get('Around Earth')).toEqual(['Tiangong', 'ISS', 'Hubble', 'GOES-19', 'Chandra'])
    expect(now.get('No data for this date')).toEqual(expect.arrayContaining(['Cassini', 'Galileo', 'MESSENGER']))
    // Jupiter gave Voyager 1 its last push in March 1979, and Pioneer 11 even came closer to the Sun again after its visit there.
    expect(titles(at('1978-06-01')).get('Leaving the solar system')).toEqual(['Pioneer 10'])
    expect(titles(at('1979-06-01')).get('Leaving the solar system')).toContain('Voyager 1')
    const saturn = list('craft', undefined, at('2010-01-01')).flatMap(({ rows }) => rows).find(({ name }) => name === 'Cassini')!
    expect(saturn.about).toBe('Near Saturn')
    // Cassini flew from October 1997 to September 2017.
    expect(all(list('craft')).find(({ name }) => name === 'Cassini')!.value).toBe('1997 to 2017')
    expect(names(list('craft', undefined, at('1951-01-01')))).toHaveLength(28)
    expect(titles(at('1951-01-01')).get('No data for this date')).toHaveLength(28)
    // Mariner 2 has data for a few months of one year. Alone on the list, it still says what its number means.
    expect(all(list('craft')).find(({ name }) => name === 'Mariner 2')!.value).toBe('1962')
    const past = list('craft', undefined, at('1962-10-01T12:00Z'))
    expect(past[0]).toEqual({ note: 'How far they are from the Sun on Oct 1, 1962.', rows: [] })
    expect(past.find(({ title }) => title === 'Among the planets')!.rows).toHaveLength(1)
    // Where none is, there is no distance to speak of.
    expect(list('craft', undefined, at('1951-01-01')).some(({ note }) => note?.includes('from the Sun'))).toBe(false)
  })

  test('before the paths of the spacecraft have arrived, nothing is said about them', () => {
    const early = { t: today.t, system: new SolarSystem(new Map()) }
    const sections = wayOf({ shelf: 'craft' }).sections(early)
    expect(sections).toHaveLength(1)
    expect(all(sections)).toHaveLength(28)
    expect(all(sections).every(({ value }) => !/km/.test(value!))).toBe(true)
  })

  test('stars go by their light, their distance, and their size', () => {
    expect(names(list('stars', 'bright')).slice(0, 3)).toEqual(['Sirius', 'Canopus', 'Arcturus'])
    expect(names(list('stars', 'near')).slice(0, 4)).toEqual(['Proxima Centauri', 'Alpha Centauri A', 'Alpha Centauri B', 'Barnard’s Star'])
    expect(names(list('stars', 'large')).slice(0, 2)).toEqual(['Betelgeuse', 'Antares'])
    const orion = names(list('stars', 'figure-ori'))
    expect(orion.slice(0, 2)).toEqual(['Rigel', 'Betelgeuse'])
    expect(orion).toHaveLength(STARS.filter(({ con }) => con === 'Ori').length)
    // The other orders have the stars of all constellations, so they are not offered with it.
    expect(waysOf({ shelf: 'stars', way: 'figure-ori' }).map(({ title }) => title)).toEqual(['Stars of Orion'])
  })

  test('the zodiac begins with the Ram and has the Serpent Bearer', () => {
    expect(names(list('figures', 'zodiac'))).toEqual(['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpius', 'Ophiuchus', 'Sagittarius', 'Capricornus', 'Aquarius', 'Pisces'])
  })
})

describe('values', () => {
  const beside = (sections: Section[]) => new Map(all(sections).map(({ name, value }) => [name, value]))
  /** What the card says, which has tests of its own. */
  const card = (id: BodyId, label: string, m = today) => facts(id, m.t, m.system).find((f) => f.label === label)?.value

  test('they are those of the card', () => {
    for (const date of ['2010-01-01', '2026-12-28']) {
      const m = at(date)
      const rows = (shelf: (typeof SHELVES)[number]['id'], way?: string) => all(list(shelf, way, m)).filter((r): r is typeof r & { to: BodyId } => typeof r.to === 'string')
      // Of those without a name, nobody has loaded a card here. What stands on it is compared below.
      for (const { to, value } of [...rows('stars', 'near'), ...rows('stars', 'planets')].filter(({ to }) => to.startsWith('star-'))) expect(card(to, 'From Earth', m)!.startsWith(`${value} (`), `${to} ${value}`).toBe(true)
      for (const { to, value } of rows('stars', 'bright')) expect(card(to, 'Brightness from Earth'), to).toBe(value)
      const low = list('craft', undefined, m).find(({ title }) => title === 'Around Earth')!.rows
      expect(low.length).toBeGreaterThan(2)
      for (const { to, value } of low) expect(value, String(to)).toBe(card(to as BodyId, 'Above the ground', m))
      const flying = rows('craft').filter((r) => /km$/.test(r.value!) && !low.some(({ to }) => to === r.to))
      expect(flying.length).toBeGreaterThan(7)
      for (const { to, value } of flying) {
        const km = (text: string) => { const [, x, unit] = /^([\d,.]+) (billion|million)? ?km/.exec(text)!; return Number(x.replaceAll(',', '')) * { billion: 1e9, million: 1e6 }[unit]! }
        expect(km(value!) / km(card(to, 'From the Sun', m)!), to).toBeCloseTo(1, 3)
      }
    }
    // What is only an estimate on the card stands among the estimates here, and nothing else does.
    const [measured, estimated] = list('stars', 'large')
    expect([measured.title, estimated.title]).toEqual(['Measured', 'Estimated'])
    for (const { rows } of [measured, estimated]) expect(rows.length).toBeGreaterThan(100)
    for (const { to } of all(list('stars', 'large'))) expect(card(to as BodyId, 'Estimated diameter') !== undefined, String(to)).toBe(estimated.rows.some((row) => row.to === to))
    for (const { to, value } of all(list('stars', 'large'))) expect((card(to as BodyId, 'Diameter') ?? card(to as BodyId, 'Diameter at the equator') ?? card(to as BodyId, 'Estimated diameter'))!, String(to)).toMatch(new RegExp(` ${value!.replace(' Suns wide', '')} times the Sun|times Earth`))
    for (const { to, value, size } of [...all(list('moons')), ...all(list('small')), ...all(list('planets'))].filter((r) => r.size)) {
      const id = to as BodyId
      // Of a few small moons, JPL's paths have ended.
      const m = system.exists(id, today.t) ? today : { t: system.span(id).start + 1, system }
      const sides = card(id, 'Length, width, height', m)
      // The longest side, and the height for the disk.
      if (sides) {
        const [x, , z] = sides.replace(/ k?m$/, '').split(' × ').map((n) => Number(n.replaceAll(',', '')) / (sides.endsWith(' km') ? 1 : 1000))
        expect(value, id).toMatch(/ long$/)
        expect([size![0] / x, size![1] / z].every((share) => Math.abs(share - 1) < 0.02), `${id} ${sides} ${size}`).toBe(true)
      } else expect(value, id).toMatch(/ wide$/)
      const [, x, unit] = /^([\d,.]+) (million km|km|m) /.exec(value!)!
      expect((Number(x.replaceAll(',', '')) * { 'million km': 1e6, km: 1, m: 0.001 }[unit]!) / size![0], id).toBeCloseTo(1, 1)
    }
  })

  test('some of them are known by heart', () => {
    const near = beside(list('stars', 'near'))
    expect([near.get('Proxima Centauri'), near.get('Sirius')]).toEqual([expect.stringMatching(/^4\.24/), expect.stringMatching(/^8\.[56]/)])
    expect(beside(list('stars', 'bright')).get('Sirius')).toBe('Magnitude -1.44')
    expect(beside(list('stars', 'bright')).get('Betelgeuse')).toBe('Magnitude 0.45, but it varies')
    expect(beside(list('planets')).get('Jupiter')).toBe('142,984 km wide')
    expect(beside(list('moons')).get('Moon')).toBe('3,475 km wide')
    // The Big Dipper alone has seven.
    expect(Number(beside(list('figures', 'all')).get('Ursa Major'))).toBe(STARS.filter(({ con }) => con === 'UMa').length)
    // Since November 2026, light needs more than a day to get there: 25.9 billion km from Earth.
    expect(beside(list('craft')).get('Voyager 1')).toMatch(/^25\.\d+ billion km$/)
  })

  test('shelves begin with what is best known', () => {
    for (const { parts } of SHELVES) for (const { id, all: things } of parts) {
      const ranks = things.map(({ rank }) => rank)
      if (id !== 'planets') expect(ranks, id).toEqual([...ranks].sort((a, b) => b - a))
    }
    expect(SHELVES[0].parts[0].all.map(({ name }) => name)).toEqual(['Sun', 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'])
  })
})

describe('places to start', () => {
  const answer = (about: string, m = today) => suggestions(m).find((row) => row.about === about)?.name
  test('they follow the date', () => {
    expect(answer('Spacecraft farthest from the Sun')).toBe('Voyager 1')
    // Pioneer 10 was ahead until February 1998.
    expect(answer('Spacecraft farthest from the Sun', at('1998-01-01'))).toBe('Pioneer 10')
    expect(answer('Spacecraft farthest from the Sun', at('1998-04-01'))).toBe('Voyager 1')
    // In 1962, others were farther out than Mariner 2, and are not here.
    expect(answer('Spacecraft farthest from the Sun', at('1962-10-01'))).toBeUndefined()
    // Mars was closest in August 2003, and Venus passed in front of the Sun in June 2012.
    expect(answer('Planet closest to Earth', at('2003-08-27'))).toBe('Mars')
    expect(answer('Planet closest to Earth', at('2012-06-06'))).toBe('Venus')
    expect([answer('Largest moon'), answer('Smallest moon with a measured size'), answer('Star closest to the Sun'), answer('Brightest star at night')]).toEqual(['Ganymede', 'Aegaeon', 'Proxima Centauri', 'Sirius'])
    // Nothing had been launched yet.
    expect(suggestions(at('1951-01-01'))).toHaveLength(5)
  })

  test('somewhere is a place that is there and has a name', () => {
    const m = at('1951-01-01')
    for (let i = 0; i < 300; i++) {
      const somewhere = anywhere(m)
      const thing = THINGS.find(({ id }) => id === somewhere)!
      expect(thing.name).not.toMatch(/^S\/\d/)
      // Nothing had been launched yet.
      expect(SHELVES.find(({ id }) => id === 'craft')!.parts[0].all, thing.name).not.toContain(thing)
    }
  })

  test('what is around something comes with a way to all of it', () => {
    const near = (id: Thing['id']) => {
      const found = around(id, today)
      return found && [found.title, ...found.rows.map(({ name }) => name)]
    }
    expect(near('saturn')).toEqual(['Around Saturn', 'Titan', 'Rhea', 'Iapetus', 'Dione', 'All its moons', 'Rings of Saturn', 'Saturn’s magnetosphere'])
    // From a moon, its neighbors, and from a border, its planet.
    for (const id of ['titan', 'saturnfield'] as const) expect(near(id)).toEqual(near('saturn'))
    expect(near('earth')).toEqual(['Around Earth', 'Moon', 'Lagrange points', 'ISS', 'Hubble', 'Tiangong', 'GOES-19', 'Chandra', 'Earth’s magnetosphere'])
    for (const id of ['moon', 'iss'] as const) expect(near(id)).toEqual(near('earth'))
    expect(near('mars')).toEqual(['Around Mars', 'Phobos', 'Deimos'])
    expect(near('figure-ori')).toEqual(['Stars of Orion', 'Rigel', 'Betelgeuse', 'Bellatrix', 'Alnilam', 'All its stars with a name'])
    expect(near('star-rigel')).toEqual(near('figure-ori'))
    expect(near('sgra')![0]).toBe('Around Sagittarius A*')
    for (const id of ['sun', 'venus', 'ceres', 'voyager1', 'belt', 'heliosphere', 'galaxy'] as const) expect(near(id), id).toBeNull()
    // Moons come with their disks where there are some to compare, the first as large as in the list of them all, and none of them too small to see.
    for (const planet of ['mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as BodyId[]) {
      const { note, full, rows } = around(planet, today)!
      expect(note, planet).toBe('The disks are to scale.')
      expect(full, planet).toBe(list('moons', planet)[0].full)
      for (const { to, name, size, value } of rows) {
        const isMoon = moonsOf(planet).includes(to as BodyId)
        expect(Boolean(size), name).toBe(isMoon)
        if (isMoon) expect(all(list('moons', planet)).find((row) => row.to === to), name).toMatchObject({ size, value })
        if (isMoon) expect((size![0] / full!) * 40, name).toBeGreaterThan(0.5)
      }
    }
    for (const id of ['earth', 'sgra', 'figure-ori'] as const) expect(around(id, today)!.full, id).toBeUndefined()
    // Whatever has moons shows all of them, or leads to a list that does.
    for (const planet of ['earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'sgra'] as BodyId[]) {
      const rows = around(planet, today)!.rows
      const link = rows.flatMap(({ to }) => (typeof to === 'string' || to.shelf === 'spots' ? [] : [to]))[0]
      const shown = new Set(link ? all(wayOf(link).sections(today)).map(({ to }) => to) : rows.map(({ to }) => to))
      for (const moon of moonsOf(planet)) expect(shown.has(moon), moon).toBe(true)
    }
  })
})
