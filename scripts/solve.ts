import type { Vec3 } from '../src/ephemeris.ts'
import { bond } from '../src/sphere.ts'

/** Gauss's way to solve a few linear equations; the last column of `m` is the right side. */
export function solve(m: number[][]) {
  for (let i = 0; i < m.length; i++) {
    const p = m.reduce((best, row, j) => (j >= i && Math.abs(row[i]) > Math.abs(m[best][i]) ? j : best), i)
    ;[m[i], m[p]] = [m[p], m[i]]
    for (let j = 0; j < m.length; j++) {
      if (j === i) continue
      const f = m[j][i] / m[i][i]
      for (let c = i; c <= m.length; c++) m[j][c] -= f * m[i][c]
    }
  }
  return m.map((row, i) => row[m.length] / row[i])
}

/** Weights of the least bent surface around a center that runs through a distance in each of these directions, for `surface` in src/sphere.ts. */
export function through(places: Vec3[], distances: number[]) {
  const rows = places.map((p, i) => [...places.map((q) => bond(p, q)), 1, ...p, distances[i]])
  const rest = [0, 1, 2, 3].map((c) => [...places.map((q) => [1, ...q][c]), 0, 0, 0, 0, 0])
  return solve([...rows, ...rest]).map((w) => Number(w.toPrecision(9)))
}
