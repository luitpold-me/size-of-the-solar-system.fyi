import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { MOST_YEARS, flowAt, flown, trust } from '../src/ages.ts'
import { STARS } from '../src/bodies.ts'
import index from '../src/data/faint.json' with { type: 'json' }
import data from '../src/data/moments.json' with { type: 'json' }
import type { Vec3 } from '../src/ephemeris.ts'
import { brightestAt, epochsOf, reignAt } from '../src/epochs.ts'
import { DETAILS, FLAGS, TILE, doubtOf, readColumns } from '../src/faint-files.ts'
import { unpackPaces, unpackTile, type Moments } from '../src/faint.ts'
import { Straight, wayOf } from '../src/stars.ts'
import { C_KM_S, LY_KM, length } from '../src/system.ts'
import { SOON, placeOf, whenIs, yearsAt } from '../src/timeline.ts'
import { stars, system } from './data.ts'

const read = (name: string) => new Uint8Array(gunzipSync(readFileSync(`src/data/faint/${name}.bin`))).buffer
const moments = data as unknown as Moments
const [naked, faint] = [unpackPaces(read('naked')), unpackPaces(read('motion'))]
const nameOf = (star: number) => STARS.find((s) => s.at === star)?.name ?? ''
const numberOf = (name: string) => STARS.find((s) => s.name === name)!.at
const three = (list: ArrayLike<number>, i: number): Vec3 => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]]
/** Light-years from the Sun, by its number, so many years from now. */
function away(star: number, years: number) {
  const i = star - stars.count
  const [place, pace] = i < 0 ? [three(stars.place, star), three(naked.pace, star)] : [three(unpackTile(read(`tile-${Math.floor(i / TILE)}`)).table.place, i % TILE), three(faint.pace, i)]
  return length(flown(flowAt(years * 365.25), place, pace.map((x) => (x * 0.02) / C_KM_S)))
}

describe('speeds for the travel through time', () => {
  it('are there for every star, and the same as on the cards, where those know them well', () => {
    expect(naked.doubt).toHaveLength(stars.count)
    expect(faint.doubt).toHaveLength(index.count)
    for (const key of [0, 100, index.first.length - 1]) {
      const file = read(`tile-${key}`)
      const [{ table }, { flags }] = [unpackTile(file), readColumns(DETAILS, file)]
      for (let i = 0; i < table.count; i++) {
        if (flags[i] & FLAGS.across) continue
        const [rough, fine] = [three(table.way, i), three(faint.pace, key * TILE + i)]
        // Fiftieths of a km/s. The tiles have whole numbers, and the steps of the others are as fine as each speed is known.
        expect(Math.max(...rough.map((x, k) => Math.abs(x - fine[k]))), `${key} ${i}`).toBeLessThan(1 + 50 * doubtOf(faint.doubt[key * TILE + i]) + length(rough) / 1000)
      }
    }
  })

  it('are those from the ground where Gaia sees nothing but glare, and no relics for white dwarfs', () => {
    const toward = (name: string) => { const [p, v] = [three(stars.place, numberOf(name)), three(naked.pace, numberOf(name))]; return p.reduce((sum, x, k) => sum + x * v[k], 0) / length(p) / 50 }
    // Gontcharov 2006, https://arxiv.org/abs/1606.08053
    for (const [name, speed] of [['Capella', 29.5], ['Aldebaran', 54.2], ['Canopus', 20.3]] as const) expect(toward(name), name).toBeCloseTo(speed, 0)
    // Old catalogs have 263 km/s.
    expect(Math.abs(toward('Van Maanen’s Star'))).toBeLessThan(5)
    expect(trust(doubtOf(naked.doubt[numberOf('Van Maanen’s Star')]) / C_KM_S, 1e6, away(numberOf('Van Maanen’s Star'), 1e6))).toBe(0)
  })

  it('move the curve of a star, but not what its card says', () => {
    const at = numberOf('Capella')
    const [before, after] = [wayOf('star-capella', at, stars), wayOf('star-capella', at, { ...stars, pace: naked.pace })]
    expect(after).toBeInstanceOf(Straight)
    expect(after.kmPerSecond).toBe(before.kmPerSecond)
    const t = -200_000 * 365.25
    expect(length(after.position(t)) / LY_KM).toBeCloseTo(away(at, -200_000), 0)
    expect(Math.abs(length(before.position(t)) - length(after.position(t))) / LY_KM).toBeGreaterThan(3)
    // Pairs are only a point by then, and the center of the galaxy has no place at all.
    expect(system.position('star-siriusb', t)).toEqual(system.position('star-sirius', t))
    expect(system.exists('sgra', t)).toBe(false)
    expect(system.exists('earth', t)).toBe(false)
    expect(() => system.position('earth', t)).toThrow(RangeError)
  })
})

describe('moments', () => {
  it('are where the stars are', () => {
    for (const [star, years, ly] of moments.passes) {
      expect(away(star, years), `${star}`).toBeCloseTo(ly, 1)
      for (const aside of [-20_000, 20_000]) expect(away(star, years + aside), `${star}`).toBeGreaterThan(ly)
    }
    for (const list of [moments.passes, moments.peaks]) expect(list.map(([, years]) => years)).toEqual(list.map(([, years]) => years).toSorted((a, b) => a - b))
    // Gliese 710: 0.172 light-years in https://arxiv.org/abs/2206.11047, and 0.170 in de la Fuente Marcos 2022.
    const closest = moments.passes.reduce((a, b) => (b[2] < a[2] ? b : a))
    expect(moments.names[closest[0]]).toBe('Gliese 710')
    expect(closest[1] / 1e6).toBeCloseTo(1.29, 1)
    expect(Math.abs(closest[2] - 0.17)).toBeLessThan(0.02)
  })

  it('leave open what nobody knows', () => {
    // It passed closer than Gliese 710 by the third release of Gaia, and at 2 light-years by the fourth.
    expect(Object.values(moments.names)).not.toContain('HD 7977')
    const open = moments.brightest.filter(([, star]) => star < 0)
    expect(open.length).toBeGreaterThan(0)
    expect(brightestAt(moments, open[0][0])).toBe(-1)
    expect(moments.brightest.every(([, star], i, all) => !i || star !== all[i - 1][1])).toBe(true)
  })

  it('have the brightest stars of others, who have calculated them from older measurements', () => {
    // Tomkin 1998, as https://en.wikipedia.org/wiki/Historical_brightest_stars has it: when each is at its best, and its magnitude.
    for (const [name, years, magnitude] of [['Adhara', -4_700_000, -3.99], ['Aldebaran', -320_000, -1.54], ['Sirius', 60_000, -1.68], ['Eltanin', 1_550_000, -1.39]] as const) {
      const peak = moments.peaks.find(([star]) => star === numberOf(name))!
      expect(Math.abs(peak[1] - years) / Math.max(1e5, Math.abs(years)), name).toBeLessThan(0.1)
      expect(Math.abs(peak[2] - magnitude), name).toBeLessThan(0.5)
    }
    for (const [name, years] of [['Capella', -200_000], ['Canopus', -150_000], ['Canopus', -600_000], ['Sirius', 0], ['Vega', 300_000], ['Canopus', 700_000]] as const) {
      expect(nameOf(brightestAt(moments, years)), `${years}`).toBe(name)
    }
    expect(brightestAt(moments, -MOST_YEARS)).toBe(moments.brightest[0][1])
    // Sirius for 270,000 years in all, wherever in between one asks, and the last one until the end of the line.
    expect([-50_000, 0, 150_000].map((years) => reignAt(moments, years))).toEqual([270_000, 270_000, 270_000])
    expect(reignAt(moments, MOST_YEARS)).toBe(MOST_YEARS - moments.brightest.at(-1)![0])
  })

  it('are said in one sentence each', () => {
    const epochs = epochsOf(moments, nameOf)
    expect(epochs).toHaveLength(moments.passes.length + moments.peaks.length)
    expect(epochs.map((e) => e.years)).toEqual(epochs.map((e) => e.years).toSorted((a, b) => a - b))
    for (const { says } of epochs) expect(says).toMatch(/^[A-Z].*\d.*\.$|^[A-Z].* about as bright as Sirius today\.$/)
    expect(epochs.filter(({ says }) => says.includes('the closest flyby')).map(({ name }) => name)).toEqual(['Gliese 710'])
    expect(epochs.find((e) => e.name === 'Sirius')!.says).toBe('Sirius is the brightest star in the sky, 1.2 times as bright as today.')
  })
})

describe('the line of years', () => {
  it('has more room close to today, and leads back to the same year', () => {
    expect([-MOST_YEARS, 0, MOST_YEARS].map(placeOf)).toEqual([-1, 0, 1])
    for (const years of [-4.2e6, -1000, 36_000, 1_279_000]) expect(yearsAt(placeOf(years))).toBeCloseTo(years, 3)
    expect(placeOf(100_000)).toBeGreaterThan(0.1)
  })

  it('says years as people do', () => {
    expect(SOON).toBeLessThan(2100 - 2050)
    expect([0, SOON - 1, -36_000, 1_279_000, -999_600, 5e6, 82_345].map(whenIs)).toEqual(['Today', 'Today', '36,000 years ago', '1.28 million years from now', '1 million years ago', '5 million years from now', '82,300 years from now'])
  })
})
