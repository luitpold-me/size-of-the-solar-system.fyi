import { expect, test } from 'vitest'
import { formatDuration } from '../src/facts.ts'

test('durations are rounded where they leave something out', () => {
  // Rotations from the IAU report: Neptune 15 h 57 min 59 s, Saturn 10 h 33 min 38 s, Mars 24 h 37 min 22.7 s.
  for (const [seconds, text] of [
    [0.0425, '42.5 ms'], [59.4, '59.4 s'], [499.005, '8 min 19 s'], [3599.4, '59 min 59 s'], [3599.7, '1 h 0 min'],
    [57479, '15 h 58 min'], [38018, '10 h 34 min'], [88642.7, '24 h 37 min'], [172799, '2 d 0 h 0 min'], [264000, '3 d 1 h 20 min'],
  ] as const) expect(formatDuration(seconds), `${seconds} s`).toBe(text)
})
