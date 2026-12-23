import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { ACCENTS, accent } from '../src/accents.ts'
import { physical } from '../src/system.ts'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

test('a guide keeps the measured order of red, green and blue', () => {
  for (const id of ['mercury', 'earth', 'mars', 'saturn', 'uranus', 'neptune', 'io', 'titan'] as const) {
    const order = (c: number[]) => [0, 1, 2].sort((a, b) => c[a] - c[b])
    expect(order(rgb(ACCENTS[id])), id).toEqual(order(physical(id)!.color!))
  }
  const [r, g, b] = rgb(ACCENTS.mars)
  expect(r).toBeGreaterThan(g + 60)
  expect(g).toBeGreaterThan(b + 40)
})

test('a color nobody measured is a neutral gray', () => {
  expect(physical('deimos')!.color).toBeUndefined()
  expect(new Set(rgb(ACCENTS.deimos)).size).toBe(1)
})

test('all guides are about equally light, so that none shouts', () => {
  const luminance = (hex: string) => rgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
  for (const color of [[1, 1, 1], ...(['mercury', 'earth', 'mars', 'neptune', 'titan'] as const).map((id) => physical(id)!.color!)]) {
    expect(luminance(accent(color))).toBeGreaterThan(0.36)
    expect(luminance(accent(color))).toBeLessThan(0.45)
  }
})

test('light has one color, on the page and on the canvas', () => {
  expect(readFileSync('src/style.css', 'utf8')).toContain(`--light: ${ACCENTS.sun};`)
})
