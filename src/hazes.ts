/** Haze, clouds and dust around other worlds, loaded when somebody comes close enough to see them. Made by scripts/build-haze.ts. */
import * as THREE from 'three'
import type { BodyId } from './bodies.ts'
import hazes from './data/haze.json'
import { CURVE, LIT, type HazeInfo } from './haze.ts'
import { RETRY_MS } from './maps.ts'

export const HAZES = hazes as Partial<Record<BodyId, HazeInfo>>

/** The two tables of a file, for the graphics card. */
function hazeTables(file: ArrayBuffer) {
  const values = new Uint16Array(file)
  const picture = (from: number, width: number, height: number) => {
    const data = new Uint16Array(width * height * 4)
    for (let i = 0; i < width * height; i++) data.set(values.subarray(from + i * 3, from + i * 3 + 3), i * 4)
    const map = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
    map.minFilter = map.magFilter = THREE.LinearFilter
    map.needsUpdate = true
    return map
  }
  return { curve: picture(0, CURVE.width, 2), lit: picture(CURVE.width * 2 * 3, LIT.columns * 2, LIT.rows + 1) }
}

export type HazeTables = ReturnType<typeof hazeTables>

/** Addresses of the files, each with a name after its content. */
const FILES = import.meta.glob<string>('./data/haze-*.bin', { eager: true, query: '?url', import: 'default' })

/** Loads the tables when somebody comes close enough to see a globe. Until they are there, it is a plain ball, as large as the haze if that hides the ground. */
export class HazeLoader {
  private readonly asked = new Set<BodyId>()
  /** Those that did not arrive so far. */
  private readonly missing = new Set<BodyId>()
  private readonly wear: (id: BodyId, tables: HazeTables) => void
  private readonly failed: (id: BodyId) => void

  constructor(wear: (id: BodyId, tables: HazeTables) => void, failed: (id: BodyId) => void) {
    this.wear = wear
    this.failed = failed
  }

  /** Called for every globe in view, with its radius in pixels of the screen. */
  async need(id: BodyId, radius: number) {
    if (radius < 1.5 || !HAZES[id] || this.asked.has(id)) return
    this.asked.add(id)
    try {
      const answer = await fetch(FILES[`./data/haze-${id}.bin`])
      if (!answer.ok) throw new Error(`Haze of ${id}: ${answer.status}`)
      this.wear(id, hazeTables(await answer.arrayBuffer()))
    } catch (error) {
      console.error(error)
      // Said once. It is tried again without a word.
      if (!this.missing.has(id)) this.failed(id)
      this.missing.add(id)
      setTimeout(() => this.asked.delete(id), RETRY_MS)
    }
  }
}
