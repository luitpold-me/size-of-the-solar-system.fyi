/** The packed form of a spacecraft that scripts/build-craft.ts makes, and how to read it. */

/** One picture, or none, for everything in it. */
export interface HullPart {
  triangles: number
  /** Names of files among the textures: colors, and dents as directions of the surface. */
  picture?: string
  dents?: string
  /** How deep the dents are, if not as in the picture. */
  deep?: number
  hinge?: Hinge
  /** Where it begins and ends along the y axis, km. That axis stands upright in the first view. */
  tall: [low: number, high: number]
  /** It was only there from or until then, days since J2000. */
  from?: number
  until?: number
}
/** What turns against the rest: around one of the axes of the spacecraft, at a place in km. */
export interface Hinge {
  at: number[]
  about: 0 | 1 | 2
  /** The axis for angles below 0, of wings that do both: fold back, and turn around their length. */
  below?: 0 | 1 | 2
  /** Which way it goes, if two wings turn against each other. */
  by: 1 | -1
  /** Degrees that lead from the model to where the angle is 0. */
  zero: number
}

export interface HullInfo {
  corners: number
  /** Km for one step of a coordinate. */
  step: number
  /** Around the middle, km: how close one can come, and how far its farthest part reaches out. */
  core: number
  reach: number
  /** How much of it the view shows at first, km, if not all: long wires would leave the rest too small. */
  frame?: number
  /** Steps of a place in a picture, if they are not as fine as UV_STEPS. */
  steps?: number
  /** Linear red, green and blue, how metallic, and how rough. */
  looks: number[][]
  parts: HullPart[]
}

/** Which parts are there at a moment. */
export const partsAt = ({ parts }: HullInfo, t: number) => parts.map(({ from = -Infinity, until = Infinity }) => t >= from && t < until)

/** How far a spacecraft sticks out both upward and downward at a moment, km. A single boom does not count. */
export function tallAt(info: HullInfo, t: number) {
  const there = partsAt(info, t)
  let [low, high] = [0, 0]
  info.parts.forEach(({ tall }, i) => there[i] && ([low, high] = [Math.min(low, tall[0]), Math.max(high, tall[1])]))
  return Math.min(-low, high)
}

/** Steps of a place in a picture. It can lie beyond the edge, where the picture repeats. */
export const UV_STEPS = 4096

/**
 * All numbers of one kind stand together, each as the difference from the one before, because that packs well. A corner of
 * a triangle is counted back from the next new one, so each new one is a 0.
 */
export function readHull(file: ArrayBuffer, { corners, parts }: HullInfo) {
  const triangles = parts.reduce((sum, p) => sum + p.triangles, 0)
  const index = new Uint32Array(file, 0, triangles * 3)
  let at = index.byteLength
  const rows = <T extends Int16Array | Int8Array | Uint8Array>(Kind: new (file: ArrayBuffer, at: number, length: number) => T, width: number, room: new (length: number) => T) => {
    const packed = new Kind(file, at, corners * width)
    at += packed.byteLength
    const out = new room(corners * width)
    for (let c = 0; c < width; c++) {
      let value = 0
      for (let i = 0; i < corners; i++) out[i * width + c] = value += packed[c * corners + i]
    }
    return out
  }
  const position = rows(Int16Array, 3, Int16Array) as Int16Array<ArrayBuffer>
  const uv = rows(Int16Array, 2, Int16Array) as Int16Array<ArrayBuffer>
  const normal = rows(Int8Array, 3, Int8Array) as Int8Array<ArrayBuffer>
  const look = rows(Uint8Array, 1, Uint8Array) as Uint8Array<ArrayBuffer>
  if (at !== file.byteLength) throw new Error('A hull of another size')
  let next = 0
  const nets = parts.map((p) => new Uint32Array(p.triangles * 3))
  let k = 0
  for (const net of nets) {
    for (let i = 0; i < net.length; i++) {
      const back = index[k++]
      net[i] = next - back
      if (!back) next++
    }
  }
  return { position, normal, uv, look, nets }
}
export type Hull = ReturnType<typeof readHull>

/** Turns the parts that have a hinge. Without one, nothing is copied. */
export function bent(hull: Pick<Hull, 'position' | 'normal'>, nets: Uint32Array[], { parts, step }: HullInfo, bend: number) {
  if (!parts.some((p) => p.hinge)) return hull
  const [position, normal] = [hull.position.slice(), hull.normal.slice()]
  parts.forEach(({ hinge }, i) => {
    if (!hinge) return
    const below = hinge.below !== undefined && bend < 0
    const about = below ? hinge.below! : hinge.about
    const angle = ((below ? bend : hinge.by * bend + hinge.zero) * Math.PI) / 180
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const [a, b] = [(about + 1) % 3, (about + 2) % 3]
    const [ma, mb] = [hinge.at[a] / step, hinge.at[b] / step]
    // Parts share no corners, but the triangles of one do.
    let next = nets[i][0]
    for (const c of nets[i]) {
      if (c < next) continue
      next = c + 1
      const [x, y] = [hull.position[c * 3 + a] - ma, hull.position[c * 3 + b] - mb]
      position[c * 3 + a] = Math.round(ma + x * cos - y * sin)
      position[c * 3 + b] = Math.round(mb + x * sin + y * cos)
      const [u, v] = [hull.normal[c * 3 + a], hull.normal[c * 3 + b]]
      normal[c * 3 + a] = Math.round(u * cos - v * sin)
      normal[c * 3 + b] = Math.round(u * sin + v * cos)
    }
  })
  return { position, normal }
}
