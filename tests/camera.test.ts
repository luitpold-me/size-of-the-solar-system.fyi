import { expect, test } from 'vitest'
import { Camera, centerAt, depthOf, FOV, TAN, toView, wayOut } from '../src/camera.ts'
import type { Vec3 } from '../src/ephemeris.ts'
import { add, dot, length, LY_KM, scale, sub, unit } from '../src/system.ts'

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

test('zooming out of empty space goes back the way it came, whatever is pointed at, until something else moves the view', () => {
  const c = flying()
  const start = c.eye
  const zoom = (by: number, direction: Vec3, km: number) => {
    c.dolly(by)
    for (let i = 0; i < 200; i++) c.fly([0, 0, 0], km, 1 / 60, { direction, km })
  }
  zoom(-2, [1, 0, 0], 1000)
  zoom(-3, unit([1, 2, 0]), 5000)
  const turn = c.eye
  zoom(-1, [0, 0, 1], 7e4)
  // Out by the last part, and then by the rest, in other pieces than on the way in.
  zoom(1, [0, 1, 0], 123)
  expect(length(sub(c.eye, turn)) / 7e4).toBeLessThan(1e-3)
  zoom(0.7, [0, 1, 0], 9)
  zoom(4.3, [0, 1, 0], 9)
  expect(length(sub(c.eye, start)) / 7e4).toBeLessThan(1e-3)

  // From here on, out is straight back from what is pointed at. So it is after a turn, a slide, and the ruler.
  for (const other of [() => c.turnHead(0.3, 0), () => c.slide(0.1, 0, 10), () => c.rezoom(0)]) {
    zoom(-2, [1, 0, 0], 1000)
    other()
    const eye = c.eye
    zoom(1, [0, 1, 0], 500)
    const way = sub(c.eye, eye)
    expect(way[1]).toBeLessThan(-500)
    expect(Math.abs(way[0]) + Math.abs(way[2])).toBeLessThan(1e-6)
  }
})

test('zooming against a wall is not zooming, and the way out begins at once', () => {
  const c = flying()
  const start = c.eye
  // A wall 700 km ahead, toward a point 1000 km away. With reduced motion, each step takes one frame.
  const wall = start[0] + 700
  const step = (by: number) => {
    c.dolly(by)
    for (let i = 0; i < 100; i++) {
      c.fly([0, 0, 0], 1, 1 / 60, { direction: [1, 0, 0], km: Math.max(1, start[0] + 1000 - c.eye[0]) })
      if (c.eye[0] > wall) c.halt([wall, c.eye[1], c.eye[2]])
    }
  }
  for (let i = 0; i < 30; i++) step(-0.4)
  expect(c.eye[0]).toBeCloseTo(wall, 6)
  step(0.2)
  expect(wall - c.eye[0]).toBeGreaterThan(30)
  // It takes as much to get back as the way to the wall took: a factor of 0.3.
  step(-Math.log(0.3) - 0.2)
  expect(Math.abs(c.eye[0] - start[0])).toBeLessThan(15)
})

test('the way out leads straight back, and around a globe that stands there', () => {
  const [radius, up]: [number, Vec3] = [1000, [0, 0, 1]]
  // What is in front, or far enough to the side, changes nothing.
  for (const globe of [[2000, 0, 0], [-9000, 3100, 0]] as Vec3[]) expect(wayOut([-1, 0, 0], globe, radius, up)).toEqual([-1, 0, 0])
  for (const from of [1050, 1500, 3000, 7000, 1e6]) for (const back of [[-1, 0, 0], unit([-1, 0.1, 0.05]), unit([-1, 0, -0.2]), unit([-0.3, 1, 0])] as Vec3[]) {
    let eye: Vec3 = [from, 0, 0]
    let least = Infinity
    let steps = 0
    // As with a wheel: each step is a share of the way to the ground.
    while (dot(eye, back) < 20 * radius && steps++ < 500) {
      const way = wayOut(back, scale(eye, -1), radius, up)
      expect(length(way)).toBeCloseTo(1, 9)
      eye = add(eye, scale(way, 0.2 * (length(eye) - radius)))
      least = Math.min(least, length(eye))
    }
    // The globe is in front of whoever looks the other way now, and it was never closer than at the start, or than two radii.
    expect(steps, `${from} ${back}`).toBeLessThan(70)
    expect(least).toBeGreaterThan(Math.min(from, 2.9 * radius) * 0.999)
    // And from here on, nothing is in the way anymore.
    expect(wayOut(back, scale(eye, -1), radius, up)).toBe(back)
  }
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

test('sizes hold at the edge of what one sees of a globe, from far away down to the ground', () => {
  const radius = 6378
  // Walks over the ground, from the point below the eye until it leaves the screen or curves out of sight.
  const walked = (far: number) => {
    let depth = far - radius
    for (let angle = 0; Math.cos(angle) >= radius / far; angle += 1e-5) {
      const next = far - radius * Math.cos(angle)
      if (radius * Math.sin(angle) > TAN * next) break
      depth = next
    }
    return depth
  }
  let before = 0
  for (const share of [1.0001, 1.01, 1.05, 1.3, 2, 2.6, 2.62, 3, 5, 40]) {
    const depth = depthOf(share * radius, radius, TAN)
    expect(depth / walked(share * radius), `${share} radii`).toBeCloseTo(1, 3)
    expect(centerAt(depth, radius, TAN) / radius, `${share} radii`).toBeCloseTo(share, 9)
    expect(depth).toBeGreaterThan(before)
    before = depth
  }
  // From 319 km above it, the screen shows 265 km of ground and not the 5,500 km that would fit at the center of Earth.
  expect(2 * TAN * depthOf(1.05 * radius, radius, TAN)).toBeCloseTo(265.4, 0)
  // What has no size counts with its middle.
  expect(depthOf(1000, 0, TAN)).toBe(1000)
  expect(centerAt(1000, 0, TAN)).toBe(1000)
})
