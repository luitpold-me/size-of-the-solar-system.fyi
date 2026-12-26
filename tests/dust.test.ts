import { expect, test } from 'vitest'
import { Camera } from '../src/camera.ts'
import { Dust } from '../src/dust.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import type { Frame } from '../src/scene.ts'
import { length, sub } from '../src/system.ts'

const DT = 1 / 60
const frameOf = (camera: Camera) => ({ basis: camera.basis() }) as Frame
/** A camera of which the start has been taken in, 1000 km up. */
const camera = (mode: 'free' | 'top' = 'free') => {
  const c = new Camera()
  c.restore(mode, 1, 0.3, 1000, [0, 0, 0])
  c.moved()
  return c
}
/** Comes closer for so many frames, by 1 percent each. */
const zoom = (c: Camera, dust: Dust, count: number, on = true) => {
  for (let i = 0; i < count; i++) {
    c.height *= 0.99
    dust.draw(c.moved(), c.away, c.away, DT, on, frameOf(c))
  }
}

test('the eye has moved as far as it is closer, in space and on a map', () => {
  for (const mode of ['free', 'top'] as const) {
    const c = camera(mode)
    const before = c.away
    c.height /= 2
    const way = c.moved()
    expect(length(way)).toBeCloseTo(before / 2, 6)
    expect(length(sub(way, c.basis().forward.map((x) => x * length(way)) as Vec3))).toBeLessThan(1e-6)
    expect(length(c.moved())).toBe(0)
  }
})

test('neither a cut nor another body to follow counts as a way', () => {
  const c = camera()
  c.restore('free', 2, 0.1, 5e9, [1e9, 0, 0])
  expect(length(c.moved())).toBe(0)
  c.retarget([0, 0, 0], [7e8, 1e8, 0])
  expect(length(c.moved())).toBeLessThan(1e-3)
  // What happens in the same frame still does.
  c.height *= 0.5
  c.retarget([7e8, 1e8, 0], [0, 0, 0])
  expect(length(c.moved()) / c.away).toBeCloseTo(1, 6)
})

test('dust comes with motion and fades at rest', () => {
  const [c, dust] = [camera(), new Dust()]
  dust.draw(c.moved(), c.away, c.away, DT, true, frameOf(c))
  expect(dust.mesh.visible).toBe(false)
  zoom(c, dust, 30)
  expect(dust.mesh.visible).toBe(true)
  // Paused behind the menu, it stands still.
  dust.draw([0, 0, 0], c.away, c.away, 0, true, frameOf(c))
  expect(dust.mesh.visible).toBe(true)
  for (let i = 0; i < 180; i++) dust.draw(c.moved(), c.away, c.away, DT, true, frameOf(c))
  expect(dust.mesh.visible).toBe(false)
})

test('switched off, there is none', () => {
  const [c, dust] = [camera(), new Dust()]
  zoom(c, dust, 30, false)
  expect(dust.mesh.visible).toBe(false)
  zoom(c, dust, 30)
  dust.draw(c.moved(), c.away, c.away, 0, false, frameOf(c))
  expect(dust.mesh.visible).toBe(false)
})

test('it works from the ground to the edge of the galaxy', () => {
  for (const km of [1e-3, 1, 1e4, 1e9, 1e14, 3e18, 1e22]) {
    const dust = new Dust()
    for (let i = 0; i < 20; i++) dust.draw([km * 0.01, 0, -km * 0.02], km, km, DT, true, frameOf(camera()))
    const { uCell, uLight, uBack, uAt } = (dust.mesh.material as unknown as { uniforms: Record<string, { value: { x: number; y: number; z: number; toArray(): number[] } }> }).uniforms
    const values = [uCell, uLight, uBack].flatMap((u) => u.value.toArray()).concat((uAt.value as unknown as { toArray(): number[] }[]).flatMap((v) => v.toArray()))
    expect(values.every(Number.isFinite)).toBe(true)
    expect(Math.max(uLight.value.x, uLight.value.y)).toBeGreaterThan(0.2)
    expect(Math.min(uLight.value.x, uLight.value.y)).toBeGreaterThanOrEqual(0)
  }
})
