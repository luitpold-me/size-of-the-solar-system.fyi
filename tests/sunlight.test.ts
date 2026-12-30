import { expect, test } from 'vitest'
import { facts, formatDuration } from '../src/facts.ts'
import { BASICS } from '../src/guides.ts'
import { AU_KM, C_KM_S, radiusOf } from '../src/system.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const NOW = fromUnix(Date.UTC(2026, 11, 29) / 1000)

test('sunlight needs as long as the distance says, without the way inside of both bodies', () => {
  for (const id of ['mercury', 'earth', 'jupiter', 'neptune'] as const) {
    const way = system.distance('sun', id, NOW) - radiusOf('sun') - radiusOf(id)
    // While the light is on its way, the planet moves toward the Sun or away from it by less than 10 km per second.
    expect(Math.abs(system.sunlight(id, NOW) - way / C_KM_S), id).toBeLessThan((way / C_KM_S) * (10 / C_KM_S) + 0.01)
  }
  expect(AU_KM / C_KM_S - system.sunlight('earth', fromUnix(Date.UTC(2026, 3, 4) / 1000))).toBeCloseTo(2.3, 0)
})

test('the introduction and the card of Earth say the same', () => {
  const time = formatDuration(system.sunlight('earth', NOW))
  expect(time).toBe('8 min 8 s')
  expect(facts('earth', NOW, system).find(({ label }) => label === 'Sunlight needs')!.value).toContain(time)
  expect(BASICS.stops.find(({ title }) => title === 'Light')!.text(system, NOW)).toContain(time)
})

test('right before the data ends, it goes on without a jump', () => {
  const [before, after] = [RANGE.end - 6 / 24, RANGE.end - 1 / 24].map((t) => system.sunlight('neptune', t))
  expect(Math.abs(after - before)).toBeLessThan(2)
})
