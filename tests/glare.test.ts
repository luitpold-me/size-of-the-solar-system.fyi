import { describe, expect, test } from 'vitest'
import { STARS } from '../src/bodies.ts'
import { STRONGER, VEIL, exposureOf, shineOf, veilOf } from '../src/glare.ts'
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
      // That the shader draws this logarithm is for the browser tests to show.
      expect((VEIL * Math.log(r ** 2 / (r ** 2 - 1))) / sum / STRONGER, `${r}`).toBeCloseTo(1, 2)
    }
  })

  test('counts that the disk is darker toward its edge', () => {
    const { color, edge, kelvin } = physical('star-betelgeuse')!.light!
    veilOf({ color, edge, kelvin }).forEach((c, i) => {
      let [sum, all] = [0, 0]
      for (let r = 0.0005; r < 1; r += 0.001) sum += r * (1 - r * r) ** (edge[i] / 2), all += r
      expect(c / VEIL / color[i]).toBeCloseTo(sum / all, 3)
    })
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
    // As if they were equally bright all over.
    const edge = [0, 0, 0]
    veilOf({ color, belt, edge, kelvin: [] }).forEach((c, i) => {
      expect(c / VEIL).toBeGreaterThan(Math.min(color[i], belt![i]))
      expect(c / VEIL).toBeLessThan(Math.max(color[i], belt![i]))
    })
    const { light } = physical('star-sirius')!
    expect(veilOf({ ...light!, edge })).toEqual(light!.color.map((c) => c * VEIL))
  })
})
