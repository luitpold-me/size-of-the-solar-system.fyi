import type { Page } from '@playwright/test'
import type { BodyId } from '../../src/bodies.ts'
import { frames, place } from './app.ts'

/** Looks straight down on a place of a body from where the whole globe fits the view, and measures how light it is there. */
export async function lightAt(page: Page, id: BodyId, east: number, north: number) {
  await page.evaluate(async ({ id, east, north }) => {
    const { app } = window
    const { bodyAxes } = await import('/src/rotation.ts' as string) as typeof import('../../src/rotation.ts')
    const [x, y, z] = bodyAxes(id, app.t)
    const [lon, lat] = [(east * Math.PI) / 180, (north * Math.PI) / 180]
    const up = x.map((_, i) => Math.cos(lat) * (Math.cos(lon) * x[i] + Math.sin(lon) * y[i]) + Math.sin(lat) * z[i])
    const { camera } = app
    const height = 3 * (await import('/src/system.ts' as string) as typeof import('../../src/system.ts')).radiusOf(id)
    camera.yaw = Math.atan2(up[1], up[0])
    camera.pitch = Math.asin(up[2])
    camera.height = height
    const distance = height / (2 * Math.tan(Math.PI / 8))
    camera.setEye([up[0] * distance, up[1] * distance, up[2] * distance])
  }, { id, east, north })
  await frames(page, 20)
  const { x, y, radius } = await place(page, id)
  const size = Math.round(radius / 4)
  const picture = await page.screenshot({ clip: { x: Math.round(x - size / 2), y: Math.round(y - size / 2), width: size, height: size } })
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data: pixels } = context.getImageData(0, 0, image.width, image.height)
    let sum = 0
    for (let i = 0; i < pixels.length; i += 4) sum += pixels[i + 1]
    return (sum * 4) / pixels.length
  }, picture.toString('base64'))
}

/** Where on a body the Sun stands highest, in degrees east. */
export const noonOf = (page: Page, id: BodyId) => page.evaluate(async (id) => {
  const { app } = window
  const { bodyAxes } = await import('/src/rotation.ts' as string) as typeof import('../../src/rotation.ts')
  const [x, y] = bodyAxes(id, app.t)
  const p = app.system.position(id, app.t)
  return (Math.atan2(-(p[0] * y[0] + p[1] * y[1] + p[2] * y[2]), -(p[0] * x[0] + p[1] * x[1] + p[2] * x[2])) * 180) / Math.PI
}, id)
