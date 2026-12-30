/**
 * Reads the meshes of a 3DS file, the old format of 3D Studio: chunks within chunks, each with a number and its length. What the numbers mean:
 * http://paulbourke.net/dataformats/3ds/
 */
import { cross } from '../src/elements.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { add, dot, length, scale, sub } from '../src/system.ts'
import type { Material, Part } from './glb.ts'
import { EDGE } from './net.ts'

const [MAIN, SCENE, OBJECT, MESH, CORNERS, FACES, WORN, PLACES] = [0x4d4d, 0x3d3d, 0x4000, 0x4100, 0x4110, 0x4120, 0x4130, 0x4140]
const [MATERIAL, NAME, MAP, FILE] = [0xafff, 0xa000, 0xa200, 0xa300]
/** What holds other chunks right behind its head. */
const FOLDERS = [MAIN, SCENE, MESH, MATERIAL, MAP]

/** `picture` turns the name of a picture into its number. The files say next to nothing about how something shines, so it is dull. */
export function readTds(file: Buffer, picture: (name: string) => number): Part[] {
  const text = (at: number) => file.toString('latin1', at, file.indexOf(0, at))
  const materials = new Map<string, Material>()
  const parts: Part[] = []
  let name = ''
  let mesh: { corners: Vec3[]; faces: number[][]; places: number[][]; worn: Map<string, number[]> } | null = null
  const list = (at: number, width: number) => Array.from({ length: file.readUInt16LE(at) }, (_, i) => Array.from({ length: width }, (_, k) => file.readFloatLE(at + 2 + (i * width + k) * 4)))
  const read = (from: number, until: number) => {
    for (let at = from; at + 6 <= until;) {
      const [id, size] = [file.readUInt16LE(at), file.readUInt32LE(at + 2)]
      if (size < 6 || at + size > until) throw new Error('Not a 3DS file')
      const [start, end] = [at + 6, at + size]
      if (id === NAME) materials.set((name = text(start)), { name, color: [1, 1, 1], metal: 0, rough: 0.7, deep: 1 })
      else if (id === FILE) materials.get(name)!.picture = picture(text(start))
      else if (id === CORNERS) mesh!.corners = list(start, 3) as Vec3[]
      else if (id === PLACES) mesh!.places = list(start, 2)
      else if (id === FACES) {
        const count = file.readUInt16LE(start)
        mesh!.faces = Array.from({ length: count }, (_, i) => [0, 1, 2].map((k) => file.readUInt16LE(start + 2 + i * 8 + k * 2)))
        read(start + 2 + count * 8, end)
      } else if (id === WORN) {
        const behind = start + text(start).length + 1
        mesh!.worn.set(text(start), Array.from({ length: file.readUInt16LE(behind) }, (_, i) => file.readUInt16LE(behind + 2 + i * 2)))
      } else if (id === OBJECT) {
        const object = text(start)
        mesh = { corners: [], faces: [], places: [], worn: new Map() }
        read(start + object.length + 1, end)
        for (const [material, faces] of mesh.worn) parts.push(partOf(mesh, faces, object, materials.get(material)!))
      } else if (FOLDERS.includes(id)) read(start, end)
      at = end
    }
  }
  read(0, file.length)
  if (!parts.length) throw new Error('Nothing in this 3DS file')
  return parts
}

/** The format has no directions for light. Faces that meet at a small angle look round, and the others have an edge between them. */
function partOf({ corners, faces, places }: { corners: Vec3[]; faces: number[][]; places: number[][] }, which: number[], object: string, material: Material): Part {
  // Where a picture is cut, a corner is there more than once.
  const key = (c: number) => corners[c].join()
  const facing = new Map(which.map((f) => {
    const [a, b, c] = faces[f].map((i) => corners[i])
    return [f, cross(sub(b, a), sub(c, a))]
  }))
  const around = new Map<string, number[]>()
  for (const f of which) for (const c of faces[f]) {
    const k = key(c)
    const at = around.get(k)
    if (at) at.push(f)
    else around.set(k, [f])
  }
  const [position, normal, uv]: number[][] = [[], [], []]
  for (const f of which) {
    const face = facing.get(f)!
    for (const c of faces[f]) {
      const sum = around.get(key(c))!.map((other) => facing.get(other)!).filter((n) => dot(n, face) >= EDGE * length(n) * length(face)).reduce(add, [0, 0, 0])
      position.push(...corners[c])
      normal.push(...scale(sum, 1 / (length(sum) || 1)))
      // Counted from the bottom here, and from the top in what the browser gets.
      if (places.length) uv.push(places[c][0], 1 - places[c][1])
    }
  }
  return { path: [object], material, position: Float32Array.from(position), normal: Float32Array.from(normal), ...(uv.length && { uv: Float32Array.from(uv) }), index: Uint32Array.from({ length: which.length * 3 }, (_, i) => i) }
}
