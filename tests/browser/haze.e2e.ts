import { AIRS, COLORS } from '../../scripts/hazes.ts'
import { scatter, seen } from '../../scripts/scatter.ts'
import hazes from '../../src/data/haze.json' with { type: 'json' }
import maps from '../../src/data/maps.json' with { type: 'json' }
import type { Vec3 } from '../../src/ephemeris.ts'
import { add, dot, length, physical, radiusOf, scale, sub, unit } from '../../src/system.ts'
import { expect, test } from './app.ts'
import { encode, look } from './light.ts'

const COLUMNS = 32

/**
 * How many radii from the middle to look: on the disk, close to its edge, and for Titan also where the haze beside it is
 * thin, up to where nothing is left of it. On Mars only at the edge, where the dust hides most of the ground. The haze of
 * Pluto only shows beside it: from here, a line of sight at 1.05 radii passes 30 km above the ground.
 */
const PLACES = { titan: [0, 0.5, 0.85, 0.97, 1.06, 1.1, 1.14, 1.19, 1.25, 1.33], venus: [0, 0.5, 0.85, 0.97], mars: [0.98, 0.99], pluto: [1.05, 1.08, 1.12, 1.17] }
/** What the ground of Mars can be, compared with its average: the places are not looked up in the map. */
const GROUNDS = { titan: [1], venus: [1], mars: [0.4, 1.6], pluto: [1] }

for (const id of ['titan', 'venus', 'mars', 'pluto'] as const) for (const turned of [25, 100, 155]) {
  test(`the haze of ${id} looks as calculated in another way, ${turned}° from the Sun`, async ({ page }) => {
    test.slow()
    const radius = radiusOf(id)
    const { at, eye, sun, right, over } = await look(page, id, '2026-06-01', 0, turned, 4 * radius)
    const colors = COLORS.map((um, c) => {
      return GROUNDS[id].map((ground) => {
        const haze = AIRS[id]!.of(um, radius, hazes[id].fit[c] * ground)
        return { haze, light: scatter(haze, 24, COLUMNS) }
      })
    })
    const toSun = unit(sun)
    const dimmed = id === 'pluto' || id === 'mars' ? maps[id].dimmed : 1
    for (const far of PLACES[id]) for (const around of [0, 70, 140, 180]) {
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
      colors.forEach((grounds, c) => {
        const [least, most = least] = grounds.map(({ haze, light }) => encode(dimmed * seen(haze, light, COLUMNS, toward, across, angle)))
        // A few steps instead of many.
        expect(Math.max(least - drawn[c], drawn[c] - most), `${far} radii from the middle, ${around}° around, color ${c}: ${drawn[c].toFixed(0)} instead of ${least.toFixed(0)} to ${most.toFixed(0)}`).toBeLessThan(far > 1 || turned > 90 ? 12 : 8)
      })
    }
  })
}

test('the brightened night side of Mars fades out at its edge, in its own color', async ({ page }) => {
  const radius = radiusOf('mars')
  const { at, sun, right, over } = await look(page, 'mars', '2026-06-01', 0, 140, 4 * radius, true)
  const away = dot(right, sun) > 0 ? -1 : 1
  // Night sides are brightened to 4.5% of what full sunlight would show.
  const average = encode(1.5 * physical('mars')!.color![0] * 0.045)
  for (const around of [-40, 0, 40]) {
    const [x, y] = [Math.cos((around * Math.PI) / 180), Math.sin((around * Math.PI) / 180)]
    const [edge, outside] = [1.025, 1.06].map((far) => at(add(scale(right, away * x * far * radius), scale(over, y * far * radius)) as Vec3, 0))
    expect(edge[0]).toBeGreaterThan(average / 2)
    expect(edge[0]).toBeLessThan(average + 3)
    // Brown, not gray or blue.
    expect(edge[2]).toBeLessThan(edge[0])
    expect(Math.max(...outside)).toBeLessThan(6)
  }
})

test('the ring of light around Pluto fades outward evenly, without bands', async ({ page }) => {
  const radius = radiusOf('pluto')
  // Then, the Sun stood above its equator, so that it is behind Pluto from there.
  const { at, right, over } = await look(page, 'pluto', '1987-12-01', 0, 174, 3 * radius)
  const shown = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  for (const around of [0, 90, 180, 270]) {
    // The blue light in steps of 12 km from 20 km above the ground, each averaged along a part of the ring without its
    // brightest places, where stars shine through.
    const ring = Array.from({ length: 13 }, (_, i) => {
      const far = (1.06 + i * 0.01) * radius
      const all = Array.from({ length: 101 }, (_, k) => {
        const a = ((around + (k - 50) * 0.5) * Math.PI) / 180
        return shown(at(add(scale(right, Math.cos(a) * far), scale(over, Math.sin(a) * far)) as Vec3, 0)[2])
      }).sort((a, b) => a - b).slice(0, 85)
      return all.reduce((sum, v) => sum + v, 0) / all.length
    })
    const slopes = ring.slice(1).map((v, i) => Math.log(v / ring[i]))
    // It gets steeper all the way. In a band, it would get flatter again.
    slopes.slice(1).forEach((slope, i) => expect(slope - slopes[i], `${around}° around: ${slopes.map((x) => x.toFixed(2)).join(' ')}`).toBeLessThan(0.05))
  }
})
