import { describe, expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { FAINT_RINGS, dustLight, outerOf, ringPlane, ringZero, rockLight, turnedBy, type FaintRing } from '../src/faint-rings.ts'
import { bodyAxes } from '../src/rotation.ts'
import { add, dot, orbitKm, radiusOf, scale, sub } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const ring = (planet: BodyId, name: string) => FAINT_RINGS[planet]!.rings.find((r) => r.name === name)!
const km = (edge: FaintRing['inner']) => (typeof edge === 'number' ? edge : edge[0])
const degrees = (x: number) => ((x % 360) + 360) % 360

/** Degrees of a direction from a planet, counted like those of its rings. */
function around(planet: BodyId, p: Vec3, t: number) {
  const [zero, quarter] = ringPlane(bodyAxes(planet, t)[2], FAINT_RINGS[planet]!.backward)
  return degrees((Math.atan2(dot(p, quarter), dot(p, zero)) * 180) / Math.PI)
}
const longitude = (moon: BodyId, planet: BodyId, t: number) => around(planet, sub(system.position(moon, t), system.position(planet, t)), t)

/** Where the closest point of a ring or the middle of an arc is drawn, in the same degrees. */
function drawn(planet: BodyId, name: string, t: number) {
  const axes = bodyAxes(planet, t)
  const { backward } = FAINT_RINGS[planet]!
  const angle = ringZero(axes, backward) + (backward ? -1 : 1) * turnedBy(ring(planet, name), t)!
  return around(planet, add(scale(axes[0], Math.cos(angle)), scale(axes[1], Math.sin(angle))), t)
}
const off = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180)

describe('faint rings', () => {
  // Hedman and Stark 2015: from the side of the Sun to half a degree beside it, the dust of the G ring gets more than a thousand times brighter.
  test('dust is brightest against the Sun, rocks with the Sun behind the camera', () => {
    expect(dustLight(0)).toBeCloseTo(1, 5)
    for (let degrees = 60; degrees < 179; degrees++) expect(dustLight(((degrees + 1) * Math.PI) / 180), `${degrees}°`).toBeGreaterThan(dustLight((degrees * Math.PI) / 180))
    expect(dustLight((179.5 * Math.PI) / 180)).toBeGreaterThan(1000)
    expect(rockLight(0)).toBe(1)
    expect(rockLight((170 * Math.PI) / 180)).toBeLessThan(0.001)
  })

  // The star of the opacity data went behind the F ring at 170.97°, where its two strands were 139,851 and 139,946 km from
  // Saturn. The orbit comes from other papers.
  test('the oval F ring is where Cassini saw a star pass behind it', () => {
    const f = ring('saturn', 'F')
    const [, closer] = f.inner as readonly [number, number]
    const from = ((170.97 - (turnedBy(f, 282_027_472 / 86_400)! * 180) / Math.PI) * Math.PI) / 180
    const e = closer / f.peak!
    expect(Math.abs((f.peak! * (1 - e * e)) / (1 + e * Math.cos(from)) - 139_900)).toBeLessThan(20)
  })

  test.each([['jupiter', 4, 0], ['uranus', 13, 0], ['neptune', 5, 3]] as const)('%s has %i rings and %i arcs, all outside of it', (planet, count, arcs) => {
    const { rings } = FAINT_RINGS[planet]!
    expect(rings.filter((r) => !r.arc)).toHaveLength(count)
    expect(rings.filter((r) => r.arc)).toHaveLength(arcs)
    for (const { name, inner, outer } of rings) {
      expect(km(inner), name).toBeGreaterThan(radiusOf(planet))
      expect(km(outer), name).toBeGreaterThan(km(inner))
    }
    expect(outerOf(FAINT_RINGS[planet]!)).toBeGreaterThanOrEqual(FAINT_RINGS[planet]!.main)
  })

  // The moons come from JPL, the rings from other papers. That they belong together was found by comparing the two.
  test('rings lie where their moons are', () => {
    expect(Math.abs(km(ring('jupiter', 'Main').outer) - orbitKm('adrastea'))).toBeLessThan(500)
    expect(Math.abs(km(ring('jupiter', 'Amalthea').outer) - orbitKm('amalthea'))).toBeLessThan(500)
    expect(Math.abs(km(ring('jupiter', 'Thebe').outer) - orbitKm('thebe'))).toBeLessThan(500)
    expect(orbitKm('cordelia')).toBeLessThan(km(ring('uranus', 'Epsilon').inner))
    expect(orbitKm('ophelia')).toBeGreaterThan(km(ring('uranus', 'Epsilon').outer))
    expect(km(ring('uranus', 'Nu').inner)).toBeGreaterThan(orbitKm('portia'))
    expect(km(ring('uranus', 'Nu').outer)).toBeLessThan(orbitKm('rosalind'))
    expect(Math.abs(ring('uranus', 'Mu').peak! - orbitKm('mab'))).toBeLessThan(100)
    expect(orbitKm('despina')).toBeLessThan(km(ring('neptune', 'Le Verrier').inner))
    expect(orbitKm('galatea')).toBeLessThan(km(ring('neptune', 'Adams').inner))
  })

  test('Epsilon is 20 km wide where it is closest to Uranus, and 97 km where it is farthest', () => {
    const { inner, outer } = ring('uranus', 'Epsilon')
    const [[a, da], [b, db]] = [inner, outer] as [number, number][]
    expect(b - db - (a - da)).toBeCloseTo(20, 0)
    expect(b + db - (a + da)).toBeCloseTo(97, 0)
  })

  test.each([['cordelia', 'uranus', 0.335], ['galatea', 'neptune', 0.4287], ['metis', 'jupiter', 0.2948]] as const)('degrees grow in the direction in which %s goes around %s', (moon, planet, days) => {
    const t = fromUnix(Date.UTC(2000, 0, 1) / 1000)
    expect(degrees(longitude(moon, planet, t + 1 / 24) - longitude(moon, planet, t)) / (15 / days)).toBeCloseTo(1, 1)
  })

  // Seen from Chile on August 23, 2016 (Souami et al. 2022), 28.959 au away: the light had left four hours earlier.
  test('Galatea and the arc Fraternité are where they were photographed in 2016', () => {
    const light = 28.959 * 499.005
    const at = (utc: string) => fromUnix(Date.parse(utc) / 1000 - light)
    expect(off(longitude('galatea', 'neptune', at('2016-08-23T04:25:22.5Z')), 259.58)).toBeLessThan(1)
    // Its speed comes from this very picture, so this proves the calculation and the light time, not the speed.
    expect(off(drawn('neptune', 'Fraternité', at('2016-08-23T05:33:52Z')), 217.43)).toBeLessThan(1)
  })

  test('arcs are shown only while somebody watched them', () => {
    const at = (year: number) => fromUnix(Date.UTC(year, 0, 1) / 1000)
    for (const { name, arc, ...rest } of FAINT_RINGS.neptune!.rings) {
      if (!arc) continue
      for (const year of [1950, 1989, 2023, 2100]) expect(turnedBy({ name, ...rest }, at(year)), `${name}, ${year}`).toBeNull()
      for (const year of [1990, 2022]) expect(turnedBy({ name, ...rest }, at(year)), `${name}, ${year}`).not.toBeNull()
    }
  })

  // French et al. 2024: the rings' pole points to 77.311° and 15.172° on Earth's sky, so they cross its equator northward
  // a quarter turn later. Epsilon was closest to Uranus at 307.076° when Voyager 2 came by.
  test('Uranus’ ovals are counted from where the paper counts them', () => {
    const voyager = fromUnix(Date.UTC(1986, 0, 19, 12) / 1000)
    const [zero] = ringPlane(bodyAxes('uranus', voyager)[2], true)
    const angle = (167.311 * Math.PI) / 180
    const [x, y] = [Math.cos(angle), Math.sin(angle)]
    // Earth's equator of 2000, turned into the plane of Earth's orbit.
    const tilt = (23.4392911 * Math.PI) / 180
    expect(dot(zero, [x, y * Math.cos(tilt), -y * Math.sin(tilt)])).toBeGreaterThan(Math.cos((0.1 * Math.PI) / 180))
    expect(off(drawn('uranus', 'Epsilon', voyager), 307.076)).toBeLessThan(0.01)
    expect(off(drawn('uranus', 'Epsilon', voyager + 10), 307.076 + 13.632575)).toBeLessThan(0.01)
  })
})
