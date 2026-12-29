import { describe, expect, test, vi } from 'vitest'
import { RANGE, fromUnix } from '../src/time.ts'
import { forField, fromField } from '../src/when.ts'

describe('the field for a date', () => {
  // Summer time, a zone with half an hour, and one whose offset was another one in 1950.
  for (const zone of ['UTC', 'Europe/Berlin', 'America/New_York', 'Asia/Kolkata', 'Asia/Ho_Chi_Minh']) {
    test(`says and reads the time of the place, ${zone}`, () => {
      vi.stubEnv('TZ', zone)
      for (const utc of ['1950-06-01T12:00Z', '1985-03-14T09:30Z', '1986-07-01T00:00Z', '2026-12-29T23:59Z', '2099-08-15T04:05Z']) {
        const unix = Date.parse(utc) / 1000
        const said = forField(fromUnix(unix))
        const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(unix * 1000)).map(({ type, value }) => [type, value]))
        expect(said, utc).toBe(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`)
        expect(fromField(said), utc).toBeCloseTo(fromUnix(unix), 9)
      }
      vi.unstubAllEnvs()
    })
  }

  test('never leaves the data', () => {
    expect(fromField('1949-12-31T00:00')).toBe(RANGE.start)
    expect(fromField('2100-01-02T00:00')).toBe(RANGE.end)
    expect(fromField(forField(RANGE.start))).toBeGreaterThanOrEqual(RANGE.start)
  })
})
