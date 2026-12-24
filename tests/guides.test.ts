import { expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { borderOf } from '../src/borders.ts'
import { SOURCES } from '../src/facts.ts'
import { GUIDES } from '../src/guides.ts'
import { momentsOf } from '../src/moments.ts'
import { AU_KM, physical, radiusOf } from '../src/system.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const at = (date: string) => fromUnix(Date.parse(`${date}Z`) / 1000)
const stop = (guide: string, title: string) => GUIDES.find((g) => g.id === guide)!.stops.find((s) => s.title.startsWith(title))!

test('every stop has something to show, a text, and sources', () => {
  for (const g of GUIDES) {
    for (const s of g.stops) {
      const name = `${g.name}, ${s.title}`
      for (const id of s.source) expect(SOURCES[id], name).toBeDefined()
      expect(s.source.length, name).toBeGreaterThan(0)
      if (g.probe) expect(momentsOf(g.probe, system).filter((m) => m.near === s.passes), name).toHaveLength(1)
      // A card may stay open while somebody goes through all of time.
      const data = borderOf(s.about) ? RANGE : system.span(s.about as BodyId)
      const span = { start: Math.max(data.start, RANGE.start), end: Math.min(data.end, RANGE.end) }
      for (let i = 0; i <= 40; i++) {
        const t = span.start + ((span.end - span.start) * i) / 40
        const text = s.text(system, t)
        expect(text, name).toMatch(/^[A-Z].*[.]$/)
        expect(text, name).not.toMatch(/NaN|undefined|Infinity|null| -\d/)
        // More would not fit beside the view of a phone.
        expect(text.length, name).toBeLessThan(330)
      }
    }
  }
})

test('texts leave out what has not happened yet', () => {
  const cases: [string, string, RegExp, string, string][] = [
    ['size', 'Earth and', /four people/, '2026-03-01T00:00', '2026-05-01T00:00'],
    ['size', 'Voyager 1', /Since 1998/, '1998-01-01T00:00', '1998-04-01T00:00'],
    ['size', 'The heliosphere', /Voyager 1/, '2012-08-01T00:00', '2012-09-01T00:00'],
    ['moons', 'Europa', /Clipper/, '2024-10-01T00:00', '2024-11-01T00:00'],
    ['moons', 'Enceladus', /Cassini/, '2008-03-01T00:00', '2008-04-01T00:00'],
    ['moons', 'Titan', /Huygens/, '2005-01-01T00:00', '2005-02-01T00:00'],
  ]
  for (const [guide, title, words, before, after] of cases) {
    expect(stop(guide, title).text(system, at(before)), title).not.toMatch(words)
    expect(stop(guide, title).text(system, at(after)), title).toMatch(words)
  }
  // And nobody knows for how long Voyager 1 will stay ahead.
  expect(stop('size', 'Voyager 1').text(system, at('2095-01-01T00:00'))).not.toMatch(/Since 1998/)
})

test('the numbers in the texts are right', () => {
  const t = at('2026-06-01T00:00')
  // Mean values from the fact sheets of NASA, for a day on which the Moon is near neither end of its orbit.
  const moon = stop('size', 'Earth and').text(system, t)
  expect(moon).toMatch(/^The Moon is \d{3},\d{3} km away\. About (2[6-9]|3[0-2]) Earths/)
  expect(stop('size', 'The Sun').text(system, t)).toMatch(/is (3[6-9]\d|4[01]\d) times as far away as the Moon\. Its light needs 8 min \d+ s .* 109 Earths/)
  expect(stop('size', 'Jupiter').text(system, t)).toMatch(/is 5\.\d times as far/)

  // The share of the disk inside the orbit of Neptune, from published radii and distances.
  const radii = [695700, 2439.7, 6051.8, 6371, 3389.5, 69911, 58232, 25362, 24622]
  const share = (30.07 * AU_KM) ** 2 / radii.reduce((sum, r) => sum + r * r, 0)
  const said = Number(stop('size', 'Neptune').text(system, t).match(/one part in (\d+) million/)![1])
  expect(said / (share / 1e6)).toBeCloseTo(1, 1)

  // Voyager 1 moves away by 3.57 au a year, and was 163 au from the Sun in 2024.
  const wait = Number(stop('size', 'The Oort').text(system, t).match(/at least (\d+) more years/)![1])
  expect(wait).toBeLessThanOrEqual((2000 - 170) / 3.57)
  expect(wait).toBeGreaterThan(400)

  // NASA's plot of the speed of Voyager 2: 10 to 20 km/s at Jupiter, about 16 to 20 at Saturn.
  expect(stop('voyager', 'Jupiter').text(system, t)).toContain('from 10 to 20 km/s')
  expect(stop('voyager', 'Saturn').text(system, t)).toContain('from 16 to 20 km/s')
})

test('what the texts compare is so', () => {
  expect(radiusOf('ganymede')).toBeGreaterThan(radiusOf('mercury'))
  expect(radiusOf('charon') / radiusOf('pluto')).toBeCloseTo(0.5, 1)
  expect(Math.max(...physical('phobos')!.radii!) * 2).toBeCloseTo(26, 0)
  const passes = momentsOf('voyager2', system).filter((m) => m.within)
  expect(Math.min(...passes.map((m) => m.within!))).toBe(passes.find((m) => m.near === 'neptune')!.within)
  // On February 17, 1998, Voyager 1 overtook Pioneer 10. Of the others, none was ever as far away.
  const lead = (t: number) => system.distance('voyager1', 'sun', t) - Math.max(...(['pioneer10', 'pioneer11', 'voyager2'] as const).map((id) => system.distance(id, 'sun', t)))
  expect(lead(at('1998-01-17T00:00'))).toBeLessThan(0)
  for (let t = at('1998-03-17T00:00'); t < at('2049-12-01T00:00'); t += 100) expect(lead(t)).toBeGreaterThan(0)
  // It left the heliosphere far below the plane of the planets.
  expect(system.position('voyager2', at('2018-11-05T00:00'))[2] / AU_KM).toBeLessThan(-50)
})
