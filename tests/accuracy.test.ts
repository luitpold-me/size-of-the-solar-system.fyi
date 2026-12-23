import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { BODIES, info, isProbe, type BodyId } from '../src/bodies.ts'
import { Track, Waves } from '../src/ephemeris.ts'
import { SOURCES, facts, noteOf, sourceUrl } from '../src/facts.ts'
import { bodyAxes } from '../src/rotation.ts'
import { AU_KM, C_KM_S, dot, length, physical, scale, sub } from '../src/system.ts'
import { RANGE, fromUnix, toUnix } from '../src/time.ts'
import { curves, fixtures, system } from './data.ts'

const worstOf = (rows: typeof fixtures.positions, at: (r: (typeof rows)[number]) => ReturnType<typeof system.position>) =>
  Math.max(...rows.map((r) => length(sub(at(r), r.p))))

const PROBES = new Set<string>(BODIES.filter((b) => isProbe(b.id)).map((b) => b.id))

describe('curves match JPL Horizons', () => {
  // Allowed error in km. Moons described by waves may be off a little more, by far less than their own size.
  const LIMITS: Record<string, number> = { hyperion: 100, europa: 20, iapetus: 15, mimas: 15, phobos: 0.6 }
  test('within 1.2 km for tracks and 10 km for waves, except Hyperion, Europa, Iapetus and Mimas', () => {
    const rows = [...curves].map(([id, curve]) => {
      const worst = worstOf(fixtures.positions.filter((r) => r.id === id && r.what === 'curve'), (r) => curve.position(r.t))
      return { id, worst, limit: LIMITS[id] ?? (curve instanceof Waves ? 10 : 1.2) }
    })
    console.log(rows.map((r) => `${r.id} ${r.worst.toFixed(2)}`).join(', '))
    expect(rows.length).toBe(BODIES.length - 1)
    expect(rows.filter((r) => !(r.worst < r.limit))).toEqual([])
  })

  test('no moon strays further than the README says, at any of the samples of 150 years', () => {
    const limits: Record<string, number> = { hyperion: 220, europa: 21 }
    for (const { meta } of curves.values()) {
      if (PROBES.has(meta.id)) continue // JPL's own jumps, see README
      expect(meta.worstKm, meta.id).toBeLessThan(meta.kind === 'track' ? 1.2 : (limits[meta.id] ?? 17))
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
    expect(rows.length).toBe(132)
    const worst = worstOf(rows, (r) => sub(system.position(r.id as BodyId, r.t), system.curve(r.near!).position(r.t)))
    console.log('flybys', worst.toFixed(2))
    expect(worst).toBeLessThan(3)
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
      let worst = 0
      for (let i = 0; i < 200; i++) {
        const t = -18000 + i * 271.3137
        curve.position(t) // the first question is answered by the sum itself
        worst = Math.max(worst, length(sub(curve.position(t), curve.exact(t))))
      }
      expect(worst, curve.meta.id).toBeLessThan(0.5)
    }
  })

  test('tracks have no visible steps between their pieces', () => {
    for (const curve of curves.values()) {
      // JPL's own files for the probes jump by some km where two solutions were joined.
      if (!(curve instanceof Track) || PROBES.has(curve.meta.id)) continue
      const inner = [...curve.breaks].filter((t) => t > RANGE.start && t < RANGE.end)
      const worst = Math.max(...inner.map((t) => length(sub(curve.position(t - 1e-7), curve.position(t + 1e-7)))))
      expect(worst, curve.meta.id).toBeLessThan(2.5)
    }
  })

  test('never extrapolates', () => {
    expect(() => system.position('voyager1', -10000)).toThrow(/no JPL data/)
    expect(() => system.position('io', 50000)).toThrow(/no JPL data/)
  })

  test('everything but the probes exists from 1950 to 2100', () => {
    for (const { id } of BODIES) for (const t of [RANGE.start, 0, RANGE.end]) if (!isProbe(id)) expect(system.position(id, t).every(Number.isFinite)).toBe(true)
  })
})

describe('rotation matches JPL Horizons', () => {
  test('every body with a rotation model shows the right side to the Sun', () => {
    const rows = [...new Set(fixtures.facing.map((f) => f.id))].map((id) => {
      const [a, b, c] = physical(id)!.radii
      const of = (sign: number) => Math.max(...fixtures.facing.filter((f) => f.id === id).map((r) => {
        const emitted = r.t - length(system.position(id, r.t)) / C_KM_S / 86400
        const p = system.position(id, emitted)
        const [x, y, z] = bodyAxes(id, emitted)
        const s = scale(p, -1 / length(p))
        const lon = (sign * Math.atan2(dot(s, y), dot(s, x)) * 180) / Math.PI
        const lat = (Math.atan2(dot(s, z) * (a / c) ** 2, Math.hypot(dot(s, x), dot(s, y))) * 180) / Math.PI
        const dLon = Math.abs(((((lon - r.lon) % 360) + 540) % 360) - 180) * Math.cos((r.lat * Math.PI) / 180)
        return Math.max(dLon, b === a ? Math.abs(lat - r.lat) : 0)
      }))
      // Horizons counts longitude westward on planets and their moons if they turn forward, and eastward on all others.
      const west = info(info(id).parent ?? id).kind === 'Planet' && physical(id)!.spinDays! > 0 && id !== 'earth' && id !== 'moon'
      return { id, worst: of(west ? -1 : 1) }
    })
    console.log(rows.map((r) => `${r.id} ${r.worst.toFixed(3)}`).join(', '))
    // For Ceres and Vesta JPL has newer spin rates from the Dawn mission than NASA's pck00011, our source.
    const limits: Partial<Record<BodyId, number>> = { ceres: 1.6, vesta: 3.2 }
    expect(rows.filter((r) => !(r.worst < (limits[r.id] ?? 0.4)))).toEqual([])
  })

  test('moons that always face their planet do so', () => {
    for (const b of BODIES) {
      const p = physical(b.id)
      if (!b.parent || !p?.model || Math.abs(Math.abs(p.spinDays!) / p.orbitDays! - 1) > 1e-3) continue
      for (const t of [-10000, 0, 9850, 30000]) {
        const toPlanet = sub(system.position(b.parent, t), system.position(b.id, t))
        // Longitude 0 points at the planet, up to the sway of a slightly oval orbit.
        expect(dot(bodyAxes(b.id, t)[0], scale(toPlanet, 1 / length(toPlanet))), b.id).toBeGreaterThan(0.97)
      }
    }
  })
})

test('bright stars are where the sky has them', () => {
  // Right ascension and declination in degrees, J2000, from https://en.wikipedia.org/wiki/List_of_brightest_stars.
  const sky: Record<string, [number, number, number]> = { Sirius: [101.287, -16.716, -1.46], Vega: [279.234, 38.784, 0.03], Betelgeuse: [88.793, 7.407, 0.5], Spica: [201.298, -11.161, 0.97] }
  const stars = new Float32Array(new Uint8Array(readFileSync('src/data/stars.bin')).buffer)
  const [deg, tilt] = [Math.PI / 180, (84381.448 / 3600) * (Math.PI / 180)]
  for (const [name, [ra, dec, magnitude]] of Object.entries(sky)) {
    const [x, y, z] = [Math.cos(dec * deg) * Math.cos(ra * deg), Math.cos(dec * deg) * Math.sin(ra * deg), Math.sin(dec * deg)]
    const there = [x, y * Math.cos(tilt) + z * Math.sin(tilt), z * Math.cos(tilt) - y * Math.sin(tilt)]
    let brightest = Infinity
    for (let i = 0; i < stars.length; i += 5) {
      if (there[0] * stars[i] + there[1] * stars[i + 1] + there[2] * stars[i + 2] > Math.cos(0.02 * deg)) brightest = Math.min(brightest, stars[i + 3])
    }
    expect(Math.abs(brightest - magnitude), name).toBeLessThan(0.15)
  }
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
})

describe('facts', () => {
  test('every value has a source with a link, and nothing is missing without notice', () => {
    for (const b of BODIES) {
      const rows = facts(b.id, 9850, system)
      expect(rows.length).toBeGreaterThan(3)
      for (const r of rows) expect(r.value, `${b.id}: ${r.label}`).not.toMatch(/NaN|undefined|Infinity/)
      for (const n of noteOf(b.id)) expect(n.text).not.toMatch(/NaN|undefined/)
      for (const s of [...rows.map((r) => r.source), ...noteOf(b.id).map((n) => n.source)]) {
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

  test('moons know their planet', () => {
    for (const b of BODIES) if (b.parent) expect(b.kind).toBe(`Moon of ${info(b.parent).name}`)
  })
})
