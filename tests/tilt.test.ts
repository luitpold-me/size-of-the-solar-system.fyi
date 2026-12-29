import { expect, test } from 'vitest'
import { BODIES, type BodyId } from '../src/bodies.ts'
import { tiltOf } from '../src/rotation.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const NOW = fromUnix(Date.UTC(2026, 11, 29) / 1000)

test('axes lean as published', () => {
  // "Obliquity to orbit", https://nssdc.gsfc.nasa.gov/planetary/factsheet/, and 4° for Ceres: https://doi.org/10.1002/2016GL072250.
  const published: Partial<Record<BodyId, number>> = { mercury: 0.034, venus: 177.4, earth: 23.4, mars: 25.2, jupiter: 3.1, saturn: 26.7, uranus: 97.8, neptune: 28.3, pluto: 119.5, ceres: 4 }
  for (const [id, tilt] of Object.entries(published)) expect(Math.abs(tiltOf(id as BodyId, NOW, system)! - tilt!), id).toBeLessThan(id === 'mercury' ? 0.002 : 0.15)
})

test('on all dates, and only where the axis is known', () => {
  for (const { id, parent } of BODIES) {
    if (parent && parent !== 'sun') continue
    for (const t of [RANGE.start, 0, RANGE.end - 1e-6]) {
      if (!system.has(id) || !system.exists(id, t)) continue
      const tilt = tiltOf(id, t, system)
      if (tilt !== null) expect(tilt >= 0 && tilt <= 180, id).toBe(true)
    }
  }
  expect(tiltOf('apophis', NOW, system)).toBeNull()
})
