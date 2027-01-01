import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

/** All shapes of a drawing but the black ground, as numbers. */
const shapes = (svg: string) => [...svg.matchAll(/<(circle|path)\b([^>]*?)\/?>/g)].map(([, kind, all]) => [kind, ...['cx', 'cy', 'r', 'd'].map((name) => new RegExp(`\\b${name}="([^"]*)"`).exec(all)?.[1])]).filter(([, , , , d]) => !d?.startsWith('M0 0'))

test('the loading screen shows the icon of the app', () => {
  const mark = /<svg class="mark"[\s\S]*?<\/svg>/.exec(readFileSync('index.html', 'utf8'))![0]
  const icon = shapes(readFileSync('public/icon.svg', 'utf8'))
  expect(icon).toHaveLength(3)
  expect(shapes(mark)).toEqual(icon)
})
