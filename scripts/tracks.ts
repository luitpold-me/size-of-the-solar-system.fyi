import { J2000 } from '../src/ephemeris.ts'
import type { Ellipse } from '../src/pairs.ts'
import { download } from './download.ts'
import { answer } from './horizons.ts'
import { STRIDE, adaptive, jd, reader, samples } from './samples.ts'
import { readSpk } from './spk.ts'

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
  { id: 'jupiter', target: '5', center: sun, from: '1934-12-01', to: '2115-02-01', step: 10 },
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
  { id: 'quaoar', target: '50000;', center: sun, from: '1804-01-01', to: '2246-01-01', step: 20 },
  { id: 'gonggong', target: '225088;', center: sun, from: '1670-01-01', to: '2380-01-01', step: 20 },
  { id: 'orcus', target: '90482;', center: sun, from: '1824-01-01', to: '2226-01-01', step: 20 },
  // JPL calculates small bodies only from December 1599 to 2500, and Sedna needs about 11,400 years for one orbit. The rest of
  // its line is the ellipse that JPL gives for this day, around the center of mass of everything. Around the Sun alone, the
  // same orbit seems to take 10,500 to 13,000 years, depending on where Jupiter is.
  { id: 'sedna', target: '90377;', center: sun, from: '1600-01-01', to: '2501-01-01', step: 20, ellipse: '2025-01-01' },
  // JPL's orbit rests on telescopes and ends before New Horizons came by. It is 21,700 km off there, and the probe would pass
  // 25 minutes late. So it leads through the place where the navigators of the probe found it, in km and km per day, from the
  // Sun along ecliptic J2000 axes: nh_recon_arrokoth_od147_v01.bsp at NASA NAIF on January 1, 2019, 5:33:22 UTC, read with SPICE.
  { id: 'arrokoth', target: '486958;', center: sun, from: '1795-01-01', to: '2255-01-01', step: 20,
    met: { t: 6939.732305369, p: [1801963391.785, -6214630595.482, 220709059.338], v: [377591.649188, 121245.717945, -10646.205458] } },
  { id: 'vesta', target: '4;', center: sun, from: '1948-01-01', to: '2102-01-01', step: 8 },
  { id: 'pallas', target: '2;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'juno', target: '3;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'hygiea', target: '10;', center: sun, from: '1947-01-01', to: '2103-01-01', step: 8 },
  { id: 'psyche', target: '16;', center: sun, from: '1947-01-01', to: '2103-01-01', step: 8 },
  { id: 'lutetia', target: '21;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'kleopatra', target: '216;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'ida', target: '243;', center: sun, from: '1947-06-01', to: '2102-08-01', step: 8 },
  { id: 'eros', target: '433;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'itokawa', target: '25143;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'didymos', target: '65803;', center: sun, from: '1948-11-01', to: '2101-03-01', step: 4 },
  { id: 'ryugu', target: '162173;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'bennu', target: '101955;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 4 },
  { id: 'apophis', target: '99942;', center: sun, from: '1949-01-01', to: '2101-01-01', step: 2 },
  // Probes, as far as JPL has data, except for quick orbits: those of MESSENGER and BepiColombo around Mercury are left out.
  { id: 'voyager1', target: '-31', center: sun, from: '1977-09-05T14:00', to: '2099-12-31', step: 1 },
  { id: 'voyager2', target: '-32', center: sun, from: '1977-08-20T15:33', to: '2099-12-31', step: 1 },
  { id: 'pioneer10', target: '-23', center: sun, from: '1972-03-03T02:05', to: '2050-01-01', step: 1 },
  { id: 'pioneer11', target: '-24', center: sun, from: '1973-04-06T02:26', to: '2050-01-01', step: 1 },
  { id: 'newhorizons', target: '-98', center: sun, from: '2006-01-19T19:52', to: '2049-12-31T23:00', step: 1 },
  { id: 'webb@earth', target: '-170', center: '500@399', from: '2021-12-25T13:02', to: '2031-12-13T23:58', step: 1 },
  { id: 'parker', target: '-96', center: sun, from: '2018-08-12T08:18', to: '2032-12-31T23:00', step: 1 },
  { id: 'solarorbiter', target: '-144', center: sun, from: '2020-02-10T05:00', to: '2030-11-19', step: 1 },
  { id: 'bepicolombo', target: '-121', center: sun, from: '2018-10-20T02:16', to: '2026-11-01', step: 1 },
  { id: 'bepicolombo@mercury', target: '-121', center: '500@199', from: '2026-10-31', to: '2026-12-14', step: 0.25 },
  { id: 'messenger', target: '-236', center: sun, from: '2004-08-03T08:00', to: '2011-03-17T20:00', step: 1 },
  { id: 'mariner2', target: '-2', center: sun, from: '1962-08-27T07:21', to: '1962-12-31T23:00', step: 1 },
  { id: 'roadster', target: '-143205', center: sun, from: '2018-02-07T03:01', to: '2089-12-31', step: 1 },
  // JPL has the path that ESA made on November 2, 2026. It ends on January 12, 2027, and drifts away from Didymos: in the middle of December, it
  // is 28 km and more from there, when ESA says that Hera flies 13 to 25 km from it. ESA's older plan of September 2026 fits that better, and goes
  // on until April. One leads over into the other in the two days of November between two engine burns, when both are 2.2 to 2.7 km apart. So close
  // to Didymos, a km is a lot.
  { id: 'hera', target: '-91', center: sun, from: '2024-10-07T16:12', to: '2026-11-10', step: 1, tolKm: 0.25,
    then: { file: 'https://spiftp.esac.esa.int/data/SPICE/HERA/kernels/spk/hera_fsp_000091_241007_270430_v01.bsp', from: '2026-11-02T00:00', full: '2026-11-04T00:00', to: '2027-04-30T10:40' } },
  { id: 'dart', target: '-135', center: sun, from: '2021-11-24T07:20', to: '2022-09-26T23:14', step: 1 },
  { id: 'psychecraft', target: '-255', center: sun, from: '2023-10-13T15:23', to: '2029-02-26', step: 1 },
  { id: 'lucy', target: '-49', center: sun, from: '2021-10-16T11:00', to: '2033-03-12', step: 1 },
  { id: 'galileo', target: '-77', center: sun, from: '1989-10-19T02:00', to: '1995-11-20', step: 1 },
  { id: 'galileo@jupiter', target: '-77', center: '500@599', from: '1995-11-10', to: '2003-09-21T18:00', step: 0.25, tolKm: 5 },
  { id: 'junocraft', target: '-61', center: sun, from: '2011-08-05T17:20', to: '2016-06-10', step: 1 },
  { id: 'junocraft@jupiter', target: '-61', center: '500@599', from: '2016-06-01', to: '2028-09-01', step: 0.25, tolKm: 5 },
  { id: 'clipper', target: '-159', center: sun, from: '2024-10-14T17:15', to: '2030-04-01', step: 1 },
  { id: 'clipper@jupiter', target: '-159', center: '500@599', from: '2030-03-20', to: '2034-09-02', step: 0.25, tolKm: 5 },
  { id: 'juice', target: '-28', center: sun, from: '2023-04-14T13:00', to: '2031-07-20', step: 1 },
  { id: 'ulysses', target: '-55', center: sun, from: '1990-10-07T00:00', to: '2049-12-31', step: 1 },
  { id: 'cassini', target: '-82', center: sun, from: '1997-10-15T09:29', to: '2004-05-20', step: 1 },
  { id: 'cassini@saturn', target: '-82', center: '500@699', from: '2004-05-10', to: '2017-09-15T10:30', step: 0.25, tolKm: 5 },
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
  { id: 'ulysses', planet: '5', date: '1992-02-08' },
]
/** Flybys where both answers agree within 7 km. Only the tests need them. */
export const PASSES: { id: string; planet: string; date: string }[] = [
  { id: 'newhorizons', planet: '5', date: '2007-02-28' }, { id: 'newhorizons', planet: '9', date: '2015-07-14' }, { id: 'parker', planet: '299', date: '2018-10-03' },
  { id: 'parker', planet: '299', date: '2024-11-06' }, { id: 'solarorbiter', planet: '399', date: '2021-11-27' }, { id: 'solarorbiter', planet: '299', date: '2025-02-18' },
  { id: 'bepicolombo', planet: '399', date: '2020-04-10' }, { id: 'bepicolombo', planet: '299', date: '2021-08-10' }, { id: 'bepicolombo', planet: '199', date: '2025-01-08' },
  { id: 'messenger', planet: '399', date: '2005-08-02' }, { id: 'messenger', planet: '299', date: '2007-06-05' }, { id: 'messenger', planet: '199', date: '2008-01-14' },
  { id: 'mariner2', planet: '299', date: '1962-12-14' }, { id: 'hera', planet: '4', date: '2025-03-12' }, { id: 'psychecraft', planet: '4', date: '2026-05-15' },
  { id: 'lucy', planet: '399', date: '2024-12-13' }, { id: 'galileo', planet: '299', date: '1990-02-10' }, { id: 'galileo', planet: '399', date: '1990-12-08' },
  { id: 'galileo', planet: '399', date: '1992-12-08' }, { id: 'junocraft', planet: '399', date: '2013-10-09' }, { id: 'clipper', planet: '4', date: '2025-03-01' },
  { id: 'clipper', planet: '399', date: '2026-12-03' }, { id: 'juice', planet: '399', date: '2024-08-20' }, { id: 'juice', planet: '299', date: '2025-08-31' },
  { id: 'cassini', planet: '299', date: '1999-06-24' }, { id: 'cassini', planet: '399', date: '1999-08-18' },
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

/** km^3 per day^2, from JPL DE440. */
const SUN_GM = 132712440041.27942 * 86400 ** 2

/**
 * Leads an orbit through a place where somebody met the body. The difference is small, so it follows from how the pull of
 * the Sun changes beside the old orbit. That of the planets changes less than a hundredth as much there.
 */
function through(s: Float64Array, { t, p, v }: { t: number; p: number[]; v: number[] }) {
  const read = reader(s)
  const place = (t: number) => [0, 1, 2].map((axis) => read(t, axis))
  const [there, before, after] = [place(t), place(t - 1), place(t + 1)]
  const start = [...p.map((x, i) => x - there[i]), ...v.map((x, i) => x - (after[i] - before[i]) / 2)]
  /** How place and speed of the difference change in a day. */
  const change = (t: number, d: number[]) => {
    const r = place(t)
    const far = Math.hypot(...r)
    const along = (3 * (r[0] * d[0] + r[1] * d[1] + r[2] * d[2])) / far ** 2
    return [d[3], d[4], d[5], ...r.map((x, i) => (-SUN_GM / far ** 3) * (d[i] - along * x))]
  }
  const step = (t: number, d: number[], days: number) => {
    const plus = (k: number[], share: number) => d.map((x, i) => x + k[i] * days * share)
    const a = change(t, d)
    const b = change(t + days / 2, plus(a, 0.5))
    const c = change(t + days / 2, plus(b, 0.5))
    const e = change(t + days, plus(c, 1))
    return d.map((x, i) => x + (days / 6) * (a[i] + 2 * b[i] + 2 * c[i] + e[i]))
  }
  const rows = Array.from({ length: s.length / STRIDE }, (_, i) => i * STRIDE)
  const moved = s.slice()
  for (const way of [rows.filter((i) => s[i] >= t), rows.filter((i) => s[i] < t).reverse()]) {
    let [now, d] = [t, start]
    for (const i of way) {
      const steps = Math.max(1, Math.ceil(Math.abs(s[i] - now) / 5))
      const days = (s[i] - now) / steps
      for (let k = 0; k < steps; k++) d = step(now + k * days, d, days)
      now = s[i]
      d.forEach((x, k) => (moved[i + 1 + k] += x))
    }
  }
  return moved
}

/** Days between two samples of a path from a kernel. Engine burns bend it, but too little to matter in ten minutes. */
const FINE = 10 / 1440

/** Goes on with another path. Between `from` and `full`, the first one leads over into it. */
async function goOn(s: Float64Array, target: string, { file, from, full, to }: { file: string; from: string; full: string; to: string }) {
  const { place } = readSpk(await download(file), Number(target))
  const before = reader(s)
  const [start, whole, end] = [from, full, to].map(daysOf)
  const at = (t: number, axis: number) => {
    if (t >= whole) return place(t, axis)
    const u = Math.max(0, (t - start) / (whole - start))
    const old = before(t, axis)
    return old + (place(t, axis) - old) * u * u * (3 - 2 * u)
  }
  const kept = s.filter((_, i) => s[i - (i % STRIDE)] < start)
  const steps = Math.round((end - start) / FINE)
  const added = Array.from({ length: steps + 1 }, (_, i) => {
    const t = start + ((end - start) * i) / steps
    const [a, b] = [t - FINE / 20, t + FINE / 20]
    return [t, ...[0, 1, 2].map((axis) => at(t, axis)), ...[0, 1, 2].map((axis) => (at(b, axis) - at(a, axis)) / (b - a))]
  })
  return Float64Array.from([...kept, ...added.flat()])
}

export async function load(t: (typeof TRACKS)[number]) {
  const s = await adaptive(t.target, t.center, t.from, t.to, t.step, t.tolKm ?? 1)
  const path = await nearPlanets(t.met ? through(s, t.met) : s, t.id, t.target)
  return t.then ? goOn(path, t.target, t.then) : path
}

/** The orbit of a body around the center of mass of the solar system, as JPL gives it for one day. */
export async function ellipseOf(target: string, date: string): Promise<Ellipse> {
  const [line] = await answer({ EPHEM_TYPE: 'ELEMENTS', COMMAND: target, CENTER: '500@0', REF_SYSTEM: 'ICRF', REF_PLANE: 'ECLIPTIC', OUT_UNITS: 'KM-D', CSV_FORMAT: 'YES', TLIST: String(daysOf(date) + J2000), TLIST_TYPE: 'JD' })
  // Day, date, e, closest, tilt, node, direction of the closest point from there, when it is there, degrees per day, two angles, half length, farthest, days for one orbit.
  const n = line.split(',').map(Number)
  const [e, tilt, node, turn, closest, a, days] = [n[2], n[4], n[5], n[6], n[7], n[11], n[13]]
  if (![e, tilt, node, turn, closest, a, days].every(Number.isFinite)) throw new Error(`Bad elements: ${line}`)
  const [i, o] = [tilt, node].map((x) => (x * Math.PI) / 180)
  const toward = (degrees: number, km: number) => {
    const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
    return [Math.cos(o) * c - Math.sin(o) * s * Math.cos(i), Math.sin(o) * c + Math.cos(o) * s * Math.cos(i), s * Math.sin(i)].map((x) => Math.round(x * km))
  }
  return { close: toward(turn, a), ahead: toward(turn + 90, a * Math.sqrt(1 - e * e)), e, days, start: closest - J2000 }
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
