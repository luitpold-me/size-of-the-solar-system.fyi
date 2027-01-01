import { describe, expect, test } from 'vitest'
import { ROW_BASIS } from '../src/camera.ts'
import { FAINT_RINGS } from '../src/faint-rings.ts'
import { kindInRow, nameHeights, ROW, rowOf, systemKm } from '../src/row.ts'
import { axesOf } from '../src/rotation.ts'
import { dot, orbitKm, radiusOf } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const dates = [Date.UTC(1950, 0, 1, 12), Date.UTC(2009, 7, 11), Date.UTC(2026, 11, 24), Date.UTC(2032, 5, 1), Date.UTC(2099, 11, 31)].map((ms) => fromUnix(ms / 1000))

test('the row holds the Sun, all planets, and Pluto in the order of their orbits, and nobody touches', () => {
  expect(ROW.map((b) => b.id)).toEqual(['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'])
  // Only Pluto needs a word on what it is.
  expect(ROW.map(({ id }) => kindInRow(id)).filter(Boolean)).toEqual(['Dwarf planet'])
  expect(kindInRow('pluto')).toBe('Dwarf planet')
  expect(ROW.slice(2).every((b, i) => orbitKm(b.id) > orbitKm(ROW[i + 1].id))).toBe(true)
  for (const down of [false, true]) {
    for (const t of dates) {
      const { places, long } = rowOf(down, system, t)
      const along = ROW.map(({ id }) => (down ? -dot(places.get(id)!, ROW_BASIS.up) : dot(places.get(id)!, ROW_BASIS.right)))
      ROW.slice(1).forEach(({ id }, i) => expect(along[i + 1] - radiusOf(id)).toBeGreaterThan(along[i] + radiusOf(ROW[i].id) + 5000))
      // The edge of the Sun is in view, and Pluto is whole.
      expect(along[0] + radiusOf('sun')).toBeGreaterThan(-long / 2)
      expect(along.at(-1)! + radiusOf('pluto')).toBeLessThan(long / 2)
    }
  }
})

test('the brightest of the faint rings touch no neighbor, and stay in view', () => {
  for (const down of [false, true]) for (const t of dates) {
    const { places, long, wide } = rowOf(down, system, t)
    const [way, aside] = down ? [ROW_BASIS.up, ROW_BASIS.right] : [ROW_BASIS.right, ROW_BASIS.up]
    const at = (i: number) => Math.abs(dot(places.get(ROW[i].id)!, way) + (down ? -long / 2 : long / 2))
    for (const id of ['jupiter', 'uranus', 'neptune'] as const) {
      const reach = (to: typeof way) => FAINT_RINGS[id]!.main * Math.sqrt(1 - dot(axesOf(id, t, system)[2], to) ** 2)
      const i = ROW.findIndex((b) => b.id === id)
      for (const j of [i - 1, i + 1]) if (ROW[j]) {
        const other = ROW[j].id
        const theirs = Math.max(radiusOf(other), (FAINT_RINGS[other]?.main ?? 0) * Math.sqrt(1 - dot(axesOf(other, t, system)[2], way) ** 2))
        expect(Math.abs(at(i) - at(j)) - reach(way) - theirs, `${id} and ${other}, ${down ? 'down' : 'across'}`).toBeGreaterThan(5000)
      }
      expect(at(i) + reach(way)).toBeLessThan(long)
      expect(reach(aside) * 2).toBeLessThan(wide)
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

describe('the names in a column', () => {
  // As on a phone of 360 x 640: the edge of the Sun, four small planets, Jupiter, Saturn, Uranus, and Neptune.
  const phone = (shift = 0) => [[42, 500], [66, 1], [87, 3], [108, 3], [128, 2], [175, 32], [246, 27], [307, 11.5], [349, 11]].map(([y, radius]) => ({ y: y + shift, radius }))
  const [TOP, BOTTOM] = [46, 367]

  test('stand in order, with room for a finger, those of large planets beside their own', () => {
    const planets = phone()
    const ys = nameHeights(planets, TOP, BOTTOM)
    ys.forEach((y, i) => { if (i) expect(y - ys[i - 1]).toBeGreaterThanOrEqual(28 - 1e-9) })
    for (const i of [5, 6]) expect(Math.abs(ys[i] - planets[i].y), String(i)).toBeLessThanOrEqual(planets[i].radius + 1e-9)
    expect(ys[0]).toBeGreaterThan(TOP)
    expect(ys.at(-1)).toBeLessThan(BOTTOM)
  })

  test('never jump while somebody drags the row', () => {
    for (let shift = -60; shift < 60; shift += 0.5) {
      // They may move faster than the hand, because all share the room, but without a step.
      const [a, b] = [nameHeights(phone(shift), TOP, BOTTOM), nameHeights(phone(shift + 0.5), TOP, BOTTOM)]
      a.forEach((y, i) => expect(Math.abs(b[i] - y), `${shift} px, name ${i}`).toBeLessThan(2))
    }
  })

  test('have more room where there is more', () => {
    const ys = nameHeights(phone().map(({ y, radius }) => ({ y: y * 2, radius })), TOP, 800)
    expect(ys[2] - ys[1]).toBeCloseTo(46, 5)
  })
})
