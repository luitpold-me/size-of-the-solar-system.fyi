/** Reads a model for 3D printing in the binary form of STL: triangles without names or colors. All of them come as one part. */
import type { Mesh } from './dsk.ts'
import type { Material, Part } from './glb.ts'

export function readStl(file: Buffer, material: Material): Part {
  const count = file.readUInt32LE(80)
  if (file.length !== 84 + count * 50) throw new Error('Not a binary STL file')
  const row = (from: number) => (i: number) => [0, 1, 2].map((a) => file.readFloatLE(84 + i * 50 + from + a * 4))
  const [facing, corner] = [row(0), [row(12), row(24), row(36)]]
  const all = Array.from({ length: count }, (_, i) => i)
  return {
    path: [], material,
    position: Float32Array.from(all.flatMap((i) => corner.flatMap((c) => c(i)))),
    normal: Float32Array.from(all.flatMap((i) => [facing(i), facing(i), facing(i)].flat())),
    index: Uint32Array.from({ length: count * 3 }, (_, i) => i),
  }
}

/** The same from corners and triangles, like those of a shape file. Each triangle gets corners of its own, and faces one way. */
export function partOf({ corners, triangles }: Mesh, material: Material): Part {
  const position = Float32Array.from({ length: triangles.length * 3 }, (_, i) => corners[triangles[Math.floor(i / 3)] * 3 + (i % 3)])
  const normal = new Float32Array(position.length)
  for (let i = 0; i < position.length; i += 9) {
    const [a, b] = [3, 6].map((k) => [0, 1, 2].map((c) => position[i + k + c] - position[i + c]))
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const long = Math.hypot(...n) || 1
    for (let k = 0; k < 9; k++) normal[i + k] = n[k % 3] / long
  }
  return { path: [], material, position, normal, index: Uint32Array.from({ length: triangles.length }, (_, i) => i) }
}
