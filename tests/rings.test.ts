import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { RINGS, returned, ringLevels } from '../src/rings.ts'

const bytes = readFileSync('src/data/rings.bin')
const levels = ringLevels(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
const step = (RINGS.to - RINGS.from) / RINGS.steps
/** Red, green, blue and the light that passes, averaged between two distances from Saturn's center in km. */
function mean(from: number, to: number) {
  const sum = [0, 0, 0, 0]
  const [first, last] = [Math.ceil((from - RINGS.from) / step), Math.floor((to - RINGS.from) / step)]
  for (let i = first; i < last; i++) for (let c = 0; c < 4; c++) sum[c] += levels[0][i * 4 + c] / (last - first)
  return sum
}

describe('Saturn’s rings', () => {
  // Places from the Gazetteer of the International Astronomical Union, https://planetarynames.wr.usgs.gov/Page/Rings.
  // A narrow, slightly oval ring runs through the middle of the Maxwell Gap, so only its inner part is empty.
  test.each([
    ['Maxwell Gap', 87_370, 87_460], ['Encke Gap', 133_440, 133_700], ['Huygens Gap', 117_620, 117_780], ['Keeler Gap', 136_485, 136_525],
  ])('%s is empty, and the rings around it are not', (_, from, to) => {
    // The Keeler Gap is 35 km wide and the data has steps of 15 km, so a little of its edges is in the average.
    expect(mean(from, to)[3]).toBeGreaterThan(0.93)
    expect(mean(from - 300, from - 80)[3]).toBeLessThan(0.93)
  })

  test('the main parts begin and end where they should', () => {
    expect(mean(RINGS.from, 74_450)[3]).toBeGreaterThan(0.99)
    expect(mean(136_800, RINGS.to)[3]).toBeGreaterThan(0.99)
    expect(mean(136_600, 136_750)[3]).toBeLessThan(0.75)
    // The dense B ring starts at 91,980 km and ends at the Cassini Division, 117,500 km.
    expect(mean(91_700, 91_950)[3] - mean(92_010, 92_260)[3]).toBeGreaterThan(0.3)
    expect(mean(117_600, 117_760)[3] - mean(117_250, 117_450)[3]).toBeGreaterThan(0.45)
  })

  test('the B ring is the brightest and warmer than white, the C ring is dark', () => {
    const [b, a, c] = [mean(105_000, 116_000), mean(123_000, 133_000), mean(76_000, 86_000)]
    expect(b[0]).toBeGreaterThan(a[0])
    expect(a[0]).toBeGreaterThan(c[0] * 2)
    expect(b[0]).toBeGreaterThan(b[1])
    expect(b[1]).toBeGreaterThan(b[2])
  })

  test('a layer returns nothing when empty, and at most what a thick one does', () => {
    expect(returned(0, 0.4, 0.4)).toBe(0)
    expect(returned(20, 0.4, 0.4)).toBeCloseTo(1)
    expect(returned(0.1, 0.4, 0.4)).toBeCloseTo(1 - Math.exp(-0.5))
  })

  test('smaller sizes of the data keep the average', () => {
    const average = (x: Float32Array) => x.filter((_, i) => i % 4 === 3).reduce((s, v) => s + v, 0) / (x.length / 4)
    expect(levels.at(-1)!.length).toBe(4)
    for (const level of levels) expect(average(level)).toBeCloseTo(average(levels[0]), 5)
  })
})
