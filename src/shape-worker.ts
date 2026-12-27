/** Works out the surface of a body beside the page, so that arriving there does not stop the picture. */
import { netOf, readHeights, surfaceOf, type ShapeInfo } from './surface.ts'

/** Every so many corners, from the finest net to the coarsest. */
const STRIDES = [1, 2, 4, 8]
export type Order = { file: string; info: ShapeInfo }
export type Surface = ReturnType<typeof surfaceOf> & { nets: Uint32Array<ArrayBuffer>[] }
export type Answer = Surface | { failed: string }

addEventListener('message', async ({ data: { file, info } }: MessageEvent<Order>) => {
  try {
    const response = await fetch(file)
    if (!response.ok) throw new Error(String(response.status))
    const heights = await new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const surface = surfaceOf(readHeights(heights, info), info)
    const nets = STRIDES.map((stride) => netOf(info.columns, stride))
    const answer: Answer = { ...surface, nets }
    postMessage(answer, { transfer: [...Object.values(surface), ...nets].map(({ buffer }) => buffer) })
  } catch (error) {
    postMessage({ failed: String(error) } satisfies Answer)
  }
})
