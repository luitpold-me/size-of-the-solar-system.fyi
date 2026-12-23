import { expect, test } from 'vitest'
import { Camera } from '../src/camera.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { length, sub, unit } from '../src/system.ts'

const flying = () => {
  const c = new Camera()
  c.look(1, 0.3)
  c.jump(1000)
  return c
}

test('turning the head leaves the eye in place', () => {
  const c = flying()
  const eye = c.eye
  for (let i = 0; i < 50; i++) c.turnHead(0.13, i % 2 ? 0.2 : -0.17)
  expect(length(sub(c.eye, eye))).toBeLessThan(1e-6)
})

test('changing the reach leaves the eye and the view in place', () => {
  const c = flying()
  const eye = c.eye
  const { forward } = c.basis()
  for (const km of [1, 1e6, 4.5e9, 300]) c.setReach(km)
  // Doubles hold 4.5 billion km to within a thousandth of a millimeter.
  expect(length(sub(c.eye, eye))).toBeLessThan(1e-3)
  expect(c.basis().forward).toEqual(forward)
})

test('flying toward a surface never passes through it', () => {
  const c = flying()
  const body: Vec3 = [5000, 0, 0]
  c.setEye([0, 0, 0])
  for (let i = 0; i < 400; i++) {
    const left = length(sub(body, c.eye)) - 1000
    if (i < 60) c.dolly(-0.6, unit(sub(body, c.eye)))
    c.fly([0, 0, 0], left, 1 / 60)
    c.update(1 / 60)
    expect(length(sub(body, c.eye))).toBeGreaterThan(1000)
  }
  expect(length(sub(body, c.eye))).toBeLessThan(1001)
})

test('entering and leaving free flight ends in the right projection', () => {
  const c = new Camera()
  c.setMode('free')
  expect(c.flying).toBe(false)
  for (let i = 0; i < 120; i++) c.update(1 / 60)
  expect(c.flying).toBe(true)
  c.setMode('top')
  for (let i = 0; i < 120; i++) c.update(1 / 60)
  expect(c.k).toBe(0)
})
