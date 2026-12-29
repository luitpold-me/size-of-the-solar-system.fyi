import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { lookFurther, thingAt } from '../src/addresses.ts'
import { MET, STARS, info, isMet, isStar, type BodyId } from '../src/bodies.ts'
import { Catalog, isNumbered, type CatalogFile } from '../src/catalog.ts'
import estimates from '../src/data/estimates.json' with { type: 'json' }
import { SOURCES, facts, noteOf } from '../src/facts.ts'
import { readView, writeView } from '../src/share.ts'
import type { Curve } from '../src/ephemeris.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { starCurves } from '../src/stars.ts'
import { LY_KM, isPoint, length, physical } from '../src/system.ts'
import { curves, stars, system } from './data.ts'

const file = JSON.parse(readFileSync('src/data/catalog.json', 'utf8')) as CatalogFile
const catalog = new Catalog(file, stars, system)
const SUN_KM = 695700
const TODAY = 9858
const radius = (id: string) => physical(catalog.known(id)!)!.radii![0] / SUN_KM

const sized = [...STARS.map((s) => ({ id: s.id, at: s.at })), ...file.stars.map(([at]) => ({ id: catalog.at(at)!, at }))].filter(({ id }) => physical(id)?.light)
const median = (values: number[]) => values.toSorted((a, b) => a - b)[values.length >> 1]

test('estimated sizes come out as telescopes have measured them', () => {
  // None of these measurements was used here. In radii of the Sun: Bazot 2011 (https://arxiv.org/abs/1209.0217), White 2013 (https://arxiv.org/abs/1305.1934),
  // Baines 2012 (https://arxiv.org/abs/1210.0556), and von Braun 2011 (https://arxiv.org/abs/1102.0237).
  for (const [id, measured] of [['hip-79672', 1.01], ['hip-96895', 1.22], ['hip-96901', 1.12], ['hip-114189', 1.44], ['hip-74995', 0.299]] as const) {
    expect(physical(catalog.known(id)!)!.light!.guess, id).toBe('plain')
    expect(Math.abs(radius(id) / measured - 1), `${id} ${radius(id)}`).toBeLessThan(0.12)
  }
  // Of these, the measured size is shown: Baines 2018 and 2021.
  for (const [id, mas] of [['hip-114855', 2.22], ['hip-73620', 2.147], ['hip-114724', 5.221]] as const) {
    const { light, radii } = physical(catalog.known(id)!)!
    expect(light!.guess, id).toBeUndefined()
    expect(((2 * radii![0]) / length(system.position(id as BodyId, 0)) / Math.PI) * 180 * 3.6e6, id).toBeCloseTo(mas, 1)
  }
})

test('sizes, temperatures, and brightness go together, source by source', () => {
  expect(sized.length).toBeGreaterThan(7000)
  /** How much brighter than a black globe of its size and temperature each star looks, in magnitudes, at the wavelength in the middle of what the eye sees. */
  const green = (kelvin: number) => 1 / (Math.exp(14387.77 / 0.55 / kelvin) - 1)
  const off = new Map<string, number[]>()
  for (const { id, at } of sized) {
    const { radii, light, from } = physical(id)!
    const { kelvin: [kelvin], color: [red, , blue], edge, guess } = light!
    const far = length(system.position(id, 0)) / LY_KM
    const absolute = stars.magnitude[at] / 1000 - 5 * Math.log10(far / PARSEC_LY / 10)
    const expected = 4.81 - 5 * Math.log10(radii![0] / SUN_KM) - 2.5 * Math.log10(green(kelvin) / green(5772))
    if (guess) expect(Math.abs(absolute - expected), id).toBeLessThan(kelvin < 3300 ? 5.5 : kelvin < 4000 ? 4 : 2)
    // Farther out, dust gets in the way. In red dwarfs and giants, molecules do.
    if (guess && far < 400 && kelvin > 4300) for (const key of [from.size!, `heat ${from.heat}`, isMet(id) ? 'numbered' : 'named']) off.set(key, [...(off.get(key) ?? []), absolute - expected])
    // Next to the Sun, at 5,772 K, cool stars are orange and hot ones blue.
    if (kelvin < 5400) expect(red, id).toBeGreaterThan(blue)
    if (kelvin > 6300) expect(red, id).toBeLessThan(blue)
    if (kelvin > 9000) expect(red, id).toBeLessThan(0.6)
    if (kelvin < 4000) expect(blue, id).toBeLessThan(0.55)
    expect(edge.every((x) => x > 0 && x < 1.6), id).toBe(true)
    expect(light!.off! >= (guess ? 0.05 : 0.001) && light!.off! <= 0.3, id).toBe(true)
    // White dwarfs are as small as Earth, and the largest red giants about 1,500 times as wide as the Sun.
    expect(radii![0] > 5000 && radii![0] < 1500 * SUN_KM, id).toBe(true)
  }
  // Sizes that are 20% off for a whole source would move its middle by 0.4.
  for (const key of ['jmmc', 'dr4', 'heat pastel', 'heat dr4', 'heat mcdonald2012', 'named', 'numbered']) {
    expect(off.get(key)!.length, key).toBeGreaterThan(10)
    expect(Math.abs(median(off.get(key)!)), key).toBeLessThan(0.25)
  }
})

test('numbers, names, and sources belong to the right star', () => {
  // From SIMBAD and Wikipedia, December 2026.
  const known: [id: string, name: string, numbers: string, constellation: string, type: string, planets: string | undefined, size: string | undefined, heat: string | undefined][] = [
    ['hip-79672', '18 Scorpii', 'HR 6060, HIP 79672, HD 146233', 'Scorpius', 'G2Va', undefined, 'jmmc', 'pastel'],
    ['hip-114189', 'HR 8799', 'HR 8799, HIP 114189, HD 218396', 'Pegasus', 'A5V', '4', 'jmmc', 'pastel'],
    ['hip-64924', '61 Virginis', 'Gliese 506, HR 5019, HIP 64924, HD 115617', 'Virgo', 'G6V', '3', 'dr4', 'pastel'],
    ['hip-74995', 'Gliese 581', 'Gliese 581, HIP 74995', 'Libra', 'M3', '3', 'neighborSizes', 'pastel'],
    ['hip-27321', 'Beta Pictoris', 'HR 2020, HIP 27321, HD 39060', 'Pictor', 'A5V', '3', 'jmmc', 'pastel'],
    ['hip-5336', 'Mu Cassiopeiae', 'Gliese 53 A, HR 321, HIP 5336, HD 6582', 'Cassiopeia', 'G5Vb', undefined, 'boyajian2012a', 'boyajian2012a'],
    // The two companions of Keid: the white dwarf is the brighter one.
    ['gl-166b', 'Gliese 166 B', 'Gliese 166 B', 'Eridanus', 'DA2.9', undefined, 'neighborSizes', 'neighborSizes'],
    ['gl-166c', 'Gliese 166 C', 'Gliese 166 C', 'Eridanus', 'M4.5', undefined, 'neighborSizes', 'neighborSizes'],
  ]
  for (const [id, name, numbers, constellation, type, planets, size, heat] of known) {
    const star = catalog.known(id)!
    const row = (label: string) => facts(star, TODAY, system, true).find((f) => f.label === label)
    expect([info(star).name, row('In catalogs')?.value, row('Constellation')?.value, row('Spectral type')?.value, row('Known planets')?.value], id).toEqual([name, numbers, constellation, type, planets])
    expect([physical(star)!.from.size, physical(star)!.from.heat], id).toEqual([size, heat])
    expect(row('In catalogs')!.source.includes('neighborSizes'), id).toBe(numbers.includes('Gliese'))
    expect(row('Spectral type')!.source, id).toEqual([numbers.includes('HR') ? 'brightStars' : 'neighborSizes'])
  }
  expect(radius('gl-166b')).toBeCloseTo(0.0138, 3)
  expect(radius('gl-166c')).toBeCloseTo(0.26, 1)
  // Which number of a pair is whose.
  for (const [query, name] of [['gliese 820 a', '61 Cygni A'], ['gliese 820 b', '61 Cygni B'], ['gj 65 a', 'Gliese 65 A'], ['hr 6734', 'Tau Ophiuchi']]) expect(catalog.find(query).map((s) => s.name), query).toEqual([name])
})

test('what the cards say about the tests of the sizes is so', () => {
  // The counts on the card of the stars.
  const guesses = file.stars.map(([at]) => physical(catalog.at(at)!)!.light).filter((light) => light)
  expect(guesses.filter((light) => light!.guess).length).toBe(estimates.others.estimated)
  expect(guesses.filter((light) => !light!.guess).length).toBe(estimates.others.measured)
  for (const { stars: tested, usual, most } of Object.values(estimates.tests)) {
    expect(tested).toBeGreaterThan(15)
    expect(usual).toBeLessThan(0.1)
    expect(most).toBeLessThan(0.16)
  }
  // And those in the docs.
  const all = sized.map(({ id }) => physical(id)!)
  const count = (test: (b: (typeof all)[number]) => unknown) => all.filter(test).length.toLocaleString('en-US')
  const dots = (why: string) => [...STARS.map((s) => s.id), ...file.stars.map(([at]) => catalog.at(at)!)].filter((id) => physical(id)?.dot?.why === why).length
  const [readme, docs] = ['README.md', 'docs/how-it-works.md'].map((path) => readFileSync(path, 'utf8'))
  expect(readme).toContain(`${count((b) => !b.light!.guess)} of them with a measured size and ${count((b) => b.light!.guess)} with an estimated one`)
  for (const text of [
    `${count((b) => !b.light!.guess)} stars are globes because their size has been measured, and ${count((b) => b.light!.guess)} because`,
    ...['jmmc', 'dr4', 'neighborSizes'].map((from, i) => ['does this for {} of', 'For {} others', 'for {} neighbors'][i].replace('{}', count((b) => b.light!.guess && b.from.size === from))),
    `${dots('double')} are two stars or more`, `For ${dots('disagree')}, two sources differ`, `Of ${count((b) => b.light!.guess === 'doubtful')} stars, the JMMC catalog`,
    `nine in ten came out right to within ${Object.values(estimates.tests).map(({ most }) => `${Math.round(most * 100)}%`).join(', ').replace(/, (\S+)$/, ', and $1')}.`,
  ]) expect(docs).toContain(text)
  // A measured size always comes first.
  const measured = JSON.parse(readFileSync('src/data/suns.json', 'utf8')) as Record<string, { radii?: number[] }>
  for (const [id, { radii }] of Object.entries(measured)) if (radii) {
    expect(id in estimates.stars, id).toBe(false)
    expect(physical(id as BodyId)!.light!.guess, id).toBeUndefined()
  }
})

test('every star has one card, under one name', () => {
  const places = [...STARS.map((s) => s.at), ...file.stars.map(([at]) => at)]
  expect(new Set(places).size).toBe(places.length)
  const ids = file.stars.map(([at]) => catalog.at(at)!)
  expect(new Set([...STARS.map((s) => s.id), ...ids]).size).toBe(places.length)
  const names = [...STARS.map((s) => s.name), ...ids.map((id) => info(id).name)]
  expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([])
  // All others have no number in any of the catalogs. They are companions of stars that do.
  const known = Array.from({ length: stars.count }, (_, at) => at).filter((at) => stars.error[at] > 0)
  expect(known.filter((at) => !places.includes(at)).length).toBeLessThan(10)
})

test('a star without a name is found by any of its numbers, and by its letter', () => {
  const found = (query: string) => catalog.find(query).map((s) => s.name)
  for (const query of ['hip 79672', 'HIP79672', 'hr 6060', 'HD 146233', '18 sco', '18 Scorpii']) expect(found(query), query).toEqual(['18 Scorpii'])
  expect(catalog.find('hip 418')).toMatchObject([{ id: 'hip-418', name: 'HR 9110', kind: 'Star, HIP 418' }])
  for (const query of ['gliese 581', 'gj 581', 'gl 581', 'gj581']) expect(found(query), query).toEqual(['Gliese 581'])
  // Those with a name have numbers, too.
  expect(catalog.find('hip 677')).toMatchObject([{ id: 'star-alpheratz', kind: 'Star, HIP 677' }])
  expect(found('hd 48915')).toEqual(['Sirius'])
  // Not the beginning of a longer number, and nothing for a single letter.
  expect(found('hip 7967')).not.toContain('18 Scorpii')
  expect(found('hr')).toEqual([])
  expect(found('')).toEqual([])
  // The brightest first.
  const kappa = catalog.find('kappa')
  expect(kappa.length).toBeGreaterThan(20)
  const magnitudes = kappa.map(({ id }) => stars.magnitude[file.stars.find(([at]) => catalog.at(at) === id)![0]])
  expect(magnitudes).toEqual([...magnitudes].sort((a, b) => a - b))
})

test('a star becomes an object once somebody has met it', () => {
  // Alone in this test: no other one has asked for it.
  const fresh = new Catalog({ ...file, stars: file.stars.map((row) => [...row]) as CatalogFile['stars'] }, stars, system)
  expect(fresh.known('hip-0')).toBeUndefined()
  expect(fresh.known('__proto__')).toBeUndefined()
  expect(fresh.known('star-vega')).toBe('star-vega')
  const id = fresh.known('hip-79672')!
  expect(isStar(id) && isMet(id) && !isMet('star-vega') && !isMet('saturn')).toBe(true)
  const row = (label: string) => facts(id, TODAY, system, true).find((f) => f.label === label)?.value
  // Gaia: 70.7 thousandths of an arcsecond, and a speed of 11.8 km/s toward us or away.
  expect(row('From Earth')).toMatch(/^46\.\d+ light-years/)
  expect(row('Constellation')).toBe('Scorpius')
  expect(row('Estimated diameter')).toMatch(/^1\.3 million km, 0\.97 times the Sun, give or take \d+(\.\d)?%$/)
  expect(row('Diameter')).toBeUndefined()
  expect(info(id).record).toBe('https://simbad.cfa.harvard.edu/simbad/sim-id?Ident=HIP%2079672')
  expect(info(fresh.known('gl-166b')!).record).toBe('https://simbad.cfa.harvard.edu/simbad/sim-id?Ident=GJ%20166%20B')
  expect(row('Speed relative to the Sun')).toMatch(/km\/s/)
  // The numbers and the paths of the moons can arrive in any order.
  const before = system.position(id, TODAY)
  system.take(new Map<string, Curve>([...curves, ...starCurves(stars)]))
  expect(system.position(id, TODAY + 1e-9)).not.toBeUndefined()
  expect(system.position(id, TODAY)).toEqual(before)
  const met = MET.length
  fresh.known(id)
  expect(MET.length).toBe(met)
})

test('cards say what is estimated, what is doubtful, and why some stars stay dots', () => {
  const words = (id: BodyId) => noteOf(id, system).map((n) => n.text).join(' ')
  const kinds = { plain: 0, doubtful: 0, measured: 0, double: 0, eclipses: 0, disagree: 0, none: 0 }
  for (const row of file.stars) {
    const id = catalog.at(row[0])!
    const { light, dot, radii } = physical(id)!
    const kind = light ? light.guess ?? 'measured' : dot?.why ?? 'none'
    if (kinds[kind]++ > 100) continue
    const text = words(id)
    expect(isPoint(id), id).toBe(!radii)
    expect(text.includes('Its size is an estimate'), id).toBe(radii !== undefined && kind !== 'measured')
    expect(text.includes('Its size is true'), id).toBe(kind === 'measured')
    expect(text.includes('Its place is shown, but not its size'), id).toBe(!radii)
    expect(text.includes('may be two stars'), id).toBe(kind === 'doubtful')
    expect(text.includes('really two stars or more'), id).toBe(kind === 'double')
    expect(text.includes('more than 30% apart'), id).toBe(kind === 'disagree')
    for (const note of noteOf(id, system)) for (const source of note.source) expect(source in SOURCES, id).toBe(true)
  }
  const { eclipses, ...others } = kinds
  // Those are only found among the fainter ones.
  expect(eclipses).toBe(0)
  expect(Math.min(...Object.values(others))).toBeGreaterThan(20)
  // Doubles, two that swell and shrink, and one whose estimates are far apart. JMMC says of Denebola that it may be a double.
  const why = (id: string) => physical(id as BodyId)?.dot?.why
  for (const id of ['star-capella', 'star-alhena', 'star-algol', catalog.known('hip-54204')!]) expect(why(id), id).toBe('double')
  for (const id of ['star-pagru', 'star-mira']) expect(isPoint(id as BodyId), id).toBe(true)
  expect(why('star-sadr')).toBe('disagree')
  expect(physical('star-denebola')!.light!.guess).toBe('doubtful')
})

test('links lead to a star without a name', () => {
  lookFurther((address) => {
    const id = catalog.known(address)
    return id && info(id)
  })
  expect(thingAt('hip-79672')?.name).toBe('18 Scorpii')
  expect(thingAt('hip-99999999')).toBeUndefined()
  // Also with capitals, and for those with a name.
  expect(thingAt('HIP-79672')?.name).toBe('18 Scorpii')
  expect(thingAt('hip-677')?.name).toBe('Alpheratz')
  for (const [link, name] of [['hd-146233', '18 Scorpii'], ['hd-358', 'Alpheratz']]) expect(thingAt(link)?.name).toBe(name)
  const link = '#at=hip-68184&view=free&km=5e6&turn=0,20&card=hip-68184'
  expect(readView(link)).toMatchObject({ at: 'hip-68184', card: 'hip-68184' })
  expect(writeView(readView(link)!)).toContain('at=hip-68184')
  expect(readView(link.replaceAll('68184', '99999999'))).toBeNull()
  for (const id of file.stars.map(([at]) => catalog.at(at)!)) if (!isNumbered(`#${id}`) || !isNumbered(`at=sun&card=${id}`)) expect(id).toBe('found in links')
  for (const other of ['#hipparcos', '#at=star-hip', '/hyperion/', '#saturn']) expect(isNumbered(other), other).toBe(false)
})
