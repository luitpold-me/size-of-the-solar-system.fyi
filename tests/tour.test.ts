import { expect, test } from 'vitest'
import type { Vec3 } from '../src/ephemeris.ts'
import { C_KM_S, dot, length, radiusOf, sub, unit } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { firstFlight, legOf } from '../src/tour.ts'
import { system } from './data.ts'

test('a leg starts and ends where it should, and its speed is the one it says', () => {
  for (const km of [4e9, 5.4e9, 7.5e9]) {
    const { seconds, at } = legOf(km)
    expect(at(0).gone).toBeCloseTo(0, 6)
    expect(at(seconds).gone).toBeCloseTo(km, 3)
    expect(at(seconds + 1)).toEqual({ gone: km, speed: 0 })
    let last = 0
    for (let s = 0.01; s < seconds - 0.01; s += 0.0503) {
      const { gone, speed } = at(s)
      expect(gone).toBeGreaterThan(last)
      last = gone
      // Over a thousandth of a second, measured from both sides.
      expect((at(s + 5e-4).gone - at(s - 5e-4).gone) / 1e-3 / speed).toBeCloseTo(1, 1)
    }
  }
})

test('the first flight takes its time, sees Earth and Pluto, and hits nothing', () => {
  for (let year = 1950; year < 2100; year += 7) {
    for (let month = 0; month < 12; month++) {
      const t = fromUnix(Date.UTC(year, month, 23) / 1000)
      for (const aspect of [360 / 740, 1440 / 900]) {
        const name = `${year}-${month + 1}, ${aspect.toFixed(2)}`
        const seenAt = (s: number) => {
          const { eye, ahead } = firstFlight(system, t, s, aspect)
          /** Degrees between the middle of the view and a body, and the size of the body from middle to edge. */
          const see = (id: 'earth' | 'pluto' | 'sun') => {
            const way = sub(system.position(id, t), eye)
            return { off: (Math.acos(Math.min(1, dot(unit(way), ahead))) * 180) / Math.PI, size: (Math.asin(radiusOf(id) / length(way)) * 180) / Math.PI }
          }
          return { eye, see }
        }
        const { seconds } = firstFlight(system, t, 0, aspect)
        expect(seconds, name).toBeGreaterThan(15)
        expect(seconds, name).toBeLessThan(19)
        const [first, last] = [seenAt(0).see('earth'), seenAt(seconds)]
        const narrow = Math.min(1, aspect) * 22.5
        expect(first.off, name).toBeLessThan(0.01)
        expect(first.size, name).toBeLessThan(narrow)
        expect(last.see('pluto').off + last.see('pluto').size, name).toBeLessThan(aspect > 1 ? 34 : 22)
        expect(last.see('sun').off, name).toBeLessThan(22)
        // The way is straight, so its closest point to a body is known without steps, which would jump over the Sun.
        const [from, to] = [firstFlight(system, t, 0, aspect).eye, last.eye]
        for (const id of ['mercury', 'venus', 'earth', 'moon', 'mars', 'sun', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'charon'] as const) {
          const [way, there] = [sub(to, from), sub(system.position(id, t), from)]
          const share = Math.max(0, Math.min(1, dot(there, way) / dot(way, way)))
          const nearest = sub(there, way.map((x) => x * share) as Vec3)
          expect(length(nearest) / radiusOf(id), `${name} ${id}`).toBeGreaterThan(1.5)
        }
      }
    }
  }
})

test('it is faster than light for as long as it says so', () => {
  const t = fromUnix(Date.UTC(2026, 11, 24) / 1000)
  for (let s = 4.5; s < 9; s += 0.1) expect(firstFlight(system, t, s, 1.6).speed).toBeGreaterThan(C_KM_S)
})
