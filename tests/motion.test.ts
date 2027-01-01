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
      const same = name === 'menu' && part === 3 ? 120 : { overview: 360, galaxy: 180, hole: 360, time: 360, settings: 120, licenses: 360, close: 90 }[name as string]
      if (name === 'free') continue // below
      if (same) expect(Math.abs(turns[1] - turns[0]) % same, name).toBe(0)
      else expect(numbers(last), name).toEqual(numbers(first))
    }
  }
})

test('the cube looks the same after a quarter turn, and faces us halfway', () => {
  const paths = [...icon('free').matchAll(/ d="M([\d. ]+)z"/g)].map(([, d]) => (d.match(/\S+ \S+/g) ?? []).map((at) => at.split(' ').map(Number)))
  expect(paths.map((p) => p.length)).toEqual([4, 4, 4])
  /** Its corners at a share of the way, around the middle of the grid. Between two frames, browsers go straight from each number to the next. Where two share a moment, the later one counts. */
  const corners = (part: number, share: number) => {
    const { frames } = MOTIONS.free.moves.find((m) => m.part === part)!
    const when = frames.map((f, i) => f.offset ?? i / (frames.length - 1))
    const i = Math.min(when.findLastIndex((at) => at <= share), frames.length - 2)
    const far = (share - when[i]) / (when[i + 1] - when[i])
    const [before, after] = [frames[i], frames[i + 1]].map((f) => [...String(f.transform).matchAll(/(\w+)\(([^)]+)\)/g)].map(([, how, by]) => ({ how, by: by.split(',').map(parseFloat) })))
    return paths[part].map((corner) => before.map(({ how, by }, k) => {
      expect(after[k].how).toBe(how)
      return { how, by: by.map((n, j) => n + (after[k].by[j] - n) * far) }
    }).reduceRight(([x, y], { how, by: [a, b = 0] }) => {
      const angle = (a * Math.PI) / 180
      if (how === 'translate') return [x + a, y + b]
      if (how === 'translateY') return [x, y + a]
      if (how === 'scaleX') return [x * a, y]
      if (how === 'scaleY') return [x, y * a]
      if (how === 'skewY') return [x, y + x * Math.tan(angle)]
      if (how === 'rotate') return [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]
      throw new Error(how)
    }, [corner[0] - 12, corner[1] - 12]))
  }
  const all = (share: number) => [0, 1, 2].flatMap((part) => corners(part, share))
  for (const [x, y] of all(1)) expect(Math.min(...all(0).map(([u, v]) => Math.hypot(u - x, v - y))), `${x}, ${y}`).toBeLessThan(0.03)
  // The side in front is a rectangle then, as wide as an edge of the cube is long, less what is left out between two faces.
  const [xs, ys] = [0, 1].map((k) => corners(1, 0.5).map((p) => p[k]).sort((a, b) => a - b))
  expect(xs[0]).toBeCloseTo(xs[1], 1)
  expect(xs[3]).toBeCloseTo(-xs[0], 1)
  expect(ys[0]).toBeCloseTo(ys[1], 1)
  // The height of an edge shrinks by the same angle under which the top is flat.
  expect((xs[3] - xs[0]) / (ys[3] - ys[0])).toBeCloseTo(1 / Math.sqrt(2 / 3), 1)
  // All the way, it turns as one body: the edges that the top has in common with a side stay parallel to those of the side.
  expect(new Set(MOTIONS.free.moves.map(({ ms, late, easing }) => `${ms} ${late} ${easing}`)).size).toBe(1)
  const along = ([[x, y], [u, v]]: readonly number[][]) => [u - x, v - y].map((n) => n / Math.hypot(u - x, v - y))
  for (let turned = 2; turned < 90; turned += 4) {
    const top = corners(0, turned / 90)
    for (const [part, edge] of [[1, [top[3], top[2]]], [2, [top[2], top[1]]]] as const) {
      const [[x, y], [u, v]] = [along(edge), along(corners(part, turned / 90).slice(0, 2))]
      expect(Math.abs(x * v - y * u), `side ${part} at ${turned}°`).toBeLessThan(0.03)
    }
  }
  // By then the other side has left on the right, and comes in on the left.
  expect(corners(2, 0.5).every(([x]) => x < -6)).toBe(true)
  // A share of 0 has no way back in a matrix, and browsers would throw the side across the page on the way to it.
  for (const { frames } of MOTIONS.free.moves) for (const f of frames) expect(String(f.transform)).not.toContain('matrix')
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
