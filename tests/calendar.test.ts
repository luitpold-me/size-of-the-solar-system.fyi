import { expect, test } from 'vitest'
import { dateFrom, dateIn, fieldsOf } from '../src/calendar.ts'
import { FIGURES, sunIn } from '../src/figures.ts'
import { RANGE, fromUnix, toUnix } from '../src/time.ts'
import { system } from './data.ts'

test('a date from the form is the same moment by the clock of the visitor', () => {
  for (const [day, time] of [['1990-06-12', '17:08'], ['1950-06-01', '00:00'], ['2099-12-30', '23:59'], ['1990-06-12', '00:00'], ['2000-02-29', '12:00']]) {
    expect(fieldsOf(dateFrom(day, time)!), day).toEqual({ day, time })
    expect(toUnix(dateFrom(day, time)!)).toBeCloseTo(new Date(`${day}T${time}`).getTime() / 1000, 3)
  }
})

test('nobody gets to a date without data', () => {
  for (const [day, time] of [['1949-12-30', '12:00'], ['2100-01-03', '12:00'], ['0199-06-12', '12:00'], ['', ''], ['1990-06-12', ''], ['1990-02-31x', '12:00'], ['1990-13-01', '12:00']]) expect(dateFrom(day, time), day).toBe(null)
  // The first and the last day begin and end some hours apart around the world, and both can be picked everywhere.
  for (const t of [RANGE.start, RANGE.end]) for (const hour of ['00:00', '12:00']) {
    const found = dateFrom(fieldsOf(t).day, hour)!
    expect(found).toBeGreaterThanOrEqual(RANGE.start)
    expect(found).toBeLessThanOrEqual(RANGE.end)
  }
})

test('the search knows a year and a date, and nothing that only looks like one', () => {
  const today = dateFrom('2026-12-29', '10:30')!
  const said = (query: string) => { const t = dateIn(query, today); return t && fieldsOf(t) }
  expect(said('1985')).toEqual({ day: '1985-12-29', time: '10:30' })
  for (const query of ['june 12 1985', 'June 12, 1985', '12 Jun 1985', '12th june 1985', '1985-06-12']) expect(said(query), query).toEqual({ day: '1985-06-12', time: '10:30' })
  for (const query of ['1812', '2101', '433', 'gliese 710', 'hip 1985', 'hd 189733', 'voyager 1977', '12/06/1985', '06.12.1985', '']) expect(said(query), query).toBe(null)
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
