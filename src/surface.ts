/** From heights on a net of longitudes and latitudes to a surface that can be drawn. Runs beside the page, see shape-worker.ts. */

export interface ShapeInfo {
  /** Heights around the globe, eastward from 180 degrees west. From the north pole to the south pole there are half as many steps. */
  columns: number
  /** Most have one. A body of two that touch has a net for each, because no place sees all of the ground of both. */
  pieces: Piece[]
  /** From end to end along the body's own axes, in km, mountains included. */
  lengths: number[]
  /** Degrees east of longitude 0 at which it is longest. */
  longest: number
  /** How far the highest mountain is from the center, in km. */
  reach: number
  /** About as small as a hollow can be and still be there, in km: two steps of the net, or of the source if that is coarser. */
  detail: number
}

interface Piece {
  /** Where the heights are measured from, in km from the center: a place that sees all of the surface. */
  middle: number[]
  /** The lowest height, and one step of the file, in km. */
  least: number
  step: number
}

/** Heights in km, row by row from the north, one piece after the other. */
export function readHeights(file: ArrayBuffer, { columns, pieces }: ShapeInfo) {
  const bytes = new Uint8Array(file)
  const count = columns * (columns / 2 + 1)
  const steps = new Int32Array(count)
  const heights = new Float32Array(count * pieces.length)
  for (const [n, { least, step }] of pieces.entries()) for (let i = 0; i < count; i++) {
    const at = n * count * 2 + i
    const folded = bytes[at] | (bytes[count + at] << 8)
    // Each height was stored as what the ones to the west, to the north, and between them do not tell.
    const [west, north] = [i % columns ? steps[i - 1] : 0, i < columns ? 0 : steps[i - columns]]
    steps[i] = (folded & 1 ? -(folded + 1) / 2 : folded / 2) + west + north - (i % columns && i >= columns ? steps[i - columns - 1] : 0)
    heights[n * count + i] = least + step * steps[i]
  }
  return heights
}

/**
 * Corners in km in the body's own frame, which way the ground faces there, and where on a map they lie. The column at
 * 180 degrees comes twice, at both ends of the map.
 */
export function surfaceOf(heights: Float32Array, { columns, pieces }: Pick<ShapeInfo, 'columns' | 'pieces'>) {
  const rows = columns / 2
  const wide = columns + 1
  const corners = wide * (rows + 1)
  const position = new Float32Array(corners * pieces.length * 3)
  const normal = new Float32Array(position.length)
  const uv = new Float32Array(corners * pieces.length * 2)
  const ways = Float64Array.from({ length: wide * 2 }, (_, i) => (i & 1 ? Math.sin : Math.cos)(((i >> 1) / columns - 0.5) * 2 * Math.PI))
  let i = 0
  for (const [n, { middle }] of pieces.entries()) for (let r = 0; r <= rows; r++) {
    const lat = (0.5 - r / rows) * Math.PI
    const [flat, up] = [Math.cos(lat), Math.sin(lat)]
    for (let c = 0; c <= columns; c++, i++) {
      const km = heights[(n * (rows + 1) + r) * columns + (c % columns)]
      position[i * 3] = middle[0] + km * flat * ways[c * 2]
      position[i * 3 + 1] = middle[1] + km * flat * ways[c * 2 + 1]
      position[i * 3 + 2] = middle[2] + km * up
      uv[i * 2] = c / columns
      uv[i * 2 + 1] = r / rows
    }
  }
  /** Which way the ground faces at corner `i`, from the way between two corners to the east and west, and between two to the north and south. */
  const face = (i: number, east: number, west: number, north: number, south: number) => {
    const ax = position[east * 3] - position[west * 3]
    const ay = position[east * 3 + 1] - position[west * 3 + 1]
    const az = position[east * 3 + 2] - position[west * 3 + 2]
    const bx = position[north * 3] - position[south * 3]
    const by = position[north * 3 + 1] - position[south * 3 + 1]
    const bz = position[north * 3 + 2] - position[south * 3 + 2]
    const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
    const long = Math.sqrt(x * x + y * y + z * z)
    normal[i * 3] = x / long
    normal[i * 3 + 1] = y / long
    normal[i * 3 + 2] = z / long
  }
  const quarter = columns / 4
  for (let start = 0; start < corners * pieces.length; start += corners) {
    for (let c = 0; c <= columns; c++) {
      // At a pole, all columns meet: four places around it tell how it is tilted.
      const [first, last] = [start + wide, start + (rows - 1) * wide]
      face(start + c, first + quarter, first + 3 * quarter, first + 2 * quarter, first)
      face(start + rows * wide + c, last + quarter, last + 3 * quarter, last, last + 2 * quarter)
    }
    for (let r = 1; r < rows; r++) {
      // Toward the poles the columns draw together. Neighbors as far apart as at the equator keep rounding from tilting the ground.
      const apart = Math.min(quarter, Math.round(1 / Math.sin((r / rows) * Math.PI)))
      const row = start + r * wide
      for (let c = 0; c <= columns; c++) face(row + c, row + ((c + apart) % columns), row + ((c - apart + columns) % columns), row + c - wide, row + c + wide)
    }
  }
  return { position, normal, uv }
}

/** Triangles between every so many corners. */
export function netOf({ columns, pieces }: Pick<ShapeInfo, 'columns' | 'pieces'>, stride: number) {
  const [wide, across, down] = [columns + 1, columns / stride, columns / 2 / stride]
  const index = new Uint32Array(across * down * 6 * pieces.length)
  let n = 0
  for (let start = 0; start < pieces.length; start++) for (let r = 0; r < down; r++) {
    for (let c = 0; c < across; c++) {
      const [a, b] = [r, r + 1].map((r) => (r * wide + c) * stride + start * wide * (columns / 2 + 1))
      index[n++] = a, index[n++] = b, index[n++] = a + stride
      index[n++] = a + stride, index[n++] = b, index[n++] = b + stride
    }
  }
  return index
}
