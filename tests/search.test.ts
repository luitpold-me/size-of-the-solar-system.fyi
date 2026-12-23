import { expect, test } from 'vitest'
import { BODIES } from '../src/facts.ts'
import { find } from '../src/search.ts'

const names = (query: string) => find(query, BODIES).map((b) => b.name)

test('an empty search lists everything, most important first', () => {
  expect(names('')).toEqual(['Sun', 'Earth', 'Neptune', 'Voyager 1', 'Moon'])
})

test('names match from the start, inside, and without spaces, capitals or accents', () => {
  expect(names('NEP')).toEqual(['Neptune'])
  expect(names('voyager1')).toEqual(['Voyager 1'])
  expect(names('éarth')[0]).toBe('Earth')
  expect(names('oon')).toEqual(['Moon'])
})

test('kinds match too, but after names', () => {
  expect(names('planets')).toEqual(['Earth', 'Neptune'])
  expect(names('earth')).toEqual(['Earth', 'Moon'])
  expect(names('probe')).toEqual(['Voyager 1'])
  expect(names('xyz')).toEqual([])
})
