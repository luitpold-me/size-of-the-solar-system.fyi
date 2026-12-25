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

test('the first flight is short, and its speed is the one it says', () => {
  for (const { name, flight } of flights) {
    expect(flight.seconds, name).toBeGreaterThan(16)
    expect(flight.seconds, name).toBeLessThan(20)
    const { sun, earth, jupiter, saturn, pluto } = flight.times
    // Each has time to be seen, and the words to be read.
    for (const [from, to] of [[sun, earth], [earth, jupiter], [jupiter, saturn], [saturn, pluto]]) expect(to - from, name).toBeGreaterThan(2.2)
    for (let s = 0; s < flight.seconds; s += 0.0503) {
      const { speed } = flight.at(s)
      if (!speed) continue
      // Over a thousandth of a second. The slow drift around what it waits at is not part of the way.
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
      const there = look(flight.at(flight.times[id]), id, t)
      expect(there.off, `${name} ${id}`).toBeLessThan(12)
      expect(there.size, `${name} ${id}`).toBeGreaterThan(half * 0.45)
      // A second before, it is still ahead, and small.
      if (id !== 'sun') expect(look(flight.at(flight.times[id] - 1), id, t).off, `${name} ${id}`).toBeLessThan(5)
    }
    for (const id of ['sun', 'earth', 'pluto'] as const) expect(look(flight.at(flight.times[id]), id, t).size, `${name} ${id}`).toBeLessThan(half)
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
    const { sun, earth } = flight.times
    for (let s = sun + 1; s < earth - 0.7; s += 0.1) expect(flight.at(s).speed / C_KM_S, `${name}, ${s}`).toBeGreaterThan(1)
  }
})
