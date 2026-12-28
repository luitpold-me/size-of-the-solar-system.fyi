/** Reads a model for 3D printing in the binary form of STL: triangles without names or colors. All of them come as one part. */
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
