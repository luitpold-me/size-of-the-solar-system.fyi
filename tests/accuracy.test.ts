import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import constants from '../src/data/constants.json'
import manifest from '../src/data/ephemeris.json'
import { loadTracks, type EphemerisManifest, type Vec3 } from '../src/ephemeris.ts'
import { bodyAxes } from '../src/rotation.ts'
import { AU_KM, C_KM_S, SolarSystem, dot, length, scale, sub, type BodyId } from '../src/system.ts'
import { BODIES, SOURCES, facts } from '../src/facts.ts'
import { orbitPath, voyagerPath } from '../src/paths.ts'
import { RANGE, fromUnix, toUnix } from '../src/time.ts'

const buf = readFileSync('public/data/ephemeris.bin')
const file = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
const system = new SolarSystem(loadTracks(manifest as EphemerisManifest, file))
const fixtures = JSON.parse(readFileSync('tests/fixtures/horizons.json', 'utf8')) as {
  positions: { id: BodyId; t: number; p: Vec3 }[]
  facing: { id: 'earth' | 'moon' | 'neptune'; t: number; lon: number; lat: number }[]
}

describe('positions match JPL Horizons', () => {
  const limits: Record<string, number> = { earth: 1, moon: 1, neptune: 1, voyager1: 5 }
  for (const [id, limit] of Object.entries(limits)) {
    test(`${id} within ${limit} km`, () => {
      const rows = fixtures.positions.filter((r) => r.id === id)
      expect(rows.length).toBeGreaterThan(20)
      const errors = rows.map((r) => {
        const p = id === 'moon' ? system.track('moon').position(r.t) : system.position(r.id, r.t)
        return length(sub(p, r.p))
      })
      console.log(id, 'worst error km', Math.max(...errors).toFixed(3))
      expect(Math.max(...errors)).toBeLessThan(limit)
    })
  }

  test('JPL\'s own two Neptune solutions stay within 2,200 km of each other', () => {
    for (const r of fixtures.positions.filter((f) => (f.id as string) === 'neptune-nep098')) {
      expect(length(sub(system.position('neptune', r.t), r.p))).toBeLessThan(2200)
    }
  })

  test('never extrapolates', () => {
    expect(() => system.position('voyager1', -10000)).toThrow(/no JPL data/)
  })
})

describe('rotation matches JPL Horizons', () => {
  // Earth: the IAU model ignores the slow drift between clock time and Earth's real spin.
  const limits = { earth: 0.4, moon: 0.05, neptune: 0.05 }
  for (const id of ['earth', 'moon', 'neptune'] as const) {
    test(`${id} shows the right side to the Sun`, () => {
      const [a, , c] = constants.bodies[id].radii
      let worst = 0
      for (const r of fixtures.facing.filter((f) => f.id === id)) {
        const emitted = r.t - length(system.position(id, r.t)) / C_KM_S / 86400
        const p = system.position(id, emitted)
        const [x, y, z] = bodyAxes(id, emitted)
        const s = scale(p, -1 / length(p))
        // Horizons counts Neptune's longitude westward, Earth's and the Moon's eastward.
        const sign = id === 'neptune' ? -1 : 1
        const lon = (sign * Math.atan2(dot(s, y), dot(s, x)) * 180) / Math.PI
        const lat = (Math.atan2(dot(s, z) * (a / c) ** 2, Math.hypot(dot(s, x), dot(s, y))) * 180) / Math.PI
        const dLon = Math.abs(((lon - r.lon + 540) % 360) - 180)
        worst = Math.max(worst, dLon, Math.abs(lat - r.lat))
      }
      console.log(id, 'worst error deg', worst.toFixed(3))
      expect(worst).toBeLessThan(limits[id])
    })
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
    const { direction, seconds, startKm } = system.aimLight('earth', t0)
    const photon = scale(direction, startKm + seconds * C_KM_S)
    expect(length(sub(photon, system.position('earth', t0 + seconds / 86400)))).toBeLessThan(1)
    expect(seconds).toBeGreaterThan(480)
    expect(seconds).toBeLessThan(510)
  })

  test('Voyager 1 is one light-day from Earth in November 2026', () => {
    const lightDay = C_KM_S * 86400
    const at = (d: number) => system.distance('earth', 'voyager1', fromUnix(Date.UTC(2026, 10, d) / 1000))
    expect(at(18)).toBeLessThan(lightDay)
    expect(at(19)).toBeGreaterThan(lightDay)
    expect(at(18) / AU_KM).toBeCloseTo(173.138, 2)
  })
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
  test('every value has a source with a link', () => {
    for (const b of BODIES) {
      const rows = facts(b.id, 9850, system)
      expect(rows.length).toBeGreaterThan(3)
      for (const s of [...rows.map((r) => r.source), b.note.source]) {
        expect(s.length).toBeGreaterThan(0)
        for (const id of s) expect(SOURCES[id].url).toMatch(/^https:\/\//)
      }
      expect(b.wikipedia).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//)
    }
  })
})

test('orbit lines have data at both ends of the time range', () => {
  for (const t of [RANGE.start, RANGE.end]) {
    for (const id of ['earth', 'moon', 'neptune'] as const) {
      expect(orbitPath(id, t, system).points.length).toBeGreaterThan(200)
    }
    expect(voyagerPath(t, system).points.length).toBeGreaterThan(200)
  }
})
