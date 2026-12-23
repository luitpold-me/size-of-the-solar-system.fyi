import { STRIDE, adaptive, jd, samples } from './samples.ts'

/**
 * Everything stored piece by piece. Orbit lines show half an orbit to either side of the date,
 * so slow bodies need data far beyond 1950-2100.
 */
const FROM = '1949-06-01'
const TO = '2100-08-01'
const sun = '500@10'

export const TRACKS = [
  // Planets with moons: the center of mass of each system. The planet itself follows from its moons.
  { id: 'mercury', target: '199', center: sun, from: FROM, to: TO, step: 1 },
  { id: 'venus', target: '299', center: sun, from: FROM, to: TO, step: 2 },
  { id: 'emb', target: '3', center: sun, from: FROM, to: TO, step: 2 },
  { id: 'moon', target: '301', center: '500@399', from: FROM, to: TO, step: 0.5, tolKm: 0.5 },
  { id: 'mars', target: '4', center: sun, from: '1948-12-01', to: '2101-02-01', step: 4 },
  { id: 'jupiter', target: '5', center: sun, from: '1943-12-01', to: '2106-02-01', step: 10 },
  { id: 'saturn', target: '6', center: sun, from: '1934-12-01', to: '2115-02-01', step: 10 },
  { id: 'uranus', target: '7', center: sun, from: '1907-06-01', to: '2142-06-01', step: 10 },
  // JPL's separate satellite solution (nep098, target 899) drifts from DE441 by up to 2,100 km
  // around 2100. We stay with DE441 so that all planets share one solution.
  { id: 'neptune', target: '8', center: sun, from: '1866-01-01', to: '2184-01-01', step: 10 },
  { id: 'pluto', target: '9', center: sun, from: '1825-01-01', to: '2225-01-01', step: 10 },
  // Moons too slow or too disturbed for a sum of waves. Counted from the center of mass of their
  // system, because Titan and Triton swing the planet itself around.
  { id: 'phoebe', target: '609', center: '500@6', from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'nereid', target: '802', center: '500@8', from: FROM, to: TO, step: 2 },
  { id: 'ceres', target: '1;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'eris', target: '136199;', center: sun, from: '1668-01-01', to: '2382-01-01', step: 20 },
  { id: 'haumea', target: '136108;', center: sun, from: '1805-01-01', to: '2245-01-01', step: 20 },
  { id: 'makemake', target: '136472;', center: sun, from: '1795-01-01', to: '2255-01-01', step: 20 },
  { id: 'vesta', target: '4;', center: sun, from: '1948-01-01', to: '2102-01-01', step: 8 },
  { id: 'pallas', target: '2;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'juno', target: '3;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'hygiea', target: '10;', center: sun, from: '1947-01-01', to: '2103-01-01', step: 8 },
  { id: 'psyche', target: '16;', center: sun, from: '1947-01-01', to: '2103-01-01', step: 8 },
  { id: 'ida', target: '243;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'eros', target: '433;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'itokawa', target: '25143;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'didymos', target: '65803;', center: sun, from: '1948-11-01', to: '2101-03-01', step: 4 },
  { id: 'ryugu', target: '162173;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'bennu', target: '101955;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'apophis', target: '99942;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 2 },
  // Probes, from the first to the last moment JPL has.
  { id: 'voyager1', target: '-31', center: sun, from: '1977-09-05T14:00', to: '2099-12-31', step: 1 },
  { id: 'voyager2', target: '-32', center: sun, from: '1977-08-20T15:33', to: '2099-12-31', step: 1 },
  { id: 'pioneer10', target: '-23', center: sun, from: '1972-03-03T02:05', to: '2050-01-01', step: 1 },
  { id: 'pioneer11', target: '-24', center: sun, from: '1973-04-06T02:26', to: '2050-01-01', step: 1 },
  { id: 'newhorizons', target: '-98', center: sun, from: '2006-01-19T19:52', to: '2049-12-31T23:00', step: 1 },
]

/**
 * Flybys where JPL's two answers disagree: the path around the Sun was solved together with an
 * older orbit of the planet, up to 13,600 km from today's (Voyager 2 at Neptune). What was
 * measured precisely is the distance to the planet. So close to a planet we take the path
 * around that planet, and let the difference fade out over the months before and after.
 *
 * `until`: from this minute on, JPL's path around the Sun was solved with today's orbit of the
 * planet, and both answers agree. The whole difference applies until then, and none of it after.
 */
export const FLYBYS: { id: string; planet: string; date: string; until?: string }[] = [
  { id: 'pioneer10', planet: '5', date: '1973-12-04' }, { id: 'pioneer11', planet: '5', date: '1974-12-03' }, { id: 'pioneer11', planet: '6', date: '1979-09-01' },
  { id: 'voyager1', planet: '5', date: '1979-03-05' }, { id: 'voyager1', planet: '6', date: '1980-11-12', until: '1981-01-01T00:00:30' },
  { id: 'voyager2', planet: '5', date: '1979-07-09' }, { id: 'voyager2', planet: '6', date: '1981-08-26' }, { id: 'voyager2', planet: '7', date: '1986-01-24' }, { id: 'voyager2', planet: '8', date: '1989-08-25', until: '1989-08-29T08:00:30' },
]
export const daysOf = (date: string) => Date.parse(date.includes('T') ? `${date}Z` : `${date}T12:00Z`) / 86_400_000 - 10957.5
const FULL = 3 // days around the flyby with the whole difference applied
export const FADED = 120

async function nearPlanets(s: Float64Array, id: string, target: string) {
  for (const { planet, date, until } of FLYBYS.filter((f) => f.id === id)) {
    const middle = daysOf(date)
    const end = until ? daysOf(until) - middle : Infinity
    const three = (what: string, center: string) => samples(what, center, jd(middle - 2), jd(middle + 2), '2880m')
    const [probe, orbit, near] = [await three(target, sun), await three(planet, sun), await three(target, `500@${planet}`)]
    // The difference on three days, as a parabola in time.
    const curve = [0, 1, 2].map((axis) => {
      const [a, b, c] = [0, 1, 2].map((i) => probe[i * STRIDE + 1 + axis] - orbit[i * STRIDE + 1 + axis] - near[i * STRIDE + 1 + axis])
      return [b, (c - a) / 4, (a + c - 2 * b) / 8]
    })
    for (let i = 0; i < s.length; i += STRIDE) {
      const x = s[i] - middle
      const u = x > end ? 0 : until && x > 0 ? 1 : Math.max(0, Math.min(1, (FADED - Math.abs(x)) / (FADED - FULL)))
      if (!u) continue
      const share = u * u * (3 - 2 * u)
      const change = u < 1 ? (-Math.sign(x) * 6 * u * (1 - u)) / (FADED - FULL) : 0
      // Beyond the flyby itself the difference counts as constant, or keeps growing evenly until it ends.
      const y = Math.max(-FULL, Math.min(FULL, x))
      const later = until && x > FULL ? x - FULL : 0
      curve.forEach(([p0, q, r], axis) => {
        const p = p0 + later * q
        const d = p + q * y + r * y * y
        s[i + 1 + axis] -= d * share
        s[i + 4 + axis] -= d * change + (y === x ? q + 2 * r * y : later ? q : 0) * share
      })
    }
  }
  return s
}

export async function load(t: (typeof TRACKS)[number]) {
  const s = await adaptive(t.target, t.center, t.from, t.to, t.step, t.tolKm ?? 1)
  return nearPlanets(s, t.id, t.target)
}

if (import.meta.main) {
  for (const t of TRACKS) {
    try {
      console.log(t.id, (await load(t)).length / 7, 'samples')
    } catch (e) {
      console.log(t.id, 'FAILED', String(e).replace(/\s+/g, ' ').slice(0, 400))
    }
  }
}
