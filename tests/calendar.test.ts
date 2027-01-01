import { expect, test, vi } from 'vitest'
import { dateFrom, dateIn, fieldsOf, zoneOf } from '../src/calendar.ts'
import { shortDay } from '../src/facts.ts'
import { FIGURES, sunIn } from '../src/figures.ts'
import { RANGE, dateAt, fromUnix, toUnix } from '../src/time.ts'
import { system } from './data.ts'

test('a date from the form is the same moment by the clock of the visitor', () => {
  for (const [day, time] of [['1990-06-12', '17:08'], ['1950-06-01', '00:00'], ['2099-12-30', '23:59'], ['1990-06-12', '00:00'], ['2000-02-29', '12:00']]) {
    expect(fieldsOf(dateFrom(day, time)!), day).toEqual({ day, time })
    expect(toUnix(dateFrom(day, time)!)).toBeCloseTo(new Date(`${day}T${time}`).getTime() / 1000, 3)
  }
})

test('nobody gets to a date without data', () => {
  for (const [day, time] of [['1949-12-30', '12:00'], ['2100-01-03', '12:00'], ['1949-12-30', '23:59'], ['0199-06-12', '12:00'], ['1990-02-30', '12:00'], ['1985-02-29', '12:00'], ['', ''], ['1990-06-12', ''], ['1990-02-31x', '12:00'], ['1990-13-01', '12:00']]) expect(dateFrom(day, time), day).toBe(null)
  // The first and the last day begin and end some hours apart around the world, and both can be picked everywhere.
  for (const t of [RANGE.start, RANGE.end - 1e-3]) for (const hour of ['00:00', '12:00']) {
    const found = dateFrom(fieldsOf(t).day, hour)!
    expect(found).toBeGreaterThanOrEqual(RANGE.start)
    expect(found).toBeLessThanOrEqual(RANGE.end)
  }
})

test('the search knows a year and a date, and nothing that only looks like one', () => {
  const today = dateFrom('2026-12-29', '10:30')!
  const said = (query: string) => { const t = dateIn(query, today); return t === null ? null : fieldsOf(t) }
  expect(said('1985')).toEqual({ day: '1985-12-29', time: '10:30' })
  for (const query of ['june 12 1985', 'June 12, 1985', '12 Jun 1985', '12th june 1985', '1985-06-12', '1985-6-12', '12. Juni 1985', '12 juni 1985', 'am 12. Juni 1985', '12 tháng 6 năm 1985', 'ngày 12 tháng 6, 1985']) expect(said(query), query).toEqual({ day: '1985-06-12', time: '10:30' })
  expect(said('september 1977')!.day).toBe('1977-09-01')
  // February 29 is not in every year.
  expect(fieldsOf(dateIn('1985', dateFrom('2028-02-29', '12:00')!)!).day).toBe('1985-02-28')
  for (const query of ['1812', '2101', '433', 'gliese 710', 'hip 1985', 'hd 189733', 'voyager 1977', '12/06/1985', '06.12.1985', '', 'juno 2016', 'mars 2020', 'janus 1980', 'octans 2000', 'mariner 10 1973', '12 june 13 1985', 'feb 30 1990', 'june 31 1985', '1985-02-29', '1949-12-30']) expect(said(query), query).toBe(null)
})

test('the Sun is in front of exactly one constellation on every day', () => {
  const counts = new Set<string>()
  for (let day = 0; day < 366; day += 3) {
    const t = fromUnix(Date.UTC(1990, 0, 1, 12) / 1000) + day
    const found = FIGURES.filter((f) => { const [from, to] = sunIn(f, t, system) ?? []; return from !== undefined && to !== undefined && from <= t && t < to })
    expect(found, String(day)).toHaveLength(1)
    counts.add(found[0].key)
  }
  expect(counts.size).toBe(13)
})

test('midnight belongs to its own day, on the clock and in every text', () => {
  for (let year = 1950; year < 2100; year += 3) for (const [month, day] of [[1, 2], [6, 12], [12, 30]]) {
    const at = fromUnix(Date.UTC(year, month - 1, day) / 1000)
    expect(dateAt(at).toISOString()).toBe(new Date(Date.UTC(year, month - 1, day)).toISOString())
    expect(shortDay(at)).toContain(String(day))
  }
})

test('the form names the time that holds on its date, and not today’s', () => {
  // Voyager 2 at Neptune, 03:56 UTC, was in summer. Vietnam had another time before 1975.
  for (const [zone, utc, name] of [['Europe/Berlin', '1989-08-25T03:56Z', 'GMT+2'], ['Europe/Berlin', '2026-12-29T12:00Z', 'GMT+1'], ['America/New_York', '1989-08-25T03:56Z', 'EDT'], ['Asia/Ho_Chi_Minh', '1969-07-20T20:17Z', 'GMT+8'], ['Asia/Ho_Chi_Minh', '2026-12-29T12:00Z', 'GMT+7']]) {
    vi.stubEnv('TZ', zone)
    expect(zoneOf(fromUnix(Date.parse(utc) / 1000)), `${zone}, ${utc}`).toBe(name)
    vi.unstubAllEnvs()
  }
})

test('in German, two numbers and a year are a date, too', async () => {
  vi.resetModules()
  vi.stubGlobal('document', { documentElement: { lang: 'de' } })
  const german = await import('../src/calendar.ts')
  vi.unstubAllGlobals()
  const today = dateFrom('2026-12-29', '10:30')!
  for (const [query, day] of [['12.6.1985', '1985-06-12'], ['12. 6. 1985', '1985-06-12'], ['3. März 1985', '1985-03-03'], ['3. Maerz 1985', '1985-03-03'], ['12. Jänner 1985', '1985-01-12'], ['am 1. Mai 1985', '1985-05-01']]) {
    expect(fieldsOf(german.dateIn(query, today)!).day, query).toBe(day)
  }
})
