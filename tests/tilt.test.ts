import { expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { facts } from '../src/facts.ts'
import { tiltOf } from '../src/rotation.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const NOW = fromUnix(Date.UTC(2026, 11, 29) / 1000)

test('axes lean as published', () => {
  // "Obliquity to orbit", https://nssdc.gsfc.nasa.gov/planetary/factsheet/, and 4° for Ceres: https://doi.org/10.1002/2016GL072250.
  const published: Partial<Record<BodyId, number>> = { mercury: 0.034, venus: 177.4, earth: 23.4, mars: 25.2, jupiter: 3.1, saturn: 26.7, uranus: 97.8, neptune: 28.3, pluto: 119.5, ceres: 4 }
  for (const [id, tilt] of Object.entries(published)) expect(Math.abs(tiltOf(id as BodyId, NOW, system)! - tilt!), id).toBeLessThan(id === 'mercury' ? 0.002 : 0.15)
})

test('small bodies that turn backward count as such, although their model has its north pole below', () => {
  // 171.64° for Ryugu: https://doi.org/10.1126/science.aav8032, and 177.6° for Bennu: https://en.wikipedia.org/wiki/101955_Bennu.
  expect(Math.abs(tiltOf('ryugu', NOW, system)! - 171.64)).toBeLessThan(0.5)
  expect(Math.abs(tiltOf('bennu', NOW, system)! - 177.6)).toBeLessThan(0.5)
  const turns = (id: BodyId) => facts(id, NOW, system).find(({ label }) => label === 'One rotation')!.value
  for (const id of ['venus', 'uranus', 'pluto', 'ryugu', 'bennu'] as const) expect(turns(id), id).toMatch(/, backward$/)
  for (const id of ['mercury', 'earth', 'neptune', 'ceres', 'vesta', 'haumea'] as const) expect(turns(id), id).not.toMatch(/backward/)
})

test('the last day has a tilt, and a body without a model has none', () => {
  for (const id of ['earth', 'pluto'] as const) expect(Math.abs(tiltOf(id, RANGE.end - 1e-6, system)! - tiltOf(id, RANGE.end - 2, system)!), id).toBeLessThan(0.01)
  expect(tiltOf('apophis', NOW, system)).toBeNull()
})
