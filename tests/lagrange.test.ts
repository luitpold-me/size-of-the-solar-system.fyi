import { describe, expect, test } from 'vitest'
import { SPOTS, spotOf, type SpotId } from '../src/bodies.ts'
import { facts } from '../src/facts.ts'
import { FIVES, aboutSpot, fiveFacts, spotsOf } from '../src/spots.ts'
import { Stone, canFall, followedFor, pullsAt } from '../src/stone.ts'
import { length, physical, radiusOf, scale, sub } from '../src/system.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { fixtures, system } from './data.ts'

const t = fromUnix(Date.UTC(2027, 0, 2) / 1000)
const place = (id: SpotId, at = t) => system.position(id, at)
const apart = (a: Parameters<typeof system.distance>[0], b: Parameters<typeof system.distance>[1], at = t) => system.distance(a, b, at)

describe('places', () => {
  test('are where JPL has them, from 1950 to 2100', () => {
    const cases = fixtures.positions.filter((f) => f.what === 'spot')
    expect(cases.length).toBeGreaterThan(90)
    // All but the two that JPL has no place for.
    expect(new Set(cases.map(({ id }) => id)).size).toBe(8)
    let worst = 0
    for (const { id, t, p } of cases) worst = Math.max(worst, length(sub(system.curve(id as SpotId).position(t), p)))
    console.log(`Empty spots: ${worst.toFixed(2)} km at most`)
    // The cards say so.
    expect(worst).toBeLessThan(3)
  })

  test('are on the right side', () => {
    expect(apart('moon-l1', 'earth')).toBeLessThan(apart('moon', 'earth'))
    expect(apart('moon-l2', 'earth')).toBeGreaterThan(apart('moon', 'earth'))
    expect(apart('moon-l3', 'moon')).toBeGreaterThan(1.9 * apart('moon', 'earth'))
    expect(apart('sun-l1', 'sun')).toBeLessThan(apart('earth', 'sun'))
    expect(apart('sun-l2', 'sun')).toBeGreaterThan(apart('earth', 'sun'))
    expect(apart('sun-l3', 'earth')).toBeGreaterThan(1.9 * apart('earth', 'sun'))
    // James Webb circles the one behind Earth.
    expect(apart('webb', 'sun-l2')).toBeLessThan(1e6)
  })

  test('L4 is ahead and L5 behind, as far from both bodies as those are from each other', () => {
    for (const [four, five, small, large] of [['moon-l4', 'moon-l5', 'moon', 'earth'], ['sun-l4', 'sun-l5', 'earth', 'sun']] as const) {
      const sixth = physical(four)!.orbitDays! / 6
      for (const id of [four, five]) expect(apart(id, large) / apart(small, large), id).toBeCloseTo(1, 3)
      // Where L4 is now, the smaller body comes by a sixth of a turn later. Orbits are no circles, so about.
      const seen = (at: number, id: typeof small | SpotId) => sub(system.position(id, at), system.position(large, at))
      const gap = (a: readonly number[], b: readonly number[]) => Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (length(a as [number, number, number]) * length(b as [number, number, number])))
      expect(gap(seen(t, four), seen(t + sixth, small))).toBeLessThan(0.2)
      expect(gap(seen(t, five), seen(t - sixth, small))).toBeLessThan(0.2)
    }
  })
})

describe('pulls', () => {
  test('of both bodies are together what it takes to go around with them', () => {
    for (const { id, of } of SPOTS) {
      const { both } = pullsAt(id, t, system)
      const [large, small] = of === 'moon' ? [physical('earth')!.gm!, physical('moon')!.gm!] : [physical('sun')!.gm!, physical('earth')!.gm! + physical('moon')!.gm!]
      // For a circle as wide as both are apart now, around the center of mass of both.
      const [a, b] = of === 'moon' ? [system.position('earth', t), system.position('moon', t)] : [[0, 0, 0] as [number, number, number], system.curve('earth').position(t)]
      const center = scale([0, 1, 2].map((k) => a[k] * large + b[k] * small) as [number, number, number], 1 / (large + small))
      const needed = ((large + small) / length(sub(b, a)) ** 3) * length(sub(of === 'moon' ? place(id) : system.curve(id).position(t), center))
      expect(length(both) / needed, id).toBeCloseTo(1, 2)
    }
  })
})

describe('a stone', () => {
  const falls = SPOTS.filter(({ id }) => followedFor(id))
  test('starts in the spot, and is at its own place at any time', () => {
    for (const { id } of falls) {
      const stone = new Stone(id, t, system)
      expect(stone.away(t), id).toBeLessThan(1e-6)
      expect(length(sub(stone.place(t), place(id)))).toBeLessThan(1e-3)
      const half = (stone.start + stone.end) / 2
      expect(length(sub(stone.place(half), place(id, half)))).toBeCloseTo(stone.away(half), 2)
      const [way, days] = [new Float64Array(stone.points * 3), new Float64Array(stone.points)]
      const count = stone.trail(stone.end, way, days)
      expect(count).toBeLessThanOrEqual(stone.points)
      // Its way ends where it is.
      const last = (count - 1) * 3
      expect(Math.hypot(way[last], way[last + 1], way[last + 2])).toBeCloseTo(stone.away(stone.end), 2)
      expect(days[count - 1]).toBe(0)
    }
  })

  test('rolls off L1 and L2, and stays at the Moon’s L3 for a month', () => {
    for (let k = 0; k < 12; k++) {
      const start = t + k * 31
      const after = (id: SpotId, days: number) => new Stone(id, start, system).away(start + days)
      // "Within weeks", as the card says, and for the Sun’s, slower.
      expect(after('moon-l1', 21)).toBeGreaterThan(10_000)
      expect(after('moon-l2', 35)).toBeGreaterThan(20_000)
      expect(after('moon-l3', 30)).toBeLessThan(1000)
      for (const id of ['sun-l1', 'sun-l2'] as const) expect(after(id, 180)).toBeGreaterThan(100_000)
      // The Sun pulls it around, but not away.
      for (const id of ['moon-l4', 'moon-l5'] as const) expect(after(id, 30)).toBeLessThan(200_000)
    }
  })

  test('falls nowhere where the data ends', () => {
    expect(canFall('moon-l1', RANGE.end - 10)).toBe(false)
    expect(canFall('moon-l1', RANGE.end - 40)).toBe(true)
    expect(canFall('sun-l4', t)).toBe(false)
  })
})

describe('cards', () => {
  test('have all values, and the five of a pair lead to each other', () => {
    for (const five of FIVES) expect(fiveFacts(five).map(({ to }) => to)).toEqual(spotsOf(five.of).map(({ id }) => id))
    for (const { id } of SPOTS) {
      expect(aboutSpot(id).who.source.length).toBeGreaterThan(0)
      for (const { value, source } of facts(id, t, system)) {
        expect(value).not.toMatch(/NaN|Infinity/)
        expect(source.length).toBeGreaterThan(0)
      }
    }
    expect(spotOf('moon')).toBeUndefined()
    // None has a size, because nothing is there.
    for (const { id } of SPOTS) expect(radiusOf(id) || 0).toBe(0)
  })
})
