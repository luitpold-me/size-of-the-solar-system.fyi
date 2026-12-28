/**
 * Packs NASA's models of spacecraft for the browser: in one frame, at their true size, and without details that are
 * smaller than a few millimeters. `node scripts/build-craft.ts webb` builds only this one.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import sharp from 'sharp'
// @ts-expect-error It comes with three.js, but without types.
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
import type { ModelId } from '../src/bodies.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { UV_STEPS, type HullInfo, type HullPart } from '../src/hull.ts'
import { cross } from '../src/elements.ts'
import { add, dot, length, scale, sub, unit } from '../src/system.ts'
import { fromUnix } from '../src/time.ts'
import { download } from './download.ts'
import { readGlb, type Material, type Part } from './glb.ts'

type Bounds = { low: Vec3; high: Vec3 }
interface Source {
  url: string
  /** What does not belong to the spacecraft, or cannot be seen. */
  without: (p: Part) => boolean
  /** What is there a second time, mirrored along the z axis of the model. */
  twice?: (p: Part) => boolean
  /** From the axes of the model to ours. Its z axis is the one that points somewhere, see AIMS in src/rotation.ts. */
  turn: (p: Vec3) => Vec3
  /** The point that the view turns around, in our axes, and how close to it one can come, both in meters of the model. */
  middle: Vec3
  core: number
  /** A length that was published, and the same one measured in the model, both in meters. They bring it to its true size. */
  published: number
  measure: (parts: Part[]) => number
  /** Pieces that were only there for a while. A piece is everything that hangs together. */
  dated?: { pick: (path: string[], piece: Bounds) => boolean; from?: string; until?: string }[]
  /** Rods that are too short: which part, and their published length in meters. */
  rods?: { pick: (p: Part) => boolean; length: number }
  /** About how far the surface may move, in meters, so that fewer triangles are enough. */
  slack?: number
}
/** How wide some parts of a model are along one of its own axes. */
const wide = (axis: number, pick: (p: Part) => boolean) => (parts: Part[]) => {
  const all = parts.filter(pick).flatMap((p) => Array.from(p.position).filter((_, i) => i % 3 === axis))
  return all.reduce((a, b) => Math.max(a, b)) - all.reduce((a, b) => Math.min(a, b))
}
/** Whether it belongs to something with one of these names. In front of some stands the name of the file they came from. */
const inside = (p: Part, ...names: string[]) => p.path.some((n) => names.includes(n.split(':').at(-1)!))
const PAGES = 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09'
const SOURCES: Record<ModelId, Source> = {
  voyager: {
    url: `${PAGES}/v/Voyager.glb`,
    // An empty cube.
    without: (p) => p.material.name === 'clear',
    turn: ([x, y, z]) => [z, x, y],
    middle: [0, 0, 0.6], core: 2.4,
    // The antenna: Ludwig and Taylor 2002, Voyager Telecommunications, section 3.4.
    published: 3.66, measure: wide(0, (p) => p.material.name === 'tex_02_AO'),
    // Those that listen to radio waves: https://ntrs.nasa.gov/citations/19830056890. In the model, they are less than half as long.
    rods: { pick: (p) => p.material.name === 'brass', length: 10 },
  },
  cassini: {
    url: `${PAGES}/c/Cassini.glb`,
    without: (p) => p.material.name === 'transparent',
    turn: ([x, y, z]) => [z, x, y],
    middle: [0, 0, 0.2], core: 3.8,
    // The antenna, too.
    published: 4, measure: wide(0, (p) => p.path.at(-1) === 'dish'),
    dated: [
      { pick: (path) => ['foil_gold_h', 'huygens_strip'].includes(path.at(-1)!), until: '2004-12-25T02:00:00Z' },
      // The source gives no hour: https://data.nasa.gov/dataset/cassini-magnetometer-raw-data-v1-0
      { pick: (_, { low, high }) => high[2] < -1.65 && low[1] > 0.85, from: '1999-08-16T12:00:00Z' },
    ],
  },
  webb: {
    url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/11ebb4ee043715aefbba6aeec8a61746fad67fa7/3D%20Models/James%20Webb%20Space%20Telescope%20(A)/James%20Webb%20Space%20Telescope%20(A).glb',
    // The flap at its end has three parts side by side. One of them hangs in space four meters away, turned the wrong way. The gap
    // it has left is just as wide, so the one on the other side stands in for it. Within each is a plate that shows through.
    without: (p) => inside(p, 'aft_flap_assy1', 'flap_hinge6') || (inside(p, 'aft_flap_assy2', 'aft_flap_assy3') && /silver_mli/.test(p.material.name)),
    twice: (p) => inside(p, 'aft_flap_assy3'),
    turn: ([x, y, z]) => [x, -z, y],
    middle: [0, 0, 4.2], core: 8,
    // The sunshield from side to side: https://science.nasa.gov/mission/webb/webbs-sunshield/
    published: 14.162, measure: wide(2, (p) => /shld_silv/.test(p.material.name)),
    slack: 0.004,
  },
}

/** Splits a part into pieces that hang together, and tells for each triangle which one it belongs to. */
function piecesOf({ position, index }: Part) {
  const [place, up] = [new Map<string, number>(), [] as number[]]
  const spot = Array.from({ length: position.length / 3 }, (_, i) => {
    const key = [0, 1, 2].map((c) => Math.round(position[i * 3 + c] * 2000)).join()
    if (!place.has(key)) up.push(place.size), place.set(key, place.size)
    return place.get(key)!
  })
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])))
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) up[root(spot[index[i]])] = root(spot[index[i + k]])
  const bounds = new Map<number, Bounds>()
  spot.forEach((s, i) => {
    const p = Array.from(position.subarray(i * 3, i * 3 + 3)) as Vec3
    const b = bounds.get(root(s))
    bounds.set(root(s), { low: p.map((x, c) => Math.min(x, b?.low[c] ?? x)) as Vec3, high: p.map((x, c) => Math.max(x, b?.high[c] ?? x)) as Vec3 })
  })
  return Array.from({ length: index.length / 3 }, (_, i) => bounds.get(root(spot[index[i * 3]]))!)
}

/** Faces that meet at a larger angle than this have an edge between them, and look round otherwise. Its cosine. */
const EDGE = Math.cos((35 * Math.PI) / 180)
interface Net { places: number[]; facing: number[]; uv: number[]; look: number[]; index: ArrayLike<number> }
/**
 * Fewer triangles. Most of them stay within `slack` meters of where the surface was, but that is an estimate and no limit. In the file, nearly every triangle
 * has corners of its own, and holes between them would stay. So first only the places count, and then they get new directions.
 */
function simpler({ places, look, index }: Net, slack: number): Net {
  const [spots, at] = [new Map<string, number>(), [] as number[]]
  const [points, looks]: number[][] = [[], []]
  look.forEach((l, i) => {
    const place = places.slice(i * 3, i * 3 + 3)
    // Two colors stay apart.
    const key = [...place.map((x) => Math.round(x * 1e4)), l].join()
    if (!spots.has(key)) spots.set(key, spots.size), points.push(...place), looks.push(l)
    at.push(spots.get(key)!)
  })
  const joined = Uint32Array.from(index, (i) => at[i])
  const kept = MeshoptSimplifier.simplify(joined, Float32Array.from(points), 3, 0, slack, ['ErrorAbsolute'])[0] as Uint32Array
  const faces: Vec3[] = []
  const around = new Map<number, number[]>()
  for (let i = 0; i < kept.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => points.slice(kept[i + k] * 3, kept[i + k] * 3 + 3) as Vec3)
    // As long as the triangle is large, so that large ones count more.
    faces.push(cross(sub(b, a), sub(c, a)))
    for (const k of [0, 1, 2]) around.set(kept[i + k], [...(around.get(kept[i + k]) ?? []), i / 3])
  }
  const out = { places: [] as number[], facing: [] as number[], uv: [] as number[], look: [] as number[], index: [] as number[] }
  const corners = new Map<string, number>()
  kept.forEach((c, i) => {
    const face = faces[Math.floor(i / 3)]
    const sum = around.get(c)!.map((f) => faces[f]).filter((f) => dot(f, face) >= EDGE * length(f) * length(face)).reduce(add, [0, 0, 0])
    const facing = scale(sum, 127 / (length(sum) || 1)).map(Math.round)
    const key = [c, ...facing].join()
    if (!corners.has(key)) corners.set(key, corners.size), out.places.push(...points.slice(c * 3, c * 3 + 3)), out.facing.push(...facing), out.uv.push(0, 0), out.look.push(looks[c])
    out.index.push(corners.get(key)!)
  })
  return out
}

/** Makes each rod of a part as long as it should be. It keeps its foot, its direction, and its thickness. */
function lengthen(p: Part, meters: number): Part {
  const position = p.position.slice()
  const bounds = piecesOf(p)
  const ends = (b: Bounds) => {
    const corners = [...new Set(p.index.filter((_, i) => bounds[Math.floor(i / 3)] === b))]
    const at = (c: number) => Array.from(p.position.subarray(c * 3, c * 3 + 3)) as Vec3
    const sorted = corners.toSorted((c, d) => length(at(c)) - length(at(d)))
    const foot = at(sorted[0])
    const way = sub(at(sorted.at(-1)!), foot)
    const more = scale(unit(way), meters / length(way) - 1)
    for (const c of corners) at(c).forEach((x, a) => { position[c * 3 + a] = x + more[a] * dot(sub(at(c), foot), unit(way)) })
  }
  new Set(bounds).forEach(ends)
  return { ...p, position }
}

const moment = (date?: string) => date && Number(fromUnix(Date.parse(date) / 1000).toFixed(6))
const lookOf = ({ color, metal, rough }: Material) => [...color, metal, rough].map((x) => Number(x.toFixed(3)))

async function build(id: ModelId) {
  const source = SOURCES[id]
  const { parts: all, pictures } = await readGlb(await download(source.url))
  let parts = all.filter((p) => !source.without(p))
  const mirrored = (values: Float32Array) => values.map((x, i) => (i % 3 === 2 ? -x : x))
  if (source.twice) parts.push(...parts.filter(source.twice).map((p) => ({ ...p, position: mirrored(p.position), normal: mirrored(p.normal) })))
  const size = source.published / source.measure(parts)
  const { rods } = source
  if (rods) parts = parts.map((p) => (rods.pick(p) ? lengthen(p, rods.length / size) : p))
  const files = new Map<string, string>()
  /** Two materials can use the same picture. */
  const picture = async (at: number | undefined, dents: boolean) => {
    if (at === undefined) return undefined
    const key = pictures[at].toString('base64')
    if (!files.has(key)) {
      const name = `craft-${id}-${files.size + 1}`
      files.set(key, name)
      await sharp(pictures[at]).removeAlpha().webp({ quality: dents ? 90 : 84 }).toFile(`src/textures/${name}.webp`)
    }
    return files.get(key)!
  }

  // Corners that agree in everything are one. Triangles come together by what is drawn at once.
  const looks: number[][] = []
  // What is drawn at once: everything with the same pictures that is there at the same time.
  const groups = new Map<string, { part: Omit<HullPart, 'triangles'>; corners: Map<string, number>; places: number[]; facing: number[]; uv: number[]; look: number[]; index: number[] }>()
  for (const p of parts) {
    const look = lookOf(p.material)
    let at = looks.findIndex((l) => l.join() === look.join())
    if (at < 0) at = looks.push(look) - 1
    const pieces = source.dated && piecesOf(p)
    const [colors, dents] = [await picture(p.material.picture, false), await picture(p.material.dents, true)]
    for (let i = 0; i < p.index.length; i += 3) {
      const dated = pieces && source.dated!.find((d) => d.pick(p.path, pieces[i / 3]))
      const part = { ...(colors && { picture: colors }), ...(dents && { dents, deep: p.material.deep }), ...(dated?.from && { from: moment(dated.from) as number }), ...(dated?.until && { until: moment(dated.until) as number }) }
      const key = JSON.stringify(part)
      if (!groups.has(key)) groups.set(key, { part, corners: new Map(), places: [], facing: [], uv: [], look: [], index: [] })
      const g = groups.get(key)!
      const corners = [0, 1, 2].map((k) => {
        const c = p.index[i + k]
        const take = (from: Float32Array) => source.turn(Array.from(from.subarray(c * 3, c * 3 + 3)) as Vec3)
        const place = take(p.position).map((x, a) => (x - source.middle[a]) * size)
        const facing = take(p.normal).map((x) => Math.round(x * 127))
        const uv = colors || dents ? Array.from(p.uv!.subarray(c * 2, c * 2 + 2), (x) => Math.round(x * UV_STEPS)) : [0, 0]
        const name = [...place.map((x) => Math.round(x * 1e4)), ...facing, ...uv, at].join()
        if (!g.corners.has(name)) {
          g.corners.set(name, g.corners.size)
          g.places.push(...place), g.facing.push(...facing), g.uv.push(...uv), g.look.push(at)
        }
        return g.corners.get(name)!
      })
      if (new Set(corners).size === 3) g.index.push(...corners)
    }
  }

  const packed = [...groups.values()].map((g) => ({ part: g.part, ...(source.slack ? simpler(g, source.slack) : g) }))

  // All corners in the order in which triangles use them for the first time.
  const [places, facing, uv, look, codes]: number[][] = [[], [], [], [], []]
  let next = 0
  for (const g of packed) {
    const order = new Map<number, number>()
    for (const c of Array.from(g.index)) {
      if (order.has(c)) codes.push(next - order.get(c)!)
      else {
        codes.push(0)
        order.set(c, next++)
        places.push(...g.places.slice(c * 3, c * 3 + 3)), facing.push(...g.facing.slice(c * 3, c * 3 + 3)), uv.push(...g.uv.slice(c * 2, c * 2 + 2)), look.push(g.look[c])
      }
    }
  }
  const far = places.reduce((most, x) => Math.max(most, Math.abs(x)), 0)
  const step = Number((far / 32767 / 1000).toPrecision(6))
  let reach = 0
  for (let i = 0; i < places.length; i += 3) reach = Math.max(reach, Math.hypot(places[i], places[i + 1], places[i + 2]))
  /** Each number as the difference from the one before of its kind. What does not fit begins again from the other side. */
  const rows = (values: number[], width: number, Kind: Int16ArrayConstructor | Int8ArrayConstructor | Uint8ArrayConstructor) =>
    Buffer.from(new Kind(Array.from({ length: values.length }, (_, i) => {
      const [row, c] = [i % next, Math.floor(i / next)]
      return values[row * width + c] - (row ? values[(row - 1) * width + c] : 0)
    })).buffer)
  if (uv.some((x) => Math.abs(x) > 32767)) throw new Error('A picture repeats too often')
  const file = gzipSync(Buffer.concat([
    Buffer.from(Uint32Array.from(codes).buffer), rows(places.map((x) => Math.round(x / 1000 / step)), 3, Int16Array), rows(uv, 2, Int16Array), rows(facing, 3, Int8Array), rows(look, 1, Uint8Array),
  ]), { level: 9 })
  await writeFile(`src/data/craft-${id}.bin`, file)
  const info: HullInfo = {
    corners: next, step, core: Number((source.core * size / 1000).toPrecision(4)), reach: Number((reach / 1000).toPrecision(4)), looks,
    parts: packed.map((g) => ({ triangles: g.index.length / 3, ...g.part })),
  }
  console.log(id.padEnd(8), `${codes.length / 3} of ${parts.reduce((n, p) => n + p.index.length / 3, 0)} triangles, ${next} corners, ${packed.length} parts, ${(file.length / 1024).toFixed(0)} KB, ${files.size} pictures, sized by ${size.toFixed(4)}, reaches ${reach.toFixed(1)} m`)
  return info
}

await MeshoptSimplifier.ready
const wanted = process.argv.slice(2) as ModelId[]
const out = 'src/data/craft.json'
const kept = wanted.length ? JSON.parse(await readFile(out, 'utf8')) as Record<ModelId, HullInfo> : {} as Record<ModelId, HullInfo>
for (const id of Object.keys(SOURCES) as ModelId[]) if (!wanted.length || wanted.includes(id)) kept[id] = await build(id)
// One line for each part and each look, so that a change can be read.
await writeFile(out, `${JSON.stringify(kept, null, 1).replace(/\[[^[\]{}]*\]/g, (list) => list.replace(/\s+/g, ' '))}\n`)
