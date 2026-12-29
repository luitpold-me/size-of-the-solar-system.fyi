import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { OBLIQUITY, cross } from '../src/elements.ts'
import near from '../src/data/near.json'
import type { SetsMeta, Vec3 } from '../src/ephemeris.ts'
import { SOURCES, absence, facts, noteOf, orbitFacts, orbitNotes } from '../src/facts.ts'
import { ORBITS, altitude, heightOf, orbitOf, ringOf, setsOf } from '../src/orbits.ts'
import { circle } from '../src/paths.ts'
import { bodyAxes, equatorOf } from '../src/rotation.ts'
import { readSets, type ElementSet } from '../src/set-files.ts'
import { AHEAD, RING, Sets } from '../src/sets.ts'
import { dot, length, physical, sub, unit } from '../src/system.ts'
import { temeOf } from '../src/teme.ts'
import { fromUnix } from '../src/time.ts'
import { fixtures, system } from './data.ts'

const DEG = 180 / Math.PI
const at = (date: string) => fromUnix(Date.parse(date) / 1000)
const LOW = near.map(({ id }) => id.split('@')[0] as BodyId)
const share = (values: number[], s: number) => values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * s)]

describe('what circles Earth', () => {
  test('is where JPL has it, at moments the fits have never seen', () => {
    /** In half of all cases, and in nineteen of twenty, km. Where engines were on, JPL's own path is only a guess, and one moment in a hundred can meet that. */
    const LIMITS: Record<string, [number, number]> = { iss: [1, 3], hubble: [0.7, 1.5], tiangong: [1.2, 5], mir: [1.5, 8], goes: [5, 15], chandra: [30, 55] }
    for (const id of LOW) {
      const all = fixtures.positions.filter((r) => (r.id as string) === `${id}@earth`)
      expect(all.length, id).toBe(80)
      // In a hole, JPL's own path is not one that anything could fly.
      const rows = all.filter((r) => system.exists(id, r.t))
      expect(rows.length, id).toBeGreaterThan(75)
      const off = rows.map((r) => length(sub(system.curve(id).position(r.t), r.p)))
      console.log(id, 'off by', [0.5, 0.95, 1].map((s) => share(off, s).toFixed(2)).join(', '), 'km in 50, 95, 100%')
      expect(share(off, 0.5), id).toBeLessThan(LIMITS[id][0])
      expect(share(off, 0.95), id).toBeLessThan(LIMITS[id][1])
    }
  })

  test('the ISS is where NASA flies it', () => {
    // From the file that its flight controllers publish, https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt,
    // on December 18, 2026. In km along the axes of the year 2000, and none of it is in our data.
    const FLOWN: [string, Vec3][] = [
      ['2026-12-18T12:00:00Z', [-3372.124335626890, -2832.948711203170, 5160.696125018990]],
      ['2026-12-18T18:00:00Z', [-4444.709913066670, 2222.011182538590, 4625.069661893290]],
    ]
    const [c, s] = [Math.cos(OBLIQUITY), Math.sin(OBLIQUITY)]
    for (const [date, [x, y, z]] of FLOWN) expect(length(sub(system.curve('iss').position(at(date)), [x, y * c + z * s, z * c - y * s])), date).toBeLessThan(3)
  })

  test('flies as high, as fast, and as tilted as its operators say', () => {
    const value = (id: BodyId, label: string, date: string) => facts(id, at(date), system).find((f) => f.label === label)!.value
    // NASA: 28.5°, and 515 km in 2022, https://www.nasa.gov/missions/hubble/nasa-spacex-to-study-hubble-telescope-reboost-possibility/ says 335 miles.
    expect(value('hubble', 'Tilt to the equator', '2022-09-29')).toBe('28.5°')
    expect(Math.abs(altitude('hubble', at('2022-09-29'), system) - 539)).toBeLessThan(12)
    expect(value('iss', 'Tilt to the equator', '2020-06-01')).toBe('51.6°')
    expect(altitude('iss', at('2020-06-01'), system)).toBeGreaterThan(400)
    expect(altitude('iss', at('2020-06-01'), system)).toBeLessThan(440)
    expect(system.speed('iss', at('2020-06-01'), 'earth', 5)!).toBeCloseTo(7.66, 1)
    // The builders of Tiangong: 41 to 43°, 340 to 450 km, https://doi.org/10.34133/space.0035
    const { tilt } = setsOf('tiangong', system)!.at(at('2023-06-01'))
    expect(tilt).toBeGreaterThan(41)
    expect(tilt).toBeLessThan(43)
    // Its place in the east: 75.2° west, by section 2 of https://www.ospo.noaa.gov/resources/documents/GOES-RSeriesDataBook.pdf.
    expect(value('goes', 'Stands above the equator at', '2026-06-01')).toBe('75° west')
    expect(Math.abs(altitude('goes', at('2026-06-01'), system) - 35786)).toBeLessThan(60)
  })

  test('says nothing about the weeks in which nothing was tracked', () => {
    const { holes } = near.find(({ id }) => id === 'mir@earth')! as unknown as SetsMeta
    expect(holes!.length).toBeGreaterThan(0)
    for (const [id, [from, until]] of [...holes!.map((hole) => ['mir', hole] as const), ...(near.find(({ id }) => id === 'goes@earth')! as unknown as SetsMeta).holes!.map((hole) => ['goes', hole] as const)]) {
      const t = (from + until) / 2
      expect(system.exists(id, t), id).toBe(false)
      expect(absence(id, t, system).text).toContain('There is no data')
      for (const x of [from, until]) expect(system.exists(id, x)).toBe(true)
    }
  })

  test('covers the time from its launch to two weeks after the data, and for half a year more its orbit', () => {
    for (const id of LOW) {
      const { start, end } = system.span(id)
      expect(system.exists(id, start - 0.01), id).toBe(false)
      expect(system.exists(id, start + 0.01), id).toBe(true)
      expect(system.exists(id, end + 0.01), id).toBe(false)
      expect(() => system.curve(id).position(end + 0.01)).toThrow()
      expect(absence(id, start - 5, system).text, id).toMatch(/still on the ground|starts in/)
    }
    for (const orbit of ORBITS) {
      const sets = setsOf(orbit.of, system)!
      expect(sets.meta.end).toBeCloseTo(sets.measured + AHEAD, 3)
      expect(ringOf(orbit, sets.meta.end - 0.1, system)).toBeNull()
      expect(ringOf(orbit, sets.measured + RING + 0.1, system)).toBeNull()
      const t = sets.meta.end + 0.1
      const ring = ringOf(orbit, t, system)!
      // It goes on where the last places were: they lie in its plane, and at its height but for the little that it is out of round.
      const p = system.curve(orbit.of).position(sets.meta.end)
      expect(Math.abs(Math.asin(dot(p, cross(...ring.axes)) / length(p))) * DEG, orbit.id).toBeLessThan(0.5)
      expect(Math.abs(length(p) - ring.km), orbit.id).toBeLessThan(25)
      for (const f of [...orbitFacts(ring), ...orbitNotes(orbit, ring, system).map((n) => ({ value: n.text, source: n.source }))]) {
        expect(f.value, orbit.id).not.toMatch(/NaN|undefined|Infinity/)
        for (const s of f.source) expect(SOURCES[s], s).toBeDefined()
      }
    }
    expect(absence('mir', at('2010-01-01'), system).text).toContain('burned up')
    expect(noteOf('iss', system).map((n) => n.text).join(' ')).toContain('After two weeks, only its orbit is shown.')
    expect(noteOf('goes', system).map((n) => n.text).join(' ')).toContain('not shown anymore')
  })

  test('the orbit turns as published, and is a circle in its plane', () => {
    const t = setsOf('iss', system)!.meta.end + 1
    const ring = ringOf(orbitOf('iss')!, t, system)!
    // By the first term of the formula for it, with how flat Earth is, J2, from the model WGS 84.
    const J2 = 1.08263e-3
    const [wide] = physical('earth')!.radii!
    const perDay = -1.5 * J2 * (wide / ring.km) ** 2 * Math.sqrt(physical('earth')!.gm! / ring.km ** 3) * Math.cos(ring.tilt / DEG) * 86400 * DEG
    expect(ring.turn / perDay).toBeCloseTo(1, 2)
    expect(ring.turn).toBeLessThan(-4.5)
    expect(heightOf(ring)).toBeGreaterThan(400)
    expect(heightOf(ring)).toBeLessThan(440)
    const normal = cross(...ring.axes)
    expect(Math.acos(dot(normal, equatorOf(t)[2])) * DEG).toBeCloseTo(ring.tilt, 2)
    const { count, points } = circle([0, 0, 0], ring.km, [7000, 0, 0], 1000, ring.axes)
    for (let i = 0; i < count; i += 40) {
      const p = [0, 1, 2].map((k) => points[i * 3 + k]) as Vec3
      expect(length(p)).toBeCloseTo(ring.km, 6)
      expect(Math.abs(dot(p, normal))).toBeLessThan(1e-6)
    }
  })

  test('flies the way its places lead, and has a speed until the very end', () => {
    for (const id of LOW) {
      const sets = setsOf(id, system)!
      const { start, end } = system.span(id)
      for (let i = 1; i < 200; i++) {
        const t = start + ((end - start) * i) / 200
        const s = 2 / 86400
        if (!sets.covers(t - s) || !sets.covers(t + s) || sets.at(t - s) !== sets.at(t + s)) continue
        const by = sub(sets.position(t + s), sets.position(t - s)).map((x) => x / 4) as Vec3
        expect(length(sub(sets.flight(t), by)), `${id} at ${t}`).toBeLessThan(4e-3)
      }
      for (const t of [start, end]) {
        expect(length(sets.flight(t)), id).toBeGreaterThan(0.5)
        expect(facts(id, t, system).find(({ label }) => label === 'Speed around Earth')!.value, id).not.toMatch(/^0 /)
      }
    }
    expect(() => setsOf('mir', system)!.flight(system.span('mir').end + 0.001)).toThrow('no data')
  })

  test('jumps no further from one orbit to the next than the cards say', () => {
    for (const id of LOW) {
      const sets = setsOf(id, system)!
      const { jumpKm } = near.find((x) => x.id === `${id}@earth`)!
      let most = 0
      for (const { from } of (sets as unknown as { sets: ElementSet[] }).sets.slice(1)) {
        const s = 1e-7
        if (sets.covers(from - s) && sets.covers(from + s)) most = Math.max(most, length(sub(sets.position(from + s), sets.position(from - s))))
      }
      // It flies on by 0.1 km in between.
      expect(most, id).toBeLessThan(jumpKm + 0.5)
      expect(most, id).toBeGreaterThan(jumpKm - 2)
      expect(noteOf(id, system).some(({ text }) => text.includes('It jumps by up to')), id).toBe(id !== 'chandra')
    }
  })

  test('newer orbits go on where the file ends, and a long gap stays empty', () => {
    const meta = near.find(({ id }) => id === 'iss@earth')! as SetsMeta
    const file = new Uint8Array(gunzipSync(readFileSync('src/data/near.bin'))).buffer
    const make = () => new Sets(meta, readSets(file, meta))
    const [old, last] = [make(), readSets(file, meta).at(-1)!]
    const later = (days: number): ElementSet => ({ ...last, epoch: meta.measured! + days, from: 0 })
    const soon = make()
    soon.extend([later(-3), later(1), later(2)])
    expect(soon.measured).toBeCloseTo(meta.measured! + 2, 6)
    expect(soon.covers(meta.measured! + 2 + AHEAD - 0.1)).toBe(true)
    // What the file has stays as it is.
    expect(soon.position(meta.measured! - 2)).toEqual(old.position(meta.measured! - 2))
    expect(soon.at(meta.measured! + 0.4)).toEqual(last)
    expect(soon.at(meta.measured! + 0.6).epoch).toBeCloseTo(meta.measured! + 1, 6)
    const late = make()
    late.extend([later(60)])
    expect(late.covers(meta.measured! + AHEAD - 0.1)).toBe(true)
    expect(late.covers(meta.measured! + 30)).toBe(false)
    expect(late.covers(meta.measured! + 59.5)).toBe(true)
    expect(late.stretch(meta.measured!)).toEqual([meta.start, meta.measured! + AHEAD])
    expect(late.stretch(meta.measured! + 59.5)).toEqual([meta.measured! + 59, meta.measured! + 60 + AHEAD])
    // One that burns up ends when it does, and one through the ground never gets in.
    const low = make()
    low.extend([{ ...later(1), turns: 16.45, ex: 0, ey: 0, drag: 0.01 }])
    expect(low.meta.end).toBeLessThan(meta.measured! + 1 + AHEAD)
    for (let t = meta.measured!; t < low.meta.end; t += 0.01) expect(length(low.position(t))).toBeGreaterThan(6378)
    const wrong = make()
    wrong.extend([{ ...later(1), ex: 0.3 }])
    expect(wrong.measured).toBe(old.measured)
    // Nothing older gets in.
    const same = make()
    same.extend([later(-1)])
    expect(same.measured).toBe(old.measured)
  })
})

test('the axes of published orbits turn with the equator of the day', () => {
  for (const t of [-9000, 0, 9858]) {
    const rows = temeOf(t)
    rows.forEach((a, i) => rows.forEach((b, k) => expect(dot(a, b)).toBeCloseTo(i === k ? 1 : 0, 12)))
    // The model of the IAU leaves out that the axis nods, by up to 9 arcseconds.
    expect(Math.acos(Math.min(1, dot(rows[2], equatorOf(t)[2]))) * DEG * 3600).toBeLessThan(12)
  }
})

test('Earth hides the Sun from the ISS for a good third of every orbit, and nowhere in space', () => {
  const t = at('2026-10-01T00:00:00Z')
  const north = bodyAxes('earth', t)[2]
  const earth = system.position('earth', t)
  const away = unit(earth)
  const [wide] = physical('earth')!.radii!
  const beside = unit(cross(away, north))
  const lit = (behind: number, aside: number) => system.sunlit([0, 1, 2].map((k) => earth[k] + away[k] * behind + beside[k] * aside) as Vec3, 'earth', north, t)
  expect(lit(7000, 0)).toBe(0)
  expect(lit(-7000, 0)).toBe(1)
  expect(lit(7000, 7000)).toBe(1)
  // Half of the Sun is left where its middle touches the edge of Earth.
  const half = wide
  expect(lit(2000, half)).toBeGreaterThan(0.35)
  expect(lit(2000, half)).toBeLessThan(0.65)
  // Beyond the tip of the full shadow, 1.38 million km away, a ring of the Sun is left around Earth.
  expect(lit(1.3e6, 0)).toBe(0)
  expect(lit(1.6e6, 0)).toBeGreaterThan(0.1)
  expect(lit(1.6e6, 0)).toBeLessThan(0.4)
  const steps = 2000
  const dark = Array.from({ length: steps }, (_, i) => {
    const at = t + (i / steps) * 0.06458
    return system.sunlit(system.position('iss', at), 'earth', bodyAxes('earth', at)[2], at)
  }).filter((x) => x === 0).length / steps
  // The same from the shape of a round orbit in a shadow like a tube, by the angle between the Sun and the plane of the orbit.
  const [p, q] = [t, t + 0.01].map((x) => system.curve('iss').position(x))
  const above = Math.abs(dot(unit(cross(p, q)), away))
  const far = length(p)
  const expected = Math.acos(Math.sqrt(far * far - wide * wide) / (far * Math.sqrt(1 - above * above))) / Math.PI
  expect(expected).toBeGreaterThan(0.3)
  expect(Math.abs(dark - expected)).toBeLessThan(0.01)
})
