import { describe, expect, it } from 'vitest'
import { AGES, MOST_YEARS, flowAt, flown, isAges, trust } from '../src/ages.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { GALACTIC } from '../src/galactic.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { C_KM_S, dot, length, sub } from '../src/system.ts'
import { RANGE } from '../src/time.ts'
import published from './fixtures/flybys.json' with { type: 'json' }

const after = (years: number, place: number[], pace: number[]) => flown(flowAt(years * 365.25), place, pace)

describe('stars over millions of years', () => {
  it('go straight ahead as long as the planets are there, and go on from where they were then', () => {
    const [place, pace] = [[300, -200, 100], [1e-4, 2e-4, -5e-5]]
    expect(flown(flowAt(RANGE.end), place, pace)).toEqual(place.map((x, i) => x + pace[i] * (RANGE.end / 365.25)))
    for (const edge of [RANGE.start, RANGE.end]) {
      const [here, there] = [edge, edge + Math.sign(edge)].map((t) => flown(flowAt(t), place, pace))
      // In that day, it moves by less than a millionth of a light-year.
      expect(length(sub(here, there))).toBeLessThan(1e-5)
    }
    expect([RANGE.start, 0, RANGE.end].some(isAges)).toBe(false)
    expect([AGES.start, RANGE.start - 1, RANGE.end + 1, AGES.end].every(isAges)).toBe(true)
  })

  it('pass the Sun when and where others have calculated it, from the same measurements', () => {
    expect(published.length).toBe(12)
    for (const { id, place, pace, ly, error, years } of published) {
      let [least, when] = [Infinity, 0]
      for (let share = 0.7; share < 1.3; share += 1e-4) {
        const away = length(after(years * share, place, pace))
        if (away < least) [least, when] = [away, years * share]
      }
      // The error of the measurement, and what another model of the Milky Way changes.
      expect(Math.abs(least - ly), `${id}: ${least} instead of ${ly} light-years`).toBeLessThan(error + 0.1)
      // Their speeds are those at the closest point, and rounded.
      expect(Math.abs(when / years - 1), `${id}: after ${when} years`).toBeLessThan(0.02)
    }
  })

  it('go where a whole model of the Milky Way takes them', () => {
    // MWPotential2014 of Bovy 2015, https://arxiv.org/abs/1412.3451: a bulge, a disk, and a halo, with the Sun 8,000 parsecs from the center at 220 km/s.
    const [SUN, SPEED] = [8, 220]
    /** Thousands of parsecs in a million years for 1 km/s. */
    const KM = 1.0227121650537077e-3
    const disk = (r: number, z: number) => { const s = Math.hypot(z, 0.28); const d = (r * r + (3 + s) ** 2) ** 1.5; return [1 / d, (3 + s) / s / d] }
    const halo = (r: number) => (Math.log(1 + r / 16) - r / (16 + r)) / r ** 3
    const inside = [0]
    for (let i = 1; i <= 4000; i++) inside.push(inside[i - 1] + ((i - 0.5) / 100) ** 0.2 * Math.exp(-(((i - 0.5) / 190) ** 2)) / 100)
    const bulge = (r: number) => inside[Math.round(r * 100)] / r ** 3
    const parts = [0.6 / disk(SUN, 0)[0], 0.35 / halo(SUN), 0.05 / bulge(SUN)].map((x) => x * (SPEED / SUN) ** 2 * KM ** 2)
    const pull = ([x, y, z]: Vec3): Vec3 => {
      const [r, s] = [Math.hypot(x, y), Math.hypot(x, y, z)]
      const [flat, up] = disk(r, z)
      const round = parts[1] * halo(s) + parts[2] * bulge(s)
      return [-(parts[0] * flat + round) * x, -(parts[0] * flat + round) * y, -(parts[0] * up + round) * z]
    }
    const orbit = (place: Vec3, speed: Vec3, my: number) => {
      const [p, v, h] = [[...place] as Vec3, speed.map((x) => x * KM) as Vec3, my / 2000]
      let a = pull(p)
      for (let i = 0; i < 2000; i++) {
        for (let k = 0; k < 3; k++) { v[k] += (a[k] * h) / 2; p[k] += v[k] * h }
        a = pull(p)
        for (let k = 0; k < 3; k++) v[k] += (a[k] * h) / 2
      }
      return p
    }
    // Away from the center, along with the turning, and north. The Sun moves on its own, too: Schönrich 2010, https://arxiv.org/abs/0912.3693.
    const axes = [GALACTIC[0].map((x) => -x), GALACTIC[1], GALACTIC[2]] as unknown as Vec3[]
    const [sun, sunSpeed]: Vec3[] = [[SUN, 0, 0.0208], [-11.1, SPEED + 12.24, 7.25]]
    const LY = 1000 * PARSEC_LY
    // The two know the Milky Way by different numbers, and only close to the Sun does its pull change evenly. Toward the poles it changes most. Straight lines would miss by up to 34 light-years at 500.
    for (const my of [1.28, 5, -5]) for (const [away, most] of [[60, 0.01], [500, 0.015], [1500, 0.04]]) for (const way of [[0, 0, 1], [0, 0, -1], [1, 0.2, 0.1], [-0.3, 1, -0.2], [0.1, -0.4, 1], [-0.6, -0.6, -0.5]] as Vec3[]) for (const speed of [[-30, 10, 8], [25, -40, -15]] as Vec3[]) {
      const place = way.map((x) => (x / length(way)) * away) as Vec3
      const star = orbit(sun.map((x, k) => x + place[k] / LY) as Vec3, sunSpeed.map((x, k) => x + speed[k]) as Vec3, my)
      const truth = sub(star, orbit(sun, sunSpeed, my)).map((x) => x * LY) as Vec3
      const flat = (v: Vec3) => [0, 1, 2].map((i) => axes.reduce((sum, axis, k) => sum + axis[i] * v[k], 0)) as Vec3
      const mine = after(my * 1e6, flat(place), flat(speed.map((x) => x / C_KM_S) as Vec3))
      expect(length(sub(axes.map((axis) => dot(axis, mine)) as Vec3, truth)), `${away} light-years away, ${my} million years`).toBeLessThan(most * Math.max(away, length(truth)))
    }
  })

  it('go once the error of their way is too large', () => {
    // 100 light-years off after a million years.
    const off = 1e-4
    expect(trust(off, 0, 10)).toBe(1)
    expect(trust(off, 1e6, 1000)).toBe(1)
    expect(trust(off, 1e6, 100 / 0.3)).toBeCloseTo(0.5)
    expect(trust(off, -1e6, 200)).toBe(0)
    expect(MOST_YEARS).toBe(5e6)
  })
})
