import { describe, expect, test } from 'vitest'
import { STARS } from '../src/bodies.ts'
import { FULL, GLARE_RADII, SOFT, VEIL, exposureOf, shineOf, veilAt, veilOf } from '../src/glare.ts'
import { physical } from '../src/system.ts'

describe('the light of a star that scatters in the eye', () => {
  test('is what the law of Stiles and Holladay gives for each piece of the disk, added up', () => {
    // A star that is 5° wide from its middle to its edge, seen from `r` times as far from its middle.
    const wide = 5
    for (const r of [1.2, 1.5, 2, 4, 8]) {
      let sum = 0
      const steps = 800
      for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) {
        const [x, y] = [i, j].map((k) => ((k + 0.5) / steps) * 2 - 1)
        if (x * x + y * y > 1) continue
        const piece = ((2 * wide) / steps) ** 2 * (Math.PI / 180) ** 2
        sum += (10 * piece) / (wide ** 2 * ((x - r) ** 2 + y * y))
      }
      // The site draws it five times as strong. At 1.2 radii, what keeps the edge finite takes 1%.
      expect((VEIL * veilAt(r)) / sum / 5, `${r}`).toBeGreaterThan(0.98)
      expect((VEIL * veilAt(r)) / sum / 5, `${r}`).toBeLessThan(1.001)
    }
  })

  test('is strongest at the edge and almost gone where it ends', () => {
    expect(veilAt(1)).toBeCloseTo(FULL, 9)
    expect(FULL).toBeCloseTo(-Math.log(SOFT), 9)
    expect(veilAt(GLARE_RADII) / FULL).toBeLessThan(0.003)
  })

  test('is stronger the hotter the star', () => {
    expect(shineOf(5772)).toBeCloseTo(1, 9)
    // Planck's law at 555 nm: twice the temperature of the Sun is about ten times the light, half of it a hundredth.
    expect(shineOf(11544)).toBeCloseTo(10.4, 0)
    expect(shineOf(2886)).toBeCloseTo(0.011, 3)
    const lights = STARS.flatMap((s) => physical(s.id)?.light ?? [])
    expect(lights.length).toBeGreaterThan(400)
    const all = lights.map(exposureOf)
    expect(Math.min(...all)).toBeGreaterThan(0.7)
    expect(Math.max(...all)).toBeLessThan(8)
    const [betelgeuse, sirius] = (['star-betelgeuse', 'star-sirius'] as const).map((id) => exposureOf(physical(id)!.light!))
    expect(sirius / betelgeuse).toBeGreaterThan(2)
  })

  test('has the color of the whole disk, for flat stars of the poles and the equator', () => {
    const { color, belt } = physical('star-altair')!.light!
    veilOf({ color, belt, edge: [], kelvin: [] }).forEach((c, i) => {
      expect(c / VEIL).toBeGreaterThan(Math.min(color[i], belt![i]))
      expect(c / VEIL).toBeLessThan(Math.max(color[i], belt![i]))
    })
    const { light } = physical('star-sirius')!
    expect(veilOf(light!)).toEqual(light!.color.map((c) => c * VEIL))
  })
})
