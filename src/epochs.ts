/** The moments that are marked on the timeline among the stars, and who is the brightest star of the sky in between. */
import { MOST_YEARS } from './ages.ts'
import type { Moments } from './faint.ts'
import type { Mark } from './timeline.ts'
import { sig } from './units.ts'
import { tr } from './words.ts'

export interface Epoch extends Mark {
  /** The number of the star, counted like in sky.ts. */
  star: number
  name: string
  /** How close it comes, light-years, or how bright it is, as a magnitude. */
  value: number
}

/** Sirius today, https://en.wikipedia.org/wiki/Sirius. */
const SIRIUS = -1.46

/** From the first to the last. `nameOf` knows the stars that the eye sees. */
export function epochsOf({ passes, peaks, names }: Moments, nameOf: (star: number) => string): Epoch[] {
  const named = (star: number) => names[star] ?? nameOf(star)
  const closest = Math.min(...passes.map(([, , ly]) => ly))
  return [
    ...passes.map(([star, years, ly]): Epoch => {
      const name = named(star)
      const says = name ? tr`${name} passes the Sun at ${sig(ly, 2)} light-years.` : tr`A star without a name passes the Sun at ${sig(ly, 2)} light-years.`
      return { kind: 'pass', star, years, name, value: ly, says: ly === closest ? `${says} ${tr('This is the closest flyby that is known well.')}` : says }
    }),
    ...peaks.map(([star, years, magnitude]): Epoch => {
      const [name, times] = [named(star), 10 ** (-0.4 * (magnitude - SIRIUS))]
      const bright = name === tr('Sirius') ? tr`${sig(times, 2)} times as bright as today` : times > 1.15 ? tr`${sig(times, 2)} times as bright as Sirius today` : times > 0.87 ? tr('about as bright as Sirius today') : tr`${Math.round(times * 100)}% as bright as Sirius today`
      return { kind: 'peak', star, years, name, value: magnitude, says: tr`${name || tr('A star without a name')} is the brightest star in the sky, ${bright}.` }
    }),
  ].sort((a, b) => a.years - b.years)
}

/** The number of the brightest star of the sky by then. */
export const brightestAt = ({ brightest }: Moments, years: number) => brightest.findLast(([from]) => from <= years)?.[1] ?? brightest[0][1]
/** For how many years in all it is that one. */
export function reignAt({ brightest }: Moments, years: number) {
  const i = Math.max(0, brightest.findLastIndex(([from]) => from <= years))
  return (brightest[i + 1]?.[0] ?? MOST_YEARS) - brightest[i][0]
}
