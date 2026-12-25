import { expect, test } from 'vitest'
import { MOTIONS, lengthOf } from '../src/motion.ts'
import { icon, type IconName } from '../src/ui.ts'

const names = Object.keys(MOTIONS) as IconName[]
/** How many parts the drawing of an icon has. */
const parts = (name: IconName) => {
  let [depth, count] = [0, 0]
  for (const [, close, , self] of icon(name).matchAll(/<(\/?)(\w+)[^>]*?(\/?)>/g)) {
    if (!close && depth === 1) count++
    if (close) depth--
    else if (!self) depth++
  }
  return count
}

/** Without the sign of a zero. */
const numbers = (transform: string) => transform.replace(/-?[\d.]+/g, (x) => String(Number(x) || 0))

test('every icon moves once, for a moment, and ends as it was drawn', () => {
  for (const name of names) {
    const motion = MOTIONS[name]
    expect(lengthOf(motion), name).toBeLessThanOrEqual(700)
    for (const { part = 0, frames } of motion.moves) {
      expect(part, name).toBeLessThan(parts(name))
      const [first, last] = [frames[0].transform, frames.at(-1)!.transform].map(String)
      // The same place, or a turn after which the drawing is the same again.
      const turns = [first, last].map((f) => Number(/^rotate\((-?[\d.]+)deg\)$/.exec(f)?.[1] ?? NaN))
      const same = { overview: 360, galaxy: 180, turn: 360, close: 90 }[name as string]
      if (same) expect(Math.abs(turns[1] - turns[0]) % same, name).toBe(0)
      else expect(numbers(last), name).toEqual(numbers(first))
    }
  }
})

test('every motion is heard, and only while it lasts', () => {
  for (const name of names) {
    const { voice } = MOTIONS[name]
    expect(voice.length, name).toBeGreaterThan(0)
    for (const p of voice) {
      const [start, length] = Array.isArray(p) ? [p[1], p[2]] : [p.start, 'air' in p ? p.length : 0]
      expect(start, name).toBeGreaterThanOrEqual(0)
      expect(start + length, name).toBeLessThanOrEqual(1.001)
    }
  }
})
