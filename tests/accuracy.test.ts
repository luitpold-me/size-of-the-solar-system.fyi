import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { addPart } from '../scripts/curves.ts'
import { BODIES, STARS, info, isDeep, isProbe, type BodyId } from '../src/bodies.ts'
import { Fall, Track, Waves, type Curve, type CurveMeta, type Vec3 } from '../src/ephemeris.ts'
import { SOURCES, absence, facts, formatFar, noteOf, sourceUrl, yearLeft } from '../src/facts.ts'
import { axesOf, bodyAxes } from '../src/rotation.ts'
import { AU_KM, C_KM_S, LY_KM, SolarSystem, dot, length, physical, scale, sub } from '../src/system.ts'
import { RANGE, fromUnix, toUnix } from '../src/time.ts'
import near from '../src/data/near.json'
import { Sets } from '../src/sets.ts'
import { SHAPES } from '../src/shapes.ts'
import { netOf, readHeights, surfaceOf } from '../src/surface.ts'
import { AWAY_BYTES, PARSEC_LY, SKY_BYTES, UNMEASURED } from '../src/star-files.ts'
import { LoadError, NOWHERE, readStars } from '../src/stars.ts'
import { curves, fixtures, stars, system } from './data.ts'

const worstOf = (rows: typeof fixtures.positions, at: (r: (typeof rows)[number]) => ReturnType<typeof system.position>) =>
  Math.max(...rows.map((r) => length(sub(at(r), r.p))))

test('planets stand at the same places before the small moons and probes have arrived', () => {
  const early = new SolarSystem(addPart('first'))
  for (const { id } of BODIES.filter((b) => ['Planet', 'Dwarf planet'].includes(b.kind))) {
    for (const t of [RANGE.start, 0, 9855.3, RANGE.end]) expect(early.position(id, t), id).toEqual(system.position(id, t))
  }
  expect(early.has('voyager1')).toBe(false)
  expect(early.exists('voyager1', 9855)).toBe(false)
  expect(system.has('voyager1')).toBe(true)
})

describe('curves match JPL Horizons', () => {
  /**
   * Allowed error in km. Moons that circle quickly are sums of waves, and those far from their planet follow gravity
   * from state to state. Both may be off a little more than what is stored piece by piece. Of that, probes around a planet
   * get coarser pieces, because their quick turns take the most room.
   */
  const limitOf = (curve: Curve, waves: number) => (curve instanceof Waves ? waves : curve instanceof Fall ? 100 : /@(jupiter|saturn)$/.test(curve.meta.id) ? 5.5 : 1.2)
  /**
   * For a dozen moments. Those above 10 km disturb each other or are disturbed by the Sun so much that no short sum
   * describes them. Which moments these are is chance, so the limits lie between what is typical and WORST.
   * Phobos is so close to Mars that it gets a finer sum.
   */
  const LIMITS: Record<string, number> = {
    phobos: 0.6, hyperion: 100, themisto: 400, daphnis: 40, epimetheus: 30, anthe: 20, pandora: 20, pallene: 20, prometheus: 15, polydeuces: 15, methone: 12,
  }
  /** For the worst of thousands of moments in 150 years, as docs/known-limits.md lists them. */
  const WORST: Record<string, number> = {
    phobos: 0.7, hyperion: 220, themisto: 930, daphnis: 320, epimetheus: 300, janus: 85, pandora: 70, prometheus: 50, polydeuces: 35, methone: 30, anthe: 30, pallene: 25, atlas: 20,
    'saturn-s2019s1': 320, 'saturn-s2020s49': 125,
  }
  test('answers of JPL that the fits have never seen lie within the limits', () => {
    // Arrokoth is led away from JPL's orbit, see the next test.
    // What circles Earth has limits of its own, see near.test.ts.
    const rows = [...curves].filter(([id, curve]) => id !== 'arrokoth' && !(curve instanceof Sets)).map(([id, curve]) => {
      const mine = fixtures.positions.filter((r) => r.id === id && r.what === 'curve')
      expect(mine.length, id).toBeGreaterThanOrEqual(curve instanceof Fall ? 4 : 12)
      return { id, worst: worstOf(mine, (r) => curve.position(r.t)), limit: LIMITS[id] ?? limitOf(curve, 10) }
    })
    // Five probes come in two parts: the way to a planet and the time around it.
    expect(rows.length).toBe(BODIES.filter((b) => b.id !== 'sun' && b.id !== 'arrokoth' && !isDeep(b.id)).length + 5 - near.length)
    expect(rows.filter((r) => !(r.worst < r.limit))).toEqual([])
  })

  test('Hera goes on from the path of JPL to the plan of ESA, and ends with it', () => {
    // From hera_fsp_000091_241007_270430_v01.bsp, read with NASA's SPICE: days since 2000 and km from the Sun.
    const planned: [number, Vec3][] = [
      [9804.31, [153209442.884, -92319746.04, -10350750.162]], [9830.77, [160415352.453, -19928924.307, -9498137.952]], [9861.12, [136841608.086, 65640106.07, -6659766.203]],
      [9873.94, [116071384.04, 97969451.117, -4910682.188]], [9890.58, [81340028.92, 133057105.784, -2317054.981]], [9922.43, [1278313.984, 173487755.444, 2955538.42]],
      [9951.86, [-74088102.755, 181545542.188, 7395133.133]], [9980.71, [-140290103.05, 169299963.24, 10957529.398]],
    ]
    for (const [t, p] of planned) expect(length(sub(system.position('hera', t), p)), String(t)).toBeLessThan(0.5)
    // In between, it is on the way from one to the other. JPL's path is from hera_fsp_000106_241007_270113_v01.bsp.
    const [plan, jpl]: Vec3[] = [[152305243.849, -95664851.117, -10357562.586], [152305242.259, -95664849.694, -10357563.008]]
    for (const p of [plan, jpl]) expect(length(sub(system.position('hera', 9803), p))).toBeLessThan(length(sub(plan, jpl)))
    // ESA wrote on December 21, 2026, that it flies 25 to 13 km from Didymos, and JPL's prediction has it at 28 km and more:
    // https://www.esa.int/articles/about-us/directorates/operations/space-safety/hera/hera-asteroid-mission-versus-boulders-what-next
    const away = Array.from({ length: 40 }, (_, i) => system.distance('hera', 'didymos', 9841.5 + i / 2))
    expect(Math.max(...away)).toBeLessThan(26)
    expect(Math.min(...away)).toBeGreaterThan(9)
    const at = (date: string) => fromUnix(Date.parse(date) / 1000)
    expect(system.exists('hera', at('2027-04-30T10:00Z'))).toBe(true)
    expect(system.exists('hera', at('2027-05-01T00:00Z'))).toBe(false)
    expect(absence('hera', at('2027-05-01T00:00Z'), system).text).toBe('ESA’s plan for Hera that is used here ends on April 30, 2027.')
  })

  test('Hera is right in the hours after an engine burn, where samples a minute apart meet long steps', () => {
    // From hera_fsp_000106_241007_270113_v01.bsp, the file that JPL Horizons has, read with NASA's SPICE. It was 220 km off here once.
    expect(length(sub(system.position('hera', 9792.12), [143175705.228, -122330640.919, -10301191.806]))).toBeLessThan(0.5)
  })

  test('the card of Hera names ESA as the source of its place once that is from ESA', () => {
    const from = (date: string) => facts('hera', fromUnix(Date.parse(date) / 1000), system).find((f) => f.label === 'From the Sun')!.source
    expect(from('2026-10-30T00:00Z')).not.toContain('heraPlan')
    expect(from('2027-02-28T00:00Z')).toContain('heraPlan')
  })

  test('Arrokoth is where the navigators of New Horizons have it, and the probe passes it on time', () => {
    // From nh_recon_arrokoth_od147_v01.bsp at NASA NAIF, read with SPICE: days since 2000 and km from the Sun. Our orbit was led
    // only through the place on January 1, 2019, so this shows that it was led there rightly. That the navigators are not exact in
    // earlier years, a few hundred km, is in docs/known-limits.md.
    const found: [number, Vec3][] = [
      [5770.500789148, [1357059747.646, -6340155549.933, 232576331.368]], [6025.500789168, [1454587998.557, -6315502052.54, 230088837.228]],
      [6406.660522959, [1599893307.355, -6275851988.516, 226265114.141]], [6789.500800732, [1745169608.164, -6232575210.185, 222299084.821]],
      [6983.500800753, [1818484421.647, -6209300811.861, 220242290.739]],
    ]
    for (const [t, p] of found) expect(length(sub(system.position('arrokoth', t), p))).toBeLessThan(6)
    // 3,538 km, says Stern et al. 2019 (https://doi.org/10.1126/science.aaw9771).
    const passes = Array.from({ length: 601 }, (_, i) => fromUnix(Date.UTC(2019, 0, 1, 5, 33, 22) / 1000 + i - 300))
    const [km, t] = passes.map((t) => [system.distance('newhorizons', 'arrokoth', t), t]).reduce((a, b) => (b[0] < a[0] ? b : a))
    expect(Math.abs(km - 3538)).toBeLessThan(5)
    expect(Math.abs(toUnix(t) - Date.UTC(2019, 0, 1, 5, 33, 22) / 1000)).toBeLessThan(2)
  })

  test('no moon strays further than the known limits say, at any of the samples of 150 years', () => {
    for (const curve of curves.values()) {
      if (curve instanceof Sets) continue
      const { id, worstKm } = curve.meta as CurveMeta
      if (curve.meta.kind === 'track' && curve.meta.jump) continue // JPL's own jumps, see docs/known-limits.md
      expect(worstKm, id).toBeLessThan(WORST[id] ?? limitOf(curve, 15))
    }
  })

  test('the errors of moons near the rings lie along their orbit, not toward the planet', () => {
    for (const id of ['daphnis', 'epimetheus', 'janus', 'pandora', 'prometheus', 'atlas']) {
      for (const r of fixtures.positions.filter((x) => x.id === id && x.what === 'curve')) {
        expect(Math.abs(length(curves.get(id)!.position(r.t)) - length(r.p)), id).toBeLessThan(6)
      }
    }
  })

  test('planets stand opposite their moons', () => {
    const limits: Partial<Record<BodyId, number>> = { mars: 0.1, jupiter: 3, saturn: 5, uranus: 2, neptune: 1, pluto: 6 }
    const rows = Object.entries(limits).map(([id, limit]) => {
      const worst = worstOf(fixtures.positions.filter((r) => r.id === id && r.what === 'wobble'),
        (r) => sub(system.position(id as BodyId, r.t), system.curve(id as BodyId).position(r.t)))
      return { id, worst, limit }
    })
    console.log(rows.map((r) => `${r.id} ${r.worst.toFixed(3)}`).join(', '))
    expect(rows.filter((r) => !(r.worst < r.limit!))).toEqual([])
    for (const id of ['earth', 'moon'] as const) {
      expect(worstOf(fixtures.positions.filter((r) => r.id === id && r.what === 'position'), (r) => system.position(id, r.t))).toBeLessThan(2)
    }
  })

  test('probes pass every planet where JPL says they did', () => {
    const rows = fixtures.positions.filter((r) => r.what === 'flyby')
    expect(new Set(rows.map((r) => r.id + r.near + Math.round(r.t / 10))).size).toBeGreaterThanOrEqual(36)
    // JPL's two answers for Galileo at Earth differ by 6 km themselves.
    for (const [of, limit] of [[rows.filter((r) => r.id === 'galileo'), 8], [rows.filter((r) => r.id !== 'galileo'), 3]] as const) {
      const worst = worstOf(of, (r) => sub(system.position(r.id as BodyId, r.t), r.near === 'earth' ? system.position('earth', r.t) : system.curve(r.near!).position(r.t)))
      console.log('flybys', worst.toFixed(2))
      expect(worst).toBeLessThan(limit)
    }
  })

  test('probes leave a planet the way JPL says, while and after its two answers disagree', () => {
    const rows = fixtures.positions.filter((r) => r.what === 'departure')
    expect(new Set(rows.map((r) => r.id))).toEqual(new Set(['voyager1', 'voyager2']))
    const worst = worstOf(rows, (r) => sub(system.position(r.id as BodyId, r.t), system.curve(r.near!).position(r.t)))
    console.log('departures', worst.toFixed(2))
    expect(worst).toBeLessThan(5)
  })

  test('the shortcut for waves changes nothing', () => {
    for (const curve of curves.values()) {
      if (!(curve instanceof Waves)) continue
      const { start, end } = curve.meta
      let worst = 0
      for (let i = 0; i < 40; i++) {
        const t = start + 1 + ((end - start - 2) * i) / 39.3137
        const p = curve.position(t)
        // The first questions are answered by the sum itself.
        for (let k = 1; k < 30; k++) curve.position(t + k * 1e-9)
        const short = curve.position(t)
        expect(short, `${curve.meta.id} takes the shortcut`).not.toEqual(p)
        worst = Math.max(worst, length(sub(short, curve.exact(t))))
      }
      expect(worst, curve.meta.id).toBeLessThan(0.5)
    }
  })

  test('the outer moons are at the same place no matter from where time comes', () => {
    for (const curve of curves.values()) {
      if (!(curve instanceof Fall) || curve.meta.kind !== 'fall') continue
      const { id, first, every } = curve.meta
      /** Where it is if nothing nearby was asked for before. */
      const fresh = (t: number) => {
        for (const way of [9000, -9000, 18000]) curve.position(t + way)
        return curve.position(t)
      }
      const same = (t: number, from: number) => {
        const p = fresh(t)
        fresh(from)
        expect(length(sub(curve.position(t), p)), `${id} from ${from - t} days away`).toBeLessThan(0.01)
      }
      for (const way of [40, -300, 0.4, -3]) same(9850.123, 9850.123 + way)
      // Here one state takes over from another. Each side belongs to its own.
      const edge = first + (Math.floor((9850 - first) / every) + 0.5) * every
      same(edge + 1, edge - 1)
      same(edge - 1, edge + 1)
    }
  })

  test('tracks have no visible steps between their pieces', () => {
    for (const curve of curves.values()) {
      // JPL's own files for the probes jump by some km where two solutions were joined.
      if (!(curve instanceof Track) || (curve.meta.kind === 'track' && curve.meta.jump)) continue
      const inner = [...curve.breaks].filter((t) => t > Math.max(RANGE.start, curve.meta.start) && t < Math.min(RANGE.end, curve.meta.end))
      const worst = Math.max(...inner.map((t) => length(sub(curve.position(t - 1e-7), curve.position(t + 1e-7)))))
      expect(worst, curve.meta.id).toBeLessThan(2.1 * limitOf(curve, 0))
    }
  })

  test('never extrapolates', () => {
    expect(() => system.position('voyager1', -10000)).toThrow(/no data at/)
    expect(() => system.position('io', 50000)).toThrow(/no data at/)
  })

  test('everything but the probes and some moons near the rings exists from 1950 to 2100', () => {
    const missing = (t: number) => BODIES.filter((b) => !isProbe(b.id) && !system.exists(b.id, t)).map((b) => b.id).sort()
    expect(missing(RANGE.start)).toEqual(['daphnis', 's2009s2'])
    expect(missing(0)).toEqual([])
    expect(missing(fromUnix(Date.UTC(2049, 11, 1) / 1000))).toEqual(['daphnis'])
    expect(missing(RANGE.end)).toEqual(['aegaeon', 'anthe', 'atlas', 'daphnis', 'epimetheus', 'janus', 'pallene', 'pan', 'pandora', 'prometheus', 's2009s2'])
    for (const { id } of BODIES) for (const t of [RANGE.start, 0, RANGE.end]) if (system.exists(id, t)) expect(system.position(id, t).every(Number.isFinite), id).toBe(true)
  })
})

/**
 * Horizons takes these from other models than we do. It has 0 for where Itokawa's longitudes begin, which is a gap in
 * the general file and no measurement, and leaves out that sunlight speeds up Bennu. Its axis of Pallas and its period of Phoebe are older ones.
 * The longitudes of Lutetia's shape begin elsewhere.
 */
const OWN_TURN = new Set<BodyId>(['itokawa', 'bennu', 'pallas', 'phoebe', 'lutetia'])

describe('rotation matches JPL Horizons', () => {
  test('every body with a rotation model shows the right side to the Sun', () => {
    const rows = [...new Set(fixtures.facing.map((f) => f.id))].filter((id) => !OWN_TURN.has(id)).map((id) => {
      const [a, b, c] = physical(id)!.radii!
      const of = (sign: number) => Math.max(...fixtures.facing.filter((f) => f.id === id).map((r) => {
        const emitted = r.t - length(system.position(id, r.t)) / C_KM_S / 86400
        const p = system.position(id, emitted)
        const [x, y, z] = bodyAxes(id, emitted)
        const s = scale(p, -1 / length(p))
        const lon = (sign * Math.atan2(dot(s, y), dot(s, x)) * 180) / Math.PI
        const lat = (Math.atan2(dot(s, z) * (a / c) ** 2, Math.hypot(dot(s, x), dot(s, y))) * 180) / Math.PI
        // Moons turned by their position take only the axis from the model. The next test looks at their sides.
        const dLon = physical(id)!.faces ? 0 : Math.abs(((((lon - r.lon) % 360) + 540) % 360) - 180) * Math.cos((r.lat * Math.PI) / 180)
        return Math.max(dLon, b === a ? Math.abs(lat - r.lat) : 0)
      }))
      // Horizons counts longitude westward on planets and their moons if they turn forward, and eastward on all others.
      const west = info(info(id).parent ?? id).kind === 'Planet' && physical(id)!.spinDays! > 0 && id !== 'earth' && id !== 'moon'
      return { id, worst: of(west ? -1 : 1) }
    })
    console.log(rows.map((r) => `${r.id} ${r.worst.toFixed(3)}`).join(', '))
    expect(rows.filter((r) => !(r.worst < 0.4))).toEqual([])
  })

  /** Longitude of a body on which the Sun shines from above, when its light arrives. */
  const noon = (id: BodyId, t: number) => {
    const emitted = t - length(system.position(id, t)) / C_KM_S / 86400
    const [p, [x, y]] = [system.position(id, emitted), bodyAxes(id, emitted)]
    return (Math.atan2(-dot(p, y), -dot(p, x)) * 180) / Math.PI
  }
  const apart = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180)

  test('Bennu shows the right side to the Sun while OSIRIS-REx was there', () => {
    // From JPL Horizons, as for all others. It uses a steady rotation that holds for these years: January 1, 2019, and October 21, 2020.
    expect(apart(noon('bennu', 2458484.5 - 2451545), 216.52852)).toBeLessThan(0.05)
    expect(apart(noon('bennu', 2459143.5 - 2451545), 189.924)).toBeLessThan(0.05)
  })

  test('Ryugu turns as Hayabusa2 measured, which Horizons does not know', () => {
    // The numbers of ryugu_v10.tpc. Its north pole points to the south of the sky, so it turns backward.
    const { poleRa, poleDec, pm } = physical('ryugu')!.model!
    expect([poleRa[0], poleDec[0], ...pm]).toEqual([96.43112, -66.38741, 274.16225, 1131.98280286, 0])
    expect(bodyAxes('ryugu', 7000)[2][2]).toBeLessThan(-0.9)
  })

  test('Psyche showed Earth the sides that those who worked out its shape have published', () => {
    // Shepard 2021, tables 2 and 4: when, and the latitude and longitude below Earth, for 11 of 56 moments. Of all 56, three
    // do not fit: one repeats the longitude of the line above, one is 6 degrees off, but not in table 1 of the same paper,
    // and one is 4 degrees off. NASA's psyche_v01.tpc is 4 degrees off everywhere, because its longitudes begin where those
    // of the older shape did.
    const rows: [string, number, number][] = [
      ['2005-11-12T05:51', -45, 181], ['2005-11-13T05:37', -45, 302], ['2005-11-16T07:00', -46, 126], ['2015-11-29T05:28', -47, 228], ['2015-12-03T04:42', -48, 337],
      ['2015-12-07T04:48', -48, 12], ['2017-02-28T04:48', 37, 302], ['2017-03-02T04:48', 37, 144], ['2017-03-05T04:57', 36, 75], ['2019-07-30T06:19', -10, 37], ['2019-08-06T04:28', -8, 182],
    ]
    for (const [when, north, east] of rows) {
      const t = fromUnix(Date.parse(`${when}Z`) / 1000)
      const earth = system.position('earth', t)
      let emitted = t
      for (let i = 0; i < 3; i++) emitted = t - length(sub(earth, system.position('psyche', emitted))) / C_KM_S / 86400
      const [way, [x, y, z]] = [sub(earth, system.position('psyche', emitted)), bodyAxes('psyche', emitted)]
      expect(apart((Math.atan2(dot(way, y), dot(way, x)) * 180) / Math.PI, east), when).toBeLessThan(1.3)
      expect(Math.abs((Math.asin(dot(way, z) / length(way)) * 180) / Math.PI - north), when).toBeLessThan(1)
    }
  })

  test('Ida showed the Sun the side that its image maps say', () => {
    // From the list of the pictures by Galileo that comes with its shape: when, and the latitude and longitude below the Sun.
    // They count from the other pole there, so here both have the other sign.
    for (const [when, north, east] of [['1993-08-28T11:28:29.635', 15.59, 23.59], ['1993-08-28T16:52:53.290', 15.6, 83.68]] as [string, number, number][]) {
      const t = fromUnix(Date.parse(`${when}Z`) / 1000)
      const [p, [x, y, z]] = [system.position('ida', t), bodyAxes('ida', t)]
      expect(apart((Math.atan2(-dot(p, y), -dot(p, x)) * 180) / Math.PI, -east), when).toBeLessThan(0.5)
      expect((Math.asin(-dot(p, z) / length(p)) * 180) / Math.PI).toBeCloseTo(-north, 1)
    }
  })

  test('small moons of Saturn face where the files of Cassini say', () => {
    // Longitude 0 of daphnis_mst2018.bpc, telesto_mst2013.bpc and so on by M. Tiscareno, in right ascension and declination,
    // read with NASA's SPICE. They include swings that are left out here. The cards of the last three say by how much they differ. https://naif.jpl.nasa.gov/pub/naif/CASSINI/kernels/pck/
    const rows: [BodyId, string, number, number][] = [
      ['daphnis', '2005-05-01T00:00', 283.18, 2.99], ['daphnis', '2010-07-05T06:00', 101.4, -3.16], ['daphnis', '2017-01-16T14:00', 293.87, 1.87],
      ['pan', '2005-05-01T00:00', 68.56, -5.71], ['pan', '2010-07-05T06:00', 10.79, -5.61], ['pan', '2017-01-16T14:00', 197.26, 5.94],
      ['atlas', '2005-05-01T00:00', 340.5, -3.23], ['atlas', '2010-07-05T06:00', 61.78, -6.03], ['atlas', '2017-01-16T14:00', 311.01, -0.05],
      ['methone', '2005-05-01T00:00', 151.63, 2.32], ['methone', '2010-07-05T06:00', 257.99, 5.14], ['methone', '2017-01-16T14:00', 157.65, 2.95],
      ['pallene', '2005-05-01T00:00', 132.81, 0.22], ['pallene', '2010-07-05T06:00', 214.08, 6.45], ['pallene', '2017-01-16T14:00', 287.05, 2.73],
      ['aegaeon', '2005-05-01T00:00', 308.34, 0.25], ['aegaeon', '2010-07-05T06:00', 62.43, -6.00], ['aegaeon', '2017-01-16T14:00', 137.52, 0.78],
      ['telesto', '2005-05-01T00:00', 232.79, 5.16], ['telesto', '2010-07-05T06:00', 171.45, 3.63], ['telesto', '2017-01-16T14:00', 30.48, -6.41],
      ['calypso', '2005-05-01T00:00', 109.18, -1.22], ['calypso', '2010-07-05T06:00', 48.90, -6.31], ['calypso', '2017-01-16T14:00', 271.01, 3.55],
      ['epimetheus', '2005-05-01T00:00', 279.80, 3.19], ['epimetheus', '2010-07-05T06:00', 21.45, -6.18], ['epimetheus', '2017-01-16T14:00', 75.00, -5.66],
    ]
    for (const [id, when, ra, dec] of rows) {
      const [x] = axesOf(id, fromUnix(Date.parse(`${when}Z`) / 1000), system)
      const [a, d, tilt] = [ra, dec, 84381.448 / 3600].map((angle) => (angle * Math.PI) / 180)
      const [north, over] = [Math.sin(d), Math.cos(d) * Math.sin(a)]
      const toward: Vec3 = [Math.cos(d) * Math.cos(a), over * Math.cos(tilt) + north * Math.sin(tilt), north * Math.cos(tilt) - over * Math.sin(tilt)]
      expect((Math.acos(Math.min(1, dot(x, toward))) * 180) / Math.PI, `${id}, ${when}`).toBeLessThan({ epimetheus: 7, calypso: 3, telesto: 2 }[id as string] ?? 1)
    }
  })

  test('Phoebe showed Earth the side that hid a star in 2017', () => {
    // Gomes-Júnior et al. 2020 (https://doi.org/10.1093/mnras/stz3463): on July 6, 2017, at 16:04 UTC, Earth stood over
    // 22.3 degrees north and 126.5 degrees west, within 3.5 degrees. The older rotation would have had it over 330.5 west.
    const t = fromUnix(Date.parse('2017-07-06T16:04:00Z') / 1000)
    const earth = system.position('earth', t)
    let emitted = t
    for (let i = 0; i < 3; i++) emitted = t - length(sub(earth, system.position('phoebe', emitted))) / C_KM_S / 86400
    const [way, [x, y, z]] = [sub(earth, system.position('phoebe', emitted)), bodyAxes('phoebe', emitted)]
    expect(apart((Math.atan2(dot(way, y), dot(way, x)) * 180) / Math.PI, -126.5)).toBeLessThan(0.5)
    expect((Math.asin(dot(way, z) / length(way)) * 180) / Math.PI).toBeCloseTo(22.3, 0)
  })

  // How DAMIT turns a shape (https://damit.cuni.cz/projects/damit/pages/documentation): where the pole points along and above
  // Earth's orbit, hours for a turn, and a day on which it had not turned yet. Ours comes from the other form that it is published
  // in there. For Pallas, the two agree only with a period of 7.813219 hours. Rounded as beside the first form, to 7.81322, it would
  // be 3 degrees off in 2000. Poles are rounded to full degrees in one of them. The days are rounded, too. That of Juno is when its
  // first light curve begins, 0.02 days or 25 degrees before the rounded one. For Kleopatra only the rounded one is known, good
  // to 0.05 days or 80 degrees. That is enough to tell it from half a turn, which its light can hardly do.
  test.each([
    ['pallas', 42, -15, 7.813219, 2433827.77154, 0.5], ['hygiea', 307, -29, 13.82559, 2434742, 1.5],
    ['juno', 105, 21, 7.20953, 2434752.77932, 1.5], ['kleopatra', 74, 20, 5.385282, 2444502.8, 80],
  ] as const)('%s turns as the makers of its shape say', (id, along, above, hours, day, limit) => {
    const [turn, tilt] = [(along * Math.PI) / 180, ((90 - above) * Math.PI) / 180]
    const [start, now] = [day - 2451545, 9857]
    for (const t of [start, now]) {
      const spin = ((t - start) * 2 * Math.PI * 24) / hours
      const across = [Math.cos(tilt) * Math.cos(spin), Math.sin(spin), -Math.sin(tilt) * Math.cos(spin)]
      const theirs = [Math.cos(turn) * across[0] - Math.sin(turn) * across[1], Math.sin(turn) * across[0] + Math.cos(turn) * across[1], across[2]] as [number, number, number]
      expect((Math.acos(dot(bodyAxes(id, t)[0], theirs)) * 180) / Math.PI).toBeLessThan(limit)
    }
  })

  /** How bright an asteroid looks from Earth, up to a factor, by the rule that the makers of the shapes used, too. */
  function lightOf(id: BodyId) {
    const shape = SHAPES[id]!
    const { position: p } = surfaceOf(readHeights(Uint8Array.from(gunzipSync(readFileSync(`src/data/shape-${id}.bin`))).buffer, shape), shape)
    const net = netOf(shape, shape.columns > 200 ? 8 : 2)
    const faces: number[] = []
    for (let i = 0; i < net.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => p.subarray(net[i + k] * 3, net[i + k] * 3 + 3))
      const [u, v] = [b, c].map((q) => [q[0] - a[0], q[1] - a[1], q[2] - a[2]])
      faces.push(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    }
    /** `turn` in degrees and `flip` along its three axes make a wrong version of it. */
    return (t: number, turn: number, flip: number[]) => {
      const [x, y, z] = bodyAxes(id, t)
      const [cos, sin] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
      const place = system.position(id, t)
      const [sun, earth] = [scale(place, -1), sub(system.position('earth', t), place)].map((way) => {
        const [a, b, c] = [x, y, z].map((axis) => dot(way, axis) / length(way))
        return [(cos * a + sin * b) * flip[0], (cos * b - sin * a) * flip[1], c * flip[2]]
      })
      let sum = 0
      for (let i = 0; i < faces.length; i += 3) {
        const area = Math.hypot(faces[i], faces[i + 1], faces[i + 2])
        const [lit, seen] = [sun, earth].map((way) => (faces[i] * way[0] + faces[i + 1] * way[1] + faces[i + 2] * way[2]) / area)
        if (lit > 0 && seen > 0) sum += area * lit * seen * (1 / (lit + seen) + 0.1)
      }
      return sum
    }
  }
  test.each(fixtures.light)('$id dims and brightens as telescopes saw', ({ id, nights }) => {
    const light = lightOf(id)
    /** How well the nights agree: 1 is perfect, 0 is chance. */
    const agree = (turn: number, flip = [1, 1, 1]) => nights.reduce((sum, night) => {
      const [seen, mine] = [night.map(([, brightness]) => brightness), night.map(([t]) => light(t, turn, flip))]
      const [a, b] = [seen, mine].map((row) => row.map((v) => v - row.reduce((x, y) => x + y) / row.length))
      return sum + dotOf(a, b) / Math.sqrt(dotOf(a, a) * dotOf(b, b)) / nights.length
    }, 0)
    const dotOf = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0)
    const right = agree(0)
    expect(right).toBeGreaterThan(0.93)
    for (const turn of [15, -15, 90]) expect(agree(turn), `${turn} degrees off`).toBeLessThan(right - 0.01)
    // The ends of Kleopatra are so alike that its light can hardly tell them apart, nor north from south. For that, see the test before.
    if (id === 'kleopatra') return
    for (const flip of [[1, -1, 1], [1, 1, -1], [1, -1, -1]]) expect(agree(0, flip), `turned over: ${flip}`).toBeLessThan(right - 0.05)
    expect(agree(180), 'half a turn off').toBeLessThan(right - 0.05)
  })

  test('Haumea points its long ends where three measurements say', () => {
    // How far its light had come past the middle of its bright side, in degrees, see scripts/build-constants.ts. A quarter turn
    // later, a long end points at Earth. The first two are good to 4 and 5 degrees. The paper of the last one does not say on
    // which side of the middle it was. Only before it goes with the others.
    for (const [when, past] of [['2017-01-21T03:09:00Z', 75.6], ['2025-03-16T12:04:35Z', 32.1], ['2026-05-04T20:17:00Z', -25]] as const) {
      const t = fromUnix(Date.parse(when) / 1000)
      const earth = system.position('earth', t)
      const emitted = t - length(sub(earth, system.position('haumea', t))) / C_KM_S / 86400
      const [way, [x, y]] = [sub(earth, system.position('haumea', emitted)), bodyAxes('haumea', emitted)]
      const off = 90 - (Math.atan2(dot(way, y), dot(way, x)) * 180) / Math.PI - past
      expect(Math.abs(((off % 180) + 270) % 180 - 90), when).toBeLessThan(8)
    }
  })

  test('Arrokoth showed New Horizons the side that is in its best picture', () => {
    // 5:26:54 UTC on January 1, 2019. Drawn from there with the shape, its outline covers 98% of the picture's, and 90 to 93% if
    // the shape is mirrored, turned by 20 degrees, or upside down. NASA's SPICE has the probe over 50.6 degrees south and 177.6
    // west, the Sun over 60.1 south and 125.5 east, and the paper (https://arxiv.org/abs/2605.30069) an angle of 32.6 degrees between them.
    const t = fromUnix(Date.UTC(2019, 0, 1, 5, 26, 54) / 1000)
    const [x, y, z] = bodyAxes('arrokoth', t)
    const place = system.position('arrokoth', t)
    const [probe, sun] = [sub(system.position('newhorizons', t), place), scale(place, -1)].map((way) => scale(way, 1 / length(way)))
    for (const [way, north, east] of [[probe, -50.6, -177.6], [sun, -60.1, 125.5]] as const) {
      expect(Math.abs((Math.asin(dot(way, z)) * 180) / Math.PI - north)).toBeLessThan(0.3)
      expect(apart((Math.atan2(dot(way, y), dot(way, x)) * 180) / Math.PI, east)).toBeLessThan(0.3)
    }
    expect(Math.abs((Math.acos(dot(probe, sun)) * 180) / Math.PI - 32.6)).toBeLessThan(0.3)
  })

  test('Itokawa points where both teams of Hayabusa say', () => {
    // Ours is that of Gaskell. The University of Aizu found the other one with its own shape, see itokawa_aizu504.tpc
    // beside our source. Their longitudes begin 8 degrees apart.
    const t = Date.UTC(2005, 9, 12) / 864e5 - 10957.5
    const { model } = physical('itokawa')!
    const { pm: [w0, w1, w2], poleRa, poleDec } = model!
    expect(apart(w0 + w1 * t + w2 * t * t, 138 + 712.143761102 * t)).toBeLessThan(9)
    expect(Math.hypot((poleRa[0] - 90.5253) * Math.cos((poleDec[0] * Math.PI) / 180), poleDec[0] + 66.2944)).toBeLessThan(1)
    // Lowry 2014: since August 21, 2001, sunlight has turned it by half of 3.54e-8 rad per day squared more than a steady rotation would.
    const more = (d: number) => w0 + w1 * d + w2 * d * d - 129.73 - 712.1437611 * d
    const [from, to] = [2452143.4815 - 2451545, 2461400.5 - 2451545]
    expect(more(to) - more(from)).toBeCloseTo(((3.54e-8 / 2) * (to - from) ** 2 * 180) / Math.PI, 1)
    expect(more(t)).toBeCloseTo(0, 5)
  })

  test('moons that always face their planet do so', () => {
    for (const b of BODIES) {
      const p = physical(b.id)
      if (!b.parent || !p?.model || Math.abs(Math.abs(p.spinDays!) / p.orbitDays! - 1) > 1e-3) continue
      for (const t of [-18000, -10000, 0, 9850, 18000, 36000]) {
        if (!system.exists(b.id, t)) continue
        const toPlanet = sub(system.position(b.parent, t), system.position(b.id, t))
        // Longitude 0 points at the planet, up to the sway of a slightly oval orbit.
        expect(dot(axesOf(b.id, t, system)[0], scale(toPlanet, 1 / length(toPlanet))), b.id).toBeGreaterThan(0.97)
      }
    }
  })
})

describe('stars', () => {
  // Right ascension and declination in degrees, distance in light-years, magnitude: J2000, from the Wikipedia article of each star.
  // It gives 408 to 548 for Betelgeuse, but the newest measurement says 222 parsecs: https://arxiv.org/abs/1706.06020
  const SKY: Record<string, [number, number, number, number]> = {
    sirius: [101.287, -16.716, 8.6, -1.46], vega: [279.234, 38.784, 25, 0.03], betelgeuse: [88.793, 7.407, 724, 0.5], spica: [201.298, -11.161, 250, 0.97],
    polaris: [37.955, 89.264, 446, 1.98], proximacentauri: [217.429, -62.679, 4.246, 11.13], canopus: [95.988, -52.696, 310, -0.74],
  }
  const [deg, tilt] = [Math.PI / 180, (84381.448 / 3600) * (Math.PI / 180)]
  test('stand where the sky has them, as far away and as bright', () => {
    for (const [name, [ra, dec, ly, magnitude]] of Object.entries(SKY)) {
      const { at } = STARS.find((s) => s.id === `star-${name}`)!
      const [x, y, z] = [Math.cos(dec * deg) * Math.cos(ra * deg), Math.cos(dec * deg) * Math.sin(ra * deg), Math.sin(dec * deg)]
      const there = [x, y * Math.cos(tilt) + z * Math.sin(tilt), z * Math.cos(tilt) - y * Math.sin(tilt)]
      const place = stars.place.subarray(at * 3, at * 3 + 3)
      const far = Math.hypot(...place)
      expect((there[0] * place[0] + there[1] * place[1] + there[2] * place[2]) / far, name).toBeGreaterThan(Math.cos(0.01 * deg))
      expect(Math.abs(far / ly - 1), name).toBeLessThan(0.12)
      // Betelgeuse and Proxima Centauri vary by more than that.
      expect(Math.abs(stars.look[at * 2] / 1000 + 5 * Math.log10(far / PARSEC_LY / 10) - magnitude), name).toBeLessThan(0.15)
    }
  })

  test('move as measured: Barnard’s Star, the fastest across the sky', () => {
    // From SIMBAD: 10.393 arcseconds a year, and closer by 110.5 km/s. As it comes closer, it seems to get faster, by 6 arcseconds in a century.
    const [from, to] = [0, 36500].map((t) => system.position('star-barnardsstar', t))
    const turned = Math.acos(dot(from, to) / length(from) / length(to)) / deg
    expect(turned * 3600).toBeCloseTo((10.393 * 36500) / 365.25 + 6, -1)
    expect((length(to) - length(from)) / (36500 * 86400)).toBeCloseTo(-110.5, 0)
  })

  test('the light we see left them in the right year', () => {
    // Wikipedia: Sirius is 8.60 light-years away, Proxima Centauri 4.246.
    for (const [day, sirius, proxima] of [['2026-01-10', 2017, 2021], ['2026-12-24', 2018, 2022]] as const) {
      const t = fromUnix(Date.parse(day) / 1000)
      expect(yearLeft('star-sirius', t, system), day).toBe(`in ${sirius}`)
      expect(yearLeft('star-proximacentauri', t, system), day).toBe(`in ${proxima}`)
    }
    // Where the error is larger than what is said, it is said more roughly.
    expect(yearLeft('star-betelgeuse', 0, system)).toBe('about 720 years ago')
    expect(yearLeft('star-regulus', 0, system)).toMatch(/^around 19\d\d$/)
  })

  test('a distance has no more digits than its error allows', () => {
    const far = (id: BodyId) => formatFar(system.distance(id, 'sun', 0), id, system)
    expect(far('star-betelgeuse')).toBe('720 light-years')
    expect(far('star-proximacentauri')).toBe('4.246 light-years')
    expect(formatFar(0.5 * LY_KM, 'star-proximacentauri', system)).toBe('4.73 trillion km')
  })

  test('damaged files are refused', () => {
    const [sky, away] = ['stars', 'distances'].map((name) => new Uint8Array(readFileSync(`src/data/${name}.bin`)).buffer)
    expect(readStars(sky, away).count).toBe(stars.count)
    for (const [a, b] of [[sky.slice(1), away], [sky, away.slice(1)], [sky.slice(SKY_BYTES), away], [sky, new ArrayBuffer(0)], [sky.slice(0, 2 * SKY_BYTES), away.slice(0, 2 * AWAY_BYTES)]]) expect(() => readStars(a, b)).toThrow(LoadError)
  })

  test('hold nothing impossible, and every name leads to a place', () => {
    for (let i = 0; i < stars.count; i++) {
      const far = Math.hypot(...stars.place.subarray(i * 3, i * 3 + 3))
      expect(far > 4 && (far < 12000 || Math.abs(far / NOWHERE - 1) < 1e-6), String(i)).toBe(true)
      const color = stars.look[i * 2 + 1]
      expect(color === UNMEASURED || (color > -500 && color < 6000), String(i)).toBe(true)
    }
    for (const { id, at } of STARS) expect(Math.hypot(...stars.place.subarray(at * 3, at * 3 + 3)), id).toBeLessThan(12000)
    expect(new Set(STARS.map((s) => s.id)).size).toBe(STARS.length)
  })
})

describe('time and light', () => {
  test('UTC round trip', () => {
    for (const iso of ['1965-03-01T00:00:00Z', '1999-01-01T00:00:00Z', '2026-12-23T12:34:56Z', '2090-06-01T00:00:00Z']) {
      const unix = Date.parse(iso) / 1000
      expect(toUnix(fromUnix(unix))).toBeCloseTo(unix, 3)
    }
    expect(fromUnix(Date.UTC(2000, 0, 1, 11, 58, 55, 816) / 1000)).toBeCloseTo(0, 8)
  })

  test('light from the Sun reaches the place Earth will be', () => {
    const t0 = fromUnix(Date.UTC(2026, 11, 23) / 1000)
    const { direction, seconds, startKm } = system.aimLight('earth', t0)!
    const photon = scale(direction, startKm + seconds * C_KM_S)
    expect(length(sub(photon, system.position('earth', t0 + seconds / 86400)))).toBeLessThan(1)
    expect(seconds).toBeGreaterThan(480)
    expect(seconds).toBeLessThan(510)
  })

  test('light that would arrive after the data of a probe is not aimed', () => {
    const { end } = system.curve('pioneer10').meta
    expect(system.aimLight('pioneer10', end - 0.5)).toBeNull()
    expect(system.aimLight('pioneer10', end - 2)).not.toBeNull()
  })

  test('Voyager 1 is one light-day from Earth in November 2026', () => {
    const lightDay = C_KM_S * 86400
    const at = (d: number) => system.distance('earth', 'voyager1', fromUnix(Date.UTC(2026, 10, d) / 1000))
    expect(at(18)).toBeLessThan(lightDay)
    expect(at(19)).toBeGreaterThan(lightDay)
    expect(at(18) / AU_KM).toBeCloseTo(173.138, 2)
  })
})

test('the orbit of a planet lies as far from the Sun in a direction as the planet does when it passes there', () => {
  for (const [id, days] of [['mercury', 88], ['earth', 365], ['mars', 687], ['jupiter', 4333]] as const) {
    const t = 9854
    for (const part of [0, 0.2, 0.5, 0.8]) {
      const there = system.position(id, t + part * days)
      // Seen from straight above, so the height of the direction does not matter.
      const far = system.orbitToward(id, [there[0], there[1], 0], t)
      // Within one orbit, the pull of the other planets changes it by less than 0.2%.
      expect(Math.abs(far / length(there) - 1), `${id}, ${part}`).toBeLessThan(part ? 2e-3 : 1e-6)
    }
  }
})

/** Smallest distance between two bodies on a day, searched to the second. */
function closest(a: BodyId, b: BodyId, date: string) {
  let t = fromUnix(Date.parse(`${date}T12:00:00Z`) / 1000)
  for (let step = 0.25; step > 1e-6; step /= 2) {
    const at = [t - step, t, t + step].map((x) => system.distance(a, b, x))
    t += (at.indexOf(Math.min(...at)) - 1) * step
  }
  return system.distance(a, b, t)
}

test('famous encounters happen as published', () => {
  // https://en.wikipedia.org/wiki/99942_Apophis: 38,015 km from the center of Earth, give or take 3.3 km.
  expect(closest('apophis', 'earth', '2029-04-13')).toBeGreaterThan(38005)
  expect(closest('apophis', 'earth', '2029-04-13')).toBeLessThan(38025)
  // https://science.nasa.gov/mission/new-horizons/: 12,500 km above Pluto.
  expect(closest('newhorizons', 'pluto', '2015-07-14') - 1188).toBeGreaterThan(12000)
  expect(closest('newhorizons', 'pluto', '2015-07-14') - 1188).toBeLessThan(13000)
  // Voyager 1 at Titan, https://science.nasa.gov/mission/voyager/: about 6,490 km from its center.
  expect(closest('voyager1', 'titan', '1980-11-12')).toBeGreaterThan(6300)
  expect(closest('voyager1', 'titan', '1980-11-12')).toBeLessThan(6700)
})

test('Hill radii match published values', () => {
  // https://en.wikipedia.org/wiki/Hill_sphere: Earth 1.471, Neptune 115 million km, Moon about 60,000 km.
  expect(system.hill('earth', 0) / 1e6).toBeCloseTo(1.47, 1)
  expect(system.hill('neptune', 0) / 1e6).toBeGreaterThan(110)
  expect(system.hill('neptune', 0) / 1e6).toBeLessThan(120)
  expect(system.hill('moon', 0)).toBeGreaterThan(5.5e4)
  expect(system.hill('moon', 0)).toBeLessThan(6.6e4)
  // Nobody has measured the mass of Arrokoth. The camera has to stay with it while New Horizons passes in 3,538 km.
  expect(system.hill('arrokoth', 6940)).toBeGreaterThan(2e4)
  // The mass of a spacecraft is not here, either. One with a model counts as a small lump of snow, and the others as nothing.
  expect(system.hill('newhorizons', 6940)).toBeLessThan(20)
  expect(system.hill('roadster', 6940)).toBe(0)
})

describe('facts', () => {
  test('every value has a source with a link, and nothing is missing without notice', () => {
    for (const b of BODIES) {
      const { start, end } = system.span(b.id)
      // Both ends, because probes get other rows once they are at a planet.
      const rows = [Math.max(start, RANGE.start), 9850, Math.min(end, RANGE.end)].filter((t) => system.exists(b.id, t)).flatMap((t) => facts(b.id, t, system))
      expect(rows.length).toBeGreaterThan(3)
      for (const r of rows) expect(r.value, `${b.id}: ${r.label}`).not.toMatch(/NaN|undefined|Infinity/)
      for (const n of noteOf(b.id, system)) expect(n.text).not.toMatch(/NaN|undefined/)
      for (const s of [...rows.map((r) => r.source), ...noteOf(b.id, system).map((n) => n.source)]) {
        expect(s.length).toBeGreaterThan(0)
        for (const id of s) {
          expect(SOURCES[id], `${b.id}: ${id}`).toBeDefined()
          expect(sourceUrl(id, b.id)).toMatch(/^https:\/\/[^ ]+$/)
          expect(sourceUrl(id, b.id)).not.toContain('undefined')
        }
      }
      expect(b.wikipedia).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//)
    }
  })

  test.each(['hyperion', 'nix'] as const)('the card of %s says first that its direction means nothing', (id) => {
    expect(noteOf(id, system)[0].text).toContain('stands still, in a direction that means nothing')
  })

  test('what is missing on a date says why', () => {
    const at = (year: number, month = 0) => fromUnix(Date.UTC(year, month, 1) / 1000)
    expect(absence('cassini', at(1990), system).text).toBe('Before October 15, 1997, Cassini was still on the ground.')
    expect(absence('cassini', at(2020), system).text).toBe('Cassini burned up in Saturn’s atmosphere on September 15, 2017.')
    expect(absence('roadster', at(2095), system).text).toBe('JPL’s data for the Tesla Roadster ends in December 2089.')
    for (const { id } of BODIES) {
      const { start, end } = system.span(id)
      for (const t of [start - 0.01, end + 0.01]) if (t > RANGE.start && t < RANGE.end) expect(absence(id, t, system).text, id).not.toMatch(/NaN|undefined|Invalid/)
    }
  })

  test('probes circle a planet from the day they arrive', () => {
    const around = (id: BodyId, ...date: [number, number, number]) => system.around(id, fromUnix(Date.UTC(...date) / 1000))
    expect(around('cassini', 2004, 0, 1)).toBeUndefined()
    expect(around('cassini', 2008, 0, 1)).toBe('saturn')
    expect(around('galileo', 1994, 0, 1)).toBeUndefined()
    expect(around('galileo', 1998, 0, 1)).toBe('jupiter')
    expect(around('webb', 2026, 11, 23)).toBe('earth')
    expect(around('moon', 2026, 11, 23)).toBe('earth')
  })

  test('moons know their planet', () => {
    for (const b of BODIES) if (b.parent && !b.deep) expect(b.kind).toBe(`Moon of ${info(b.parent).name}`)
  })
})
