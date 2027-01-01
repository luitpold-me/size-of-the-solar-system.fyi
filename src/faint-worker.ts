/** Unpacks the stars that binoculars show beside the page, so that hundreds of thousands of them do not stop the picture. */
import { DOTS, placesOf, readColumns } from './faint-files.ts'
import { gridOf, type Grid } from './grid.ts'

export type Order = { file: string }
export interface Sky { place: Float32Array<ArrayBuffer>; look: Int16Array<ArrayBuffer>; magnitude: Int16Array<ArrayBuffer>; grid: Grid; /** All of them, those first that give off the most light. */ order: Uint32Array<ArrayBuffer> }
export type Answer = Sky | { failed: string }

export function unpack(file: ArrayBuffer): Sky {
  const stars = placesOf(readColumns(DOTS, file))
  return { ...stars, grid: gridOf(stars.place), order: brightFirst(stars.look) }
}
/** Place and light in one number, because numbers are sorted much faster than by a function that compares. */
function brightFirst(look: Int16Array) {
  const n = look.length / 2
  const both = Float64Array.from({ length: n }, (_, i) => (look[i * 2] + 32768) * n + i).sort()
  return Uint32Array.from(both, (x) => x % n)
}

// The tests use what is above without a worker.
if (typeof document === 'undefined' && typeof postMessage === 'function') addEventListener('message', async ({ data: { file } }: MessageEvent<Order>) => {
  try {
    const response = await fetch(file)
    if (!response.ok) throw new Error(String(response.status))
    const sky = unpack(await new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    postMessage(sky satisfies Answer, { transfer: [sky.place.buffer, sky.look.buffer, sky.magnitude.buffer, sky.grid.start.buffer, sky.grid.stars.buffer, sky.order.buffer] })
  } catch (error) {
    postMessage({ failed: String(error) } satisfies Answer)
  }
})
