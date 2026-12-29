import { expect, test } from 'vitest'
import type { Frame } from '../src/scene.ts'
import { Scout, inOrder } from '../src/scout.ts'
import type { Sight, Sky } from '../src/sky.ts'

const [GIANT, SUN, HOST] = [1, 4, 17]
interface Dot { x: number; y: number; away: number; sign: number; dx?: number }

/** A sky of dots that lie where the test says, and drift to the right by `dx` a second. */
function skyOf(dots: Dot[]) {
  const asked: number[] = []
  let k = 1
  const frame = () => ({ k, height: 1, aspect: 1, focus: [0, 0, 0], basis: { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] } }) as unknown as Frame
  const at = (i: number, t: number) => ({ x: dots[i].x + (dots[i].dx ?? 0) * t, y: dots[i].y })
  const inView = ({ x, y }: { x: number; y: number }) => Math.abs(x) < 1.5 && Math.abs(y) < 1.5
  const sky = {
    count: dots.length,
    sightOf: (t: number) => ({ move: { years: t } }) as Sight,
    survey({ move: { years } }: Sight, from: number, to: number, tell: (at: number, x: number, y: number, away: number) => void) {
      asked.push(to - from)
      for (let i = from; i < to; i++) if (inView(at(i, years))) tell(i, at(i, years).x, at(i, years).y, dots[i].away)
    },
    spot: (i: number, { move: { years } }: Sight) => (inView(at(i, years)) ? at(i, years) : null),
  }
  let known = dots.length
  const scout = new Scout(sky as unknown as Sky, () => known, (i) => dots[i].sign)
  const free = (x: number, y: number) => Math.abs(x) < 1 && Math.abs(y) < 1
  /** Many pictures, a tenth of a second apart. */
  const watch = (from: number, to: number, most = 5, barred: (at: number) => boolean = () => false) => {
    let shown: number[] = []
    for (let t = from; t <= to + 1e-9; t += 0.1) shown = scout.update(t, frame(), t, most, free, barred).map((s) => s.at)
    return shown
  }
  return { scout, asked, watch, move: () => { k *= 1.1 }, knows: (count: number) => { known = count } }
}
/** Far enough apart that all have room. */
const spread = (n: number, of: (i: number) => Partial<Dot>) => Array.from({ length: n }, (_, i): Dot => ({ x: -0.9 + 0.4 * (i % 5), y: -0.9 + 0.1 * Math.floor(i / 5), away: 10 + i, sign: GIANT, ...of(i) }))

test('planets come first, then the closest, and the same word again counts as farther away', () => {
  const some = (sign: number, ...away: number[]) => away.map((x) => ({ at: x, sign, away: x }))
  expect(inOrder([some(HOST, 500, 90), some(GIANT, 10, 11, 12), some(SUN, 25, 100)]).map(({ at }) => at)).toEqual([90, 500, 10, 11, 25, 12, 100])
})

test('stars without anything to say get nothing, and there are never more than asked for', () => {
  const { watch } = skyOf(spread(20, (i) => ({ sign: i % 2 ? GIANT : 0 })))
  expect(watch(0, 1)).toEqual([1, 3, 5, 7, 9])
  expect(skyOf(spread(20, () => ({ sign: 0 }))).watch(0, 1)).toEqual([])
})

test('who has a label keeps it until the star leaves the view, has a name, or nobody wants to see any', () => {
  const dots = spread(10, () => ({}))
  const { watch, scout, move } = skyOf(dots)
  expect(watch(0, 1, 3)).toEqual([0, 1, 2])
  // Others are closer now, and still have to wait.
  for (const i of [5, 6, 7]) dots[i].away = 1
  move()
  expect(watch(1.1, 2, 3)).toEqual([0, 1, 2])
  expect(watch(2.1, 3, 3, (at) => at === 1)).toEqual([0, 2, 5])
  dots[0].x = 3
  expect(watch(3.1, 4, 3)).toEqual([2, 5, 6])
  scout.rest()
  expect(watch(4.1, 4.1, 3)).toEqual([])
  expect(watch(4.2, 5, 3)).toEqual([5, 6, 7])
})

test('what passes by too fast, or would soon be gone, gets no label', () => {
  const { watch } = skyOf([
    { x: -0.9, y: 0, away: 1, sign: GIANT, dx: 0.7 }, { x: 0.8, y: 0.3, away: 2, sign: GIANT, dx: 0.2 }, { x: -0.8, y: 0.6, away: 3, sign: GIANT, dx: 0.2 },
  ])
  // The second one is still in view then, but not for long.
  expect(watch(0, 0.5)).toEqual([2])
  expect(watch(0.6, 1)).toEqual([2])
})

test('when it becomes known later what stands on the labels, they come without anybody moving', () => {
  const { watch, knows } = skyOf(spread(8, () => ({})))
  knows(3)
  expect(watch(0, 1)).toEqual([0, 1, 2])
  knows(8)
  expect(watch(1.1, 2)).toEqual([0, 1, 2, 3, 4])
})

test('a star with a label can be tapped, however faint it is', () => {
  const { watch, scout } = skyOf(spread(3, () => ({})))
  watch(0, 1)
  expect(scout.nearest(-0.48, -0.9, 0.05, () => true)).toBe(1)
  expect(scout.nearest(-0.48, -0.9, 0.05, ({ at }) => at !== 1)).toBeUndefined()
  expect(scout.nearest(-0.7, -0.9, 0.05, () => true)).toBeUndefined()
})

test('two labels do not fight for the same place', () => {
  const { watch } = skyOf([{ x: 0, y: 0, away: 1, sign: GIANT }, { x: 0.1, y: 0.02, away: 2, sign: GIANT }, { x: 0.1, y: 0.2, away: 3, sign: GIANT }])
  expect(watch(0, 1)).toEqual([0, 2])
})

test('hundreds of thousands are searched in small parts, and not again while nothing moves', () => {
  const many = Array.from({ length: 45_000 }, (_, i): Dot => ({ x: (i % 199) / 100 - 0.99, y: (i % 97) / 50 - 0.96, away: 45_000 - i, sign: i === 44_000 ? HOST : 0 }))
  const { watch, asked, move } = skyOf(many)
  expect(watch(0, 1)).toEqual([44_000])
  expect(asked.every((n) => n <= 10_000)).toBe(true)
  expect(asked.reduce((a, b) => a + b)).toBe(45_000)
  const before = asked.length
  watch(1.1, 3)
  expect(asked).toHaveLength(before)
  move()
  watch(3.1, 4)
  expect(asked.length).toBeGreaterThan(before)
})
