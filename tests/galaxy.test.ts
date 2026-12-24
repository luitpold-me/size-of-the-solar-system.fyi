import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { SEEN_LY, TRACES } from '../src/arms.ts'
import counts from '../src/data/galaxy.json' with { type: 'json' }
import type { Vec3 } from '../src/ephemeris.ts'
import { CENTER, CENTER_LY, GALACTIC, ROUND_YEARS, outward } from '../src/galactic.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { add, dot, length, scale, sub } from '../src/system.ts'

const file = readFileSync('src/data/galaxy.bin')
const numbers = new Float32Array(file.buffer, file.byteOffset, file.length / 4)
/** Light-years from the Sun, for each kind. */
const places = {} as Record<keyof typeof counts, Vec3[]>
let next = 0
for (const [kind, count] of Object.entries(counts)) {
  places[kind as keyof typeof counts] = Array.from({ length: count }, (_, i) => [...numbers.subarray((next + i) * 3, (next + i + 1) * 3)] as unknown as Vec3)
  next += count
}
const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]

test('the dots stand where other papers have the same objects', () => {
  expect(next * 3).toBe(numbers.length)
  // Directions from SIMBAD, distances in parsecs by other methods than those of our tables.
  const known: [kind: keyof typeof counts, name: string, longitude: number, latitude: number, parsecs: number][] = [
    ['clusters', 'Pleiades, radio telescopes, Melis 2014', 166.571, -23.521, 136.2],
    ['nurseries', 'Orion Nebula, radio telescopes, Menten 2007', 209.01, -19.38, 414],
    ['globulars', '47 Tucanae, against the Small Magellanic Cloud, Chen 2018', 305.895, -44.889, 4450],
    ['cepheids', 'RS Puppis, echoes of its light, Kervella 2014', 252.43, -0.19, 1910],
  ]
  for (const [kind, name, l, b, parsecs] of known) {
    const there = outward(l, b, parsecs * PARSEC_LY)
    expect(Math.min(...places[kind].map((p) => length(sub(p, there)))) / length(there), name).toBeLessThan(0.02)
  }
})

test('the center is where the globular clusters gather, and not on our side of it', () => {
  // This is how Harlow Shapley found it in 1918. Some behind it are hidden by dust, so their middle is a little closer to us.
  const across = [0, 1, 2].map((axis) => middle(places.globulars.map((p) => dot(sub(p, CENTER), GALACTIC[axis]))))
  expect(length(across as Vec3)).toBeLessThan(0.15 * CENTER_LY)
  expect(across[0]).toBeLessThan(0)
})

test('the arms go along the places where stars are born', () => {
  const lines = TRACES.filter(({ id }) => id !== 'trace-seen').flatMap(({ points }) => points)
  const beside = (p: Vec3) => Math.min(...lines.map((q) => length(sub(p, q))))
  // Turned over, so that they would lie behind the Sun instead of ahead of it, they do not fit.
  const over = (p: Vec3) => add(p, scale(GALACTIC[1], -2 * dot(p, GALACTIC[1])))
  const far = places.nurseries.filter((p) => length(p) > SEEN_LY)
  expect(middle(far.map(beside))).toBeLessThan(1000)
  expect(middle(far.map((p) => beside(over(p))))).toBeGreaterThan(4000)
})

test('the circle is around the Sun in the plane of the galaxy, and one round takes as long as others say', () => {
  for (const p of TRACES.find(({ id }) => id === 'trace-seen')!.points) {
    expect(length(p)).toBeCloseTo(SEEN_LY, 3)
    expect(dot(p, GALACTIC[2])).toBeCloseTo(0, 6)
  }
  // Bland-Hawthorn & Gerhard 2016: 248 km/s at 8.2 kpc.
  const years = (2 * Math.PI * 8200 * PARSEC_LY * 299792.458) / 248
  expect(Math.abs(ROUND_YEARS / years - 1)).toBeLessThan(0.05)
})
