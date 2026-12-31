import { expect, test, vi } from 'vitest'
import { lineFor } from '../src/scale.ts'
import { LY_KM } from '../src/system.ts'

/** What a text says, km. */
const kmOf = (text: string) => {
  const [, number, unit] = /^([\d.,]+) (.+)$/.exec(text)!
  const units: Record<string, number> = { m: 0.001, km: 1, 'million km': 1e6, 'billion km': 1e9, 'trillion km': 1e12, 'light-year': LY_KM, 'light-years': LY_KM, ft: 0.0003048, mile: 1.609344, miles: 1.609344, 'million miles': 1.609344e6, 'billion miles': 1.609344e9, 'trillion miles': 1.609344e12 }
  expect(units[unit], text).toBeDefined()
  return Number(number.replaceAll(',', '')) * units[unit]
}

test('the line on the scale is as long as the number above it says, and the number is easy to read', () => {
  for (let power = -6; power < 17; power += 0.037) {
    const kmPerPx = 10 ** power
    const { text, px } = lineFor(kmPerPx)
    expect(px * kmPerPx / kmOf(text), text).toBeCloseTo(1, 9)
    expect(text).toMatch(/^[125](0*|(,?000)*|0{1,2}(,000)*) |^0\.0*[125] /)
    // It fits into its box, and is long enough to compare.
    expect(px, text).toBeLessThanOrEqual(104.001)
    expect(px, text).toBeGreaterThan(104 / 2.6)
  }
})

test('in US units it is, too', async () => {
  vi.resetModules()
  vi.stubGlobal('document', { documentElement: { lang: 'en', dataset: { units: 'us' } } })
  const { lineFor: usLine } = await import('../src/scale.ts')
  vi.unstubAllGlobals()
  for (let power = -6; power < 17; power += 0.037) {
    const { text, px } = usLine(10 ** power)
    expect(px * 10 ** power / kmOf(text), text).toBeCloseTo(1, 9)
    expect(text).toMatch(/^([125](0*|(,?000)*|0{1,2}(,000)*)|0\.0*[125]) (ft|miles?|(million|billion|trillion) miles|light-years?)$/)
  }
})
