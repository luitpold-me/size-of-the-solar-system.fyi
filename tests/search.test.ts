import { expect, test } from 'vitest'
import { BODIES } from '../src/bodies.ts'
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
  expect(names('dwarf').sort()).toEqual(['Ceres', 'Eris', 'Haumea', 'Makemake', 'Pluto'])
  expect(names('probe').length).toBe(20)
  expect(names('juno').slice(0, 2)).toEqual(['Juno', 'Juno (probe)'])
  expect(names('moons').length).toBe(460)
  expect(names('asteroids').length).toBe(12)
  expect(names('xyz')).toEqual([])
})
