import { expect, test } from 'vitest'
import { Camera, FOV, toView } from '../src/camera.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { length, LY_KM, scale, sub, unit } from '../src/system.ts'

const flying = () => {
  const c = new Camera()
  c.look(1, 0.3)
  c.jump(1000)
  return c
}
/** Where a point stands in front of the eye: right, up, ahead. */
const seen = (c: Camera, p: Vec3) => toView(p, c.eye, c.basis())

test('turning in place leaves the eye where it is', () => {
  const c = flying()
  const eye = c.eye
  for (let i = 0; i < 50; i++) c.turnHead(0.13, i % 2 ? 0.2 : -0.17)
  expect(length(sub(c.eye, eye))).toBeLessThan(1e-6)
})

test('turning around a point keeps it in the same place on the screen, at any distance', () => {
  for (const pivot of [[0, 0, 0], [300, -200, 90], [-4e9, 2e9, 1e8]] as Vec3[]) {
    const c = flying()
    const before = seen(c, pivot)
    const eye = c.eye
    for (let i = 0; i < 50; i++) c.swing(pivot, 0.09, i % 2 ? 0.2 : -0.17)
    expect(length(sub(seen(c, pivot), before)) / length(before)).toBeLessThan(1e-9)
    expect(length(sub(c.eye, eye))).toBeGreaterThan(length(before) * 0.5)
  }
})

test('the near side follows the hand when turning, and the picture follows it when sliding', () => {
  const near = (c: Camera): Vec3 => { const e = unit(c.eye); return [e[0] * 100, e[1] * 100, e[2] * 100] }
  const c = flying()
  const p = near(c)
  const [x, y] = seen(c, p)
  // A drag to the right and down, as main.ts passes it on.
  c.swing([0, 0, 0], -0.1, 0.1)
  expect(seen(c, p)[0]).toBeGreaterThan(x)
  expect(seen(c, p)[1]).toBeLessThan(y)

  const s = flying()
  const [a, b, depth] = seen(s, [0, 0, 0])
  s.slide(0.5, 0.25, depth)
  const tan = Math.tan(Math.PI / 8)
  expect((seen(s, [0, 0, 0])[0] - a) / (depth * tan)).toBeCloseTo(0.5, 9)
  expect((seen(s, [0, 0, 0])[1] - b) / (depth * tan)).toBeCloseTo(-0.25, 9)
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

test('zooming toward a surface never passes through it', () => {
  const c = flying()
  const body: Vec3 = [5000, 0, 0]
  c.setEye([0, 0, 0])
  for (let i = 0; i < 400; i++) {
    const left = length(sub(body, c.eye)) - 1000
    if (i < 60) c.dolly(-0.6)
    c.fly([0, 0, 0], left, 1 / 60, { direction: unit(sub(body, c.eye)), km: left })
    c.update(1 / 60)
    expect(length(sub(body, c.eye))).toBeGreaterThan(1000)
  }
  expect(length(sub(body, c.eye))).toBeLessThan(1001)
})

test('entering and leaving the free view ends in the right projection', () => {
  const c = new Camera()
  c.setMode('free')
  expect(c.flying).toBe(false)
  for (let i = 0; i < 120; i++) c.update(1 / 60)
  expect(c.flying).toBe(true)
  c.setMode('top')
  for (let i = 0; i < 120; i++) c.update(1 / 60)
  expect(c.k).toBe(0)
})

test('zooming at nothing is forgotten and does not come with the next zoom', () => {
  const c = flying()
  const eye = c.eye
  c.dolly(-3)
  c.fly([0, 0, 0], 1000, 1 / 60)
  for (let i = 0; i < 60; i++) c.fly([0, 0, 0], 1000, 1 / 60, { direction: [1, 0, 0], km: 1000 })
  expect(length(sub(c.eye, eye))).toBe(0)
})

test('a flight ends at the same place, however wide the camera looks on the way', () => {
  const end = (wide: number, calm: boolean) => {
    const c = new Camera(() => calm)
    c.setMode('free')
    c.jump(1000)
    c.fovTo = wide
    for (let i = 0; i < 300; i++) c.update(1 / 60)
    c.circle(1, 0.2, [5e6, 0, 0], 1e7, 2)
    for (let i = 0; i < 600; i++) {
      c.update(1 / 60)
      // The look is only as wide as usual again once the flight has left.
      if (length(c.eye) > 1e4) c.fovTo = FOV
    }
    return c
  }
  const usual = end(FOV, false)
  for (const calm of [false, true]) {
    const c = end(1.5, calm)
    expect(c.height / 1e7).toBeCloseTo(1, 3)
    expect(length(sub(c.eye, usual.eye)) / 1e7).toBeLessThan(1e-3)
  }
})

test('a new size during a trip keeps the goal, and a new trip ends the turn of the last one', () => {
  const c = flying()
  const goal: Vec3 = [4e6, 0, 0]
  c.circle(2, 0.4, goal, 1e7, 6)
  for (let i = 0; i < 100; i++) c.update(1 / 60)
  c.flyTo(2e7, true)
  for (let i = 0; i < 600; i++) c.update(1 / 60)
  expect(length(sub(c.offset, goal))).toBeLessThan(1)
  expect(c.height / 2e7).toBeCloseTo(1, 6)

  c.circle(-1, 0, goal, 1e7, 6)
  for (let i = 0; i < 100; i++) c.update(1 / 60)
  const { yaw } = c
  c.flyTo(1000)
  for (let i = 0; i < 600; i++) c.update(1 / 60)
  expect(c.yaw).toBe(yaw)
  expect(length(c.offset)).toBeLessThan(1)
})

test('from above, the view looks down on the orbit of Earth, and far out on the disk of the Milky Way', () => {
  // The north pole of the galaxy as the IAU defines it, moved to J2000: right ascension 192.85948°, declination 27.12825°.
  const [ra, dec, tilt] = [192.85948, 27.12825, 23.4392911].map((deg) => (deg * Math.PI) / 180)
  const [x, y, z] = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
  const pole: Vec3 = [x, y * Math.cos(tilt) + z * Math.sin(tilt), z * Math.cos(tilt) - y * Math.sin(tilt)]
  const down = (km: number) => {
    const c = new Camera()
    c.restore('top', 0, 0, km, [0, 0, 0])
    return scale(c.basis().forward, -1)
  }
  for (const ly of [1e-6, 1, 3999]) expect(length(sub(down(ly * LY_KM), [0, 0, 1]))).toBeLessThan(1e-9)
  for (const ly of [25_000, 200_000]) expect(length(sub(down(ly * LY_KM), pole))).toBeLessThan(1e-5)
  // In between it turns one way, and never by a jump.
  const angles = Array.from({ length: 101 }, (_, i) => Math.acos(Math.min(1, down(4000 * (25 / 4) ** (i / 100) * LY_KM)[2])))
  const steps = angles.slice(1).map((a, i) => a - angles[i])
  expect(Math.min(...steps)).toBeGreaterThanOrEqual(0)
  // A hundredth of the way takes less than a twentieth of the turn.
  expect(Math.max(...steps)).toBeLessThan(angles[100] / 20)
})

test('a view from above that a link holds is the one it was made in, at any size', () => {
  for (const ly of [1e-5, 9000, 100_000]) {
    const [there, back] = [new Camera(), new Camera()]
    there.restore('iso', 0, 0, ly * LY_KM, [0, 0, 0])
    there.setMode('top')
    for (let i = 0; i < 200; i++) there.update(0.05)
    back.restore('top', there.yaw, there.pitch, there.height, [0, 0, 0])
    expect(length(sub(there.basis().up, back.basis().up))).toBeLessThan(1e-9)
    expect(length(sub(there.basis().forward, back.basis().forward))).toBeLessThan(1e-9)
  }
})

test('out to the whole galaxy and back, a view from above that was moved aside ends where it began', () => {
  const c = new Camera()
  const place: Vec3 = [4.5e9, -1.2e9, 0]
  c.restore('top', 0, 0, 1.27e10, place)
  c.update(0.016)
  for (const up of [true, false]) for (let i = 0; i <= 300; i++) {
    const share = up ? i / 300 : 1 - i / 300
    c.height = 1.27e10 * (4e18 / 1.27e10) ** share
    c.update(0.016)
  }
  expect(length(sub(c.offset, place)) / length(place)).toBeLessThan(1e-6)
})
