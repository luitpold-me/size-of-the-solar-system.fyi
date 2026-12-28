/**
 * Reads the triangles of a measured surface, mostly from a digital shape kernel (DSK, type 2), the binary format of
 * NASA's NAIF. Its layout: https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/das.html and dsk.html, and `dsk02.inc` of the toolkit.
 */
import { gunzipSync } from 'node:zlib'

export interface Mesh {
  /** x, y and z of each corner in km, in the frame that turns with the body. */
  corners: Float64Array
  /** Three corners for each triangle, counted from 0. */
  triangles: Uint32Array
}

const RECORD = 1024
/** Bytes of one value, and how many values fit into a record. The order is that of the file's own list of types. */
const TYPES = [{ size: 1, count: 1024 }, { size: 8, count: 128 }, { size: 4, count: 256 }]
const [DOUBLE, INTEGER] = [1, 2]
/** Where a segment keeps its parts, counted from its start. */
const [CORNERS, PLATES] = [34, 10]

/** The DAMIT database and Peter Thomas have lists: how many corners and triangles, then all of them, a line for each. DAMIT counts the corners from 1, Thomas from 0. */
function readList(file: Buffer): Mesh {
  const [count, plates, ...rest] = file.toString('latin1').trim().split(/\s+/).map(Number)
  if (rest.length !== (count + plates) * 3 || !rest.every(Number.isFinite)) throw new Error('Not a list of corners and triangles')
  const triangles = Uint32Array.from(rest.slice(count * 3))
  const [first, last] = triangles.reduce(([low, high], corner) => [Math.min(low, corner), Math.max(high, corner)], [Infinity, 0])
  if (last - first !== count - 1 || first > 1) throw new Error('Not all corners are in use')
  return { corners: Float64Array.from(rest.slice(0, count * 3)), triangles: triangles.map((corner) => corner - first) }
}

/**
 * Distances from the center on an even net, in km, row by row from the north, and eastward from longitude `west` of the
 * first column. With `poles`, the first and the last row are the poles, otherwise all rows stand for the middle of a cell.
 */
export function meshOf(km: ArrayLike<number>, columns: number, west: number, poles: boolean): Mesh {
  const rows = km.length / columns
  for (let i = 0; i < km.length; i++) if (!(km[i] > 0 && km[i] < 1e5)) throw new Error(`No height in row ${Math.floor(i / columns)}`)
  const [step, skip] = [180 / (poles ? rows - 1 : rows), poles ? 1 : 0]
  const rings = rows - 2 * skip
  const corners = new Float64Array((rings * columns + 2) * 3)
  for (let r = 0; r < rings; r++) for (let c = 0; c < columns; c++) {
    const [lat, lon] = [90 - (r + (poles ? 1 : 0.5)) * step, west + (c * 360) / columns].map((x) => (x * Math.PI) / 180)
    const far = km[(r + skip) * columns + c]
    corners.set([far * Math.cos(lat) * Math.cos(lon), far * Math.cos(lat) * Math.sin(lon), far * Math.sin(lat)], (r * columns + c) * 3)
  }
  const [north, south] = [rings * columns, rings * columns + 1]
  const mean = (row: number) => { let sum = 0; for (let c = 0; c < columns; c++) sum += km[row * columns + c]; return sum / columns }
  corners[north * 3 + 2] = mean(0)
  corners[south * 3 + 2] = -mean(rows - 1)
  const triangles = new Uint32Array(rings * columns * 6)
  let n = 0
  for (let c = 0; c < columns; c++) {
    const next = (c + 1) % columns
    triangles.set([north, c, next, south, (rings - 1) * columns + next, (rings - 1) * columns + c], n)
    n += 6
    for (let r = 0; r < rings - 1; r++, n += 6) {
      const [a, b] = [r * columns, (r + 1) * columns]
      triangles.set([a + c, b + c, a + next, a + next, b + c, b + next], n)
    }
  }
  return { corners, triangles }
}

/** Lines of latitude, longitude east, and km, from the north pole to the south pole, for each of them all around the globe. */
export function readTable(file: Buffer): Mesh {
  const lines = file.toString('latin1').trim().split('\n').map((line) => line.trim().split(/\s+/).map(Number))
  const columns = lines.findIndex(([north]) => north !== 90)
  const rows = Math.floor(lines.length / columns)
  // Longitude 0 can come a second time, as 360.
  const around = lines[columns - 1][1] === 360 ? columns - 1 : columns
  lines.forEach(([north, east], i) => {
    const [r, c] = [Math.floor(i / columns), i % columns]
    if (Math.abs(north - 90 + (r * 180) / (rows - 1)) > 1e-3 || Math.abs(east - (c * 360) / around) > 1e-3) throw new Error(`Line ${i} is out of order`)
  })
  return meshOf(lines.filter((_, i) => i % columns < around).map(([, , km]) => km), around, 0, true)
}

/** STL files for 3D printing, here as text, give each triangle corners of its own. Those in the same place become one. */
function readPrint(text: string): Mesh {
  const corners = new Map<string, number>()
  const places = text.matchAll(/^\s*vertex\s+(\S+)\s+(\S+)\s+(\S+)\s*$/gm)
  const triangles = Uint32Array.from(Array.from(places, ([, ...xyz]) => {
    const place = xyz.map((x) => Number(x).toFixed(6)).join(' ')
    if (!corners.has(place)) corners.set(place, corners.size)
    return corners.get(place)!
  }))
  if (!triangles.length || triangles.length !== 3 * text.split('endfacet').length - 3) throw new Error('Not a list of triangles')
  return { corners: Float64Array.from([...corners.keys()].flatMap((place) => place.split(' ').map(Number))), triangles }
}

export function readShape(file: Buffer): Mesh {
  if (file[0] === 0x1f && file[1] === 0x8b) return readShape(gunzipSync(file))
  if (file.toString('latin1', 0, 6) === 'solid ') return readPrint(file.toString('latin1'))
  if (/^\s*\d+\s+\d+\s/.test(file.toString('latin1', 0, 40))) return readList(file)
  const order = file.toString('latin1', 84, 92)
  if (file.toString('latin1', 0, 8) !== 'DAS/DSK ' || !['LTL-IEEE', 'BIG-IEEE'].includes(order)) throw new Error('Not a shape kernel this can read')
  const [whole, real] = order === 'LTL-IEEE' ? [(at: number) => file.readInt32LE(at), (at: number) => file.readDoubleLE(at)] : [(at: number) => file.readInt32BE(at), (at: number) => file.readDoubleBE(at)]
  const int = (record: number, at: number) => whole((record - 1) * RECORD + at * 4)
  // Values of one type lie in runs of whole records. Directories name the runs in the order in which they follow.
  const runs = TYPES.map(() => [] as number[])
  const reserved = whole(68) + whole(76)
  for (let directory = reserved + 2; directory; directory = int(directory, 1)) {
    let type = int(directory, 8)
    let record = directory + 1
    for (let i = 9; i < 256; i++) {
      const run = int(directory, i)
      if (!run) break
      // The sign says which type a run has: the next one, or the one before.
      if (i > 9) type = ((type - 1 + Math.sign(run) + 3) % 3) + 1
      for (let n = 0; n < Math.abs(run); n++) runs[type - 1].push(record++)
    }
  }
  const at = (type: number, index: number) => (runs[type][Math.floor(index / TYPES[type].count)] - 1) * RECORD + (index % TYPES[type].count) * TYPES[type].size
  const integer = (index: number) => whole(at(INTEGER, index))
  const double = (index: number) => real(at(DOUBLE, index))

  const corners: number[] = []
  const triangles: number[] = []
  // Some files come in several segments, for example one for each half.
  for (let segment = integer(1); segment > 0; segment = integer(segment)) {
    const [first, integers, , doubles] = [corners.length / 3, integer(segment + 1), 0, integer(segment + 3)]
    const [count, plates] = [integer(integers), integer(integers + 1)]
    for (let i = 0; i < count * 3; i++) corners.push(double(doubles + CORNERS + i))
    for (let i = 0; i < plates * 3; i++) triangles.push(first + integer(integers + PLATES + i) - 1)
  }
  return { corners: Float64Array.from(corners), triangles: Uint32Array.from(triangles) }
}

/** Splits a surface into those that share no corner. */
export function piecesOf({ corners, triangles }: Mesh): Mesh[] {
  const first = Uint32Array.from({ length: corners.length / 3 }, (_, i) => i)
  const find = (i: number) => {
    while (first[i] !== i) i = first[i] = first[first[i]]
    return i
  }
  for (let t = 0; t < triangles.length; t += 3) for (const k of [1, 2]) first[find(triangles[t + k])] = find(triangles[t])
  const pieces = new Map<number, number[]>()
  triangles.forEach((corner) => (pieces.get(find(corner)) ?? pieces.set(find(corner), []).get(find(corner))!).push(corner))
  return [...pieces.values()].map((all) => {
    const own = [...new Set(all)]
    const at = new Map(own.map((corner, i) => [corner, i]))
    return { corners: Float64Array.from(own.flatMap((corner) => [...corners.subarray(corner * 3, corner * 3 + 3)])), triangles: Uint32Array.from(all, (corner) => at.get(corner)!) }
  })
}
