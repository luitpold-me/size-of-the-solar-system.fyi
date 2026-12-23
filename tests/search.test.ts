import { expect, test } from 'vitest'
import { BODIES } from '../src/bodies.ts'
import { BORDERS } from '../src/borders.ts'
import { ORBITS } from '../src/orbits.ts'
import { find } from '../src/search.ts'

const names = (query: string) => find(query, BODIES).map((b) => b.name)

test('an empty search lists the best known', () => {
  expect(names('')).toEqual(['Sun', 'Earth', 'Jupiter', 'Saturn', 'Mars', 'Uranus', 'Neptune'])
})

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
  expect(names('dwarf').sort()).toEqual(['Ceres', 'Eris', 'Haumea', 'Makemake', 'Pluto'])
  expect(names('probe').length).toBe(20)
  expect(names('juno').slice(0, 2)).toEqual(['Juno', 'Juno (probe)'])
  expect(names('moons').length).toBe(460)
  expect(names('asteroids').length).toBe(12)
  expect(names('xyz')).toEqual([])
})

test('the space station is found by its short and its long name', () => {
  for (const query of ['iss', 'international', 'space station', 'station']) expect(find(query, [...BODIES, ...ORBITS])[0].name, query).toBe('ISS')
  expect(find('hubble', [...BODIES, ...ORBITS])[0].name).toBe('Hubble')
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
