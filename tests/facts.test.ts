import { expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { facts, formatDuration } from '../src/facts.ts'
import { system } from './data.ts'

test('durations are rounded where they leave something out', () => {
  // Rotations from the IAU report: Neptune 15 h 57 min 59 s, Saturn 10 h 33 min 38 s, Mars 24 h 37 min 22.7 s.
  for (const [seconds, text] of [
    [2.92e-8, '29.2 ns'], [2.01e-7, '201 ns'], [1.7e-5, '17 µs'], [0.0425, '42.5 ms'], [59.4, '59.4 s'], [499.005, '8 min 19 s'], [3599.4, '59 min 59 s'], [3599.7, '1 h 0 min'],
    [57479, '15 h 58 min'], [38018, '10 h 34 min'], [88642.7, '24 h 37 min'], [172799, '2 d 0 h 0 min'], [264000, '3 d 1 h 20 min'],
  ] as const) expect(formatDuration(seconds), `${seconds} s`).toBe(text)
})

test('a card compares with what people know', () => {
  const t = Date.UTC(2026, 11, 26) / 864e5 - 10957.5
  const row = (id: BodyId, label: string) => facts(id, t, system).find((f) => f.label === label)
  // From the radii of the IAU report: 60,268 km, 3,396.19 km, 1,737.4 km, and 695,700 km, by 6,378.1366 km.
  for (const [id, label, value] of [['saturn', 'As wide as', '9.4 Earths'], ['sun', 'As wide as', '109 Earths'], ['mars', 'Fits across Earth', '1.9 times'], ['moon', 'Fits across Earth', '3.7 times']] as const) {
    expect(row(id, label)?.value, id).toBe(value)
    expect(row(id, label)?.main, id).toBe(true)
  }
  for (const label of ['As wide as', 'Fits across Earth']) expect(row('earth', label)).toBeUndefined()
  // 1.389 billion km at 130 km/h are 1,219 years.
  expect(row('saturn', 'By car at 130 km/h')?.value).toBe('1,220 years')
  expect(row('earth', 'By car at 130 km/h')).toBeUndefined()
})
