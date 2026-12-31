import { expect, test } from 'vitest'
import { BODIES, isProbe, isStar, type BodyId } from '../src/bodies.ts'
import { CLOSE_STARS } from '../src/center.ts'
import { setsOf } from '../src/orbits.ts'
import { PAIRS } from '../src/pairs.ts'
import { pathOf, swingOf, type Path } from '../src/paths.ts'
import { AU_KM, add, dot, length, sub } from '../src/system.ts'
import type { TrackMeta, Vec3 } from '../src/ephemeris.ts'
import { apart } from '../src/pairs.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const point = (p: Path, i: number): Vec3 => add(p.center, [p.points[i * 3], p.points[i * 3 + 1], p.points[i * 3 + 2]])
const ordered = (p: Path) => {
  for (let i = 1; i < p.count; i++) if (!(p.days[i] >= p.days[i - 1])) return false
  return true
}

test('every line exists at both ends of the time range, in order, and passes through its body', () => {
  // The hundreds of small moons all work the same way, so every tenth will do.
  for (const { id } of BODIES.filter((b, i) => !b.dot || i % 10 === 0)) {
    if (id === 'sun' || id === 'sgra' || isStar(id)) continue
    const line = pathOf(id, system)
    for (const t of [RANGE.start, 9850, RANGE.end]) {
      // Moons without data at this date get no line, and neither does what circles Earth. Probes keep their whole flight.
      if ((!isProbe(id) || setsOf(id, system)) && !system.exists(id, t)) continue
      const p = line.at(t, line.center(t), [0, 0, 0], 1e10, true)
      expect(p.count, id).toBeGreaterThan(30)
      expect(p.count, id).toBeLessThan(isProbe(id) ? 6000 : 2500)
      expect(ordered(p), id).toBe(true)
      expect(p.points.subarray(0, p.count * 3).every(Number.isFinite), id).toBe(true)
      if (!system.exists(id, t)) continue
      const now = p.days.indexOf(0)
      // Planets with moons circle the point their line follows; Pluto stays within 2,200 km of it, all others much closer.
      expect(length(sub(point(p, now), system.position(id, t))), id).toBeLessThan(id === 'pluto' ? 2300 : 400)
    }
  }
})

test('Pluto and Charon circle the same point, which the line around the Sun follows', () => {
  expect(BODIES.filter(({ id }) => id !== 'sun' && system.partner(id)).map(({ id }) => id)).toEqual(['pluto'])
  const around = (id: BodyId, t: number) => sub(system.position(id, t), system.curve('pluto').position(t))
  for (const [id, line] of [['pluto', swingOf(system.partner('pluto')!, system)], ['charon', pathOf('charon', system)]] as const) {
    for (const t of [RANGE.start, 9850, RANGE.end]) {
      const center = line.center(t)
      expect(length(sub(center, system.curve('pluto').position(t)))).toBe(0)
      const p = line.at(t, center, system.position('pluto', t), 9000, true)
      // Every point of the line is where the body was or will be, counted from there.
      for (let i = 0; i < p.count; i++) {
        const at = t + p.days[i]
        if (at < RANGE.start || at > RANGE.end) continue
        expect(length(sub(sub(point(p, i), center), around(id, at))), `${id} at ${at}`).toBeLessThan(0.1)
      }
    }
  }
  for (const t of [RANGE.start, 9850, RANGE.end]) {
    const line = pathOf('pluto', system)
    const p = line.at(t, line.center(t), system.position('pluto', t), 9000, true)
    expect(length(sub(point(p, p.days.indexOf(0)), system.curve('pluto').position(t)))).toBeLessThan(0.1)
    expect(length(around('pluto', t))).toBeGreaterThan(1188)
  }
})

test('remembered places stay right while time runs, forward and backward', () => {
  for (const id of ['mercury', 'phobos', 'nereid', 'earth'] as const) {
    const line = pathOf(id, system)
    for (const t of [9000, 9000.01, 9003, 8990, 9400, 9000]) {
      const p = line.at(t, system.anchor(id, t), [0, 0, 0], 1e10, true)
      for (const i of [0, 7, Math.floor(p.count / 2), p.count - 1]) {
        const at = t + p.days[i]
        const truth = id === 'earth' ? system.position(id, at) : add(system.anchor(id, t), system.curve(id).position(at))
        expect(length(sub(point(p, i), truth)), `${id} at ${t}`).toBeLessThan(0.01)
      }
    }
  }
})

test('the line of Sedna goes on where the data of JPL ends, all the way around', () => {
  const curve = system.curve('sedna')
  const { start, end } = curve.meta
  const line = pathOf('sedna', system)
  for (const t of [RANGE.start, 9850, RANGE.end]) {
    const p = line.at(t, line.center(t), [0, 0, 0], 1e10, true)
    // About 11,390 years around the center of mass, says JPL, and 936.7 au at its farthest.
    expect((p.days[p.count - 1] - p.days[0]) / 365.25).toBeCloseTo(11390, -1)
    const far = Array.from({ length: p.count }, (_, i) => length(point(p, i)) / AU_KM)
    expect(Math.abs(Math.max(...far) - 936.7)).toBeLessThan(0.5)
    expect(length(sub(point(p, 0), point(p, p.count - 1))) / AU_KM).toBeLessThan(0.02)
    for (let i = 0; i < p.count; i++) {
      const at = t + p.days[i]
      if (at >= start && at <= end) expect(length(sub(point(p, i), curve.position(at)))).toBeLessThan(1)
    }
  }
  // Where one takes over from the other, both agree.
  const { beyond } = curve.meta as TrackMeta
  for (const at of [start, end]) expect(length(sub(apart(beyond!, at), curve.position(at))) / AU_KM).toBeLessThan(0.01)
  // It is only for the line.
  for (const at of [start - 1, end + 1]) expect(() => curve.position(at)).toThrow('no data')
})

test('a line ends where the data of a moon ends', () => {
  const { start, end } = system.curve('daphnis').meta
  const line = pathOf('daphnis', system)
  for (const [t, days] of [[start + 0.1, [-0.1, 0.297]], [end - 0.1, [-0.297, 0.1]]] as const) {
    const p = line.at(t, system.anchor('daphnis', t), [0, 0, 0], 1e10, true)
    expect(p.days[0]).toBeCloseTo(days[0], 3)
    expect(p.days[p.count - 1]).toBeCloseTo(days[1], 3)
  }
})

test('the line of a probe reaches back half a turn, or to its launch', () => {
  const at = (...date: [number, number, number]) => fromUnix(Date.UTC(...date) / 1000)
  const turned = (id: BodyId, t: number) => {
    const p = pathOf(id, system).at(t, system.anchor(id, t), [0, 0, 0], 1e10, false)
    expect(p.days[p.count - 1], id).toBe(0)
    let sum = 0
    for (let i = 1; i < p.count; i++) {
      if (p.days[i] <= -p.back) continue
      const [a, b] = [i - 1, i].map((k) => [...p.points.subarray(k * 3, k * 3 + 3)] as unknown as Vec3)
      sum += Math.acos(Math.min(1, dot(a, b) / length(a) / length(b)))
    }
    return { sum, back: p.back }
  }
  for (const [id, t] of [['cassini', at(2008, 6, 1)], ['junocraft', at(2026, 11, 23)], ['parker', at(2026, 11, 23)], ['roadster', at(2026, 11, 23)]] as const) {
    expect(Math.abs(turned(id, t).sum - Math.PI), id).toBeLessThan(0.15)
  }
  const early = at(1997, 11, 1)
  expect(turned('cassini', early).back).toBeCloseTo(early - system.span('cassini').start, 6)
})

test('a chosen probe shows one round of a planet, but its whole flight around the Sun', () => {
  for (const [id, year] of [['cassini', 2010], ['junocraft', 2020], ['galileo', 1998]] as const) {
    const line = pathOf(id, system)
    const t = fromUnix(Date.UTC(year, 5, 1) / 1000)
    const p = line.at(t, system.anchor(id, t), system.position(id, t), 1e6, true)
    let [back, ahead] = [0, 0]
    const from = (i: number) => sub(point(p, i), p.center)
    for (let i = 1; i < p.count; i++) {
      const [a, b] = [from(i - 1), from(i)]
      const angle = Math.acos(Math.min(1, dot(a, b) / length(a) / length(b)))
      if (p.days[i] <= 0) back += angle
      else ahead += angle
    }
    // Lines begin at a stored moment, so up to one step before half a turn.
    expect(back, id).toBeGreaterThan(Math.PI - 0.1)
    expect(back, id).toBeLessThan(Math.PI + 1)
    expect(ahead, id).toBeGreaterThan(Math.PI - 0.1)
    expect(ahead, id).toBeLessThan(Math.PI + 0.1)
  }
  const t = fromUnix(Date.UTC(2001, 0, 1) / 1000)
  const p = pathOf('cassini', system).at(t, system.anchor('cassini', t), [0, 0, 0], 1e10, true)
  const { start, end } = system.curve('cassini', t).meta
  expect(p.days[0]).toBeCloseTo(start - t, 6)
  expect(p.days[p.count - 1]).toBeCloseTo(end - t, 6)
})

test('lines look smooth wherever the camera looks closely', () => {
  // Half a year ahead of Earth, seen from a view 20,000 km high: far finer steps than the 1.5 days of the whole orbit.
  const t = 9850
  const focus = system.position('earth', t + 180)
  const p = pathOf('earth', system).at(t, [0, 0, 0], focus, 2e4, true)
  let worst = 0
  for (let i = 1; i < p.count; i++) {
    const [a, b] = [point(p, i - 1), point(p, i)]
    const middle: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    const truth = system.position('earth', t + (p.days[i - 1] + p.days[i]) / 2)
    worst = Math.max(worst, length(sub(middle, truth)) / Math.max(2e4, length(sub(truth, focus))))
  }
  expect(worst).toBeLessThan(1e-3)
  expect(p.count).toBeLessThan(600)
})

test('the sharp end of a long orbit bends without corners', () => {
  // S29 turns around within months, on an orbit of 88 years.
  const c = system.position('sgra', 9850)
  const p = pathOf('sgra-s29', system).at(9850, c, c, 7.3e11, true)
  let most = 0
  for (let i = 2; i < p.count; i++) {
    const [a, b] = [sub(point(p, i - 1), point(p, i - 2)), sub(point(p, i), point(p, i - 1))]
    most = Math.max(most, Math.acos(Math.min(1, dot(a, b) / length(a) / length(b))))
  }
  expect((most * 180) / Math.PI).toBeLessThan(20)
})

/** How close a drawn line comes to what it leads around, and how far it goes away, km. */
function reach(line: ReturnType<typeof pathOf>, t: number) {
  const center = line.center(t)
  const { count, points } = line.at(t, center, center, 1e9, true)
  const far = Array.from({ length: count }, (_, i) => length([points[i * 3], points[i * 3 + 1], points[i * 3 + 2]]))
  return { least: Math.min(...far), most: Math.max(...far) }
}

test('the orbits of stars are whole, also where one takes longer than there are dates here', () => {
  let long = 0
  for (const t of [-18000, 9860, 36000]) {
    for (const { id, e, days } of CLOSE_STARS) {
      const { least, most } = reach(pathOf(id, system), t)
      // The closest and the farthest point of an ellipse, from its shape alone.
      expect(least / most, `${id} at ${t}`).toBeCloseTo((1 - e) / (1 + e), 2)
      if (days > 150 * 365.25) long++
    }
    for (const { ids, orbit } of PAIRS.map((pair) => ({ ids: pair.ids as BodyId[], orbit: pair }))) {
      for (const id of ids) {
        const { least, most } = reach(pathOf(id, system), t)
        expect(least / most, `${id} at ${t}`).toBeCloseTo((1 - orbit.e) / (1 + orbit.e), 2)
      }
    }
  }
  expect(long).toBeGreaterThan(20)
})
