import { expect, test } from 'vitest'
import { BODIES, isProbe, type BodyId, type ModelId } from '../src/bodies.ts'
import { borderOf } from '../src/borders.ts'
import models from '../src/data/craft.json'
import { partsAt, type HullInfo } from '../src/hull.ts'
import { momentsOf, stagingOf } from '../src/moments.ts'
import { farOf, radiusOf } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const probes = BODIES.filter((b) => isProbe(b.id)).map((b) => b.id)
const at = (date: string) => fromUnix(Date.parse(`${date}Z`) / 1000)
const passes = (probe: BodyId, near: BodyId) => momentsOf(probe, system).filter((m) => m.near === near)
/** Of several passes of the same body, the one on a date. */
const passOn = (probe: BodyId, near: BodyId, date: string) => {
  const found = passes(probe, near).find((m) => Math.abs(m.t - at(date)) < 0.1)
  if (!found) throw new Error(`${probe} does not pass ${near} on ${date}`)
  return found
}

test('every probe has moments, in order, while there is data for it', () => {
  for (const id of probes) {
    const list = momentsOf(id, system)
    const { start, end } = system.span(id)
    expect(list[0], id).toMatchObject({ text: id === 'hubble' ? 'Leaves the Space Shuttle' : id === 'chandra' ? 'Arrives in its orbit' : 'Leaves Earth', t: start })
    list.forEach((m, i) => {
      expect(m.t, `${id}, ${m.text}`).toBeLessThanOrEqual(end)
      if (i) expect(m.t, `${id}, ${m.text}`).toBeGreaterThan(list[i - 1].t)
      if (!borderOf(m.near)) expect(system.exists(m.near as BodyId, m.t)).toBe(true)
    })
    // Names repeat only if they say so.
    expect(new Set(list.map((m) => m.text)).size, id).toBe(list.length)
  }
  expect(momentsOf('jupiter', system)).toEqual([])
})

test('a pass is where the probe is closest', () => {
  for (const id of probes) {
    for (const m of momentsOf(id, system)) {
      if (!m.within) continue
      const km = (t: number) => system.distance(id, m.near as BodyId, t)
      for (const minutes of [-50, -10, -1, 1, 10, 50]) expect(km(m.t + minutes / 1440), `${id}, ${m.text}, ${minutes} min`).toBeGreaterThan(km(m.t))
    }
  }
})

test('distances agree with published ones', () => {
  // From the articles of these probes on Wikipedia, km above the surface or the clouds.
  const published: [BodyId, BodyId, string, number][] = [
    ['pioneer10', 'jupiter', '1973-12-04T02:26', 132252], ['pioneer11', 'jupiter', '1974-12-03T05:21', 42828], ['pioneer11', 'saturn', '1979-09-01T16:29', 20591],
    ['voyager1', 'saturn', '1980-11-12T23:46', 124000], ['voyager2', 'saturn', '1981-08-26T03:24', 101000], ['voyager2', 'uranus', '1986-01-24T17:59', 81500],
    ['voyager2', 'neptune', '1989-08-25T03:56', 4951], ['newhorizons', 'jupiter', '2007-02-28T05:43', 2.3e6], ['newhorizons', 'pluto', '2015-07-14T11:49', 12500],
    ['newhorizons', 'charon', '2015-07-14T12:02', 28800], ['mariner2', 'venus', '1962-12-14T19:59', 34773], ['messenger', 'earth', '2005-08-02T19:13', 2348],
    ['messenger', 'venus', '2006-10-24T08:34', 2987], ['messenger', 'venus', '2007-06-05T23:08', 338], ['messenger', 'mercury', '2008-01-14T19:04', 200],
    ['messenger', 'mercury', '2009-09-29T21:55', 228], ['bepicolombo', 'earth', '2020-04-10T04:25', 12700], ['bepicolombo', 'venus', '2020-10-15T03:58', 10720],
    ['bepicolombo', 'mercury', '2024-09-04T21:48', 165], ['bepicolombo', 'mercury', '2024-12-01T14:23', 37626], ['parker', 'venus', '2019-12-26T18:14', 3023],
    ['parker', 'venus', '2020-07-11T03:22', 834], ['parker', 'venus', '2021-02-20T20:05', 2392], ['parker', 'venus', '2021-10-16T09:30', 3786],
    ['parker', 'venus', '2023-08-21T12:03', 3939], ['parker', 'venus', '2024-11-06T18:43', 317], ['junocraft', 'earth', '2013-10-09T19:21', 559],
    ['junocraft', 'ganymede', '2021-06-07T16:56', 1038], ['junocraft', 'europa', '2022-09-29T09:36', 352], ['junocraft', 'io', '2023-12-30T08:36', 1500],
    ['clipper', 'mars', '2025-03-01T17:57', 884], ['juice', 'earth', '2024-08-20T21:57', 6807], ['juice', 'venus', '2025-08-31T05:28', 5088],
    ['juice', 'earth', '2026-09-28T11:45', 8641], ['juice', 'earth', '2029-01-17T18:32', 4600], ['lucy', 'earth', '2024-12-13T04:15', 350],
    ['psychecraft', 'mars', '2026-05-15T19:28', 4500], ['cassini', 'jupiter', '2000-12-30T10:04', 9.7e6], ['cassini', 'saturn', '2004-07-01T02:38', 20000],
    ['cassini', 'dione', '2015-08-17T18:33', 475], ['parker', 'sun', '2024-12-24T11:53', 6.1e6],
  ]
  for (const [probe, near, date, km] of published) {
    const { within } = passOn(probe, near, date)
    expect(within, `${probe} at ${near}`).toBeGreaterThanOrEqual(km)
    expect(within, `${probe} at ${near}`).toBeLessThanOrEqual(Math.max(500, km * 1.12))
  }
  // These are given from the center.
  for (const [probe, near, date, km] of [['voyager1', 'jupiter', '1979-03-05T12:05', 349000], ['voyager1', 'io', '1979-03-05T15:14', 20570], ['voyager1', 'titan', '1980-11-12T05:41', 6490],
    ['voyager2', 'jupiter', '1979-07-09T22:29', 721670], ['voyager2', 'miranda', '1986-01-24T16:50', 29000], ['newhorizons', 'arrokoth', '2019-01-01T05:33', 3538]] as const) {
    expect(system.distance(probe, near, passOn(probe, near, date).t) / km, `${probe} at ${near}`).toBeCloseTo(1, 1)
  }
})

test('arrivals, landings and falls happen when others say', () => {
  // UTC at the probe, from the articles about them and ESA's page about Huygens.
  const published: [BodyId, string, string, number?][] = [
    ['webb', 'Arrives in', '2022-01-24T19:00'], ['bepicolombo', 'Arrives', '2026-11-21T18:24'],
    ['messenger', 'Five hours before', '2011-03-18T00:45', 5], ['galileo', 'Arrives', '1995-12-07T21:53'], ['galileo', 'An hour before', '2003-09-21T18:57', 1],
    ['dart', 'Two minutes before', '2022-09-26T23:14', 2 / 60], ['junocraft', 'Arrives', '2016-07-05T02:47'], ['cassini', 'Huygens lands', '2005-01-14T11:30'],
    // The last signal reached Earth at 11:55:46, 83 minutes after it was sent.
    ['cassini', 'Falls into', '2017-09-15T10:32'],
  ]
  for (const [probe, text, date, before = 0] of published) {
    const found = momentsOf(probe, system).filter((m) => m.text.startsWith(text))
    expect(found, `${probe}, ${text}`).toHaveLength(1)
    expect(Math.abs((at(date) - found[0].t) * 24 - before), `${probe}, ${text}`).toBeLessThan(0.25)
  }
  const days = momentsOf('lucy', system).filter((m) => m.dayOnly)
  expect(days.map((m) => m.text)).toEqual(['Eurybates', 'Polymele', 'Leucus', 'Orus', 'Patroclus'].map((name) => `Passes the trojan ${name}`))
})

test('paths reach the very end of a mission', () => {
  // The last moments JPL has. A minute earlier is close enough, hours are not.
  for (const [id, end] of [['cassini', '2017-09-15T10:30'], ['dart', '2022-09-26T23:14'], ['galileo', '2003-09-21T18:00'], ['messenger', '2011-03-17T20:00']] as const) {
    expect(Math.abs(system.span(id).end - at(end)) * 1440, id).toBeLessThan(2)
  }
  const above = (id: BodyId, planet: BodyId) => system.distance(id, planet, system.span(id).end) - radiusOf(planet)
  expect(above('cassini', 'saturn')).toBeLessThan(5000)
  expect(above('dart', 'didymos')).toBeLessThan(1000)
})

test('a moment is shown so that both can be seen, at a pace that can be followed', () => {
  for (const id of probes) {
    for (const m of momentsOf(id, system)) {
      const { center, km, pace } = stagingOf(id, m, system, (b) => radiusOf(b) * 3)
      // On a screen that is taller than wide, the height of the view counts for its width.
      expect(system.distance(id, center, m.t), `${id}, ${m.text}`).toBeLessThan(km * 0.45)
      expect(pace, `${id}, ${m.text}`).toBeGreaterThan(5)
      expect(pace, `${id}, ${m.text}`).toBeLessThanOrEqual(86400)
    }
  }
})

test('at every new part of a station, the model gets one, and the view is close enough to see it', () => {
  let count = 0
  for (const id of ['iss', 'mir', 'tiangong'] as const) {
    const hull = (models as unknown as Record<ModelId, HullInfo>)[id]
    for (const moment of momentsOf(id, system).filter(({ near }) => near === id)) {
      const [before, after] = [-1, 1].map((minutes) => partsAt(hull, moment.t + minutes / 1440))
      expect(after.some((there, i) => there !== before[i]), `${id}, ${moment.text}`).toBe(true)
      const { center, km, pace } = stagingOf(id, moment, system, (of, t) => farOf(of, t))
      expect([center, pace]).toEqual([id, 60])
      expect(km).toBeGreaterThan(0.005)
      expect(km).toBeLessThan(0.07)
      count++
    }
  }
  expect(count).toBe(24)
  // The first modules of the ISS are far smaller than all of it.
  expect(farOf('iss', at('1998-12-10')) * 3).toBeLessThan(farOf('iss', at('2026-12-01')))
})
