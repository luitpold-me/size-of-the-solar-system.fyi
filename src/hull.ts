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
  /** Where it begins and ends along the axis of its panels, km. In the first view, that is upright for all but Solar Orbiter, where it lies across. */
  tall: [low: number, high: number]
  /** How far it reaches from the middle, km. */
  far: number
  /** It was only there from or until then, days since J2000. */
  from?: number
  until?: number
}
/** What turns against the rest: around one of the axes of the spacecraft, at a place in km. */
export interface Hinge {
  /** Which of the angles of the spacecraft it follows, if there are several. */
  turn?: number
  /** The joint that this one sits on. It turns afterwards, and takes this one along. */
  on?: Hinge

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

/** How far it reaches from its middle at a moment, km, but for what is left out of the first view. */
export function farAt(info: HullInfo, t: number) {
  const there = partsAt(info, t)
  return Math.min(info.frame ?? Infinity, info.parts.reduce((most, { far }, i) => (there[i] ? Math.max(most, far) : most), 0))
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

/** How far the joints of a spacecraft are turned, in degrees: one angle, or several that `turn` tells apart. */
export type Bend = number | readonly number[]

/** Where a hinge, and all that it sits on, brings the three axes and the zero of the spacecraft, in steps of a coordinate. */
function turnedBy(hinge: Hinge, step: number, bend: Bend) {
  const rows = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]]
  for (let joint: Hinge | undefined = hinge; joint; joint = joint.on) {
    const by = typeof bend === 'number' ? bend : bend[joint.turn ?? 0]
    const below = joint.below !== undefined && by < 0
    const about = below ? joint.below! : joint.about
    const angle = ((below ? by : joint.by * by + joint.zero) * Math.PI) / 180
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const [a, b] = [rows[(about + 1) % 3], rows[(about + 2) % 3]]
    const [ma, mb] = [joint.at[(about + 1) % 3] / step, joint.at[(about + 2) % 3] / step]
    for (let k = 0; k < 4; k++) {
      const [x, y] = [a[k] - (k === 3 ? ma : 0), b[k] - (k === 3 ? mb : 0)]
      a[k] = x * cos - y * sin + (k === 3 ? ma : 0)
      b[k] = x * sin + y * cos + (k === 3 ? mb : 0)
    }
  }
  return rows
}

const KNOWN = new WeakMap<Uint32Array[], [from: number, until: number][]>()
/** Which corners belong to each part. They follow each other, and parts share none. */
function cornersOf(nets: Uint32Array[]) {
  let known = KNOWN.get(nets)
  if (!known) {
    known = nets.map((net) => {
      let next = net[0] ?? 0
      for (const c of net) if (c >= next) next = c + 1
      return [net[0] ?? 0, next]
    })
    KNOWN.set(nets, known)
  }
  return known
}
/** The corners of the parts that have a hinge, from where and how many. */
export function movable(nets: Uint32Array[], { parts }: HullInfo) {
  const out: [from: number, count: number][] = []
  cornersOf(nets).forEach(([from, until], i) => {
    if (!parts[i].hinge || until === from) return
    const last = out.at(-1)
    if (last && last[0] + last[1] === from) last[1] += until - from
    else out.push([from, until - from])
  })
  return out
}

type Corners = Pick<Hull, 'position' | 'normal'>
/** Turns the parts that have a hinge. Without one, nothing is copied. With `into`, what this has made before, only they are written again. */
export function bent(hull: Corners, nets: Uint32Array[], { parts, step }: HullInfo, bend: Bend, into?: Corners | null): Corners {
  if (!parts.some((p) => p.hinge)) return hull
  const { position, normal } = into ?? { position: hull.position.slice(), normal: hull.normal.slice() }
  const corners = cornersOf(nets)
  parts.forEach(({ hinge }, i) => {
    if (!hinge) return
    const [[ax, ay, az, a], [bx, by, bz, b], [cx, cy, cz, c]] = turnedBy(hinge, step, bend)
    const until = corners[i][1] * 3
    for (let at = corners[i][0] * 3; at < until; at += 3) {
      const [x, y, z] = [hull.position[at], hull.position[at + 1], hull.position[at + 2]]
      const [u, v, w] = [hull.normal[at], hull.normal[at + 1], hull.normal[at + 2]]
      position[at] = Math.round(ax * x + ay * y + az * z + a)
      position[at + 1] = Math.round(bx * x + by * y + bz * z + b)
      position[at + 2] = Math.round(cx * x + cy * y + cz * z + c)
      normal[at] = Math.round(ax * u + ay * v + az * w)
      normal[at + 1] = Math.round(bx * u + by * v + bz * w)
      normal[at + 2] = Math.round(cx * u + cy * v + cz * w)
    }
  })
  return { position, normal }
}
