import { readdirSync, readFileSync } from 'node:fs'
import { parseAst } from 'vite'
import { describe, expect, test, vi } from 'vitest'
import { BODIES, type BodyId } from '../src/bodies.ts'
import words from '../src/vi.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

/** Every text that the code asks for as it is written there, as tr('text') or tr`text with ${values}`. */
function written() {
  const keys = new Set<string>()
  type Node = { type?: string; [key: string]: unknown }
  const visit = (n: unknown): void => {
    if (!n || typeof n !== 'object') return
    if (Array.isArray(n)) return n.forEach(visit)
    const { type, tag, quasi, callee, arguments: given } = n as Node & { tag: Node; quasi: { quasis: { value: { cooked: string } }[] }; callee: Node; arguments: Node[] }
    if (type === 'TaggedTemplateExpression' && tag.name === 'tr') keys.add(quasi.quasis.map((q) => q.value.cooked).reduce((all, part, i) => `${all}{${i - 1}}${part}`).trim())
    if (type === 'CallExpression' && callee.name === 'tr' && given[0].type === 'Literal') keys.add((given[0].value as string).trim())
    Object.values(n).forEach(visit)
  }
  for (const file of readdirSync(new URL('../src', import.meta.url))) {
    if (file.endsWith('.ts') && !['words.ts', 'vi.ts'].includes(file)) visit(parseAst(read(`../src/${file}`), { lang: 'ts' }))
  }
  return keys
}

describe('Vietnamese', () => {
  test('nothing that the code or the page says is missing', () => {
    const page = read('../index.html')
    const labels = [...page.matchAll(/<(?:canvas|div|button)[^>]*aria-label="([^"]+)"/g), ...page.matchAll(/<(?:small|span)(?: id="[^"]+")?>([^<]+)</g), ...page.matchAll(/id="sideways">([^<]+)</g)].map(([, label]) => label)
    expect(labels.length).toBeGreaterThan(20)
    const keys = written()
    expect(keys.size).toBeGreaterThan(700)
    expect([...keys, ...labels].filter((key) => !words[key])).toEqual([])
    // The kinds of things are only asked for by the thing.
    const kinds = new Set([...BODIES.map(({ kind }) => kind), 'Satellite', 'Option', 'Tour', 'Side by side', 'Whole system', 'Space shuttle'])
    expect(kinds.size).toBeGreaterThan(20)
    expect([...kinds].filter((kind) => !words[kind])).toEqual([])
  })

  test('values and numbers are the same in both languages', () => {
    const values = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join()
    const months = 'January|February|March|April|May|June|July|August|September|October|November|December'.split('|')
    /** As numbers, because 1,234.5 is 1.234,5 in Vietnamese. */
    const numbers = (text: string, thousands: string, decimal: string) => (text.replace(/\{\d\}/g, '').match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => {
      expect(n, text).toMatch(new RegExp(`^(\\d+|\\d{1,3}(\\${thousands}\\d{3})+)(\\${decimal}\\d+)?$`))
      return Number(n.replaceAll(thousands, '').replace(decimal, '.'))
    })
    const inOrder = (list: number[]) => list.sort((x, y) => x - y)
    for (const [english, vietnamese] of Object.entries(words)) {
      // Only English has a plural.
      if (!/^\{0\} (star|light-year|mile)\{1\}$/.test(english)) expect(values(vietnamese), english).toBe(values(english))
      // Months have names in English, and numbers in Vietnamese.
      const dates = english.split(/\W+/).filter((word) => months.includes(word)).map((month) => months.indexOf(month) + 1)
      expect(inOrder(numbers(vietnamese, '.', ',')), english).toEqual(inOrder([...numbers(english, ',', '.'), ...dates]))
    }
  })

  test('no English is left on the cards, in the tours, and in the search', async () => {
    // As in a browser that is set to Vietnamese.
    vi.resetModules()
    vi.stubGlobal('document', { documentElement: { lang: 'vi' } })
    const [{ language }, { THINGS, addressOf }, { BASICS, GUIDES }, { aboutOf }, { find, look }, { momentsOf }, { BODIES }, { system, stars }, { SHELVES }, { PLACES, around, suggestions, waysOf }] = await Promise.all([
      import('../src/words.ts'), import('../src/addresses.ts'), import('../src/guides.ts'), import('../src/about.ts'), import('../src/search.ts'), import('../src/moments.ts'), import('../src/bodies.ts'), import('./data.ts'), import('../src/shelves.ts'), import('../src/lists.ts'),
    ])
    vi.unstubAllGlobals()
    expect(language).toBe('vi')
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
    for (const [place, ...queries] of [['stars near', 'nearest stars', 'sao gần nhất'], ['stars bright', 'brightest stars', 'sao sáng nhất'], ['stars large', 'largest stars', 'sao lớn nhất'], ['figures zodiac', 'zodiac', 'cung hoang dao', 'hoàng đạo'], ['moons saturn', 'moons of saturn', 'sao tho', 'vệ tinh của sao thổ'], ['moons undefined', 'moons', 'vệ tinh'], ['moons saturn', 'vệ tinh sao thổ', 'saturn moons'], ['stars figure-ori', 'orion stars', 'sao orion'], ['craft undefined', 'spacecraft', 'tàu vũ trụ'], ['stars undefined', 'stars', 'ngôi sao']]) {
      for (const query of queries) expect(lists(query)[0], query).toBe(place)
    }
    // A name from stories and horoscopes comes before any list.
    for (const [query, id] of [['hoa tinh', 'mars'], ['sao hôm', 'venus'], ['dải ngân hà', 'galaxy'], ['bắc đẩu', 'figure-uma']]) expect(look(query, THINGS).hits[0].to, query).toBe(id)
    // Words that no name has.
    const english = /(?<!\p{L})(the|of|and|from|to|is|are|its|in|at|by|with|years?|days?|moon|sun|earth|light|about|around|million|not|mercury|jupiter|saturn|neptune|uranus|pluto|stars|moons|spacecraft|all|largest|nearest|zodiac)(?!\p{L})/iu
    expect([...said].filter(([, text]) => english.test(text))).toEqual([])

    expect(addressOf('earth')).toBe('earth')
    expect(find('trai dat', BODIES)[0].id).toBe('earth')
    expect(find('Đại Giác', BODIES)[0].id).toBe('star-arcturus')
    expect(find('earth', BODIES)[0].id).toBe('earth')
    // Loads all of the app once more, while the other tests do the same.
  }, 20_000)
})
