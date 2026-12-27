import { test } from '@playwright/test'
import { AIRS, COLORS } from '../../scripts/hazes.ts'
import { scatter, seen } from '../../scripts/scatter.ts'
import hazes from '../../src/data/haze.json' with { type: 'json' }
import type { Vec3 } from '../../src/ephemeris.ts'
import { add, dot, length, outlineOf, radiusOf, scale, sub, unit } from '../../src/system.ts'
import { expect } from './app.ts'
import { encode, look } from './light.ts'

const COLUMNS = 32

for (const id of ['titan', 'venus'] as const) for (const turned of [25, 100, 155]) {
  test(`the haze of ${id} looks as calculated in another way, ${turned}° from the Sun`, async ({ page }) => {
    test.slow()
    const radius = radiusOf(id)
    const { at, eye, sun, right, over } = await look(page, id, '2026-06-01', 0, turned, 4 * radius)
    const colors = COLORS.map((um, c) => {
      const haze = AIRS[id]!.of(um, radius, hazes[id].fit[c])
      return { haze, light: scatter(haze, 24, COLUMNS) }
    })
    const toSun = unit(sun)
    // On the disk, close to its edge, and for Titan also where the haze beside it is thin.
    for (const far of [0, 0.5, 0.85, 0.97, ...(id === 'titan' ? [1.06, 1.1, 1.14] : [])]) for (const around of [0, 70, 140, 180]) {
      const [x, y] = [Math.cos((around * Math.PI) / 180), Math.sin((around * Math.PI) / 180)]
      const p = add(scale(right, x * far * radius), scale(over, y * far * radius))
      const way = unit(sub(p, eye))
      const middle = sub(p, scale(way, dot(p, way)))
      // The Sun as the viewer sees it: the angle, and to which side of the line of sight it stands.
      const angle = Math.acos(-dot(way, toSun))
      const side = unit(sub(toSun, scale(way, dot(way, toSun))))
      const toward = dot(middle, side)
      const across = Math.sqrt(Math.max(0, length(middle) ** 2 - toward ** 2))
      const drawn = at(p as Vec3, 0)
      colors.forEach(({ haze, light }, c) => {
        const expected = encode(seen(haze, light, COLUMNS, toward, across, angle))
        // Eight steps instead of many.
        expect(Math.abs(drawn[c] - expected), `${far} radii from the middle, ${around}° around, color ${c}: ${drawn[c].toFixed(0)} instead of ${expected.toFixed(0)}`).toBeLessThan(far > 1 || turned > 90 ? 14 : 8)
      })
    }
    expect(outlineOf(id)).toBeGreaterThan(radius)
  })
}
