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
    const { columns, pieces, lengths, longest, reach } = SHAPES[id]!
    const { position } = surfaces.get(id)!
    let far = 0
    for (let i = 0; i < position.length; i += 3) far = Math.max(far, Math.hypot(position[i], position[i + 1], position[i + 2]))
    const extent = (x: number, y: number, z: number) => {
      let [low, high] = [0, 0]
      for (let i = 0; i < position.length; i += 3) {
        const along = position[i] * x + position[i + 1] * y + position[i + 2] * z
        ;[low, high] = [Math.min(low, along), Math.max(high, along)]
      }
      return high - low
    }
    const [cos, sin] = [Math.cos(longest * RAD), Math.sin(longest * RAD)]
    ;[extent(cos, sin, 0), extent(-sin, cos, 0)].forEach((km, i) => expect(Math.abs(km / lengths[i] - 1)).toBeLessThan(0.02))
    // Nowhere around its axis is it much longer than there.
    expect(Math.max(...Array.from({ length: 36 }, (_, i) => i * 5 * RAD).map((a) => extent(Math.cos(a), Math.sin(a), 0))) / lengths[0]).toBeLessThan(1.05)
    expect(Math.abs(extent(0, 0, 1) / lengths[2] - 1)).toBeLessThan(0.02)
    expect(Math.abs(far - reach) / reach).toBeLessThan(0.01)
    // Nothing of it sticks out of the room that the camera and its shadow leave for it.
    expect(far).toBeLessThan(reachOf(id) * 1.01)
    // Which way these point is not known. Their cards say so.
    expect(Boolean(physical(id)!.model), 'a shape without a rotation').toBe(!['hyperion', 'nix'].includes(id))
    // Longitudes on a map count from the center.
    if (MAPS[id]) expect(pieces.map(({ middle }) => middle)).toEqual([[0, 0, 0]])
    expect(columns % 16).toBe(0)
  })

  // Willner 2014, Gaskell 2008, Watanabe 2019, and Lauretta 2019 (https://doi.org/10.1038/s41586-019-1033-6). Ernst 2023
  // (https://doi.org/10.1186/s40623-023-01814-7) for the shape of Deimos by Thomas. Vesta: Russell 2012
  // (https://doi.org/10.1126/science.1219381). Shepard 2021, and Marsset 2020, who gives 513 km as the width of a ball.
  // Mimas, Phoebe, and Hyperion: balls of the average radius on JPL's page (https://ssd.jpl.nasa.gov/sats/phys_par/), which
  // for Hyperion is only known to 3%. Ida: Thomas 1996
  // (https://doi.org/10.1006/icar.1996.0033). Lutetia: Sierks 2011. Juno, Hygiea, and Kleopatra: the widths of balls that
  // DAMIT gives. Arrokoth: Porter 2026. Nix: Porter & Canup 2023 (https://arxiv.org/abs/2306.08602), without which it could
  // have the double size of its file. The other moons: the smooth bodies of the same volume by Thomas & Helfenstein 2020
  // (https://doi.org/10.1016/j.icarus.2019.06.016), whose sizes are on the cards. The one of Daphnis is rounded to 0.1 km,
  // which is 2% of its height.
  const ball = (radius: number) => (4 / 3) * Math.PI * radius ** 3
  const smooth = (['janus', 'epimetheus', 'prometheus', 'pandora', 'atlas', 'pan', 'daphnis', 'telesto', 'calypso', 'helene'] as BodyId[]).map((id): [BodyId, number] => [id, ball(Math.cbrt(physical(id)!.radii!.reduce((a, b) => a * b)))])
  test.each([['vesta', 7.4970e7], ['pallas', (Math.PI / 6) * 513 ** 3], ['psyche', 5.75e6], ['phobos', 5741.5], ['deimos', 1017], ['eros', 2507.6], ['itokawa', 0.01773], ['ryugu', 0.377], ['bennu', 0.0615], ['mimas', ball(198.2)], ['phoebe', ball(106.5)], ['ida', 16100], ['hyperion', ball(135)], ['lutetia', 5e5], ['juno', ball(124)], ['hygiea', ball(217)], ['kleopatra', ball(62)], ['arrokoth', ball(19.896 / 2)], ['nix', ball(36.5 / 2)], ...smooth] as [BodyId, number][])('%s has the published volume', (id, km3) => {
    const { position: p } = surfaces.get(id)!
    const net = netOf(SHAPES[id]!, 1)
    let six = 0
    for (let t = 0; t < net.length; t += 3) {
      const [a, b, c] = [net[t] * 3, net[t + 1] * 3, net[t + 2] * 3]
      six += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])
    }
    // Were the triangles inside out, it would be negative.
    expect(Math.abs(six / 6 / km3 - 1)).toBeLessThan({ daphnis: 0.025, hyperion: 0.03 }[id as string] ?? 0.015)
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
    ['mimas', 'Herschel', 248.24, -1.38, 139, -0.06], ['mimas', 'Arthur', 163.96, -35.4, 64, -0.06], ['mimas', 'Morgan', 115.02, 24.21, 43, -0.08], ['mimas', 'Melyodas', 282.81, -74.93, 40, -0.08], ['mimas', 'Igraine', 128.79, -41.99, 38, -0.1], ['mimas', 'Pellinore', 224.55, 29.76, 36, -0.08],
    ['phoebe', 'Jason', 42.3, 16.2, 101, -0.11], ['phoebe', 'Eurytus', 182.8, -39.7, 89, -0.08], ['phoebe', 'Mopsus', 250.9, 6.6, 37, -0.08], ['phoebe', 'Acastus', 211.5, 9.6, 34, -0.07], ['phoebe', 'Hylas', 5.5, 7.9, 30, -0.07],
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
  // These have no named place with published coordinates that is large enough for their shapes. So here are corners of their
  // sources: degrees east and north, and km from the center. Before them stands by how much a version may be off: half as much
  // as the least wrong of those below is off at one of the three corners.
  const CORNERS: [BodyId, number, [number, number, number][]][] = [
    ['pallas', 4, [[123.5, -18.7, 280.9], [348.9, 12, 284.2], [310.6, -36.5, 246.6]]],
    ['lutetia', 2.5, [[205, -9.3, 53.1], [231.7, 19.1, 62.4], [90.1, 9, 63.9]]],
    // From its center of volume, which lies at 4.16, 7.6, and 18.18 km in the file.
    ['juno', 4.6, [[105.5, -25.7, 138.5], [97.4, -10.8, 141.1], [186.3, -27, 135.2]]],
    ['hygiea', 2.2, [[218.8, 4.7, 225.2], [159.7, -10.2, 219.8], [88.9, -32.2, 227.1]]],
    ['kleopatra', 8.2, [[354, -23.9, 91.1], [152, 3.6, 84.8], [179.2, -18.9, 84.4]]],
    ['arrokoth', 0.74, [[41.1, -6.1, 14.21], [202.9, -20, 14.11], [31.6, -13.2, 14.98]]],
    ['ida', 2.5, [[136, 20, 9.4], [136, 4, 15.71], [152, 12, 24.43]]],
    ['janus', 3.5, [[285, 3.8, 79.5], [110.5, 32.8, 81], [273.2, 5.2, 88.5]]],
    ['epimetheus', 3.1, [[329, -17.2, 69.9], [202, -44.9, 59.9], [150.6, -30, 57.4]]],
    ['prometheus', 3, [[202.3, -11.1, 51.7], [181.7, 13.1, 55.3], [191, -12.5, 59]]],
    ['pandora', 1.6, [[192.8, 35.3, 37.1], [268.1, 9.3, 37.1], [252.5, 15.6, 36.6]]],
    ['atlas', 0.63, [[349.6, 17, 14.74], [175.7, -2.9, 22.88], [254.4, -1.9, 18.58]]],
    ['pan', 0.46, [[341.4, 9.2, 17.42], [200.7, 2.6, 17.66], [285.7, 11.5, 13.15]]],
    ['daphnis', 0.15, [[5.5, -18.4, 4.22], [344.7, -21.2, 4.68], [90, 11.4, 4.76]]],
    ['telesto', 0.61, [[15.7, -5.1, 14.48], [136.2, -10.9, 13.65], [1.7, 31.2, 14.36]]],
    ['calypso', 0.56, [[5.3, 14.8, 14.7], [5.3, -10.9, 13.8], [183.7, 28, 12.22]]],
    ['hyperion', 6.1, [[353.3, -63.2, 134.3], [183.2, 53.2, 139.4], [153.7, -39.9, 158.7]]],
    ['nix', 1.1, [[153.2, 6.9, 22.68], [181.6, -18.5, 24.06], [30.2, -26.3, 21.46]]],
    ['helene', 0.77, [[203.9, -21.6, 17.59], [296.5, -23, 20.04], [310.9, -20.7, 17.84]]],
  ]
  const placeOf = (east: number, north: number, km: number) => [Math.cos(north * RAD) * Math.cos(east * RAD), Math.cos(north * RAD) * Math.sin(east * RAD), Math.sin(north * RAD)].map((x) => x * km)
  /** How far places in the body's own frame are above the ground of its pieces, or of one of them. */
  function aboveOf(id: BodyId) {
    const { columns, pieces } = SHAPES[id]!
    const heights = heightsOf(id)
    const size = columns * (columns / 2 + 1)
    return (p: number[], only?: number) => Math.min(...pieces.map(({ middle }, n) => {
      if (only !== undefined && only !== n) return Infinity
      const [x, y, z] = p.map((v, i) => v - middle[i])
      const far = Math.hypot(x, y, z)
      const [u, v] = [(((Math.atan2(y, x) / RAD + 540) % 360) * columns) / 360, ((90 - Math.asin(z / far) / RAD) * columns) / 360]
      const [c, r] = [Math.floor(u) % columns, Math.min(columns / 2 - 1, Math.floor(v))]
      const row = (y: number) => heights[n * size + y * columns + c] * (1 - u + c) + heights[n * size + y * columns + ((c + 1) % columns)] * (u - c)
      return far - row(r) * (1 - v + r) - row(r + 1) * (v - r)
    }))
  }
  /** Mirrored, upside down, and half a turn off, in every combination. */
  const WRONG = [1, -1].flatMap((mirrored) => [1, -1].flatMap((over) => [0, 180].map((by) => ({ mirrored, over, by })))).slice(1)
  test.each(CORNERS)('%s stands the right way round, and any other way would be noticed', (id, most, corners) => {
    const above = aboveOf(id)
    const off = (turn: (east: number, north: number) => [number, number]) => Math.max(...corners.map(([east, north, km]) => Math.abs(above(placeOf(...turn(east, north), km)))))
    expect(off((east, north) => [east, north])).toBeLessThan(most / 2)
    for (const { mirrored, over, by } of WRONG) expect(off((east, north) => [mirrored * east + by, over * north]), `${mirrored} ${over} ${by}`).toBeGreaterThan(most)
    for (const by of [10, -10]) {
      expect(off((east, north) => [east + by, north]), `${by} degrees east`).toBeGreaterThan(most)
      expect(off((east, north) => [east, north + by]), `${by} degrees north`).toBeGreaterThan(most)
    }
  })
  // Each half could still be turned on its own. So here are corners of each, x, y, and z in km from the center of the whole.
  test.each([
    [0, 'smaller', [[-15.71, -1.9, -4.23], [-16.57, -2.17, -3.42], [-15.26, -2.38, -4.6], [-8.35, 0.82, 4.93]]],
    [1, 'larger', [[10.1, 9.19, -2.13], [12.46, 5.98, -4.39], [-1.47, 7.49, 2.15], [6.77, 8.55, -2.91]]],
  ])('piece %i of Arrokoth, the %s one, stands the right way round, too', (n, _, corners) => {
    const above = aboveOf('arrokoth')
    const { middle } = SHAPES.arrokoth!.pieces[n]
    const off = (turn: (east: number, north: number) => [number, number]) => Math.max(...corners.map((p) => {
      const d = p.map((x, i) => x - middle[i])
      const km = Math.hypot(...d)
      return Math.abs(above(placeOf(...turn(Math.atan2(d[1], d[0]) / RAD, Math.asin(d[2] / km) / RAD), km).map((x, i) => x + middle[i]), n))
    }))
    expect(off((east, north) => [east, north])).toBeLessThan(0.1)
    for (const { mirrored, over, by } of WRONG) expect(off((east, north) => [mirrored * east + by, over * north]), `${mirrored} ${over} ${by}`).toBeGreaterThan(0.5)
    for (const by of [20, -20]) expect(off((east, north) => [east + by, north]), `${by} degrees east`).toBeGreaterThan(0.5)
  })
  test.each(ids.filter((id) => id !== 'deimos' && !CORNERS.some(([body]) => body === id)))('%s: a shape that is turned the wrong way would be noticed', (id) => {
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

  test.each([[1, 1], [2, 1], [4, 1], [8, 1], [1, 2], [8, 2]])('a net of every %i. corner covers everything once, on each of %i pieces', (stride, count) => {
    const net = netOf({ columns: 16, pieces: Array.from({ length: count }, () => ({ middle: [0, 0, 0], least: 1, step: 1 })) }, stride)
    expect(net.length).toBe((16 / stride) * (8 / stride) * 6 * count)
    const sides = new Map<string, number>()
    for (let t = 0; t < net.length; t += 3) for (let k = 0; k < 3; k++) {
      const [a, b] = [net[t + k], net[t + ((k + 1) % 3)]]
      expect(Math.max(a, b)).toBeLessThan(17 * 9 * count)
      // No triangle reaches from one piece to the other.
      expect(Math.floor(a / 153)).toBe(Math.floor(b / 153))
      sides.set(`${a} ${b}`, (sides.get(`${a} ${b}`) ?? 0) + 1)
    }
    expect(Math.max(...sides.values())).toBe(1)
  })
})
