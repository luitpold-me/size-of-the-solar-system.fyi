/** Reads the meshes of a model in the binary form of glTF 2.0: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html */
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export interface Material {
  name: string
  /** Linear red, green and blue. What shines by itself is added, because these models use that to lighten something. */
  color: number[]
  metal: number
  rough: number
  /** Numbers of its pictures: its colors and its dents. */
  picture?: number
  dents?: number
  /** One whose green says how rough it is, and whose blue how metallic. Both count times the numbers above. */
  gloss?: number
  /** How many times deeper than in the picture. */
  deep: number
}
export interface Part {
  /** The names of what it belongs to, from the outside in. */
  path: string[]
  material: Material
  /** Three numbers for each corner, in the units and the frame of the model. */
  position: Float32Array
  normal: Float32Array
  /** Two for each corner, if it has a picture. */
  uv?: Float32Array
  /** Three corners for each triangle. */
  index: Uint32Array
}

interface Gltf {
  scene?: number
  scenes: { nodes: number[] }[]
  nodes: { name?: string; children?: number[]; mesh?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[]
  meshes: { primitives: { attributes: Record<string, number>; indices: number; material?: number; extensions?: Record<string, { bufferView: number; attributes: Record<string, number> }> }[] }[]
  materials: { name: string; pbrMetallicRoughness?: { baseColorFactor?: number[]; baseColorTexture?: { index: number }; metallicFactor?: number; roughnessFactor?: number; metallicRoughnessTexture?: { index: number } }; normalTexture?: { index: number; scale?: number }; emissiveFactor?: number[] }[]
  accessors: { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string }[]
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[]
  textures?: { source: number }[]
  images?: { bufferView: number }[]
}

/** What the format says about a mesh without a material. */
const PLAIN: Material = { name: '', color: [1, 1, 1], metal: 1, rough: 1, deep: 1 }

const WIDTHS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3 }
const DRACO = 'KHR_draco_mesh_compression'

/** Google's decoder, as it comes with three.js. It is made for a script tag, and has no types. */
async function draco() {
  const path = fileURLToPath(import.meta.resolve('three/examples/jsm/libs/draco/gltf/draco_decoder.js'))
  return new Function('require', '__dirname', `${readFileSync(path, 'utf8')};return DracoDecoderModule`)(createRequire(path), dirname(path))()
}

type Matrix = number[]
/** Column by column, like in the file. */
const times = (a: Matrix, b: Matrix) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + a[(i % 4) + k * 4] * b[(i >> 2) * 4 + k], 0))
function placeOf({ matrix, translation: [tx, ty, tz] = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: [a, b, c] = [1, 1, 1] }: Gltf['nodes'][number]): Matrix {
  return matrix ?? [
    a * (1 - 2 * (y * y + z * z)), a * 2 * (x * y + z * w), a * 2 * (x * z - y * w), 0,
    b * 2 * (x * y - z * w), b * (1 - 2 * (x * x + z * z)), b * 2 * (y * z + x * w), 0,
    c * 2 * (x * z + y * w), c * 2 * (y * z - x * w), c * (1 - 2 * (x * x + y * y)), 0,
    tx, ty, tz, 1,
  ]
}

export async function readGlb(file: Buffer): Promise<{ parts: Part[]; pictures: Buffer[] }> {
  if (file.toString('latin1', 0, 4) !== 'glTF') throw new Error('Not a glTF file')
  const head = file.readUInt32LE(12)
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + head)) as Gltf
  const body = file.subarray(28 + head)
  const view = (i: number) => {
    const { byteOffset = 0, byteLength } = gltf.bufferViews[i]
    return body.subarray(byteOffset, byteOffset + byteLength)
  }
  const values = (i: number) => {
    const { bufferView, byteOffset = 0, componentType, count, type } = gltf.accessors[i]
    const bytes = view(bufferView!)
    const width = WIDTHS[type]
    const size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[componentType]!
    const stride = gltf.bufferViews[bufferView!].byteStride ?? width * size
    const read = (at: number) => (componentType === 5126 ? bytes.readFloatLE(at) : bytes.readUIntLE(at, size))
    return Array.from({ length: count * width }, (_, k) => read(byteOffset + Math.floor(k / width) * stride + (k % width) * size))
  }
  const decoder = gltf.meshes.some((m) => m.primitives.some((p) => p.extensions?.[DRACO])) ? await draco() : null
  /** All attributes and the triangles of a packed mesh. */
  const unpack = ({ bufferView, attributes }: { bufferView: number; attributes: Record<string, number> }) => {
    const bytes = new Int8Array(view(bufferView))
    const [reader, mesh, row, list] = [new decoder.Decoder(), new decoder.Mesh(), new decoder.DracoInt32Array(), new decoder.DracoFloat32Array()]
    const status = reader.DecodeArrayToMesh(bytes, bytes.length, mesh)
    if (!status.ok()) throw new Error(status.error_msg())
    const all = (name: string) => {
      const attribute = reader.GetAttributeByUniqueId(mesh, attributes[name])
      reader.GetAttributeFloatForAllPoints(mesh, attribute, list)
      return Array.from({ length: list.size() }, (_, i) => list.GetValue(i) as number)
    }
    const triangles = Array.from({ length: mesh.num_faces() }, (_, i) => (reader.GetFaceFromMesh(mesh, i, row), [row.GetValue(0), row.GetValue(1), row.GetValue(2)])).flat()
    const out = { index: triangles, of: Object.fromEntries(Object.keys(attributes).map((name) => [name, all(name)])) }
    for (const thing of [reader, mesh, row, list]) decoder.destroy(thing)
    return out
  }

  const materials = gltf.materials.map(({ name, pbrMetallicRoughness: p = {}, normalTexture, emissiveFactor = [0, 0, 0] }): Material => ({
    name, color: (p.baseColorFactor ?? [1, 1, 1]).slice(0, 3).map((c, i) => Math.min(1, c + emissiveFactor[i])), metal: p.metallicFactor ?? 1, rough: p.roughnessFactor ?? 1, deep: normalTexture?.scale ?? 1,
    ...(p.baseColorTexture && { picture: gltf.textures![p.baseColorTexture.index].source }), ...(normalTexture && { dents: gltf.textures![normalTexture.index].source }),
    ...(p.metallicRoughnessTexture && { gloss: gltf.textures![p.metallicRoughnessTexture.index].source }),
  }))
  const parts: Part[] = []
  const walk = (i: number, outer: Matrix, above: string[]) => {
    const node = gltf.nodes[i]
    const m = times(outer, placeOf(node))
    const path = [...above, node.name ?? '']
    for (const { attributes, indices, material, extensions } of node.mesh === undefined ? [] : gltf.meshes[node.mesh].primitives) {
      const packed = extensions?.[DRACO] && unpack(extensions[DRACO])
      const of = (name: string) => (packed ? packed.of[name] : name in attributes ? values(attributes[name]) : undefined)
      const [position, normal] = [of('POSITION')!, of('NORMAL')!]
      const points = new Float32Array(position.length)
      const facing = new Float32Array(position.length)
      for (let k = 0; k < position.length; k += 3) {
        const [[x, y, z], [u, v, w]] = [position.slice(k, k + 3), normal.slice(k, k + 3)]
        // Normals turn with the columns that stand across the others, so that a stretched part keeps its own.
        const across = (a: number, b: number) => [m[a + 1] * m[b + 2] - m[a + 2] * m[b + 1], m[a + 2] * m[b] - m[a] * m[b + 2], m[a] * m[b + 1] - m[a + 1] * m[b]]
        const [p, q, r] = [across(4, 8), across(8, 0), across(0, 4)]
        const n = [0, 1, 2].map((c) => p[c] * u + q[c] * v + r[c] * w)
        const long = Math.hypot(...n) || 1
        for (let c = 0; c < 3; c++) {
          points[k + c] = m[c] * x + m[4 + c] * y + m[8 + c] * z + m[12 + c]
          facing[k + c] = n[c] / long
        }
      }
      const uv = of('TEXCOORD_0')
      parts.push({ path, material: material === undefined ? PLAIN : materials[material], position: points, normal: facing, ...(uv && { uv: Float32Array.from(uv) }), index: Uint32Array.from(packed ? packed.index : values(indices)) })
    }
    for (const child of node.children ?? []) walk(child, m, path)
  }
  for (const root of gltf.scenes[gltf.scene ?? 0].nodes) walk(root, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], [])
  return { parts, pictures: (gltf.images ?? []).map(({ bufferView }) => Buffer.from(view(bufferView))) }
}
