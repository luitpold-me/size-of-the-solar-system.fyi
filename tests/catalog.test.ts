import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { lookFurther, thingAt } from '../src/addresses.ts'
import { MET, STARS, info, isMet, isStar, type BodyId } from '../src/bodies.ts'
import { Catalog, isNumbered, type CatalogFile } from '../src/catalog.ts'
import estimates from '../src/data/estimates.json' with { type: 'json' }
import { SOURCES, facts, noteOf } from '../src/facts.ts'
import { readView, writeView } from '../src/share.ts'
import { PARSEC_LY } from '../src/star-files.ts'
import { LY_KM, isPoint, length, physical } from '../src/system.ts'
import { stars, system } from './data.ts'

const file = JSON.parse(readFileSync('src/data/catalog.json', 'utf8')) as CatalogFile
const catalog = new Catalog(file, stars, system)
const SUN_KM = 695700
const TODAY = 9858
const radius = (id: string) => physical(catalog.known(id)!)!.radii![0] / SUN_KM

test('estimated sizes come out as telescopes have measured them', () => {
  // None of these measurements was used here. In radii of the Sun: Bazot 2011 (https://arxiv.org/abs/1209.0217), White 2013 (https://arxiv.org/abs/1305.1934),
  // Baines 2012 (https://arxiv.org/abs/1210.0556), and von Braun 2011 (https://arxiv.org/abs/1102.0237).
  for (const [id, measured] of [['hip-79672', 1.01], ['hip-96895', 1.22], ['hip-96901', 1.12], ['hip-114189', 1.44], ['hip-74995', 0.299]] as const)
    expect(Math.abs(radius(id) / measured - 1), `${id} ${radius(id)}`).toBeLessThan(0.12)
})

test('no star shines as nothing in the universe does', () => {
  const all = [...STARS.map((s) => s.id), ...file.stars.map(([at]) => catalog.at(at)!)].filter((id) => physical(id)?.light?.guess)
  expect(all.length).toBeGreaterThan(7000)
  for (const id of all) {
    const { radii, light, from } = physical(id)!
    const { kelvin: [kelvin], color, edge, off } = light!
    const bolometric = 4.74 - 5 * Math.log10(radii![0] / SUN_KM) - 10 * Math.log10(kelvin / 5772)
    // The most luminous stars known reach about -11.5. Before the check in the build, one of 410 Suns with 38,000 K had -16.6.
    expect(bolometric, id).toBeGreaterThan(-11.5)
    // White dwarfs are as small as Earth, and the largest red giants about 1,500 times as wide as the Sun.
    expect(radii![0] > 5000 && radii![0] < 1500 * SUN_KM, id).toBe(true)
    // Eyes see only a part of all light, less for the hottest and the coolest. Dust takes away some of the rest.
    const far = length(system.position(id, 0)) / LY_KM
    const seen = stars.magnitude[STARS.find((s) => s.id === id)?.at ?? file.stars.find(([at]) => catalog.at(at) === id)![0]] / 1000 - 5 * Math.log10(far / PARSEC_LY / 10)
    expect(seen - bolometric, id).toBeGreaterThan(-1.2)
    expect(seen - bolometric, id).toBeLessThan(6.5)
    expect(Math.max(...color), id).toBe(1)
    expect(edge.every((x) => x > 0 && x < 1.6), id).toBe(true)
    expect(off! > 0.03 && off! <= 0.3, id).toBe(true)
    for (const source of [from.size, from.heat]) expect(source! in SOURCES, id).toBe(true)
  }
})

test('what the cards say about the tests of the sizes is so', () => {
  // The counts on the card of the stars.
  expect(file.stars.filter((row) => row.length > 10).length).toBe(estimates.others)
  for (const { stars: tested, usual, most } of Object.values(estimates.tests)) {
    expect(tested).toBeGreaterThan(15)
    expect(usual).toBeLessThan(0.1)
    expect(most).toBeLessThan(0.16)
  }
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
  expect(row('Estimated diameter')).toMatch(/^1\.3 million km, 0\.97 times the Sun, give or take 9\.8%$/)
  expect(row('Diameter')).toBeUndefined()
  expect(row('In catalogs')).toBe('HR 6060, HIP 79672, HD 146233')
  expect(row('Speed relative to the Sun')).toMatch(/km\/s/)
  const met = MET.length
  fresh.known(id)
  expect(MET.length).toBe(met)
})

test('cards say what is estimated, what is doubtful, and why some stars stay dots', () => {
  const words = (id: BodyId) => noteOf(id, system).map((n) => n.text).join(' ')
  const kinds = { plain: 0, doubtful: 0, double: 0, disagree: 0, none: 0 }
  for (const row of file.stars) {
    const id = catalog.at(row[0])!
    const { light, dot, radii } = physical(id)!
    const kind = light?.guess ?? dot ?? 'none'
    if (kinds[kind]++ > 20) continue
    const text = words(id)
    expect(isPoint(id), id).toBe(!radii)
    expect(text.includes('Its size is an estimate'), id).toBe(radii !== undefined)
    expect(text.includes('Its size is true'), id).toBe(false)
    expect(text.includes('Its place is shown, but not its size'), id).toBe(!radii)
    expect(text.includes('may be two stars'), id).toBe(kind === 'doubtful')
    expect(text.includes('really two stars'), id).toBe(kind === 'double')
    expect(text.includes('more than 30% apart'), id).toBe(kind === 'disagree')
    for (const note of noteOf(id, system)) for (const source of note.source) expect(source in SOURCES, id).toBe(true)
  }
  expect(Math.min(...Object.values(kinds))).toBeGreaterThan(20)
  // Two giants in one entry, one that swells and shrinks, and one that is flagged as a double.
  for (const id of ['star-capella', 'star-pagru', 'star-mira', 'star-alhena']) expect(isPoint(id as BodyId), id).toBe(true)
})

test('links lead to a star without a name', () => {
  lookFurther((address) => {
    const id = catalog.known(address)
    return id && info(id)
  })
  expect(thingAt('hip-79672')?.name).toBe('18 Scorpii')
  expect(thingAt('hip-99999999')).toBeUndefined()
  const link = '#at=hip-68184&view=free&km=5e6&turn=0,20&card=hip-68184'
  expect(readView(link)).toMatchObject({ at: 'hip-68184', card: 'hip-68184' })
  expect(writeView(readView(link)!)).toContain('at=hip-68184')
  expect(readView(link.replaceAll('68184', '99999999'))).toBeNull()
  for (const id of file.stars.map(([at]) => catalog.at(at)!)) if (!isNumbered(`#${id}`) || !isNumbered(`at=sun&card=${id}`)) expect(id).toBe('found in links')
  for (const other of ['#hipparcos', '#at=star-hip', '/hyperion/', '#saturn']) expect(isNumbered(other), other).toBe(false)
})
