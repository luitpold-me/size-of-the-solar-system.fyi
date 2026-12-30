/** Leaves out corners that would hardly be missed. */
// @ts-expect-error It comes with three.js, but without types.
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
import { cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { add, dot, length, scale, sub } from '../src/system.ts'

await MeshoptSimplifier.ready

/** Faces that meet at a larger angle than this have an edge between them, and look round otherwise. Its cosine. */
export const EDGE = Math.cos((35 * Math.PI) / 180)
/** Three numbers for the place of each corner, three from -127 to 127 for where it faces, two for its place in a picture, and one for its color. */
export interface Net { places: number[]; facing: number[]; uv: number[]; look: number[]; index: ArrayLike<number> }
/**
 * Fewer triangles. Most of them stay within `slack` meters of where the surface was, but that is an estimate and no limit. In the file, nearly every triangle
 * has corners of its own, and holes between them would stay. So first only the places count, and then they get new directions.
 */
export function simpler({ places, look, index }: Net, slack: number): Net {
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

/**
 * The same for what has pictures. They stay in place, because corners are only left out and never moved or joined. How the
 * light falls and what the pictures show count like lengths: a picture that slips by a hundredth of its width is as bad as `slack`.
 */
export function thinner(net: Net, slack: number, steps: number): Net {
  const count = net.look.length
  const extra = Float32Array.from({ length: count * 5 }, (_, i) => {
    const [c, k] = [Math.floor(i / 5), i % 5]
    return k < 3 ? net.facing[c * 3 + k] / 127 : net.uv[c * 2 + k - 3] / steps
  })
  const extent = MeshoptSimplifier.getScale(Float32Array.from(net.places), 3) as number
  const [bend, slip] = [slack / 0.5 / extent, slack / 0.01 / extent]
  const index = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(net.index), Float32Array.from(net.places), 3, extra, 5, [bend, bend, bend, slip, slip], null, 0, slack / extent, [])[0] as Uint32Array
  return { ...net, index }
}
