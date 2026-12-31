import { expect, test } from 'vitest'
import { BODIES, type BodyId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { roughly } from '../src/facts.ts'
import { PACES } from '../src/paces.ts'
import { length, scale, sub } from '../src/system.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { Voyage, along, flightBetween, isGoal, lambert, nextFlight, type Transfer } from '../src/transfer.ts'
import { system } from './data.ts'

const at = (date: string) => fromUnix(Date.parse(`${date}T00:00Z`) / 1000)
const goals = BODIES.map((b) => b.id).filter(isGoal)
const speedOf = (id: BodyId, t: number): Vec3 => scale(sub(system.position(id, t + 0.05), system.position(id, t - 0.05)), 1 / 8640)

test('an orbit between two places is the one real probes took without engines', () => {
  // Stretches far from all planets. What the planets still pull is why it does not fit to the last meter per second.
  for (const [id, from, to] of [['newhorizons', '2008-01-01', '2013-01-01'], ['mariner2', '1962-09-10', '1962-12-08'], ['cassini', '2001-06-01', '2003-12-01'], ['juice', '2024-11-01', '2025-07-01']] as const) {
    const [a, b] = [at(from), at(to)]
    const [start, end] = lambert(system.position(id, a), system.position(id, b), (b - a) * 86400)
    expect(length(sub(start, speedOf(id, a))), id).toBeLessThan(0.06)
    expect(length(sub(end, speedOf(id, b))), id).toBeLessThan(0.06)
  }
})

test('launches to Mars fall into the published windows, from whatever date before them one asks', () => {
  // From the article on the exploration of Mars on Wikipedia, in whole months.
  const windows = [['2013-11', '2014-01'], ['2016-03', '2016-04'], ['2018-05', '2018-06'], ['2020-07', '2020-10'], ['2022-08', '2022-12'], ['2024-10', '2024-12'], ['2026-11', '2027-01'], ['2028-12', '2029-02'], ['2031-02', '2031-05'], ['2033-04', '2033-06']]
  let before = at('2012-06-01')
  for (const [from, to] of windows) {
    const flight = nextFlight('mars', before, system)!
    expect(flight.leave, from).toBeGreaterThan(at(`${from}-01`))
    expect(flight.leave, from).toBeLessThan(at(`${to}-01`))
    expect(flight.arrive - flight.leave).toBeGreaterThan(150)
    expect(flight.arrive - flight.leave).toBeLessThan(370)
    for (const days of [300, 30, 3, 0]) expect(nextFlight('mars', flight.leave - days, system)).toEqual(flight)
    before = flight.leave + 0.1
  }
})

test('real probes on such orbits left within a week of the days found', () => {
  // Venus Express, Mars Express, Hope, Voyager 1.
  for (const [id, launched] of [['venus', '2005-11-09'], ['mars', '2003-06-02'], ['mars', '2020-07-19'], ['jupiter', '1977-09-05']] as const)
    expect(Math.abs(nextFlight(id, at(launched) - 60, system)!.leave - at(launched)), launched).toBeLessThan(7)
})

/** All flights to a goal, 1950 to 2100. */
function flightsTo(id: BodyId) {
  const all: Transfer[] = []
  for (let f = nextFlight(id, RANGE.start, system); f; f = nextFlight(id, f.leave + 0.1, system)) all.push(f)
  return all
}

test('every flight meets its goal before the data ends', () => {
  for (const id of goals) {
    const all = flightsTo(id)
    expect(all.length, id).toBeGreaterThan(10)
    // Every seventh is enough to find what is wrong with the method, and the last one is at the edge.
    for (const flight of [...all.filter((_, i) => i % 7 === 0), all.at(-1)!]) {
      const { leave, arrive, away } = flight
      expect(arrive, id).toBeLessThan(RANGE.end)
      expect(length(sub(along(flight, 0), system.position('earth', leave))), id).toBeLessThan(1)
      expect(length(sub(along(flight, (arrive - leave) * 86400), system.position(id, arrive))), id).toBeLessThan(5)
      expect(away, id).toBeGreaterThan(0.5)
      // Close to how fast Earth itself goes around the Sun. More would be no sign of a good launch.
      expect(away, id).toBeLessThan(28)
      // The line runs through the same places, and ends at its goal.
      const { points, days, count } = new Voyage(flight, system).at(leave + 10, [0, 0, 0], [0, 0, 0], 1e9)
      expect(days[0]).toBeCloseTo(-10, 6)
      expect(days[count - 1]).toBeCloseTo(arrive - leave - 10, 6)
      expect(length(sub([...points.slice(count * 3 - 3, count * 3)] as Vec3, system.position(id, arrive))), id).toBeLessThan(5)
    }
  }
})

test('no launch window is missing, and none has a much better day', () => {
  // Earth passes Mars every 780 days on average, Venus every 584, and Jupiter every 399.
  for (const [id, days, off] of [['mars', 780, 80], ['venus', 584, 40], ['jupiter', 399, 40]] as const) {
    const all = flightsTo(id).filter((f) => f.leave < at('2090-01-01'))
    for (const [i, { leave }] of all.slice(1).entries()) expect(Math.abs(leave - all[i].leave - days), `${id} ${i}`).toBeLessThan(off)
  }
  // Days and flight times that the search did not try.
  for (const [id, half] of [['mars', 259], ['jupiter', 997], ['vesta', 403], ['didymos', 280], ['neptune', 11180]] as const) {
    for (const date of ['1975-01-01', '2026-12-24']) {
      const { leave, away } = nextFlight(id, at(date), system)!
      let least = Infinity
      for (let day = leave - 59.3; day < leave + 60; day += 7.1)
        for (let share = 0.217; share < 1.3; share += 0.043) least = Math.min(least, flightBetween(id, day, day + share * half, system).away)
      expect(away / least, `${id} ${date}`).toBeLessThan(1.03)
    }
  }
})

test('no flight is made up where there is none', () => {
  for (const id of ['sun', 'earth', 'moon', 'titan', 'voyager1'] as const) expect(isGoal(id), id).toBe(false)
  expect(nextFlight('neptune', at('2098-01-01'), system)).toBeNull()
  expect(nextFlight('voyager1', at('2020-01-01'), system)).toBeNull()
})

test('times at a steady speed are plain arithmetic', () => {
  const km = system.distance('saturn', 'earth', at('2026-12-24'))
  const time = (name: string) => roughly(km / PACES.find((p) => p.name === name)!.kmS)
  expect(time('Airbus A380')).toBe('175 years')
  expect(time('On foot')).toMatch(/^31,\d00 years$/)
  expect(time('Light')).toMatch(/^1 h 1\d min$/)
  // Mach 0.85 and 2.02 in the standard atmosphere above 11 km.
  const mach = Math.sqrt(1.4 * 287.05287 * 216.65) / 1000
  expect(PACES[2].kmS / mach).toBeCloseTo(0.85, 2)
  expect(PACES[3].kmS / mach).toBeCloseTo(2.02, 1)
  // JPL's paths of the two probes.
  expect(system.speed('voyager1', at('2026-12-24'))).toBeCloseTo(PACES[4].kmS, 1)
  expect(system.speed('parker', fromUnix(Date.parse('2024-12-24T11:53Z') / 1000))! / PACES[5].kmS).toBeCloseTo(1, 2)
})

test('flights to Sedna get shorter toward the end of the data, instead of ending early', () => {
  // 15 years at 19 km/s, less than one and a half times what the best launch needs.
  const flight = nextFlight('sedna', at('2080-01-01'), system)!
  expect(flight.leave).toBeLessThan(at('2081-06-01'))
  expect(flight.away).toBeLessThan(20)
})
