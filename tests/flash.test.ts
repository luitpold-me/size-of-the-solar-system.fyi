import { expect, test } from 'vitest'
import { MARKED, type BodyId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { flashFrom as lit, radiusAt } from '../src/flash.ts'
import { circle } from '../src/paths.ts'
import { C_KM_S, length, radiusOf, sub } from '../src/system.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const flashFrom = (from: BodyId, t: number) => lit(from, t, system)!
const t0 = fromUnix(Date.UTC(2026, 11, 23, 12) / 1000)

test('light meets every body exactly when it has come that far', () => {
  for (const from of ['sun', 'earth', 'neptune', 'phobos', 'voyager1'] as const) {
    const f = flashFrom(from, t0)
    expect(f.arrivals.length).toBe(MARKED.filter((b) => system.exists(b.id, t0)).length - 1)
    f.arrivals.forEach(({ id, seconds }, i) => {
      expect(seconds).toBeGreaterThan(0)
      if (i) expect(seconds).toBeGreaterThanOrEqual(f.arrivals[i - 1].seconds)
      const t = t0 + seconds / 86400
      const surface = length(sub(system.position(id, t), f.center)) - radiusOf(id)
      expect(Math.abs(surface - radiusAt(f, t)), `${from} to ${id}`).toBeLessThan(1.5)
    })
  }
})

test('a flash from the Sun takes as long as the ride, one from Earth passes its satellites and then meets the Moon', () => {
  const sun = flashFrom('sun', t0)
  for (const id of ['earth', 'jupiter', 'voyager2'] as const) {
    expect(sun.arrivals.find((a) => a.id === id)!.seconds).toBeCloseTo(system.aimLight(id, t0, radiusOf(id))!.seconds, 4)
  }
  const { arrivals } = flashFrom('earth', t0)
  const at = arrivals.findIndex(({ id }) => id === 'moon')
  expect(arrivals.slice(0, at).map(({ id }) => id).sort()).toEqual(['chandra', 'goes', 'hubble', 'iss', 'tiangong'])
  const first = arrivals[at]
  // Center to center it is 1.17 to 1.36 light seconds over the year.
  expect(first.seconds + (radiusOf('earth') + radiusOf('moon')) / C_KM_S).toBeGreaterThan(1.16)
  expect(first.seconds).toBeLessThan(1.36)
})

test('nothing is said about bodies after their data ends', () => {
  expect(flashFrom('sun', RANGE.end).arrivals).toEqual([])
  const last = system.curve('newhorizons').meta.end
  const late = flashFrom('sun', last - 60 / 86400)
  const ids = late.arrivals.map((a) => a.id)
  expect(ids).not.toContain('newhorizons')
  expect(ids).toContain('neptune')
  expect(late.partial).toBe(true)
  expect(flashFrom('sun', t0).partial).toBe(false)
  // Before their launch, probes are no part of it, and none can shine.
  expect(flashFrom('sun', RANGE.start).partial).toBe(false)
  expect(flashFrom('voyager1', RANGE.start)).toBeNull()
})

test('the circle has the right radius and stays round where the camera looks', () => {
  const center: Vec3 = [1e8, -5e7, 2e6]
  for (const radius of [1e4, 1e6, 1.5e8, 4.5e9, 2.6e10]) for (const height of [500, 1e5, 1e7, 1e10]) for (const angle of [0.3, 2, -3.1]) {
    const focus: Vec3 = [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle), center[2]]
    const path = circle(center, radius, focus, height)
    let miss = 0
    for (let i = 0; i < path.count; i++) {
      const p = [...path.points.subarray(i * 3, i * 3 + 3)]
      expect(Math.abs(Math.hypot(...p) / radius - 1)).toBeLessThan(1e-12)
      if (!i) continue
      const middle = p.map((x, k) => (x + path.points[i * 3 - 3 + k]) / 2)
      // How far a straight piece runs inside the true circle, in shares of the distance at which it is seen.
      const away = Math.max(height, Math.hypot(center[0] + middle[0] - focus[0], center[1] + middle[1] - focus[1]))
      miss = Math.max(miss, (radius - Math.hypot(...middle)) / away)
    }
    // A pixel is about a thousandth of the view.
    expect(miss, `${radius} km in a view of ${height} km`).toBeLessThan(1.5e-3)
    const [first, last] = [path.points.subarray(0, 3), path.points.subarray(path.count * 3 - 3, path.count * 3)]
    expect(Math.hypot(first[0] - last[0], first[1] - last[1]) / radius).toBeLessThan(1e-9)
  }
})
