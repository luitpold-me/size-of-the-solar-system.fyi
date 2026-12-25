import { expect, test } from 'vitest'
import { basisOf } from '../src/camera.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { C_KM_S, dot, length, radiusOf, sub, unit } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { firstFlight } from '../src/tour.ts'
import { system } from './data.ts'

const NEAR = ['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'io', 'europa', 'ganymede', 'callisto', 'saturn', 'rhea', 'titan', 'iapetus', 'uranus', 'neptune', 'pluto', 'charon'] as const
/** Each flight is looked at in steps this short, in seconds. */
const STEP = 0.02
/** Where everything is does not change during a flight. */
const places = new Map<number, Record<(typeof NEAR)[number], Vec3>>()
const flights = [[360, 740], [1440, 900]].flatMap(([w, h]) => Array.from({ length: 30 }, (_, i) => {
  const t = fromUnix(Date.UTC(1950 + i * 5, (i * 7) % 12, 23) / 1000)
  if (!places.has(t)) places.set(t, Object.fromEntries(NEAR.map((id) => [id, system.position(id, t)])) as Record<(typeof NEAR)[number], Vec3>)
  return { name: `${1950 + i * 5}-${((i * 7) % 12) + 1}, ${w}×${h}`, t, aspect: w / h, flight: firstFlight(system, t, w / h) }
}))
/** Degrees from the middle of the view to a body, and from its middle to its edge. */
function look(at: { eye: Vec3; yaw: number; pitch: number }, id: (typeof NEAR)[number], t: number) {
  const way = sub(places.get(t)![id], at.eye)
  return { off: (Math.acos(Math.min(1, dot(unit(way), basisOf(at).forward))) * 180) / Math.PI, size: (Math.asin(Math.min(1, radiusOf(id) / length(way))) * 180) / Math.PI }
}

test('the first flight takes half a minute, never stands still, and is as fast as it says', () => {
  for (const { name, flight } of flights) {
    expect(flight.seconds, name).toBeGreaterThan(28)
    expect(flight.seconds, name).toBeLessThan(32)
    const { sun, earth, jupiter, saturn, pluto } = flight.arrives
    // Each has time to be seen, and the words to be read.
    for (const [from, to] of [[sun, earth], [earth, jupiter], [jupiter, saturn], [saturn, pluto]]) expect(to - from, name).toBeGreaterThan(4)
    for (let s = 0; s < flight.seconds; s += 0.0503) {
      expect(flight.at(s).speed, `${name}, ${s.toFixed(2)} s`).toBeGreaterThan(100)
      // Over a thousandth of a second.
      const [before, after] = [flight.at(s - 5e-4), flight.at(s + 5e-4)]
      const real = length(sub(after.eye, before.eye)) / 1e-3
      expect(real, `${name}, ${s.toFixed(2)} s`).toBeGreaterThan(Math.min(before.speed, after.speed) * 0.98 - 5000)
      expect(real, `${name}, ${s.toFixed(2)} s`).toBeLessThan(Math.max(before.speed, after.speed) * 1.02 + 5000)
    }
  }
})

test('it sees each of them, comes close, and hits nothing', () => {
  for (const { name, t, aspect, flight } of flights) {
    const half = Math.min(1, aspect) * 22.5
    for (const id of ['sun', 'earth', 'jupiter', 'saturn', 'pluto'] as const) {
      const there = look(flight.at(flight.arrives[id]), id, t)
      expect(there.off, `${name} ${id}`).toBeLessThan(12)
      expect(there.size, `${name} ${id}`).toBeGreaterThan(half * 0.45)
      // A second before, it is still ahead, and small.
      if (id !== 'sun') expect(look(flight.at(flight.arrives[id] - 1), id, t).off, `${name} ${id}`).toBeLessThan(5)
    }
    for (const id of ['sun', 'earth', 'pluto'] as const) expect(look(flight.at(flight.arrives[id]), id, t).size, `${name} ${id}`).toBeLessThan(half)
    let last = flight.at(0)
    for (let s = STEP; s < flight.seconds; s += STEP) {
      const now = flight.at(s)
      const step = sub(now.eye, last.eye)
      const whole = dot(step, step) || 1
      for (const id of NEAR) {
        // Steps are long out there, so the closest point of each counts.
        const there = sub(places.get(t)![id], last.eye)
        const share = Math.max(0, Math.min(1, dot(there, step) / whole))
        const nearest = Math.hypot(there[0] - step[0] * share, there[1] - step[1] * share, there[2] - step[2] * share) / radiusOf(id)
        if (nearest < (id === 'saturn' ? 2.4 : 1.3)) throw new Error(`${name}: ${nearest.toFixed(2)} times the size of ${id} after ${s.toFixed(2)} s`)
      }
      last = now
    }
  }
})

test('it swings around the planets in slow motion', () => {
  for (const { name, t, flight } of flights) {
    for (const id of ['earth', 'jupiter', 'saturn'] as const) {
      const from = (s: number) => sub(flight.at(s).eye, places.get(t)![id])
      const [arrives, leaves] = [flight.arrives[id], flight.leaves[id]]
      let whole = 0
      for (let s = arrives; s < leaves - 0.5; s += 0.1) {
        const [here, next] = [from(s), from(s + 0.1)]
        const turned = Math.acos(Math.min(1, dot(unit(here), unit(next)))) * (180 / Math.PI)
        const where = `${name} ${id}, ${(s - arrives).toFixed(1)} s`
        // Degrees each second, slow enough to look at.
        expect(turned / 0.1, where).toBeLessThan(40)
        // Never a stop: closer or around, each second by a good part of the distance.
        if (s < leaves - 1.5) expect(length(sub(next, here)) / length(here) / 0.1, where).toBeGreaterThan(0.08)
        whole += turned
      }
      expect(whole, `${name} ${id}`).toBeGreaterThan(30)
    }
  }
})

test('the view never jumps', () => {
  for (const { name, flight } of flights) {
    let last = basisOf(flight.at(0)).forward
    for (let s = STEP; s < flight.seconds; s += STEP) {
      const { forward } = basisOf(flight.at(s))
      expect((Math.acos(Math.min(1, dot(forward, last))) * 180) / Math.PI, `${name}, ${s.toFixed(2)} s`).toBeLessThan(12)
      last = forward
    }
  }
})

test('it is faster than light when it says so', () => {
  for (const { name, flight } of flights) {
    for (let s = flight.leaves.sun; s < flight.arrives.earth - 0.8; s += 0.1) expect(flight.at(s).speed / C_KM_S, `${name}, ${s}`).toBeGreaterThan(1)
  }
})

test('the view does not jump while the clock runs', () => {
  // In the app, each frame has its own time, so everything is calculated anew from planets that have moved a little.
  for (const date of ['2026-12-25T14:07:03Z', '1961-04-12T06:07Z', '2088-03-09T21:40Z']) {
    const begin = Date.parse(date) / 1000
    const at = (s: number) => firstFlight(system, fromUnix(begin + s), 0.5).at(s)
    let last = at(0)
    for (let s = 1 / 60; s < 30; s += 1 / 60) {
      const now = at(s)
      const turned = Math.acos(Math.min(1, dot(basisOf(last).forward, basisOf(now).forward))) * (180 / Math.PI)
      // At its fastest it turns by about 90° a second.
      expect(turned, `${date}, ${s.toFixed(2)} s`).toBeLessThan(3)
      last = now
    }
  }
})
