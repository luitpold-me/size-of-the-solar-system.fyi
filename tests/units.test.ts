import { afterEach, describe, expect, test, vi } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { system, stars } from './data.ts'

/** The modules as the page loads them with this option. */
async function load(units: 'metric' | 'us', lang = 'en-US') {
  vi.resetModules()
  vi.stubGlobal('document', { documentElement: { lang, dataset: units === 'us' ? { units } : {} } })
  const all = await Promise.all([import('../src/units.ts'), import('../src/addresses.ts'), import('../src/guides.ts'), import('../src/about.ts'), import('../src/moments.ts'), import('../src/bodies.ts'), import('../src/groups.ts'), import('../src/paces.ts')])
  vi.unstubAllGlobals()
  return all
}
afterEach(() => { vi.resetModules() })

describe('units', () => {
  test('are converted by their definitions', async () => {
    const [u] = await load('us')
    // NASA's planetary fact sheet in US units: distances of the Moon and the Sun, and the diameter of Earth.
    expect(u.formatKm(384400)).toBe('238,855 miles')
    expect(u.formatKm(149.6e6, 3)).toBe('93 million miles')
    expect(u.formatSize(12756.27, 4)).toBe('7,926 miles')
    // The speed of light, exact in both.
    expect(u.formatSize(299792.458, 9)).toBe('186,282.397 miles')
    expect(u.formatSpeed(29.78, 3)).toBe('18.5 mi/s')
    expect(u.formatHourly(903)).toBe('561 mph')
    // Water boils at 210 °F, to the nearest ten.
    expect([u.formatHeat(373.15), u.formatHeat(5772)]).toEqual(['210 °F', '9,930 °F'])
    expect(u.formatMass(5.9722e24)).toBe('1.317 × 10²⁵ lb')
    expect([u.formatKm(1.609344), u.formatKm(1.6), u.formatKm(0.0018, 1)]).toEqual(['1 mile', '5,250 ft', '6 ft'])
    expect([u.formatRange(0.005, 0.03, 2), u.formatRange(4, 10, 1), u.formatSides([26.06, 22.8, 18.28])]).toEqual(['16 to 98 ft', '2 to 6 miles', '16.19 × 14.17 × 11.36 miles'])
    // These have no other unit.
    expect(u.formatKm(2 * 9.4607304725808e12)).toBe('2 light-years')
  })

  test('are metric without the option', async () => {
    const [u] = await load('metric')
    expect([u.formatKm(384400), u.formatKm(149.6e6), u.formatKm(4.5e9), u.formatKm(0.0018, 1), u.formatKm(17.234), u.formatKm(17234, 2)]).toEqual(['384,400 km', '149.6 million km', '4.5 billion km', '2 m', '17.2 km', '17,000 km'])
    expect([u.formatHeat(5772), u.formatSpeed(29.78, 3), u.formatRange(0.005, 0.03, 2), u.formatHourly(2154)]).toEqual(['5,500 °C', '29.8 km/s', '5 to 30 m', '2,154 km/h'])
  })

  test.each(['en-US', 'vi', 'de'])('nothing metric is left in any text in US units (%s)', async (lang) => {
    const [, { THINGS }, { GUIDES }, { aboutOf }, { momentsOf }, { BODIES }, { GROUPS }, { PACES }] = await load('us', lang)
    const t = Date.UTC(2026, 11, 25) / 864e5 - 10957.5
    const said = new Map<string, string>()
    const say = (where: string, ...texts: (string | undefined)[]) => texts.forEach((text, i) => text && said.set(`${where} ${i}`, text))
    for (const { id } of THINGS) {
      if (BODIES.some((b) => b.id === id) && !system.exists(id as BodyId, t)) continue
      const { facts, more, notes } = aboutOf(id, t, system, stars)
      say(id, ...[...facts, ...(more?.facts ?? [])].map((f) => f.value), ...notes.flat().map((n) => n.text))
    }
    for (const { id, stops } of GUIDES) say(id, ...stops.map((s) => s.text(system, t)))
    for (const { id } of BODIES) say(`${id} passes`, ...momentsOf(id, system).map((m) => m.text))
    say('groups', ...GROUPS.map((g) => g.choice))
    say('paces', ...PACES.map((p) => p.speed))
    expect(said.size).toBeGreaterThan(3000)
    // Wavelengths stay in millimeters, as everywhere. The space tells a unit from the class of a star, like A5m.
    // Castor B is of class “A m”.
    const metric = /(?<=\s)(?<!^A )(km|m|cm|kg|°C|km\/s|km\/h|m\/s|kilometers?|meters?)(?!\p{L})/u
    expect([...said].filter(([, text]) => metric.test(text))).toEqual([])
    expect([...said.values()].some((text) => /\d (miles|dặm|Meilen)/.test(text))).toBe(true)
  })
})
