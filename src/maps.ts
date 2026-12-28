/** Pictures of surfaces: loaded when a globe is large enough to show them, and let go when others need the room. */
import * as THREE from 'three'
import type { BodyId } from './bodies.ts'
import maps from './data/maps.json'

export interface MapInfo {
  /** Sizes there are, in pixels around the globe, smallest first. */
  widths: number[]
  /** Linear red, green and blue that the brightest value of the picture stands for, 1 being a white, matte surface. */
  light: number[]
  /** Latitude counts by where the ground points, not as the angle at the center. */
  geodetic: boolean
  /** There is a second picture of the same sizes, with what shines by itself at night. */
  lights?: boolean
  /** Share of the globe that no camera has seen well enough. */
  unseen: number
  /** Share of the real brightness that is shown, so that bright ground keeps its detail. */
  dimmed: number
}
export const MAPS = maps as Partial<Record<BodyId, MapInfo>>

/** A large map takes up to 43 MB of graphics memory, a small one 3 MB, and those of Earth twice that. The small ones stay. */
const LARGE_KEPT = 3
/** More of them stay while they are needed. Otherwise they would push each other out and be loaded again without end. */
export const STILL_NEEDED_MS = 1000
export const RETRY_MS = 10_000
/** Addresses of the pictures. The build gives each a name after its content, so a new one never meets old numbers in maps.json. */
const FILES = import.meta.glob<string>('./textures/*.webp', { eager: true, query: '?url', import: 'default' })

/** Unpacked in the background and sent to the graphics chip right away, so that arriving there hardly stutters. */
export async function loadPicture(name: string, renderer: THREE.WebGLRenderer, colors = true) {
  const response = await fetch(FILES[`./textures/${name}.webp`])
  if (!response.ok) throw new Error(`Picture ${name}: ${response.status}`)
  const picture = new THREE.Texture(await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
  picture.flipY = false
  if (colors) picture.colorSpace = THREE.SRGBColorSpace
  picture.wrapS = THREE.RepeatWrapping
  picture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  picture.needsUpdate = true
  renderer.initTexture(picture)
  return picture
}

/** Phones get smaller pictures. */
export const widest = () => (matchMedia('(max-width: 860px), (max-height: 500px)').matches ? 2048 : 4096)

/** The surface, and what shines there at night. */
export type Worn = [THREE.Texture, THREE.Texture?]

export class MapLoader {
  /** The large map that was needed last comes last. */
  private readonly small = new Map<BodyId, Worn>()
  private readonly large = new Map<BodyId, Worn>()
  /** When a large map was needed last. */
  private readonly needed = new Map<BodyId, number>()
  private readonly waiting = new Set<string>()
  /** Maps that did not arrive so far. */
  private readonly missing = new Set<string>()
  private readonly widest = widest()
  private readonly renderer: THREE.WebGLRenderer
  private readonly wear: (id: BodyId, map: Worn) => void
  private readonly failed: (id: BodyId) => void

  constructor(renderer: THREE.WebGLRenderer, wear: (id: BodyId, map: Worn) => void, failed: (id: BodyId) => void) {
    this.renderer = renderer
    this.wear = wear
    this.failed = failed
  }

  /** Called for every globe in view, with its radius in pixels of the screen. */
  need(id: BodyId, radius: number) {
    const info = MAPS[id]
    if (!info || radius < 1.5) return
    const [least] = info.widths
    const most = info.widths.findLast((w) => w <= this.widest)!
    // The small map comes first: there is something to see sooner, and something to fall back to later.
    if (!this.small.has(id)) {
      this.load(id, least, this.small)
      return
    }
    // At this size one pixel of the small map covers more than one on the screen.
    if (most === least || radius * 2 * Math.PI < least) return
    this.needed.set(id, performance.now())
    const map = this.large.get(id)
    if (!map) this.load(id, most, this.large)
    else if ([...this.large.keys()].at(-1) !== id) {
      this.large.delete(id)
      this.large.set(id, map)
    }
  }

  private async load(id: BodyId, width: number, into: Map<BodyId, Worn>) {
    const name = `${id}-${width}`
    if (this.waiting.has(name)) return
    this.waiting.add(name)
    try {
      const map = await Promise.all([name, ...(MAPS[id]!.lights ? [`${id}lights-${width}`] : [])].map((file) => loadPicture(file, this.renderer))) as Worn
      into.set(id, map)
      this.wear(id, map)
      this.waiting.delete(name)
      this.missing.delete(name)
      for (const old of [...this.large.keys()].slice(0, -LARGE_KEPT)) {
        if (performance.now() - this.needed.get(old)! > STILL_NEEDED_MS) this.drop(old)
      }
    } catch (error) {
      console.error(error)
      // Said once, and only if there is nothing to see. It is tried again without a word.
      if (into === this.small && !this.missing.has(name)) this.failed(id)
      this.missing.add(name)
      setTimeout(() => this.waiting.delete(name), RETRY_MS)
    }
  }

  private drop(id: BodyId) {
    const map = this.large.get(id)!
    this.large.delete(id)
    this.wear(id, this.small.get(id)!)
    for (const picture of map) {
      picture!.dispose()
      ;(picture!.image as ImageBitmap).close()
    }
  }
}
