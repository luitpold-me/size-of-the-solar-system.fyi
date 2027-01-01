import { describe, expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { basisOf } from '../src/camera.ts'
import { fitEnds, poseFor, seen } from '../src/fit.ts'
import { PACES } from '../src/paces.ts'
import { baseOf, crossings, digitsOf, earthsBetween, extremes, formatCount, formatWay, planetsAt, sentence, wayKm, type Ends, type Span } from '../src/route.ts'
import { LY_KM, add, length, orbitKm, outlineOf, scale, sub } from '../src/system.ts'
import { RANGE } from '../src/time.ts'
import { system } from './data.ts'

const at = (date: string) => Date.parse(date) / 864e5 - 10957.5
const NOW = at('2027-01-01')
const way = (from: string, to: string): Ends => ({ from: from as BodyId, to: to as BodyId })
const YEAR = 365.25 * 86400
function both(ends: Ends, start = NOW): Span {
  const steps = extremes(ends, start, system)
  for (;;) {
    const { done, value } = steps.next()
    if (done) return value
  }
}

describe('how long it takes', () => {
  test('times have a word for every size', () => {
    expect([90 * 60, 31800 * YEAR, 999_000 * YEAR, 999_900 * YEAR, 3.157e6 * YEAR, 9.0888e8 * YEAR, 1.31e10 * YEAR, 5.56e12 * YEAR].map((s) => formatWay(s)))
      .toEqual(['1 h 30 min', '31,800 years', '999,000 years', '1 million years', '3.16 million years', '909 million years', '13.1 billion years', '5.56 trillion years'])
    expect(formatWay(1.234e8 * YEAR, 1)).toBe('100 million years')
  })

  test('large numbers have a word, too', () => {
    expect([29.7, 218_612, 3_155_960, 3.148e9, 1.9e13, 4e15].map((x) => formatCount(x, 3))).toEqual(['29.7', '219,000', '3.16 million', '3.15 billion', '19 trillion', '4 quadrillion'])
  })

  test('the ISS is as far away as it is high, and a star as far as its card says', () => {
    for (const ends of [way('earth', 'iss'), way('iss', 'earth')]) expect(wayKm(ends, NOW, system)).toBeLessThan(460)
    expect(wayKm(way('earth', 'star-proximacentauri'), NOW, system) / LY_KM).toBeCloseTo(4.24, 1)
    expect(earthsBetween(way('earth', 'iss'), NOW, system)).toBeNull()
    // The famous fact: 30 Earths, between surfaces a bit less.
    expect(earthsBetween(way('earth', 'moon'), NOW, system)).toBeGreaterThan(27)
    expect(earthsBetween(way('earth', 'moon'), NOW, system)).toBeLessThan(31)
  })

  test('only as many digits as are known', () => {
    expect(digitsOf(way('earth', 'mars'), NOW, system)).toBe(4)
    expect(digitsOf(way('earth', 'star-proximacentauri'), NOW, system)).toBe(4)
    expect(digitsOf(way('earth', 'star-betelgeuse'), NOW, system)).toBeLessThan(3)
    // The distance between two stars is as uncertain as the one that is known worse.
    expect(digitsOf(way('star-sirius', 'star-betelgeuse'), NOW, system)).toBeLessThan(3)
  })
})

test('the sentence has four parts that are not only words', () => {
  const parts = sentence(way('earth', 'moon'), PACES[0].verb, '8.5 years')
  expect(parts).toEqual([{ slot: 'pace', text: 'Walking' }, ' from ', { slot: 'from', text: 'Earth' }, ' to the ', { slot: 'to', text: 'Moon' }, ' takes ', { slot: 'takes', text: '8.5 years' }, '.'])
})

describe('what the way comes past', () => {
  test('from Earth to Saturn these are the orbits of Mars and Jupiter', () => {
    const t = at('2026-12-24')
    const found = crossings(way('earth', 'saturn'), t, system)
    expect(found.map(({ id }) => id)).toEqual(['mars', 'jupiter'])
    // It is there as far from the Sun as the planet can be.
    const [a, b] = [system.position('earth', t), system.position('saturn', t)]
    for (const { id, at: share } of found) {
      const far = length(add(a, scale(sub(b, a), share)))
      expect(Math.abs(far / orbitKm(id) - 1)).toBeLessThan(0.1)
    }
    const back = crossings(way('saturn', 'earth'), t, system)
    expect(back.map(({ id }) => id)).toEqual(['jupiter', 'mars'])
    back.forEach((c, i) => expect(c.at).toBeCloseTo(1 - found[1 - i].at, 6))
  })

  test('a way across the Sun meets the same orbit twice, and one between moons of the same planet none', () => {
    const uranus = crossings(way('neptune', 'mercury'), NOW, system)
    expect(uranus.length).toBeGreaterThanOrEqual(6)
    for (const ends of [way('mars', 'phobos'), way('io', 'europa'), way('earth', 'star-sirius')]) expect(crossings(ends, NOW, system)).toEqual([])
    expect(crossings(way('titan', 'moon'), NOW, system).map(({ id }) => id)).not.toContain('saturn')
  })

  test('between the stars, all planets are at one end', () => {
    expect(planetsAt(way('earth', 'star-proximacentauri'), NOW, system)).toMatchObject({ first: true })
    const back = planetsAt(way('star-proximacentauri', 'titan'), NOW, system)!
    expect(back.first).toBe(false)
    expect(back.share).toBeCloseTo(0.00011, 5)
    for (const ends of [way('star-sirius', 'star-vega'), way('earth', 'mars')]) expect(planetsAt(ends, NOW, system)).toBeNull()
  })
})

describe('closest and farthest', () => {
  /** What plain steps find, without any shortcut. */
  function plain({ from, to }: Ends, step: number, [a, b] = [NOW, RANGE.end]) {
    let [near, far] = [Infinity, 0]
    for (let t = a; t <= b; t += step) {
      const km = system.distance(from, to, t)
      near = Math.min(near, km)
      far = Math.max(far, km)
    }
    return { near, far }
  }

  test.each([['earth', 'mars', 0.5], ['earth', 'uranus', 1], ['mercury', 'pluto', 0.5], ['sun', 'eris', 5], ['earth', 'titan', 3], ['moon', 'ganymede', 3]] as const)('%s to %s is what a plain search finds', (from, to, step) => {
    const ends = way(from, to)
    const found = both(ends)
    if (typeof found === 'string') throw new Error(found)
    const { near, far } = plain(ends, step)
    // Never worse than the steps, and hardly better.
    expect(found.near.km).toBeLessThanOrEqual(near * 1.00001)
    expect(found.near.km / near).toBeGreaterThan(0.99)
    expect(found.far.km).toBeGreaterThanOrEqual(far * 0.99999)
    expect(found.far.km / far).toBeLessThan(1.01)
    for (const { t, km } of [found.near, found.far]) {
      expect(km).toBe(system.distance(ends.from, ends.to, t))
      expect(t).toBeGreaterThanOrEqual(NOW)
      expect(t).toBeLessThanOrEqual(found.end)
    }
  })

  test('Mars comes as close as the books say', () => {
    // 55.7 million km on September 11, 2082, closer than in 2003.
    const found = both(way('mars', 'earth')) as Exclude<Span, string>
    expect(found.near.km / 1e6).toBeCloseTo(55.88, 1)
    expect(new Date((found.near.t + 10957.5) * 864e5).getUTCFullYear()).toBe(2082)
  })

  test('a visit that is over within hours is not missed', () => {
    // On April 13, 2029, Apophis comes closer than the satellites for TV: 38,012 km from the middle of Earth, as JPL says.
    const found = both(way('earth', 'apophis')) as Exclude<Span, string>
    expect(Math.abs(found.near.km - 38_012)).toBeLessThan(3)
    expect(Math.abs(found.near.t - at('2029-04-13T21:46Z'))).toBeLessThan(0.01)
  })

  test('where an answer would mean nothing, there is none', () => {
    expect(both(way('earth', 'star-sirius'))).toBe('still')
    expect(both(way('earth', 'iss'))).toBe('fast')
    expect(both(way('mars', 'phobos'))).toBe('fast')
    expect(both(way('earth', 'cassini'))).toBe('gone')
    // Two stars that circle each other do change.
    expect(both(way('star-sirius', 'star-siriusb'))).toMatchObject({ near: {}, far: {} })
  })

  test('it gives way all the time', () => {
    const steps = extremes(way('titan', 'moon'), NOW, system)
    let longest = 0
    for (let done = false; !done;) {
      const before = performance.now()
      done = !!steps.next().done
      longest = Math.max(longest, performance.now() - before)
    }
    expect(longest).toBeLessThan(40)
  })
})

describe('the view of a route', () => {
  const PAIRS = [['earth', 'uranus'], ['mars', 'phobos'], ['earth', 'iss'], ['earth', 'star-proximacentauri'], ['star-sirius', 'star-vega'], ['star-siriusb', 'star-sirius'], ['jupiter', 'europa'], ['sun', 'mercury'], ['titan', 'saturn']] as const
  test.each([...PAIRS])('%s and %s are both in view, on wide and on narrow screens', (from, to) => {
    const ends = [from, to].map((id) => ({ at: system.position(id as BodyId, NOW), radius: outlineOf(id as BodyId) })) as Parameters<typeof fitEnds>[0]
    for (const room of [{ width: 1100, height: 340, window: 900 }, { width: 250, height: 420, window: 844 }]) {
      for (const flat of [false, true]) {
        const pose = poseFor(ends[0].at, ends[1].at, room.height > room.width)
        const look = fitEnds(ends, pose, room, flat)
        const spots = ends.map((end) => seen(end, look, basisOf(pose), room.window, flat)!)
        const reach = (axis: 'x' | 'y') => Math.max(...spots.map((s) => Math.abs(s[axis]) + s.r)) * 2
        const shares = [reach('x') / room.width, reach('y') / room.height]
        // One side is full, and nothing sticks out.
        expect(Math.max(...shares)).toBeLessThan(1.01)
        expect(Math.max(...shares)).toBeGreaterThan(0.9)
        // It leads to the right, or upward where the screen is upright.
        if (room.width > room.height) expect(spots[1].x).toBeGreaterThan(spots[0].x)
        else expect(spots[1].y).toBeGreaterThan(spots[0].y)
      }
    }
  })

  test('it goes along with what both ends belong to', () => {
    expect(baseOf(way('mars', 'phobos'), NOW, system)).toBe('mars')
    expect(baseOf(way('io', 'europa'), NOW, system)).toBe('jupiter')
    expect(baseOf(way('earth', 'uranus'), NOW, system)).toBe('sun')
    expect(baseOf(way('star-siriusb', 'star-sirius'), NOW, system)).toBe('star-sirius')
    expect(baseOf(way('star-vega', 'star-sirius'), NOW, system)).toBe('sun')
  })
})
