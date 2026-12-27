/**
 * Reads the triangles of a measured surface, mostly from a digital shape kernel (DSK, type 2), the binary format of
 * NASA's NAIF. Its layout: https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/das.html and dsk.html, and `dsk02.inc` of the toolkit.
 */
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

/** The other format is that of the DAMIT database: how many corners and triangles, then all of them, a line for each. */
function readList(file: Buffer): Mesh {
  const [count, plates, ...rest] = file.toString('latin1').trim().split(/\s+/).map(Number)
  if (rest.length !== (count + plates) * 3 || !rest.every(Number.isFinite)) throw new Error('Not a list of corners and triangles')
  return { corners: Float64Array.from(rest.slice(0, count * 3)), triangles: Uint32Array.from(rest.slice(count * 3), (corner) => corner - 1) }
}

export function readShape(file: Buffer): Mesh {
  if (/^\s*\d+\s+\d+\s/.test(file.toString('latin1', 0, 40))) return readList(file)
  if (file.toString('latin1', 0, 8) !== 'DAS/DSK ' || file.toString('latin1', 84, 92) !== 'LTL-IEEE') throw new Error('Not a shape kernel this can read')
  const int = (record: number, at: number) => file.readInt32LE((record - 1) * RECORD + at * 4)
  // Values of one type lie in runs of whole records. Directories name the runs in the order in which they follow.
  const runs = TYPES.map(() => [] as number[])
  const reserved = file.readInt32LE(68) + file.readInt32LE(76)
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
  const integer = (index: number) => file.readInt32LE(at(INTEGER, index))
  const double = (index: number) => file.readDoubleLE(at(DOUBLE, index))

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
