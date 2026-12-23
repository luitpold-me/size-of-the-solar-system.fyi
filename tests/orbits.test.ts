import { expect, test } from 'vitest'
import { cross } from '../src/elements.ts'
import { SOURCES, orbitAbsence, orbitFacts, orbitNotes } from '../src/facts.ts'
import { ORBITS, heightOf, orbitOf, ringOf, spanOf } from '../src/orbits.ts'
import { equatorOf } from '../src/rotation.ts'
import { circle } from '../src/paths.ts'
import { dot, length } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { fixtures } from './data.ts'

const DEG = 180 / Math.PI
const at = (year: number, month: number, day = 1) => fromUnix(Date.UTC(year, month - 1, day) / 1000)

test('wherever JPL says the ISS and Hubble were, their orbit runs through', () => {
  for (const orbit of ORBITS) {
    const rows = fixtures.orbits.filter((r) => r.id === orbit.id)
    expect(rows.length).toBe(40)
    const off = rows.map((r) => {
      const { axes, km } = ringOf(orbit, r.t)!
      return { angle: Math.abs(Math.asin(dot(r.p, cross(...axes)) / length(r.p))) * DEG, km: Math.abs(length(r.p) - km) }
    })
    const [angle, km] = [Math.max(...off.map((o) => o.angle)), Math.max(...off.map((o) => o.km))]
    console.log(orbit.id, 'off its plane', angle.toFixed(3), 'degrees, off its height', km.toFixed(1), 'km')
    expect(angle, orbit.id).toBeLessThan(0.1)
    // Real orbits are not quite round, and only their average height is shown.
    expect(km, orbit.id).toBeLessThan(20)
  }
})

test('tilt and height are those that JPL and NASA name', () => {
  const iss = ringOf(orbitOf('iss')!, at(2020, 6))!
  expect(iss.tilt).toBeCloseTo(51.6, 0)
  expect(heightOf(iss)).toBeGreaterThan(400)
  expect(heightOf(iss)).toBeLessThan(440)
  const hubble = ringOf(orbitOf('hubble')!, at(2010, 1))!
  expect(hubble.tilt).toBeCloseTo(28.5, 0)
  expect(heightOf(hubble)).toBeGreaterThan(540)
  expect(heightOf(hubble)).toBeLessThan(580)
  // The tilt is counted from the equator of the day.
  expect(Math.acos(dot(cross(...iss.axes), equatorOf(at(2020, 6))[2])) * DEG).toBeCloseTo(iss.tilt, 6)
})

test('an orbit is there from launch until half a year after the data, and says how old the data is', () => {
  for (const orbit of ORBITS) {
    const { start, end } = spanOf(orbit)
    expect(end - orbit.last).toBeCloseTo(180, 0)
    expect(ringOf(orbit, start - 1)).toBeNull()
    expect(ringOf(orbit, end + 1)).toBeNull()
    const launch = fromUnix(Date.parse(`${orbit.launched} UTC`) / 1000)
    expect(orbitAbsence(orbit, launch - 0.01).text).toContain('still on the ground')
    // JPL's data starts hours or days after the launch.
    expect(launch + 0.5).toBeLessThan(start)
    expect(orbitAbsence(orbit, launch + 0.5).text).toContain('starts on')
    expect(orbitAbsence(orbit, end + 1).text).toContain('ends on December 22, 2026')
    expect(orbitNotes(orbit, orbit.last - 1).length).toBe(2)
    expect(orbitNotes(orbit, orbit.last + 1).at(-1)!.text).toContain('ends on December 22, 2026')
    for (const t of [start, orbit.last, end]) {
      for (const f of [...orbitFacts(orbit, t), ...orbitNotes(orbit, t).map((n) => ({ value: n.text, source: n.source }))]) {
        expect(f.value).not.toMatch(/NaN|undefined|Infinity/)
        expect(f.source.length).toBeGreaterThan(0)
        for (const s of f.source) expect(SOURCES[s]).toBeDefined()
      }
    }
  }
})

test('the line of a tilted orbit is a circle in its plane, fine where the camera looks closely', () => {
  const { axes, km } = ringOf(orbitOf('iss')!, at(2020, 6))!
  const center = [1e8, -5e7, 3e4] as const
  const focus = [center[0] + axes[0][0] * km, center[1] + axes[0][1] * km, center[2] + axes[0][2] * km] as const
  const p = circle([...center], km, [...focus], 50, axes)
  const point = (i: number): [number, number, number] => [p.points[i * 3], p.points[i * 3 + 1], p.points[i * 3 + 2]]
  const middle = (p.count - 1) / 2
  for (let i = 0; i < p.count; i++) {
    expect(length(point(i))).toBeCloseTo(km, 6)
    expect(Math.abs(dot(point(i), cross(...axes)))).toBeLessThan(1e-6)
  }
  const [a, b] = [point(middle), point(middle + 1)]
  expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(2)
})
