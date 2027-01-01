import { basisOf, TAN, type Basis } from './camera.ts'
import type { Vec3 } from './ephemeris.ts'
import { add, dot, length, scale, sub } from './system.ts'

/** Something at the end of a way: where it is, and how far it reaches around that, km. */
export interface End {
  at: Vec3
  radius: number
}
/** A view: the way it looks, the point in its middle, and how many km its height shows there. */
export interface Look {
  yaw: number
  pitch: number
  middle: Vec3
  height: number
}
/** How much of the window there is for the way, and how high all of it is, px. */
export interface Room {
  width: number
  height: number
  window: number
}

/** How much a way should rise from left to right, or lean to the right on its way up. Flat, it would look like a part of the page. */
const LEAN = 0.32

/** The direction in which the whole way can be seen as long as possible, from left to right, or upward on an upright screen. */
export function poseFor(from: Vec3, to: Vec3, upright: boolean) {
  const way = scale(sub(to, from), 1 / length(sub(to, from)))
  let best = { yaw: 0, pitch: 0.75, good: 0 }
  for (const pitch of [0.5, 0.75, 1, 1.2]) {
    for (let yaw = 0; yaw < 2 * Math.PI; yaw += 0.06) {
      const { right, up } = basisOf({ yaw, pitch })
      const [x, y] = [dot(way, right), dot(way, up)]
      const [along, aside] = upright ? [y, x] : [x, y]
      if (along <= 0.1) continue
      // What points at the eye looks short.
      const good = Math.hypot(x, y) * (1 - Math.min(0.5, Math.abs(aside / along - LEAN) * 0.6) - Math.abs(pitch - 0.75) * 0.15)
      if (good > best.good) best = { yaw, pitch, good }
    }
  }
  return { yaw: best.yaw, pitch: best.pitch }
}

/** Where both ends are on the screen, in px from its middle with y up, and how large they look. Null for what is behind the eye. */
export function seen({ at, radius }: End, { middle, height }: { middle: Vec3; height: number }, { right, up, forward }: Basis, window: number, flat: boolean) {
  const v = sub(at, middle)
  const w = flat ? 1 : 1 + (dot(v, forward) * 2 * TAN) / height
  if (w < 1e-3) return null
  const px = window / height / w
  return { x: dot(v, right) * px, y: dot(v, up) * px, r: radius * px }
}

/**
 * The view that both ends fill, in a given direction: the eye as far forward as both still fit between the edges, and then
 * to where they are as far from one edge as from the other. `flat` is for the maps, where nothing gets smaller with its distance.
 */
export function fitEnds(ends: [End, End], pose: { yaw: number; pitch: number }, room: Room, flat = false): Look {
  const { right, up, forward } = basisOf(pose)
  const size = length(sub(ends[1].at, ends[0].at))
  const origin = scale(add(ends[0].at, ends[1].at), 0.5)
  const spots = ends.map(({ at, radius }) => ({ v: sub(at, origin), radius }))
  const sides = [{ axis: right, share: room.width / room.window }, { axis: up, share: room.height / room.window }].map(({ axis, share }) => ({
    axis, share, slope: share * TAN, all: spots.map(({ v, radius }) => ({ x: dot(v, axis), z: dot(v, forward), radius })),
  }))
  // A way that points at the eye would be a dot however close the view is.
  const least = size * 0.2
  if (flat) {
    const spans = sides.map(({ axis, share, all }) => ({ axis, share, low: Math.min(...all.map((s) => s.x - s.radius)), high: Math.max(...all.map((s) => s.x + s.radius)) }))
    return {
      ...pose, height: Math.max(least, ...spans.map(({ low, high, share }) => (high - low) / share)),
      middle: spans.reduce((at, { axis, low, high }) => add(at, scale(axis, (low + high) / 2)), origin),
    }
  }
  /** How far the eye is behind the middle of the way. */
  const back = Math.max(least / (2 * TAN), ...sides.map(({ slope, all }) =>
    (Math.max(...all.map((s) => s.x + s.radius - slope * s.z)) - Math.min(...all.map((s) => s.x - s.radius + slope * s.z))) / (2 * slope)))
  let middle = origin
  for (const { axis, all } of sides) {
    // The farther to one side the eye goes, the farther both move to the other on the screen.
    let [low, high] = [Math.min(...all.map((s) => s.x - s.radius)), Math.max(...all.map((s) => s.x + s.radius))]
    for (let i = 0; i < 50; i++) {
      const x = (low + high) / 2
      const edges = all.flatMap((s) => [s.x - s.radius, s.x + s.radius].map((edge) => (edge - x) / (s.z + back)))
      if (Math.max(...edges) + Math.min(...edges) > 0) low = x
      else high = x
    }
    middle = add(middle, scale(axis, (low + high) / 2))
  }
  return { ...pose, middle, height: back * 2 * TAN }
}
