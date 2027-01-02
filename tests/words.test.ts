import { readdirSync, readFileSync } from 'node:fs'
import { parseAst } from 'vite'
import { describe, expect, test, vi } from 'vitest'
import { BODIES, SPOTS, type BodyId } from '../src/bodies.ts'
import * as german from '../src/de.ts'
import { FIVES } from '../src/spots.ts'
import * as vietnamese from '../src/vi.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

/** Every text that the code asks for as it is written there, as tr('text') or tr`text with ${values}`, and which of its values are names from `called`. */
function written() {
  const keys = new Map<string, number[]>()
  type Node = { type?: string; [key: string]: unknown }
  const visit = (n: unknown): void => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(visit)
    const { type, tag, quasi, callee, arguments: given } = n as Node & { tag: Node; quasi: { quasis: { value: { cooked: string } }[]; expressions: Node[] }; callee: Node; arguments: Node[] }
    if (type === 'TaggedTemplateExpression' && tag.name === 'tr') keys.set(quasi.quasis.map((q) => q.value.cooked).reduce((all, part, i) => `${all}{${i - 1}}${part}`).trim(), quasi.expressions.flatMap((x, i) => ((x.callee as Node | undefined)?.name === 'called' ? [i] : [])))
    if (type === 'CallExpression' && callee.name === 'tr' && given[0].type === 'Literal') keys.set((given[0].value as string).trim(), [])
    Object.values(n).forEach(visit)
  }
  for (const file of readdirSync(new URL('../src', import.meta.url))) {
    if (file.endsWith('.ts') && !['words.ts', 'vi.ts', 'de.ts'].includes(file)) visit(parseAst(read(`../src/${file}`), { lang: 'ts' }))
  }
  return keys
}

const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'.split('|')
const MONATE = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember'.split('|')
/** The months that a text names, as numbers. */
const monthsIn = (text: string, names: string[]) => text.split(/[^\p{L}]+/u).filter((word) => names.includes(word)).map((word) => names.indexOf(word) + 1)
const inOrder = (list: number[]) => list.sort((x, y) => x - y)

describe.each([
  {
    lang: 'vi', words: vietnamese.default,
    lists: [['stars near', 'nearest stars', 'sao gần nhất'], ['stars bright', 'brightest stars', 'sao sáng nhất'], ['stars large', 'largest stars', 'sao lớn nhất'], ['figures zodiac', 'zodiac', 'cung hoang dao', 'hoàng đạo'], ['moons saturn', 'moons of saturn', 'sao tho', 'vệ tinh của sao thổ'], ['moons undefined', 'moons', 'vệ tinh'], ['moons saturn', 'vệ tinh sao thổ', 'saturn moons'], ['stars figure-ori', 'orion stars', 'sao orion'], ['craft undefined', 'spacecraft', 'tàu vũ trụ'], ['stars undefined', 'stars', 'ngôi sao']],
    // A name from stories and horoscopes comes before any list.
    names: [['hoa tinh', 'mars'], ['sao hôm', 'venus'], ['dải ngân hà', 'galaxy'], ['bắc đẩu', 'figure-uma'], ['trai dat', 'earth'], ['Đại Giác', 'star-arcturus'], ['earth', 'earth']],
    questions: [['vệ tinh lớn nhất', 'ganymede']],
    // Words that no name has.
    english: /(?<!\p{L})(the|of|and|from|to|is|are|its|in|at|by|with|years?|days?|moon|sun|earth|light|about|around|million|not|mercury|jupiter|saturn|neptune|uranus|pluto|stars|moons|spacecraft|all|largest|nearest|zodiac)(?!\p{L})/iu,
  },
  {
    lang: 'de', words: german.default,
    lists: [['stars near', 'nearest stars', 'nächste sterne', 'nachste sterne'], ['stars bright', 'brightest stars', 'hellste sterne'], ['stars large', 'largest stars', 'größte sterne', 'grosste sterne', 'größter stern'], ['figures zodiac', 'zodiac', 'tierkreis', 'sternzeichen'], ['moons saturn', 'moons of saturn', 'saturnmonde', 'saturn moons', 'monde des saturn', 'monde von saturn'], ['moons undefined', 'moons', 'monde'], ['stars figure-ori', 'orion stars', 'sterne orion'], ['stars figure-leo', 'sterne im löwen', 'sterne des löwen'], ['craft undefined', 'spacecraft', 'raumsonden', 'raumfahrzeuge'], ['stars undefined', 'stars', 'sterne']],
    names: [['abendstern', 'venus'], ['milchstrasse', 'galaxy'], ['großer wagen', 'figure-uma'], ['ganymed', 'ganymede'], ['ganymede', 'ganymede'], ['erde', 'earth'], ['die sonne', 'sun'], ['beteigeuze', 'star-betelgeuse'], ['betelgeuse', 'star-betelgeuse'], ['earth', 'earth'], ['lowe', 'figure-leo']],
    questions: [['größter mond', 'ganymede'], ['kleinster mond', 'aegaeon'], ['hellster stern', 'star-sirius'], ['nächster stern', 'star-proximacentauri'], ['nächster planet', 'venus']],
    // "In", "not", and "all" are or may be German, and so are most planets.
    english: /(?<!\p{L})(the|of|and|from|to|is|are|its|at|by|with|years?|days?|moon|sun|earth|light|about|around|billion|trillion|miles|mercury|neptune|stars|moons|spacecraft|largest|nearest|zodiac)(?!\p{L})/iu,
  },
])('$lang', ({ lang, words: all, lists: leading, names, questions, english }) => {
  const words: Record<string, string> = all
  test('nothing that the code or the page says is missing', () => {
    const page = read('../index.html')
    const labels = [...page.matchAll(/<(?:canvas|div|button)[^>]*aria-label="([^"]+)"/g), ...page.matchAll(/<(?:small|span)(?: id="[^"]+")?>([^<]+)</g), ...page.matchAll(/id="sideways">([^<]+)</g)].map(([, label]) => label)
    expect(labels.length).toBeGreaterThan(20)
    const keys = written()
    expect(keys.size).toBeGreaterThan(700)
    expect([...keys.keys(), ...labels].filter((key) => !words[key])).toEqual([])
    // The kinds of things are only asked for by the thing.
    const kinds = new Set([...[...BODIES, ...SPOTS, ...FIVES].map(({ kind }) => kind), 'Satellite', 'Option', 'Tour', 'Side by side', 'Whole system', 'Space shuttle', 'How long it takes to go anywhere'])
    expect(kinds.size).toBeGreaterThan(20)
    expect([...kinds].filter((kind) => !words[kind])).toEqual([])
  })

  test('values and numbers are the same in both languages', () => {
    // German has forms of a value, like {0d}.
    const values = (text: string) => (text.match(/\{\d/g) ?? []).sort().join()
    /** As numbers, because 1,234.5 is 1.234,5 in the other language. */
    const numbers = (text: string, thousands: string, decimal: string) => (text.replace(/\{\d[a-z]?\}/g, '').match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => {
      expect(n, text).toMatch(new RegExp(`^(\\d+|\\d{1,3}(\\${thousands}\\d{3})+)(\\${decimal}\\d+)?$`))
      return Number(n.replaceAll(thousands, '').replace(decimal, '.'))
    })
    for (const [key, text] of Object.entries(words)) {
      expect(values(text), key).toBe(values(key))
      // Months have names in English and German, and numbers in Vietnamese.
      const dates = monthsIn(key, MONTHS)
      if (lang === 'de') expect(inOrder(monthsIn(text, MONATE)), key).toEqual(inOrder(dates))
      expect(inOrder(numbers(text, '.', ',')), key).toEqual(inOrder([...numbers(key, ',', '.'), ...(lang === 'vi' ? dates : [])]))
    }
  })

  test('no English is left on the cards, in the tours, and in the search', async () => {
    // As in a browser that is set to this language.
    vi.resetModules()
    vi.stubGlobal('document', { documentElement: { lang } })
    const [{ language }, { THINGS, addressOf }, { BASICS, GUIDES }, { aboutOf }, { look }, { momentsOf }, { BODIES }, { system, stars }, { SHELVES }, { PLACES, around, suggestions, waysOf }] = await Promise.all([
      import('../src/words.ts'), import('../src/addresses.ts'), import('../src/guides.ts'), import('../src/about.ts'), import('../src/search.ts'), import('../src/moments.ts'), import('../src/bodies.ts'), import('./data.ts'), import('../src/shelves.ts'), import('../src/lists.ts'),
    ])
    vi.unstubAllGlobals()
    expect(language).toBe(lang)
    const t = Date.UTC(2026, 11, 25) / 864e5 - 10957.5
    const said = new Map<string, string>()
    const say = (where: string, ...texts: (string | undefined)[]) => texts.forEach((text, i) => text && said.set(`${where} ${i}`, text))
    for (const { id } of THINGS) {
      if (BODIES.some((b) => b.id === id) && !system.exists(id as BodyId, t)) continue
      const { name, kind, facts, more, notes } = aboutOf(id, t, system, stars)
      say(id, name, kind, more?.title, ...[...facts, ...(more?.facts ?? [])].flatMap((f) => [f.label, f.value]), ...notes.flat().map((n) => n.text))
    }
    for (const { id, name, about, stops } of [BASICS, ...GUIDES]) say(id, name, about, ...stops.flatMap((s) => [s.title, s.text(system, t), s.text(system, t, true)]))
    for (const { id } of BODIES) say(`${id} passes`, ...momentsOf(id, system).map((m) => m.text))
    for (const { place, name } of PLACES) say(`list ${JSON.stringify(place)}`, name)
    for (const { id, name, parts } of SHELVES) {
      say(`shelf ${id}`, name, ...parts.map((part) => part.name))
      for (const way of waysOf({ shelf: id })) {
        say(`way ${id} ${way.id}`, way.name, way.whole, ...way.sections({ t, system }).flatMap(({ title, note, fold, rows }) => [title, note, fold, ...rows.flatMap((row) => [row.about, row.value])]))
      }
    }
    for (const { title, note, rows } of [{ title: '', note: '', rows: suggestions({ t, system }) }, ...['saturn', 'earth', 'sgra', 'figure-ori'].map((id) => around(id as BodyId, { t, system })!)]) say(`start ${title}`, title, note, ...rows.flatMap((row) => [row.about, row.value]))
    // English words lead to the same lists, and so do those that people use.
    const lists = (query: string) => look(query, THINGS).hits.flatMap(({ to }) => (typeof to === 'string' ? [] : [`${to.shelf} ${to.way}`]))
    for (const [place, ...queries] of leading) {
      for (const query of queries) expect(lists(query)[0], query).toBe(place)
    }
    for (const [query, id] of names) expect(look(query, THINGS).hits[0].to, query).toBe(id)
    for (const [query, id] of questions) expect(look(query, THINGS, suggestions({ t, system })).hits[0].to, query).toBe(id)
    expect([...said].filter(([, text]) => english.test(text))).toEqual([])

    expect(addressOf('earth')).toBe('earth')
    // Loads all of the app once more, while the other tests do the same.
  }, 20_000)
})

describe('German', () => {
  test('a name after a preposition asks for a form', () => {
    // The names that `called` gives have an article in German, and "bis zu {0}" would become "bis zu die Sonne".
    const put = [...written()].flatMap(([key, named]) => named.map((i) => ({ text: (german.default as Record<string, string>)[key], i })))
    expect(put.length).toBeGreaterThan(30)
    expect(put.filter(({ text, i }) => new RegExp(`(^|\\s)(bis|zu|von|um|an|bei|mit|für|in|über|vor|hinter|nach|auf|neben|durch|gegen) \\{${i}\\}`, 'i').test(text)).map(({ text }) => text)).toEqual([])
  })

  test('a name has the article and the form that its place in a sentence asks for', () => {
    const put = (form: string, before: string) => ['der Mars', 'die Venus', 'der Mond', 'die Zentauren', 'Io'].map((value) => german.inflected(value, form, before))
    expect(put('d', 'zu ')).toEqual(['zum Mars', 'zur Venus', 'zum Mond', 'zu den Zentauren', 'zu Io'])
    expect(put('d', 'Von ')).toEqual(['Vom Mars', 'Von der Venus', 'Vom Mond', 'Von den Zentauren', 'Von Io'])
    expect(put('a', 'um ')).toEqual(['um den Mars', 'um die Venus', 'um den Mond', 'um die Zentauren', 'um Io'])
    expect(put('g', 'Bahn ')).toEqual(['Bahn des Mars', 'Bahn der Venus', 'Bahn des Mondes', 'Bahn der Zentauren', 'Bahn von Io'])
    expect(['3 Jahre', '12 Tage', '4,2 Lichtjahre', '8 min 20 s'].map((value) => german.inflected(value, 'd', 'nach '))).toEqual(['nach 3 Jahren', 'nach 12 Tagen', 'nach 4,2 Lichtjahren', 'nach 8 min 20 s'])
  })

  test('only forms that exist are asked for, and everything with an article has them all', () => {
    const forms = Object.values(german.default).flatMap((text) => text.match(/(?<=\{\d)[a-z]/g) ?? [])
    expect(new Set(forms)).toEqual(new Set(['d', 'a', 'g']))
    const inside = [...Object.values(german.inSentence), ...Object.entries(german.default).filter(([key, text]) => /^the /.test(key) && /^(der|die|das) /.test(text)).map(([, text]) => text)]
    expect(inside.length).toBeGreaterThan(18)
    for (const value of inside) for (const form of ['d', 'a', 'g']) expect(german.inflected(value, form, ''), value).toMatch(/^(der|dem|den|des|die) /)
    // Nouns that change in the genitive need an entry of their own. Names do not change.
    expect(inside.map((value) => german.inflected(value, 'g', '')).filter((text) => /gürtel$|Mond$/.test(text))).toEqual([])
  })
})
