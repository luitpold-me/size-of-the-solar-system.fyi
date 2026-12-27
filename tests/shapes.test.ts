import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import type { BodyId } from '../src/bodies.ts'
import { MAPS } from '../src/maps.ts'
import { SHAPES } from '../src/shapes.ts'
import { netOf, readHeights, surfaceOf } from '../src/surface.ts'
import { physical, reachOf } from '../src/system.ts'

const ids = Object.keys(SHAPES) as BodyId[]
const heightsOf = (id: BodyId) => readHeights(Uint8Array.from(gunzipSync(readFileSync(`src/data/shape-${id}.bin`))).buffer, SHAPES[id]!)
const surfaces = new Map(ids.map((id) => [id, surfaceOf(heightsOf(id), SHAPES[id]!)]))
const RAD = Math.PI / 180

describe('measured shapes', () => {
  test.each(ids)('%s is as large as its source says', (id) => {
    const { columns, lengths, reach, middle } = SHAPES[id]!
    const { position } = surfaces.get(id)!
    let far = 0
    const [low, high] = [[0, 0, 0], [0, 0, 0]]
    position.forEach((x, i) => {
      low[i % 3] = Math.min(low[i % 3], x)
      high[i % 3] = Math.max(high[i % 3], x)
      if (i % 3 === 2) far = Math.max(far, Math.hypot(position[i - 2], position[i - 1], x))
    })
    lengths.forEach((l, j) => expect(Math.abs(high[j] - low[j] - l) / l).toBeLessThan(0.02))
    expect(Math.abs(far - reach) / reach).toBeLessThan(0.01)
    // Nothing of it sticks out of the room that the camera and its shadow leave for it.
    expect(far).toBeLessThan(reachOf(id) * 1.01)
    expect(physical(id)!.model, 'a shape without a rotation').toBeDefined()
    // Longitudes on a map count from the center.
    if (MAPS[id]) expect(middle).toEqual([0, 0, 0])
    expect(columns % 16).toBe(0)
  })

  // Willner 2014, Gaskell 2008, Watanabe 2019, and Lauretta 2019 (https://doi.org/10.1038/s41586-019-1033-6). Ernst 2023
  // (https://doi.org/10.1186/s40623-023-01814-7) for the shape of Deimos by Thomas. Vesta: Russell 2012
  // (https://doi.org/10.1126/science.1219381). Shepard 2021, and Marsset 2020, who gives 513 km as the width of a ball.
  test.each([['vesta', 7.4970e7], ['pallas', (Math.PI / 6) * 513 ** 3], ['psyche', 5.75e6], ['phobos', 5741.5], ['deimos', 1017], ['eros', 2507.6], ['itokawa', 0.01773], ['ryugu', 0.377], ['bennu', 0.0615]] as [BodyId, number][])('%s has the published volume', (id, km3) => {
    const { position: p } = surfaces.get(id)!
    const net = netOf(SHAPES[id]!.columns, 1)
    let six = 0
    for (let t = 0; t < net.length; t += 3) {
      const [a, b, c] = [net[t] * 3, net[t + 1] * 3, net[t + 2] * 3]
      six += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])
    }
    // Were the triangles inside out, it would be negative.
    expect(Math.abs(six / 6 / km3 - 1)).toBeLessThan(0.015)
  })

  test('the highest and the lowest place of Phobos are where its source says', () => {
    const { columns } = SHAPES.phobos!
    const heights = [...heightsOf('phobos')]
    const off = (km: number, north: number, east: number, i: number) => {
      const [lat, lon] = [90 - (Math.floor(i / columns) / columns) * 360, ((i % columns) / columns - 0.5) * 360]
      const dLon = ((((lon - east) % 360) + 540) % 360) - 180
      return [heights[i] - km, Math.hypot(lat - north, dLon * Math.cos(north * RAD))].map(Math.abs)
    }
    const top = off(13.91, 2.83, -148.92, heights.reduce((best, km, i) => (km > heights[best] ? i : best), 0))
    const bottom = off(7.98, -86.45, -195.59, heights.reduce((best, km, i) => (km < heights[best] ? i : best), 0))
    for (const [km, degrees] of [top, bottom]) {
      expect(km).toBeLessThan(0.03)
      expect(degrees).toBeLessThan(1.5)
    }
  })

  /** How far the middle of a round place lies above the ground around it, compared with its width. A plain ball has 0. */
  function relief(id: BodyId, east: number, north: number, km: number) {
    const { position: p } = surfaces.get(id)!
    const w = [Math.cos(north * RAD) * Math.cos(east * RAD), Math.cos(north * RAD) * Math.sin(east * RAD), Math.sin(north * RAD)]
    const [u, v] = [[-Math.sin(east * RAD), Math.cos(east * RAD), 0], [-w[2] * Math.cos(east * RAD), -w[2] * Math.sin(east * RAD), Math.cos(north * RAD)]]
    let [best, at] = [-1, 0]
    for (let i = 0; i < p.length; i += 3) {
      const toward = (p[i] * w[0] + p[i + 1] * w[1] + p[i + 2] * w[2]) / Math.hypot(p[i], p[i + 1], p[i + 2])
      if (toward > best) [best, at] = [toward, i]
    }
    const [rim, middle]: number[][][] = [[], []]
    for (let i = 0; i < p.length; i += 3) {
      const d = [0, 1, 2].map((j) => p[i + j] - p[at + j])
      const far = Math.hypot(...d) / km
      if (far < 0.2 || (far > 0.5 && far < 0.65)) (far < 0.2 ? middle : rim).push([u, v, w].map((axis) => axis.reduce((sum, x, j) => sum + x * d[j], 0)))
    }
    // The plane through the rim, z = a x + b y + c, by least squares.
    const sum = (f: (q: number[]) => number) => rim.reduce((s, q) => s + f(q), 0)
    const [n, x, y, z] = [rim.length, sum((q) => q[0]), sum((q) => q[1]), sum((q) => q[2])]
    const [xx, yy, xy, xz, yz] = [sum((q) => q[0] ** 2) - x * x / n, sum((q) => q[1] ** 2) - y * y / n, sum((q) => q[0] * q[1]) - x * y / n, sum((q) => q[0] * q[2]) - x * z / n, sum((q) => q[1] * q[2]) - y * z / n]
    const [a, b] = [(xz * yy - yz * xy) / (xx * yy - xy ** 2), (yz * xx - xz * xy) / (xx * yy - xy ** 2)]
    const c = (z - a * x - b * y) / n
    const above = middle.reduce((s, q) => s + q[2] - a * q[0] - b * q[1] - c, 0) / middle.length / Math.hypot(1, a, b)
    return above / km - (0.165 * km) / Math.hypot(p[at], p[at + 1], p[at + 2])
  }
  // Degrees east and north and the width in km from the IAU Gazetteer (https://planetarynames.wr.usgs.gov), and how deep
  // or high it is at least, compared with its width. The craters of Deimos are smaller than the steps of its source. Those of
  // Psyche are from table 6 of Shepard 2021.
  const PLACES: [BodyId, string, number, number, number, number][] = [
    ['phobos', 'Stickney', 311, 1, 9, -0.08], ['phobos', 'Limtoc', 306, -11, 2, -0.08], ['phobos', 'Clustril', 269, 60, 3.4, -0.08], ['phobos', 'Roche', 177, 53, 2.3, -0.08],
    ['eros', 'Leander', 149.7, 25.6, 1.4, -0.1], ['eros', 'Avtandil', 126.9, -22.5, 1.2, -0.1], ['eros', 'Tutanekai', 356.7, 56.4, 2.1, -0.1], ['eros', 'Tai-yü', 233.9, -47, 1.4, -0.1], ['eros', 'Psyche', 265.4, 31.6, 4.8, -0.2],
    ['itokawa', 'Komaba', 102, -10, 0.028, -0.06], ['itokawa', 'Miyabaru', 244, -40, 0.088, -0.06], ['itokawa', 'Fuchinobe', 269, 34, 0.037, -0.035],
    ['vesta', 'Marcia', 339.55, 8.98, 67.6, -0.08], ['vesta', 'Oppia', 99.08, -7.89, 36.7, -0.1], ['vesta', 'Numisia', 37.25, -7.48, 29.9, -0.1], ['vesta', 'Bellicia', 197.76, 37.73, 41.7, -0.1], ['vesta', 'Hortensia', 165.38, -46.85, 29.4, -0.1], ['vesta', 'Severina', 271.55, -75.41, 34.7, -0.1],
    ['psyche', 'Foxtrot', 0, 90, 50, -0.1], ['psyche', 'Panthia', 300, 40, 90, -0.07], ['psyche', 'Alpha', 270, 0, 80, -0.02],
    ['ryugu', 'Otohime Saxum', 274.4, -69.8, 0.16, 0.2], ['ryugu', 'Ejima Saxum', 101.1, -32, 0.07, 0.15], ['ryugu', 'Cendrillon', 350.5, 31.9, 0.22, -0.1], ['ryugu', 'Kibidango', 50, -31.2, 0.13, -0.1], ['ryugu', 'Urashima', 92.9, -8.1, 0.29, -0.05],
    ['bennu', 'Benben Saxum', 127.59, -45.86, 0.052, 0.2], ['bennu', 'Dodo Saxum', 64.42, -32.68, 0.027, 0.15], ['bennu', 'Boobrie Saxum', 214.28, 48.08, 0.03, 0.15], ['bennu', 'Bralgah', 324.99, -44.36, 0.069, -0.07],
  ]
  const right = (id: BodyId, turn: (east: number, north: number) => [number, number]) => PLACES.filter(([body]) => body === id).every(([, , east, north, km, least]) => {
    const share = relief(id, ...turn(east, north), km)
    return least < 0 ? share < least : share > least
  })
  test.each(PLACES)('%s: %s is where it belongs', (id, _, east, north, km, least) => {
    const share = relief(id, east, north, km)
    if (least < 0) expect(share).toBeLessThan(least)
    else expect(share).toBeGreaterThan(least)
  })
  // The craters that telescopes found on Pallas are not in its shape. These are corners of its source: degrees east and
  // north, and km from the center. In mirrored, turned and upside down versions, each of them is at least 15 km off.
  test('Pallas stands the right way round', () => {
    const { columns } = SHAPES.pallas!
    const heights = heightsOf('pallas')
    for (const [east, north, km] of [[320.7, -45.5, 230.4], [114.1, 36, 239.2], [271.4, 56.1, 248.5], [222.6, -39.2, 275.1]]) {
      const [r, c] = [Math.round(((90 - north) / 360) * columns), Math.round((((east + 180) % 360) / 360) * columns) % columns]
      expect(Math.abs(heights[r * columns + c] - km), `${east}° east`).toBeLessThan(5)
    }
  })
  test.each(ids.filter((id) => !['deimos', 'pallas'].includes(id)))('%s: a shape that is turned the wrong way would be noticed', (id) => {
    for (const off of [10, -10]) {
      expect(right(id, (east, north) => [east + off, north]), `${off} degrees east`).toBe(false)
      expect(right(id, (east, north) => [east, north + off]), `${off} degrees north`).toBe(false)
    }
    expect(right(id, (east, north) => [-east, north]), 'mirrored').toBe(false)
    expect(right(id, (east, north) => [east, -north]), 'upside down').toBe(false)
    expect(right(id, (east, north) => [east + 180, north]), 'half a turn off').toBe(false)
  })

  test('the ground faces the right way everywhere, at the poles, too', () => {
    const [columns, half] = [64, [3, 2, 1]]
    const heights = Float32Array.from({ length: columns * (columns / 2 + 1) }, (_, i) => {
      const [lat, lon] = [(0.5 - Math.floor(i / columns) / (columns / 2)) * Math.PI, ((i % columns) / columns - 0.5) * 2 * Math.PI]
      return 1 / Math.hypot((Math.cos(lat) * Math.cos(lon)) / half[0], (Math.cos(lat) * Math.sin(lon)) / half[1], Math.sin(lat) / half[2])
    })
    const { position, normal, uv } = surfaceOf(heights, { ...SHAPES.phobos!, columns })
    let worst = 1
    for (let i = 0; i < position.length; i += 3) {
      const out = half.map((h, j) => position[i + j] / h ** 2)
      worst = Math.min(worst, out.reduce((sum, x, j) => sum + x * normal[i + j], 0) / Math.hypot(...out))
    }
    expect(Math.acos(worst) / RAD).toBeLessThan(2)
    // The middle of a map is longitude 0, and its first row the north.
    const middle = 16 * 65 + 32
    expect([...position.slice(middle * 3, middle * 3 + 3)].map((x) => Math.round(x * 1e4) / 1e4)).toEqual([3, 0, 0])
    expect([...uv.slice(middle * 2, middle * 2 + 2)]).toEqual([0.5, 0.5])
    expect(position[2]).toBeCloseTo(1)
  })

  test.each([1, 2, 4, 8])('a net of every %i. corner covers everything once', (stride) => {
    const net = netOf(16, stride)
    expect(net.length).toBe((16 / stride) * (8 / stride) * 6)
    const sides = new Map<string, number>()
    for (let t = 0; t < net.length; t += 3) for (let k = 0; k < 3; k++) {
      const [a, b] = [net[t + k], net[t + ((k + 1) % 3)]]
      expect(Math.max(a, b)).toBeLessThan(17 * 9)
      sides.set(`${a} ${b}`, (sides.get(`${a} ${b}`) ?? 0) + 1)
    }
    expect(Math.max(...sides.values())).toBe(1)
  })
})
