/** Unpacks the stars that binoculars show beside the page, so that hundreds of thousands of them do not stop the picture. */
import { DOTS, placesOf, readColumns } from './faint-files.ts'
import { gridOf, type Grid } from './grid.ts'

export type Order = { file: string }
export interface Sky { place: Float32Array<ArrayBuffer>; look: Int16Array<ArrayBuffer>; magnitude: Int16Array<ArrayBuffer>; grid: Grid }
export type Answer = Sky | { failed: string }

export function unpack(file: ArrayBuffer): Sky {
  const stars = placesOf(readColumns(DOTS, file))
  return { ...stars, grid: gridOf(stars.place) }
}

// The tests use what is above without a worker.
if (typeof document === 'undefined' && typeof postMessage === 'function') addEventListener('message', async ({ data: { file } }: MessageEvent<Order>) => {
  try {
    const response = await fetch(file)
    if (!response.ok) throw new Error(String(response.status))
    const sky = unpack(await new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    postMessage(sky satisfies Answer, { transfer: [sky.place.buffer, sky.look.buffer, sky.magnitude.buffer, sky.grid.start.buffer, sky.grid.stars.buffer] })
  } catch (error) {
    postMessage({ failed: String(error) } satisfies Answer)
  }
})
