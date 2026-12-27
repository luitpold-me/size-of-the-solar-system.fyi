/** Measured surfaces of small bodies, loaded when somebody comes close enough to see them, and let go when others need the room. Made by scripts/build-shapes.ts. */
import type { BodyId } from './bodies.ts'
import shapes from './data/shapes.json'
import { RETRY_MS, STILL_NEEDED_MS } from './maps.ts'
import type { Answer, Order, Surface } from './shape-worker.ts'
import type { ShapeInfo } from './surface.ts'

export const SHAPES = shapes as Partial<Record<BodyId, ShapeInfo>>
/** Addresses of the files, each with a name after its content. */
const FILES = import.meta.glob<string>('./data/shape-*.bin', { eager: true, query: '?url', import: 'default' })

/** With the picture of its shadows, a fine one takes up to 14 MB of graphics memory. */
const KEPT = 4

export class ShapeLoader {
  private readonly asked = new Set<BodyId>()
  /** Those on a globe, and when they were needed last. The one that was needed last comes last. */
  private readonly worn = new Map<BodyId, number>()
  /** Those that did not arrive so far. */
  private readonly missing = new Set<BodyId>()
  private readonly wear: (id: BodyId, surface: Surface) => void
  private readonly drop: (id: BodyId) => void
  private readonly failed: (id: BodyId) => void

  constructor(wear: (id: BodyId, surface: Surface) => void, drop: (id: BodyId) => void, failed: (id: BodyId) => void) {
    this.wear = wear
    this.drop = drop
    this.failed = failed
  }

  /** Called for every globe in view, with its radius in pixels of the screen. */
  need(id: BodyId, radius: number) {
    if (radius < 1.5 || !SHAPES[id]) return
    // It moves to the end.
    if (this.worn.delete(id)) this.worn.set(id, performance.now())
    if (this.asked.has(id)) return
    this.asked.add(id)
    const worker = new Worker(new URL('./shape-worker.ts', import.meta.url), { type: 'module' })
    const fail = (why: string) => {
      worker.terminate()
      console.error(`Shape of ${id}: ${why}`)
      // Said once. It is tried again without a word.
      if (!this.missing.has(id)) this.failed(id)
      this.missing.add(id)
      setTimeout(() => this.asked.delete(id), RETRY_MS)
    }
    worker.onerror = ({ message }) => fail(message)
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ('failed' in data) return fail(data.failed)
      worker.terminate()
      this.missing.delete(id)
      this.wear(id, data)
      this.worn.set(id, performance.now())
      for (const [old, at] of [...this.worn].slice(0, -KEPT)) {
        if (performance.now() - at < STILL_NEEDED_MS) continue
        this.worn.delete(old)
        this.asked.delete(old)
        this.drop(old)
      }
    }
    worker.postMessage({ file: new URL(FILES[`./data/shape-${id}.bin`], document.baseURI).href, info: SHAPES[id] } satisfies Order)
  }
}
