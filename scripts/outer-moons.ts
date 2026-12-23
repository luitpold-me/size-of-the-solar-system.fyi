/**
 * Moons far from their planet, where the Sun disturbs every orbit: which ones exist, and JPL's samples of their paths.
 * The app falls along with them between two states, see src/fall.ts.
 */
import { satellites, type Satellite } from './satellites.ts'
import type { Pulls, WavesMeta } from '../src/ephemeris.ts'
import { RANGE } from '../src/time.ts'
import { jd, samples } from './samples.ts'

/** Days between samples. Every state and every step of the calculation falls on this grid, counted from J2000. */
export const GRID = 16

/** Closer moons are sums of waves, slower and much disturbed ones are stored in pieces, see moons.ts and tracks.ts. */
const ELSEWHERE = new Set(['518', '609', '802'])
/** Those whose size was measured are full objects with a line in src/bodies.ts, where the name alone is enough. */
const MEASURED = new Set(['506', '507', '508', '509', '510', '511', '512', '513', '517', '523', '527', '626', '629', '716', '717'])

export interface OuterMoon extends Satellite {
  id: string
  small: boolean
}
export const outerMoons = async (): Promise<OuterMoon[]> => (await satellites()).filter((m) => m.days > 100 && !ELSEWHERE.has(m.target)).map((m) => {
  const small = !MEASURED.has(m.target)
  const plain = m.name.toLowerCase().replace(/[^a-z0-9]/g, '')
  return { ...m, small, id: small ? `${m.planet.toLowerCase()}-${plain}` : plain }
})

/** Half an orbit more on both sides than the app shows, because lines are drawn that far. */
export async function pathOf({ target, center, days }: Satellite) {
  const margin = days / 2 + GRID
  const [from, to] = [Math.floor((RANGE.start - margin) / GRID) * GRID, Math.ceil((RANGE.end + margin) / GRID) * GRID]
  return samples(target, `500@${center}`, jd(from), jd(to), `${GRID}d`)
}

/**
 * What pulls on them, in km^3/s^2 (gm_de440): their planet with all its large moons, the Sun, and the other giant planets.
 * The flat shape of a planet counts as J2 times its radius squared, from Durante 2020, Iess 2019, Jacobson 2014 and
 * Jacobson 2009. The large moons add half of the square of their distance each, as if spread over their orbits.
 */
const SUN = 132712440041.27942
export const PLANETS: Record<string, { id: string; gm: number; flat: number; equator: string; step: number; moons: [gm: number, km: number][] }> = {
  5: { id: 'jupiter', gm: 126712764.1, flat: 14696.57e-6 * 71492 ** 2, equator: 'ganymede', step: 4, moons: [[5959.9, 421800], [3202.7, 671100], [9887.8, 1070400], [7179.3, 1882700]] },
  6: { id: 'saturn', gm: 37940584.8418, flat: 16290.57e-6 * 60330 ** 2, equator: 'rhea', step: 8, moons: [[7.2, 238400], [41.2, 295000], [73.1, 377700], [153.9, 527200], [8978.1, 1221900], [120.5, 3561700]] },
  7: { id: 'uranus', gm: 5794556.4, flat: 3510.68e-6 * 25559 ** 2, equator: 'titania', step: 4, moons: [[4.3, 129900], [83.5, 190900], [85.1, 266000], [226.9, 436300], [205.3, 583400]] },
  8: { id: 'neptune', gm: 6836527.10058, flat: 3408.43e-6 * 25225 ** 2, equator: 'proteus', step: 8, moons: [[1428.5, 354800]] },
}
const perDay = (gm: number) => gm * 86400 ** 2

/** `equator` is a moon that circles above the equator of the planet, so that both have the same axis. */
export const pullsOf = (center: string, equator: WavesMeta): Pulls => {
  const { id, gm, flat, step, moons } = PLANETS[center]
  return {
    planet: id, gm: perDay(gm), flat: flat + moons.reduce((sum, [m, km]) => sum + (m * km * km) / 2, 0) / gm, pole: equator.pole, step,
    others: { sun: perDay(SUN), ...Object.fromEntries(Object.values(PLANETS).filter((p) => p.id !== id).map((p) => [p.id, perDay(p.gm)])) },
  }
}
