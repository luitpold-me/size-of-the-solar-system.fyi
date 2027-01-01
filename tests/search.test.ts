import { expect, test } from 'vitest'
import { BODIES } from '../src/bodies.ts'
import { BORDERS } from '../src/borders.ts'
import { FIGURES } from '../src/figures.ts'
import { VISTAS } from '../src/vistas.ts'
import { apart, soundOf } from '../src/almost.ts'
import { THINGS } from '../src/addresses.ts'
import { GERMAN, VIETNAMESE, find, look } from '../src/search.ts'
import german from '../src/de.ts'
import words from '../src/vi.ts'

const names = (query: string) => find(query, BODIES).map((b) => b.name)

test('names match from the start, inside, and without spaces, capitals or accents', () => {
  expect(names('NEP')[0]).toBe('Neptune')
  expect(names('voyager1')).toEqual(['Voyager 1'])
  expect(names('éarth')[0]).toBe('Earth')
  expect(names('oon')).toEqual(['Moon'])
  expect(names('s/2009 s2')).toEqual(['S/2009 S 2'])
  expect(names('new hor')).toEqual(['New Horizons'])
  expect(names('beli')).toEqual(['Beli', 'Belinda'])
})

test('kinds match too, but after names, and nothing is cut off', () => {
  expect(names('earth')).toEqual(['Earth', 'Moon'])
  expect(names('jupiter').slice(0, 5)).toEqual(['Jupiter', 'Ganymede', 'Io', 'Europa', 'Callisto'])
  for (const query of ['dwarf planet', 'dwarf planets']) expect(names(query).sort(), query).toEqual(names('dwarf').sort())
  expect(names('space probes')).toEqual(names('space probe'))
  expect(names('spacecraft')).toEqual(expect.arrayContaining(['Voyager 1', 'James Webb', 'Tesla Roadster']))
  expect(names('dwarf').sort()).toEqual(['Ceres', 'Eris', 'Gonggong', 'Haumea', 'Makemake', 'Orcus', 'Pluto', 'Quaoar', 'Sedna'])
  expect(names('likely').sort()).toEqual(['Gonggong', 'Orcus', 'Quaoar', 'Sedna'])
  for (const [old, name] of [['2002 LM60', 'Quaoar'], ['50000', 'Quaoar'], ['2007 OR10', 'Gonggong'], ['225088', 'Gonggong'], ['2004 DW', 'Orcus'], ['90482', 'Orcus'], ['2003 VB12', 'Sedna'], ['90377', 'Sedna']]) expect(names(old)[0], old).toBe(name)
  expect(names('probe').length).toBe(20)
  expect(names('juno').slice(0, 2)).toEqual(['Juno', 'Juno (probe)'])
  expect(names('moons').length).toBe(460)
  expect(names('asteroids').length).toBe(14)
  for (const old of ['Ultima Thule', '2014 MU69', '486958']) expect(names(old)[0], old).toBe('Arrokoth')
  expect(names('xyz')).toEqual([])
})

test('the space station is found by its short and its long name', () => {
  for (const query of ['iss', 'international', 'space station', 'station']) expect(find(query, BODIES)[0].name, query).toBe('ISS')
  expect(find('hubble', BODIES)[0].name).toBe('Hubble')
})

test('borders are found by name, by planet and by what they are, but after the planet itself', () => {
  const found = (query: string) => find(query, [...BODIES, ...BORDERS]).map((b) => b.name)
  expect(found('oort')).toEqual(['Oort cloud'])
  expect(found('helio')).toEqual(['Heliosphere'])
  expect(found('magnetosphere').length).toBe(6)
  expect(found('magnetic').length).toBe(6)
  expect(found('border').length).toBe(BORDERS.length)
  expect(found('jupiter').slice(0, 2)).toEqual(['Jupiter', 'Jupiter’s magnetosphere'])
  expect(found('jupiters')[0]).toBe('Jupiter’s magnetosphere')
})

test('stars and constellations are found by any of their names, the brighter star first', () => {
  const all = (query: string) => find(query, [...BODIES, ...FIGURES]).map((b) => b.name)
  expect(all('alpha centauri').slice(0, 2)).toEqual(['Alpha Centauri A', 'Alpha Centauri B'])
  expect(all('rigil')[0]).toBe('Alpha Centauri A')
  expect(all('orion')[0]).toBe('Orion')
  for (const query of ['lion', 'the lion']) expect(all(query), query).toContain('Leo')
  for (const query of ['great bear', 'the great bear', 'big dipper']) expect(all(query), query).toEqual(['Ursa Major'])
  expect(all('north star')).toEqual(['Polaris'])
  expect(all('dog star')).toEqual(['Sirius'])
  expect(all('alpha orionis')).toEqual(['Betelgeuse'])
  // Planets, moons, and probes do not drown in stars.
  for (const name of ['Mars', 'Titan', 'Europa', 'Pluto']) expect(all(name)[0]).toBe(name)
})

test('the black hole and its stars are found by all their names, and the constellation keeps its own', () => {
  const all = (query: string) => find(query, [...BODIES, ...FIGURES]).map((b) => b.name)
  expect(all('sagittarius')[0]).toBe('Sagittarius')
  for (const query of ['sagittarius a', 'sgr a*', 'black hole', 'center of the milky way']) expect(all(query)[0], query).toBe('Sagittarius A*')
  for (const query of ['s2', 's0-2']) expect(all(query)[0], query).toBe('S2')
})

test('what has its dots in the galaxy leads to the galaxy, and an arm to its own card', () => {
  const all = (query: string) => find(query, [...BODIES, ...FIGURES, ...VISTAS]).map((b) => b.name)
  for (const query of ['galaxy', 'cepheids', 'globular cluster', 'open clusters']) expect(all(query), query).toEqual(['Milky Way'])
  expect(all('spiral arms')).toHaveLength(8)
  expect(all('perseus arm')).toEqual(['Perseus Arm'])
  expect(all('orion arm')).toEqual(['Local Arm'])
  expect(all('perseus')[0]).toBe('Perseus')
})

/** The names of the first lines for a word, and of lists with a star in front. */
const lines = (query: string, count = 3) => look(query, THINGS).hits.slice(0, count).map(({ to, name }) => (typeof to === 'string' ? name : `*${name}`))

test('lists are found, too: after the thing with this very name, and before what only fits', () => {
  expect(lines('moon', 2)).toEqual(['Moon', '*All moons'])
  expect(lines('moons', 1)).toEqual(['*All moons'])
  expect(lines('saturn', 2)).toEqual(['Saturn', '*Moons of Saturn'])
  // Who has not finished the word sees the planet first.
  expect(lines('satu', 1)).toEqual(['Saturn'])
  expect(lines('satu', 9)).toContain('*Moons of Saturn')
  expect(lines('moons of jup', 1)).toEqual(['*Moons of Jupiter'])
  for (const [word, list] of [['stars', 'All stars with a name'], ['star', 'All stars with a name'], ['zodiac', 'Zodiac'], ['star signs', 'Zodiac'], ['biggest stars', 'Largest stars'], ['nearest stars', 'Nearest stars'], ['probes', 'All spacecraft'], ['asteroids', 'All asteroids and belts'], ['constellation', 'All constellations'], ['magnetic field', 'All invisible borders'], ['dwarf planets', 'Sun, planets, and dwarf planets']]) {
    expect(lines(word, 1), word).toEqual([`*${list}`])
  }
  // As somebody asks, in any order.
  for (const [query, list] of [['saturn moons', 'Moons of Saturn'], ['jupiter moon', 'Moons of Jupiter'], ['moons pluto', 'Moons of Pluto'], ['orion stars', 'Stars of Orion'], ['stars of ori', 'Stars of Orion'], ['closest star', 'Nearest stars'], ['the biggest star', 'Largest stars']]) {
    expect(lines(query, 1), query).toEqual([`*${list}`])
  }
  // There are 88 constellations, and a word that they share does not lead to each.
  expect(lines('stars', 99).filter((name) => name.startsWith('*Stars of'))).toEqual([])
  // What the places to start say can be asked for.
  const answers = [{ to: 'ganymede' as const, name: 'Ganymede', about: 'Largest moon' }]
  for (const query of ['largest moon', 'moon largest', 'biggest moon']) expect(look(query, THINGS, answers).hits[0], query).toEqual({ to: 'ganymede', name: 'Ganymede', kind: 'Largest moon' })
  expect(look('moon', THINGS, answers).hits[0].name).toBe('Moon')
  // A single moon is no list, and two letters are not enough for one.
  expect(lines('earth', 99)).not.toContain('*Moon of Earth')
  expect(lines('mo', 99).filter((name) => name.startsWith('*'))).toEqual([])
  // Whoever types a name and presses Enter gets there.
  for (const name of ['Mars', 'Orion', 'Milky Way', 'Voyager 1', 'Oort cloud', 'Sirius', 'ISS']) expect(lines(name.toLowerCase(), 1)).toEqual([name])
})

test('a name that is nearly right leads to the right one, and nonsense to nothing', () => {
  const nearly = (query: string) => {
    const { hits, how } = look(query, THINGS)
    expect(how, query).toBe('nearly')
    return hits.map(({ name }) => name)
  }
  for (const [typed, name] of [['enceladis', 'Enceladus'], ['ganymed e', 'Ganymede'], ['beetlejuice', 'Betelgeuse'], ['betelgeuze', 'Betelgeuse'], ['jupitr', 'Jupiter'], ['satrun', 'Saturn'], ['voyagr', 'Voyager 1'], ['casini', 'Cassini'], ['quaor', 'Quaoar'], ['andromida', 'Andromeda'], ['oumuamua', '']]) {
    if (name === 'Ganymede') expect(look(typed, THINGS).how).toBe('found')
    else if (name) expect(nearly(typed)[0], typed).toBe(name)
    else expect(nearly(typed), typed).toEqual([])
  }
  // One letter apart, so this cannot be told from a typing error.
  expect(nearly('quasar')).toEqual(['Quaoar'])
  // What only sounds a little alike is no help, and another number is another thing.
  for (const missing of ['curiosity', 'sputnik', 'kepler', 'pulsar']) expect(nearly(missing), missing).toEqual([])
  expect(nearly('voyagr 2')[0]).toBe('Voyager 2')
  for (const nonsense of ['xyz', 'qqqqqq', 'xj3']) expect(nearly(nonsense), nonsense).toEqual([])
  expect(look('', THINGS)).toEqual({ hits: [], how: 'found' })
  expect(look(' . ', THINGS)).toEqual({ hits: [], how: 'found' })
})

test('things are found as people speak of them', () => {
  for (const [query, name] of [['the moon', 'Moon'], ['the sun', 'Sun'], ['earth moon', 'Moon'], ['moon of the earth', 'Moon'], ['jupiter planet', 'Jupiter'], ['hubble telescope', 'Hubble'], ['james webb telescope', 'James Webb'], ['jwst', 'James Webb'], ['orion constellation', 'Orion'], ['constellation of orion', 'Orion'], ['ceres dwarf', 'Ceres'], ['the milky way', 'Milky Way'], ['voyager 2 probe', 'Voyager 2']]) {
    expect(lines(query, 1), query).toEqual([name])
  }
  // Words like these are also the beginning of names.
  for (const query of ['to', 'in', 'the', 'a']) expect(look(query, THINGS).hits.length, query).toBeGreaterThan(0)
  // One word can be a question.
  const answers = [{ to: 'ganymede' as const, name: 'Ganymede', about: 'Largest moon' }, { to: 'venus' as const, name: 'Venus', about: 'Planet closest to Earth' }]
  const asked = (query: string) => look(query, THINGS, answers).hits[0]?.name
  for (const [query, name] of [['largest', 'Ganymede'], ['biggest', 'Ganymede'], ['closest', 'Venus'], ['nearest', 'Venus']]) expect(asked(query), query).toBe(name)
  for (const query of ['moon', 'planet', 'earth']) expect(look(query, THINGS, answers).hits.map(({ kind }) => kind), query).not.toContain('Largest moon')
})

test('stars that go by a number come last, and none of them twice', () => {
  const others = [{ id: 'star-sirius', name: 'Sirius', kind: 'Star, HIP 32349' }, { id: 'hip-418', name: 'HR 9110', kind: 'Star, HIP 418' }]
  expect(look('sirius', THINGS, [], others).hits.map(({ to }) => to).filter((to) => to === 'star-sirius')).toHaveLength(1)
  expect(look('sirius', THINGS, [], others).hits.at(-1)!.to).toBe('hip-418')
  // Whatever has this number is no guess.
  expect(look('hip 418', THINGS, [], others.slice(1))).toEqual({ hits: [{ to: 'hip-418', name: 'HR 9110', kind: 'Star, HIP 418' }], how: 'found' })
})

test('if only one word fits, that is what they are told', () => {
  const partly = (query: string) => {
    const { hits, how } = look(query, THINGS)
    expect(how, query).toBe('partly')
    return hits.map(({ name }) => name)
  }
  expect(partly('saturn rings')[0]).toBe('Saturn')
  expect(partly('mars rover')).toEqual(['Mars'])
  expect(partly('orion nebula')[0]).toBe('Orion')
  // Another number is another thing, and no typing error.
  expect(partly('voyager 3')).toEqual(['Voyager 1', 'Voyager 2'])
  expect(partly('pioneer 7')).toEqual(['Pioneer 10', 'Pioneer 11'])
  expect(partly('hip 99999')).toEqual([])
  expect(partly('qqq www')).toEqual([])
})

test('letters are counted as they are mistyped', () => {
  expect(apart('titan', 'titan', 2)).toBe(0)
  expect(apart('titna', 'titan', 2)).toBe(1)
  expect(apart('tian', 'titan', 2)).toBe(1)
  expect(apart('triton', 'titan', 2)).toBe(2)
  expect(apart('titan', 'umbriel', 2)).toBe(Infinity)
  expect(soundOf('beetlejuice')).toBe(soundOf('betelgeuse'))
  expect(soundOf('titan')).not.toBe(soundOf('triton'))
})

test('a date that somebody has typed comes before everything that has the same number in its name', () => {
  const date = { id: 'date', name: 'Go to a date', kind: 'Dec 29, 2004', first: true }
  const { hits, how } = look('2004', BODIES, [], [date, { id: 'star', name: 'HD 2004', kind: 'Star' }])
  expect(how).toBe('found')
  expect(hits[0].to).toBe('date')
  expect(hits.length).toBeGreaterThan(20)
  expect(hits.at(-1)!.to).toBe('star')
})

test('the planets are found by their Vietnamese and German names on an English page, too', () => {
  // The names are here twice, so that an English page does not have to bring the whole dictionary.
  for (const [key, name] of Object.entries(VIETNAMESE)) expect((words as Record<string, string>)[key], key).toBe(name)
  for (const [key, name] of Object.entries(GERMAN)) expect((german as Record<string, string>)[key], key).toBe(name)
  expect(names('sonne')[0]).toBe('Sun')
  expect(names('Erde')[0]).toBe('Earth')
  expect(names('sao hỏa')[0]).toBe('Mars')
  expect(names('Sao Hoa')[0]).toBe('Mars')
  expect(names('sao thổ')[0]).toBe('Saturn')
  expect(names('trái đất')[0]).toBe('Earth')
  expect(names('mat trang')[0]).toBe('Moon')
  expect(names('hỏa')).toContain('Mars')
})
