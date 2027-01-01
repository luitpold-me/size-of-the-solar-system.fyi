import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { STARS, type BodyId } from '../src/bodies.ts'
import { borderOf } from '../src/borders.ts'
import { SOURCES } from '../src/facts.ts'
import { BASICS, GUIDES } from '../src/guides.ts'
import { momentsOf } from '../src/moments.ts'
import { DIPPER, FIGURES, figureOf, shapeOf, sunIn } from '../src/figures.ts'
import { cross } from '../src/elements.ts'
import { AU_KM, dot, physical, radiusOf, unit } from '../src/system.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { vistaOf } from '../src/vistas.ts'
import { stars, system } from './data.ts'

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
      const data = borderOf(s.about) || figureOf(s.about) || vistaOf(s.about) ? RANGE : system.span(s.about as BodyId)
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

test('the tour of the controls points at some that are there, with a text for a mouse and one for fingers', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  for (const s of BASICS.stops) {
    for (const [, id, mode] of s.points?.matchAll(/#([\w-]+)|\[data-mode="(\w+)"\]/g) ?? []) expect(page, s.title).toContain(id ? `id="${id}"` : `data-mode="${mode}"`)
    for (const touch of [true, false]) {
      const text = s.text(system, at('2026-12-26T00:00'), touch)
      expect(text, s.title).toMatch(/^[A-Z].*[.]$/)
      expect(text.length, s.title).toBeLessThan(170)
      expect(text, s.title).not.toMatch(touch ? /scroll|W, A/i : /pinch|finger|tap/i)
    }
  }
  // It begins with the view that everybody has at first, shows the map and the sizes, and points at all that is in the bar.
  expect(BASICS.stops[0].mode).toBe('free')
  for (const mode of ['top', 'row']) expect(BASICS.stops.some((s) => s.mode === mode), mode).toBe(true)
  const [, bar] = /<div id="bar"[^>]*>([\s\S]*?)<\/div>/.exec(page)!
  const buttons = [...bar.matchAll(/<button id="([\w-]+)"/g)].map(([, id]) => id)
  expect(buttons).toHaveLength(4)
  for (const id of buttons) expect(BASICS.stops.some((s) => s.points?.includes(`#${id}`)), id).toBe(true)
})

test('texts leave out what has not happened yet', () => {
  const cases: [string, string, RegExp, string, string][] = [
    ['planets', 'Neptune', /only once/, '2011-07-01T00:00', '2011-08-01T00:00'],
    ['planets', 'Pluto', /dwarf planet/, '2006-08-01T00:00', '2006-09-01T00:00'],
    ['planets', 'Pluto', /New Horizons/, '2015-07-01T00:00', '2015-08-01T00:00'],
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
  // Pluto was closer to the Sun than Neptune from February 7, 1979, to February 11, 1999, says Wikipedia.
  for (const [date, inside] of [['1979-02-06', false], ['1979-02-09', true], ['1999-02-09', true], ['1999-02-13', false], ['2026-06-01', false]] as const) {
    expect(/closer to the Sun than Neptune/.test(stop('planets', 'Pluto').text(system, at(`${date}T00:00`))), date).toBe(inside)
  }
  // Nobody knows what will be found or launched one day.
  for (const title of ['Earth', 'Pluto']) {
    expect(stop('planets', title).text(system, at('2026-06-01T00:00'))).toMatch(/so far/)
    expect(stop('planets', title).text(system, at('2095-01-01T00:00'))).not.toMatch(/so far/)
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

  // Seen from the side: how far each orbit is tilted to that of Earth, and that all planets go the same way around.
  const ways = (['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const).map((id) => unit(cross(system.position(id, t), system.position(id, t + 1))))
  const tilts = ways.map((way) => (Math.acos(Math.min(1, dot(way, ways[2]))) * 180) / Math.PI)
  expect(Math.max(...tilts)).toBeLessThan(7.1)
  for (const date of ['1950-06-01T00:00', '2026-06-01T00:00', '2099-06-01T00:00'].map(at)) {
    const way = unit(cross(system.position('pluto', date), system.position('pluto', date + 30)))
    expect(stop('size', 'Up and').text(system, date)).toContain(`Pluto, tilted by ${Math.round((Math.acos(dot(way, ways[2])) * 180) / Math.PI)}°`)
  }
  for (const way of ways) expect(way[2]).toBeGreaterThan(0.99)

  // Voyager 1 moves away by 3.57 au a year, and was 163 au from the Sun in 2024.
  const wait = Number(stop('size', 'The Oort').text(system, t).match(/at least (\d+) more years/)![1])
  expect(wait).toBeLessThanOrEqual((2000 - 170) / 3.57)
  expect(wait).toBeGreaterThan(400)

  // NASA's plot of the speed of Voyager 2: 10 to 20 km/s at Jupiter, about 16 to 20 at Saturn.
  expect(stop('voyager', 'Jupiter').text(system, t)).toContain('from 10 to 20 km/s')
  expect(stop('voyager', 'Saturn').text(system, t)).toContain('from 16 to 20 km/s')
})

test('what the visit to the planets says about each is right', () => {
  const { stops } = GUIDES.find((g) => g.id === 'planets')!
  expect(stops.map((s) => s.about)).toEqual(['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'])
  const t = at('2026-06-01T00:00')
  const says = (title: string) => stop('planets', title).text(system, t)
  // Minutes of light from the nearest and farthest point of each orbit, from the planetary fact sheets of NASA, in millions of km.
  const REACH: Record<string, [number, number]> = {
    Mercury: [46, 69.818], Venus: [107.48, 108.941], Earth: [147.095, 152.1], Mars: [206.65, 249.261], Jupiter: [740.595, 816.363],
    Saturn: [1357.554, 1506.527], Uranus: [2732.696, 3001.39], Neptune: [4471.05, 4558.857], Pluto: [4434.987, 7304.326],
  }
  for (const [name, [near, far]] of Object.entries(REACH)) {
    const [, h, min, s] = says(name).match(/(?:(\d+) h )?(\d+) min(?: (\d+) s)?/)!
    const minutes = Number(h ?? 0) * 60 + Number(min) + Number(s ?? 0) / 60
    expect(minutes, name).toBeGreaterThan((near * 1e6) / 299792.458 / 60 - 1)
    expect(minutes, name).toBeLessThan((far * 1e6) / 299792.458 / 60 + 1)
  }
  // Masses from the same sheets, in 10^24 kg.
  const [jupiter, others] = [1898.13, 0.3301 + 4.8673 + 5.9722 + 0.64169 + 568.32 + 86.811 + 102.409]
  expect(says('Jupiter')).toContain(`has ${(jupiter / others).toFixed(1)} times as much mass`)
  const share = Math.floor((1988400 / (1988400 + jupiter + others)) * 1000) / 10
  expect(says('The Sun')).toContain(`more than ${share}% of all the mass`)
  // From sunrise to sunrise, a planet turns once more than its rotation and its way around the Sun cancel out.
  const [spin, year] = [physical('mercury')!.spinDays!, physical('mercury')!.orbitDays!]
  const sunrise = 1 / (1 / spin - 1 / year)
  expect(says('Mercury')).toContain(`${Math.round(sunrise)} Earth days`)
  expect(sunrise / year).toBeCloseTo(2, 2)
  const planets = stops.map((s) => s.about as BodyId).filter((id) => id !== 'sun' && id !== 'pluto')
  for (const id of planets.filter((id) => id !== 'jupiter')) expect(Math.abs(physical(id)!.spinDays!), id).toBeGreaterThan(physical('jupiter')!.spinDays!)
  expect(Math.ceil(physical('jupiter')!.spinDays! * 24)).toBe(10)
  expect(says('Jupiter')).toContain('in less than ten hours')
  expect(Math.min(...planets.map(radiusOf))).toBe(radiusOf('mercury'))
  expect(Math.max(...planets.map(radiusOf))).toBe(radiusOf('jupiter'))
  expect(radiusOf('pluto')).toBeLessThan(radiusOf('moon'))
  expect(radiusOf('mars') / radiusOf('earth')).toBeCloseTo(0.53, 2)
  const uranus = physical('uranus')!.orbitDays! / 365.25
  expect(says('Uranus')).toContain(`needs ${Math.round(uranus)} years`)
  expect(says('Uranus')).toContain(`about ${Math.round(uranus / 2)} years of light, and then ${Math.round(uranus / 2)} years of night`)
  // Wikipedia: water covers 70.8% of Earth, and Olympus Mons is 21.287 km high, Mount Everest 8.849.
  expect(says('Earth')).toContain(`covers ${Math.round(70.8)}% of it`)
  expect(says('Mars')).toContain(`more than ${Math.floor(21.287)} km high, over twice`)
  expect(21.287 / 8.849).toBeGreaterThan(2)
  // The A ring ends 136,780 km from the center, says the NASA fact sheet of Saturn's rings.
  expect(says('Saturn')).toContain(`are ${Math.round((2 * 136780) / 1000)},000 km wide, but only about 5 to 30 m thick`)
  expect(says('Venus')).toContain('about 460 °C')
  // Neptune was back where it had been found on July 12, 2011, as Space.com wrote on that day, and will not be a second time before 2100.
  const [found, once] = [at('1846-09-23T22:00'), physical('neptune')!.orbitDays!]
  expect(Math.abs(found + once - at('2011-07-12T22:27'))).toBeLessThan(10)
  expect(found + 2 * once).toBeGreaterThan(RANGE.end)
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

test('the Sun is in front of 13 constellations, one after the other', () => {
  // First days in 2026 for the borders in the catalog VI/49 of the CDS and the Sun's place from the formulas of Meeus, chapter 25.
  const FIRST: Record<string, string> = {
    cap: '01-20', aqr: '02-16', psc: '03-12', ari: '04-19', tau: '05-14', gem: '06-21', cnc: '07-21', leo: '08-11', vir: '09-17', lib: '10-31', sco: '11-23', oph: '11-30', sgr: '12-18',
  }
  expect(FIGURES.filter((f) => f.sun).map((f) => f.id.slice(7)).sort()).toEqual(Object.keys(FIRST).sort())
  let last: number | null = null
  for (const [id, day] of Object.entries(FIRST)) {
    const [from, to] = sunIn(figureOf(`figure-${id}`)!, at(`2026-${day}T12:00`), system)!
    expect(Math.abs(from - at(`2026-${day}T12:00`)), id).toBeLessThan(0.6)
    if (last !== null) expect(from, id).toBeCloseTo(last, 1)
    last = to
  }
  // At the edges of our dates there may be no answer, but never a wrong one: a year earlier or later it is the same day of the year.
  for (const [t, inside] of [[RANGE.start, 365.25], [RANGE.end, -365.25]]) for (const f of FIGURES) {
    const [there, then] = [sunIn(f, t, system), sunIn(f, t + inside, system)]
    there?.forEach((x, i) => expect(Math.abs(((x - then![i] + 547.9) % 365.25) - 182.6), f.name).toBeLessThan(1.5))
  }
})

test('wherever a tour is about the Big Dipper, it stands out, and nothing else does', () => {
  for (const { stops } of GUIDES) for (const s of stops) {
    expect(Boolean(s.part), s.title).toBe(s.about === 'figure-uma')
    if (s.part) expect(s.stars, s.title).toEqual(DIPPER)
  }
})

test('what the tour through the constellations says about the stars is right', () => {
  const t = at('2026-06-01T00:00')
  // Light-years from Wikipedia: Regulus 79, the Big Dipper group 80, Rigel 860 to 1,200. Betelgeuse is explained in accuracy.test.ts.
  expect(stop('constellations', 'Leo').text(system, t)).toMatch(/Regulus is 79 light-years away, and Eta Leonis 1,\d00\./)
  expect(stop('constellations', 'The Big Dipper').text(system, t)).toContain('about 80 light-years from us')
  const orion = stop('constellations', 'Orion from the side').text(system, t).match(/Betelgeuse is about (\d+) light-years away, Rigel ([\d,]+), and Siguai, .* about ([\d,]+)\./)!
  const [betelgeuse, rigel, siguai] = orion.slice(1).map((x) => Number(x.replace(',', '')))
  expect(betelgeuse).toBe(720)
  expect(rigel).toBeGreaterThan(860)
  expect(rigel).toBeLessThan(1200)
  // It belongs to Gemini OB1, a group of stars about 2,000 parsecs away.
  expect(Math.abs(siguai / 6500 - 1)).toBeLessThan(0.15)
  // "One star is left out."
  const { stars: all, ...rest } = figureOf('figure-ori')!
  expect(all.length - shapeOf({ ...rest, stars: all }, stars).away.length).toBe(1)
  // Whichever stars the texts name have their names on the screen.
  for (const s of GUIDES.find((g) => g.id === 'constellations')!.stops) {
    const named = STARS.filter(({ name }) => new RegExp(`\\b${name}\\b`).test(s.text(system, t))).map(({ id }) => id)
    expect(s.stars ?? [], s.title).toEqual(expect.arrayContaining(named))
    if (s.stars) expect(named.length, s.title).toBeGreaterThan(1)
  }

  const seen = Array.from({ length: stars.count }, (_, i) => i).filter((i) => stars.look[i * 2] <= 6500)
  const near = seen.filter((i) => Math.hypot(...stars.place.subarray(i * 3, i * 3 + 3)) < 4000)
  expect(near.length / seen.length).toBeCloseTo(0.97, 2)
})
