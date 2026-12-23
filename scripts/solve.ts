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
