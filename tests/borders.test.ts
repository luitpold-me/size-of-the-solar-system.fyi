import { expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { BORDERS, SOUNDED, borderOf, placeOf, type BorderId } from '../src/borders.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { SOURCES, borderFacts, borderNotes } from '../src/facts.ts'
import { Shell } from '../src/scene.ts'
import { toward } from '../src/sphere.ts'
import { AU_KM, dot, length, radiusOf, scale, sub, unit } from '../src/system.ts'
import { RANGE, fromUnix } from '../src/time.ts'
import { system } from './data.ts'

const day = (iso: string) => fromUnix(Date.parse(iso) / 1000)
const wall = (id: BorderId, i = 0) => borderOf(id)!.walls[i]
const [front, side]: Vec3[] = [[1, 0, 0], [0, 1, 0]]

test('the heliosphere runs through all measured directions, and shows only what was measured', () => {
  expect(SOUNDED.length).toBe(56)
  // Read from the table in the supplement by hand: the south pole, and the nearest one, close to where the Sun is heading.
  expect(SOUNDED[0]).toEqual({ lon: 0, lat: -85, shock: 111, edge: 156, category: 2 })
  expect(SOUNDED.reduce((a, b) => (a.edge < b.edge ? a : b))).toMatchObject({ lon: -135, lat: 0, edge: 119 })
  for (const { lon, lat, shock, edge, category } of SOUNDED) {
    const u = toward(lon, lat)
    expect(wall('heliosphere').reach(u)).toBeCloseTo(edge, 3)
    expect(wall('heliosphere', 1).reach(u)).toBeCloseTo(shock, 3)
    // Toward the far side the map only knows the least distance.
    if (category === 3) expect(wall('heliosphere').sure(u), `${lon} ${lat}`).toBeLessThan(0.01)
    if (category <= 2) expect(wall('heliosphere').sure(u), `${lon} ${lat}`).toBeGreaterThan(0.99)
  }
})

test('between them it stays within what was measured, and the inner border inside the outer one', () => {
  const most = Math.max(...SOUNDED.map((p) => p.edge))
  for (let lon = -180; lon < 180; lon += 5) for (let lat = -90; lat <= 90; lat += 5) {
    const u = toward(lon, lat)
    const [edge, shock] = [wall('heliosphere').reach(u), wall('heliosphere', 1).reach(u)]
    expect(edge).toBeGreaterThan(105)
    expect(edge).toBeLessThan(most * 1.05)
    expect(shock).toBeGreaterThan(75)
    expect(edge - shock).toBeGreaterThan(20)
  }
})

test('the Voyagers were at both borders on the days NASA names, as close to the map as the known limits say', () => {
  const crossings: [BodyId, string, number, number, number][] = [
    // https://science.nasa.gov/mission/voyager/interstellar-mission/ and https://arxiv.org/abs/1912.02476
    ['voyager1', '2004-12-16', 94, 1, 87], ['voyager2', '2007-08-30', 84, 1, 91], ['voyager1', '2012-08-25', 122, 0, 131], ['voyager2', '2018-11-05', 119, 0, 123],
  ]
  for (const [id, date, au, i, map] of crossings) {
    const p = system.position(id, day(`${date}T12:00:00Z`))
    expect(Math.abs(length(p) / AU_KM - au), date).toBeLessThan(0.6)
    expect(Math.round(wall('heliosphere', i).reach(unit(p))), date).toBe(map)
    // By now they are outside the drawn border too.
    const now = system.position(id, day('2026-12-24'))
    expect(length(now) / AU_KM, id).toBeGreaterThan(wall('heliosphere').reach(unit(now)) + 10)
  }
})

test('magnetic fields are as large as the papers say', () => {
  const radii: [BorderId, number, number][] = [
    ['mercuryfield', 1.42, 1.42 * 2 ** 0.5], ['earthfield', 10.18, 10.18 * 2 ** 0.59], ['jupiterfield', 64.9, 104], ['saturnfield', 27.1, 27.1 * 2 ** 0.664],
    // Masters 2014: 25.5 radii beside Uranus.
    ['uranusfield', 18, 25.5], ['neptunefield', 26.5, 37.5],
  ]
  for (const [id, nose, beside] of radii) {
    expect(Math.abs(wall(id).reach(front) / nose - 1), id).toBeLessThan(0.003)
    expect(Math.abs(wall(id).reach(side) / beside - 1), id).toBeLessThan(0.005)
  }
  // Saturn's, after Pilkington et al. 2015: 14% flatter from pole to pole, and for a nose at 26.61 radii 1.47 ± 0.49 wider in the morning.
  const saturn = (y: number, z: number) => wall('saturnfield').reach([0, y, z])
  expect(saturn(0, 1) / ((saturn(1, 0) + saturn(-1, 0)) / 2)).toBeCloseTo(0.86, 3)
  expect(Math.abs(((saturn(-1, 0) - saturn(1, 0)) * 26.61) / 27.1 - 1.47)).toBeLessThan(0.1)
  // Jupiter's bulges more in the evening than in the morning. Its card says that ten Suns fit in side by side.
  const [evening, morning] = [wall('jupiterfield').reach([0, 1, 0]), wall('jupiterfield').reach([0, -1, 0])]
  expect(evening).toBeGreaterThan(morning)
  expect(((evening + morning) * radiusOf('jupiter')) / (2 * radiusOf('sun'))).toBeGreaterThan(9.95)
})

test('they point at the Sun with their north side up, and evening is where a planet turns away from it', () => {
  for (const b of BORDERS) for (const t of [RANGE.start, 0, 9850, RANGE.end]) {
    const { center, axes } = placeOf(b, t, system)
    axes.forEach((a, i) => axes.forEach((c, j) => expect(dot(a, c), b.id).toBeCloseTo(i === j ? 1 : 0, 9)))
    if (!b.planet) continue
    const p = system.position(b.planet, t)
    // Mercury is the quickest: up to 59 km/s, against wind of 400.
    const lean = (Math.acos(-dot(axes[0], unit(p))) * 180) / Math.PI
    expect(lean, b.id).toBeLessThan(8.5)
    expect(length(sub(center, p)), b.id).toBeCloseTo(b.id === 'mercuryfield' ? 479 : 0, 4)
    // The tail trails behind on the way around the Sun.
    const moves = sub(system.position(b.planet, Math.min(t + 0.01, RANGE.end)), system.position(b.planet, Math.min(t, RANGE.end - 0.01)))
    const sideways = sub(moves, scale(unit(p), dot(moves, unit(p))))
    expect(dot(axes[0], sideways), b.id).toBeGreaterThan(0)
    if (b.planet !== 'uranus') expect(axes[2][2], b.id).toBeGreaterThan(0.8)
  }
})

test('the Moon spends four to five days of every month in Earth’s tail, around full moon', () => {
  const earth = borderOf('earthfield')!
  const step = 1 / 24
  let hours = 0
  const days = 354
  for (let t = 9500; t < 9500 + days; t += step) {
    const { center, axes } = placeOf(earth, t, system)
    const d = sub(system.position('moon', t), center)
    const far = length(d)
    const u = axes.map((a) => dot(a, d) / far) as Vec3
    if (far > earth.walls[0].reach(u) * earth.unit) continue
    hours++
    expect(u[0]).toBeLessThan(-0.85)
    // The outline begins to fade at 62 radii.
    expect(far / earth.unit).toBeLessThan(64)
  }
  const perMonth = (hours * step) / (days / 29.53)
  expect(perMonth).toBeGreaterThan(4)
  expect(perMonth).toBeLessThan(5)
})

test('a border on the screen is the surface it was given, and faces outward', () => {
  // A ball with its center elsewhere: from the middle of the drawing the distance differs, but outward is known.
  const middle: Vec3 = [0.3, 0.2, -0.1]
  const ball = (u: Vec3) => { const along = dot(u, middle); return along + Math.sqrt(along * along + 1 - dot(middle, middle)) }
  const { corners, normals, sure } = new Shell(1, ball, () => 1)
  for (let i = 0; i < sure.length; i++) {
    const [p, n] = [[...corners.subarray(i * 3, i * 3 + 3)] as Vec3, [...normals.subarray(i * 3, i * 3 + 3)] as Vec3]
    const out = sub(p, middle)
    expect(length(out)).toBeCloseTo(1, 5)
    expect(dot(n, out)).toBeGreaterThan(0.999)
  }
  // An open one ends where nothing of it is shown.
  const open = new Shell(1, () => 1, ([x]) => (x > 0 ? 1 : 0))
  for (let i = 0; i < open.sure.length; i++) expect(open.corners[i * 3]).toBeGreaterThan(-0.05)
})

test('every card has a source with a link for all it says', () => {
  for (const b of BORDERS) {
    const said = [...borderFacts(b, system), ...borderNotes(b)]
    expect(said.length, b.id).toBeGreaterThan(4)
    for (const s of said) {
      expect('value' in s ? s.value : s.text, b.id).not.toMatch(/NaN|undefined|Infinity/)
      expect(s.source.length).toBeGreaterThan(0)
      for (const id of s.source) expect(SOURCES[id], id).toBeDefined()
    }
    expect(b.wikipedia).toMatch(/^https:\/\/en\.wikipedia\.org\/wiki\//)
  }
  const value = (id: BorderId, label: string) => borderFacts(borderOf(id)!, system).find((f) => f.label === label)?.value
  // NASA: light needs 12 to 29 days to the inner edge, and up to 1.6 years to the outer one.
  expect(value('oort', 'Sunlight reaches the inner edge after')).toBe('12 to 29 days')
  expect(value('oort', 'And the outer edge after')).toBe('58 days to 1.6 years')
  expect(value('oort', 'Voyager 1 reaches the inner edge')).toBe('Between the years 2500 and 3400')
  expect(value('neptunefield', 'In radii of Neptune')).toBe('About 26.5')
})
