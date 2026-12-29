/** What circles Earth and has a card: when each was there, and its way as JPL Horizons has it from published tracking data. */
import { STRIDE, samples, jd } from './samples.ts'
import { fromUnix } from '../src/time.ts'

const at = (date: string) => fromUnix(Date.parse(date) / 1000)

/**
 * When the data was asked for. JPL goes on with a prediction from there. To renew it, set today's date, run build-near.ts,
 * and then build-fixtures.ts.
 */
export const LAST = at('2026-12-28T00:00Z')

/**
 * From when until when, and the minutes between two samples. That is no whole part of an orbit, so that they meet the object
 * all around it.
 */
export const NEAR = [
  { id: 'iss', target: '-125544', from: at('1998-11-20T07:00Z'), to: LAST, minutes: 43 },
  { id: 'hubble', target: '-48', from: at('1990-04-25T22:00Z'), to: LAST, minutes: 43 },
  { id: 'tiangong', target: '-148274', from: at('2021-04-29T04:00Z'), to: LAST, minutes: 43 },
  // It broke up at 5:50 UTC, by its reentry over the Pacific: https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/Mir_FAQs_-_Facts_and_history
  { id: 'mir', target: '-116609', from: at('1986-02-19T22:00Z'), to: at('2001-03-23T04:50Z'), minutes: 43 },
  { id: 'goes', target: '-160133', from: at('2024-06-25T23:05Z'), to: LAST, minutes: 61 },
  // Its operators calculate its way ahead for months, because nothing slows it down out there.
  { id: 'chandra', target: '-151', from: at('1999-08-07T07:35Z'), to: at('2027-06-02T11:00Z'), minutes: 61 },
] as const
export type NearId = (typeof NEAR)[number]['id']

/** Horizons answers with 90,000 lines at most. */
const MOST = 85_000

/** Moments, places in km and speeds in km per day around Earth, on ecliptic axes. */
export async function wayOf({ target, from, to, minutes }: (typeof NEAR)[number]) {
  const parts: Float64Array[] = []
  const chunk = (MOST * minutes) / 1440
  for (let a = from; a < to; a += chunk) parts.push(await samples(target, '500@399', jd(a), jd(Math.min(to, a + chunk)), `${minutes}m`))
  const all = new Float64Array(parts.reduce((n, p) => n + p.length, 0))
  let n = 0
  for (const p of parts) for (let i = 0; i < p.length; i += STRIDE) {
    // Where two answers meet, both have the same moment.
    if (n && p[i] - all[n - STRIDE] < 1e-4) continue
    all.set(p.subarray(i, i + STRIDE), n)
    n += STRIDE
  }
  return all.subarray(0, n)
}

if (import.meta.main) for (const x of NEAR) console.log(x.id, (await wayOf(x)).length / STRIDE, 'samples')
