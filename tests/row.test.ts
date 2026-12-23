import { expect, test } from 'vitest'
import { ROW_BASIS } from '../src/camera.ts'
import { ROW, rowOf, systemKm } from '../src/row.ts'
import { dot, orbitKm, radiusOf } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const dates = [Date.UTC(1950, 0, 1, 12), Date.UTC(2009, 7, 11), Date.UTC(2026, 11, 24), Date.UTC(2032, 5, 1), Date.UTC(2099, 11, 31)].map((ms) => fromUnix(ms / 1000))

test('the row holds the Sun and all planets in the order of their orbits, and nobody touches', () => {
  expect(ROW.map((b) => b.id)).toEqual(['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'])
  expect(ROW.slice(2).every((b, i) => orbitKm(b.id) > orbitKm(ROW[i + 1].id))).toBe(true)
  for (const down of [false, true]) {
    for (const t of dates) {
      const { places, long } = rowOf(down, system, t)
      const along = ROW.map(({ id }) => (down ? -dot(places.get(id)!, ROW_BASIS.up) : dot(places.get(id)!, ROW_BASIS.right)))
      ROW.slice(1).forEach(({ id }, i) => expect(along[i + 1] - radiusOf(id)).toBeGreaterThan(along[i] + radiusOf(ROW[i].id) + 5000))
      // The edge of the Sun is in view, and Neptune is whole.
      expect(along[0] + radiusOf('sun')).toBeGreaterThan(-long / 2)
      expect(along.at(-1)! + radiusOf('neptune')).toBeLessThan(long / 2)
    }
  }
})

test('a planet with big moons is entered wide enough to see them', () => {
  for (const [id, last] of [['earth', 'moon'], ['mars', 'deimos'], ['jupiter', 'callisto'], ['saturn', 'titan'], ['uranus', 'oberon'], ['neptune', 'triton']] as const) {
    const km = systemKm(id)!
    expect(km / orbitKm(last), id).toBeGreaterThan(2.1)
    expect(km / orbitKm(last), id).toBeLessThan(4)
  }
  expect(systemKm('venus')).toBeNull()
  expect(systemKm('sun')).toBeNull()
})
