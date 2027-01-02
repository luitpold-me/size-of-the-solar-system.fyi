import type { Vec3 } from './ephemeris.ts'
import { GALACTIC } from './galactic.ts'
import { LY_KM, add, dot, length, scale, sub, unit } from './system.ts'

/** Three ways to look at space, and the planets in a row, where nothing is in its place. */
export type Mode = 'top' | 'iso' | 'free' | 'row'

/**
 * One camera for every scale and both projections.
 *
 * Everything is measured from the point in focus, never from the Sun or from the eye, so the
 * numbers handed to the GPU stay small where the picture is. `height` is how many km fit the
 * screen vertically at the focus. A point `z` km behind the focus is divided by 1 + z * k:
 * k = 0 is an exact orthographic view, larger k adds perspective without moving the focus.
 *
 * The free camera has an eye. It turns around a point that the hand holds, or around itself. The
 * focus is only a helper point straight ahead, kept as far away as the nearest body so that
 * numbers stay precise there.
 */
export const FOV = Math.PI / 4
export const ISO_PITCH = Math.atan(1 / Math.SQRT2) // true isometric: 35.264 degrees
/** 420,000 light-years: the disc of the Milky Way four times over, and all but the farthest star clusters around it. */
export const MAX_HEIGHT = 4e18

/** Half the view height at distance 1. */
export const TAN = Math.tan(FOV / 2)

/**
 * How far in front of the eye the edge of a globe is, km, where what fits on the screen from top to bottom is as large as it looks.
 * If the globe fits, that is its rim. If not, it is the ground at the upper edge of the screen. Where one becomes the other,
 * both are the same. `far` is the way to its center, and `tan` that of half the angle of the view.
 */
export function depthOf(far: number, radius: number, tan: number) {
  const cos = 1 / Math.hypot(1, tan)
  const beside = far * tan * cos
  // Never quite 0, so that it has a logarithm.
  return Math.max(1e-6 * far, beside < radius ? cos * (far * cos - Math.sqrt(radius ** 2 - beside ** 2)) : far - radius ** 2 / far)
}
/** The other way round: how far away the center is if its edge is this deep. */
export function centerAt(depth: number, radius: number, tan: number) {
  const beside = depth * tan
  // The widest part of a globe that is larger than the screen: from there on, all of it fits.
  return beside < radius / Math.hypot(1, tan) ? depth + Math.sqrt(radius ** 2 - beside ** 2) : (depth + Math.hypot(depth, 2 * radius)) / 2
}

/** The free view stops just short of straight down, where left and right lose their meaning. */
const STEEPEST = 1.55

export const POSES: Record<Mode, { yaw: number; pitch: number }> = {
  top: { yaw: -Math.PI / 2, pitch: Math.PI / 2 },
  iso: { yaw: -Math.PI / 4, pitch: ISO_PITCH },
  free: { yaw: -Math.PI / 4, pitch: 0.45 },
  // From here the rings of Saturn are open, and the axes of Earth and Mars lean to the side.
  row: { yaw: 1.05, pitch: 0.09 },
}

/** From above, the top view looks down on Earth's orbit. Where that means nothing anymore, it looks down on the disk of the Milky Way. */
const [NORTH_X, NORTH_Y, NORTH_Z] = GALACTIC[2]
const DISK = { yaw: Math.atan2(NORTH_Y, NORTH_X), pitch: Math.asin(NORTH_Z) }
/** Between these heights of the view, it turns from one to the other. */
const TURNS = [4000 * LY_KM, 25_000 * LY_KM] as const

export interface Basis {
  right: Vec3
  up: Vec3
  forward: Vec3
}

interface Flight {
  from: Vec3
  to: Vec3
  h0: number
  h1: number
  seconds: number
  elapsed: number
  /** Share of the way after a share of the time. */
  pace: (s: number) => number
  at: (s: number) => { left: number; height: number }
}

/** Where right, up and ahead are for somebody who looks at the focus from a direction. */
export function basisOf({ yaw, pitch }: { yaw: number; pitch: number }): Basis {
  const [sp, cp] = [Math.sin(pitch), Math.cos(pitch)]
  const [sy, cy] = [Math.sin(yaw), Math.cos(yaw)]
  return {
    forward: [-cp * cy, -cp * sy, -sp],
    right: [-sy, cy, 0],
    up: [-sp * cy, -sp * sy, cp],
  }
}
export const ROW_BASIS = basisOf(POSES.row)

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
export const shortest = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Where the top view looks from, for its height. */
export function topPose(height: number) {
  const share = ease(Math.max(0, Math.min(1, Math.log(height / TURNS[0]) / Math.log(TURNS[1] / TURNS[0]))))
  const { yaw, pitch } = POSES.top
  return { yaw: yaw + shortest(DISK.yaw - yaw) * share, pitch: pitch + (DISK.pitch - pitch) * share }
}

/** A way out keeps so many radii away from the middle of a globe that stands in it. */
const CLEAR = 3
/**
 * The way out of a view: straight back, or around a globe that stands there. Its middle is at `globe`, seen from the eye.
 * From close to its ground, the way also leads up. `up` decides the side if the globe is exactly behind.
 */
export function wayOut(back: Vec3, globe: Vec3, radius: number, up: Vec3): Vec3 {
  const far = length(globe)
  const along = dot(globe, back)
  const beside = sub(scale(back, along), globe)
  const clear = CLEAR * radius
  if (along <= 0 || length(beside) >= clear) return back
  const down = scale(globe, 1 / far)
  /** Across the line to the middle of the globe, to the side on which the way back passes it already. */
  const across = (v: Vec3) => sub(v, scale(down, dot(v, down)))
  const side = unit(across(length(beside) > 0.02 * far ? beside : up))
  if (far > clear) {
    const sine = clear / far
    return add(scale(side, sine), scale(down, Math.sqrt(1 - sine * sine)))
  }
  return unit(sub(side, scale(down, (clear - far) / (clear - radius))))
}

/** Smooth zoom-and-pan path (van Wijk and Nuij, 2003). `left` is the share of the way still to go. */
function flightPath(distance: number, h0: number, h1: number) {
  const rho = 1.3
  if (distance < Math.min(h0, h1) * 1e-3) {
    const span = Math.log(h1 / h0)
    return { length: Math.abs(span) / rho, at: (s: number) => ({ left: 1 - s, height: h0 * Math.exp(span * s) }) }
  }
  const r2 = rho * rho
  const b0 = (h1 * h1 - h0 * h0 + r2 * r2 * distance * distance) / (2 * h0 * r2 * distance)
  const b1 = (h1 * h1 - h0 * h0 - r2 * r2 * distance * distance) / (2 * h1 * r2 * distance)
  const a = -Math.asinh(b0)
  const b = -Math.asinh(b1)
  const total = (b - a) / rho
  return {
    length: total,
    at: (s: number) => {
      const x = rho * total * s + a
      const moved = (h0 / r2) * (Math.cosh(a) * Math.tanh(x) - Math.sinh(a))
      return { left: s >= 1 ? 0 : 1 - moved / distance, height: (h0 * Math.cosh(a)) / Math.cosh(x) }
    },
  }
}

/** Turned around the north of Earth's orbit. */
export const aroundNorth = ([x, y, z]: Vec3, angle: number): Vec3 => [Math.cos(angle) * x - Math.sin(angle) * y, Math.sin(angle) * x + Math.cos(angle) * y, z]

export class Camera {
  mode: Mode = 'top'
  yaw = POSES.top.yaw
  pitch = POSES.top.pitch
  height = 1e10
  /** Focus relative to the followed body, km. */
  offset: Vec3 = [0, 0, 0]
  minHeight = 1
  maxHeight = MAX_HEIGHT
  /** 0 is orthographic, 1 the full field of view. Eases toward `perspTo`. */
  private persp = 0
  private pose: { yaw: number; pitch: number; t: number; to: (typeof POSES)[Mode]; seconds?: number; /** The eye stays where it is. Otherwise, the focus does. */ inPlace?: boolean } | null = null
  /** Angle from the top to the bottom of the free view, in radians, and what it changes to. */
  private fov = FOV
  fovTo = FOV
  private flight: Flight | null = null
  private zoomLeft = 0
  /** Free camera only: the way that zooming in has led, piece by piece. Zooming out leads back on it, unless the view has gone elsewhere since. */
  private trail: { zoom: number; way: Vec3 }[] = []
  /** Whether the last frame has added a piece. */
  private longer = false
  private anchor: { x: number; y: number; body: boolean } | null = null
  private velocity: Vec3 = [0, 0, 0]
  /** Where the eye was when `moved` was last asked, relative to the followed body. Nothing after a cut. */
  private stood: Vec3 | null = null
  private readonly calm: () => boolean

  constructor(calm: () => boolean = () => false) {
    this.calm = calm
  }

  /** Half the height of what is seen, one unit away. */
  get tan() {
    return Math.tan(this.fov / 2)
  }

  /** The height of the view if it looked as wide as usual. Flights and links go by this, so they end at the same place however wide it looks just now. */
  get usual() {
    return this.height * this.usually
  }
  /** The same after the flight that is under way. */
  get bound() {
    return this.flight?.h1 ?? this.usual
  }
  /** The view after the trip that is under way, or as it is. */
  get goal(): { yaw: number; pitch: number; height: number; offset: Vec3 } {
    const { yaw, pitch }: { yaw: number; pitch: number } = this.pose?.to ?? this
    return { yaw, pitch, height: this.flight ? this.flight.h1 : this.mode === 'free' ? this.usual : this.height, offset: this.flight?.to ?? this.offset }
  }
  private get usually() {
    return this.perspective ? TAN / this.tan : 1
  }

  get k() {
    return (2 * Math.tan((ease(this.persp) * this.fov) / 2)) / this.height
  }

  /** True when the free camera is in the user's hands, with full perspective and no trip going on. */
  get flying() {
    return this.mode === 'free' && this.persp === 1 && !this.flight && !this.pose
  }

  /** True once the free view has its full perspective, even during a trip. */
  get perspective() {
    return this.mode === 'free' && this.persp === 1
  }

  /** True while zooming takes the eye back, away from what it sees. */
  get backs() {
    return this.zoomLeft > 0
  }

  /** True while a trip to some place goes on. */
  get trip() {
    return this.flight !== null
  }

  /** True while a trip or a turn of its own goes on. */
  get travels() {
    return this.flight !== null || this.pose !== null
  }

  /** Position of the eye relative to the followed body, km. Needs perspective. */
  get eye(): Vec3 {
    return sub(this.offset, scale(this.basis().forward, 1 / this.k))
  }

  /** How far the eye is from the focus. A map view has no eye, so there it is where that of the free view would be. */
  get away() {
    return this.height / (2 * this.tan)
  }

  /** How far the eye has come since this was last asked, km. The way of the followed body does not count, and neither does a cut to another view. */
  moved(): Vec3 {
    const eye = sub(this.offset, scale(this.basis().forward, this.away))
    const way: Vec3 = this.stood ? sub(eye, this.stood) : [0, 0, 0]
    this.stood = eye
    return way
  }

  basis() {
    return basisOf(this)
  }

  setMode(mode: Mode) {
    this.mode = mode
    const to = { ...POSES[mode] }
    // Entering the free camera keeps the current heading and only tips the view.
    if (mode === 'free') to.yaw = this.yaw
    this.pose = { yaw: this.yaw, pitch: this.pitch, t: this.calm() ? 1 : 0, to }
    this.stop()
  }

  private stop() {
    this.velocity = [0, 0, 0]
    this.zoomLeft = 0
    this.forget()
  }

  /** From here on, zooming out goes by what is in view, and not back on the way that led here. */
  private forget() {
    this.trail = []
  }

  /** Free camera only: swing to the lit side, a little off the Sun's direction to keep some shadow. */
  faceDay(toSun: Vec3) {
    const to = { yaw: Math.atan2(toSun[1], toSun[0]) + 0.6, pitch: Math.asin(toSun[2]) + 0.25 }
    this.pose = { yaw: this.yaw, pitch: this.pitch, t: this.calm() ? 1 : 0, to }
  }

  /** Quarter turns for the isometric view. */
  turn(quarters: number) {
    const yaw = (this.pose?.to.yaw ?? this.yaw) + (quarters * Math.PI) / 2
    this.pose = { yaw: this.yaw, pitch: this.pitch, t: this.calm() ? 1 : 0, to: { ...POSES.iso, yaw } }
  }

  // ---- the free view: everything here leaves the eye where it is, or moves the eye ----------

  /** Point the free camera somewhere, at once. `fov` is the angle from the top to the bottom of the view. */
  look(yaw: number, pitch: number, fov = this.fov) {
    this.mode = 'free'
    this.fov = this.fovTo = fov
    this.persp = 1
    this.pose = null
    this.turnTo(yaw, pitch)
  }

  /** The same, but somebody sees the way there. */
  turnAround(yaw: number, pitch: number) {
    this.pose = { yaw: this.yaw, pitch: this.pitch, t: this.calm() ? 1 : 0, to: { yaw, pitch }, seconds: 0.9, inPlace: true }
  }

  /** Turn in place: the eye stays where it is. */
  turnHead(yaw: number, pitch: number) {
    this.pose = null
    this.flight = null
    this.turnTo(this.yaw + yaw, this.pitch + pitch)
  }

  /** Turn around a point, given relative to the followed body. The point keeps its place on the screen. */
  swing(pivot: Vec3, yaw: number, pitch: number) {
    // Until perspective is complete, the eye is too far out. Turning around the focus looks the same.
    const from = this.persp === 1 ? toView(pivot, this.eye, this.basis()) : null
    this.pose = null
    this.flight = null
    this.forget()
    this.yaw += yaw
    this.pitch = Math.max(-STEEPEST, Math.min(STEEPEST, this.pitch + pitch))
    if (!from) return
    const { right, up, forward } = this.basis()
    this.setEye(sub(pivot, add(add(scale(right, from[0]), scale(up, from[1])), scale(forward, from[2]))))
  }

  /** Free camera only: everything that the view goes along with has turned around the north of Earth's orbit. The view turns with it, and with a trip that is under way. */
  carry(angle: number) {
    const turned = (v: Vec3) => aroundNorth(v, angle)
    this.yaw += angle
    this.offset = turned(this.offset)
    this.stood &&= turned(this.stood)
    for (const piece of this.trail) piece.way = turned(piece.way)
    if (this.pose) this.pose = { ...this.pose, yaw: this.pose.yaw + angle, to: { ...this.pose.to, yaw: this.pose.to.yaw + angle } }
    if (this.flight) Object.assign(this.flight, { from: turned(this.flight.from), to: turned(this.flight.to) })
  }

  /** Move sideways, so that things at a distance of `depth` km stick to the hand. In half-heights. */
  slide(dx: number, dy: number, depth: number) {
    this.pose = null
    this.flight = null
    this.forget()
    const { right, up } = this.basis()
    this.offset = add(this.offset, add(scale(right, -dx * depth * this.tan), scale(up, dy * depth * this.tan)))
  }

  private turnTo(yaw: number, pitch: number) {
    // While perspective still fades in, the eye is too far out to turn around it.
    const eye = this.persp === 1 ? this.eye : null
    this.forget()
    this.yaw = yaw
    this.pitch = Math.max(-STEEPEST, Math.min(STEEPEST, pitch))
    if (eye) this.offset = add(eye, scale(this.basis().forward, 1 / this.k))
  }

  /** World direction seen at a screen point, given in half-heights from the center. */
  rayAt(x: number, y: number): Vec3 {
    const { right, up, forward } = this.basis()
    return unit(add(forward, add(scale(right, x * this.tan), scale(up, y * this.tan))))
  }

  /** Zoom in the free view: go a share of the way to a place, or back from it. See `fly`. */
  dolly(logFactor: number) {
    this.flight = null
    this.pose = null
    this.zoomLeft += logFactor
  }

  /**
   * One frame of flying. `reach` is the distance to the nearest surface: far from
   * everything you cross astronomical units, close to a planet you creep.
   * `thrust` is the wanted direction: right, up, forward. `toward` is where zooming goes.
   */
  fly(thrust: Vec3, reach: number, dt: number, toward?: { direction: Vec3; km: number }) {
    if (length(thrust)) {
      this.flight = null
      this.pose = null
      this.forget()
    }
    const s = 1 - Math.exp(-dt * 8)
    this.velocity = add(this.velocity, scale(sub(thrust, this.velocity), s))
    if (length(this.velocity) < 1e-3) this.velocity = [0, 0, 0]
    const { right, up, forward } = this.basis()
    const v = scale(this.velocity, reach * dt)
    let move = add(add(scale(right, v[0]), scale(up, v[1])), scale(forward, v[2]))
    this.longer = false
    // Without anything to zoom at, forget it. Kept, it would all come with the next drag.
    if (!toward) this.zoomLeft = 0
    else if (Math.abs(this.zoomLeft) > 1e-4) {
      const step = this.zoomLeft * (this.calm() ? 1 : s * 1.6)
      this.zoomLeft -= step
      const [back, left] = this.retrace(step)
      const way = scale(toward.direction, toward.km * (1 - Math.exp(left)))
      this.longer = step < 0
      if (this.longer) this.trail.push({ zoom: -step, way })
      move = add(move, add(back, way))
    }
    this.offset = add(this.offset, move)
  }

  /** The way back on the trail for so much zooming out, and how much zooming is left where the trail ends. */
  private retrace(zoom: number): [Vec3, number] {
    let back: Vec3 = [0, 0, 0]
    while (zoom > 0 && this.trail.length) {
      const last = this.trail.at(-1)!
      const share = Math.min(1, zoom / last.zoom)
      back = sub(back, scale(last.way, share))
      if (share === 1) this.trail.pop()
      else this.trail[this.trail.length - 1] = { zoom: last.zoom - zoom, way: scale(last.way, 1 - share) }
      zoom -= share * last.zoom
    }
    return [back, zoom]
  }

  /** Something is in the way, so the eye ends up here instead. The trail only gets as much as it has really moved. */
  halt(eye: Vec3) {
    const last = this.longer && this.trail.pop()
    if (last) {
      const way = add(last.way, sub(eye, this.eye))
      const share = Math.min(1, length(way) / length(last.way))
      if (share > 1e-3) this.trail.push({ zoom: last.zoom * share, way })
    }
    this.setEye(eye)
  }

  /** Put the eye at a point relative to the followed body, without turning. */
  setEye(eye: Vec3) {
    this.offset = add(eye, scale(this.basis().forward, 1 / this.k))
  }

  /** Move only the helper point ahead of the eye. The picture does not change. */
  setReach(reach: number) {
    const eye = this.eye
    this.height = 2 * reach * this.tan
    this.offset = add(eye, scale(this.basis().forward, reach))
  }

  // ---- maps: top and isometric --------------------------------------------------------------

  pan(dxPx: number, dyPx: number, viewportHeight: number) {
    this.flight = null
    const { right, up } = this.basis()
    const km = this.height / viewportHeight
    this.offset = add(this.offset, add(scale(right, -dxPx * km), scale(up, dyPx * km)))
  }

  /** `anchor` is in half-heights from the center. Zooming on a body keeps that body in place. */
  zoom(logFactor: number, anchor: { x: number; y: number; body: boolean } | null) {
    this.flight = null
    this.zoomLeft += logFactor
    this.anchor = anchor
  }

  /** Zoom in the middle of the view, instead of whatever was still to do. In the free view, `fly` goes there. */
  rezoom(logFactor: number) {
    this.flight = null
    if (this.mode === 'free') this.pose = null
    this.anchor = null
    this.forget()
    this.zoomLeft = logFactor
  }

  /** Follow another body without any visible jump. */
  retarget(oldPosition: Vec3, newPosition: Vec3) {
    const way = sub(oldPosition, newPosition)
    this.offset = add(this.offset, way)
    if (this.stood) this.stood = add(this.stood, way)
  }

  /** `soon` is for goals that a hand moves while the trip goes on: it starts at full speed, and keeps the place where it was going. `to` is relative to the followed body. */
  flyTo(height: number, soon = false, to: Vec3 = (soon && this.flight?.to) || [0, 0, 0]) {
    this.stop()
    // A slow way around something else ends here.
    if (this.pose?.seconds && !soon) this.pose = null
    const from = this.offset
    const path = flightPath(length(sub(from, to)), this.usual, height)
    this.flight = {
      from, to, h0: this.usual, h1: height, elapsed: 0,
      seconds: this.calm() ? 0 : soon ? 0.7 : Math.max(0.6, Math.min(5.5, path.length * 0.36)),
      pace: soon ? (s) => 1 - (1 - s) ** 3 : ease,
      at: path.at,
    }
  }

  /** Free camera only: looks along a direction once it has turned. */
  face(ahead: Vec3) {
    this.pose = { yaw: this.yaw, pitch: this.pitch, t: this.calm() ? 1 : 0, to: { yaw: Math.atan2(-ahead[1], -ahead[0]), pitch: Math.asin(-ahead[2]) } }
  }

  /** Free camera only: a slow way around something, with a turn, a place and a size to end at. */
  circle(yaw: number, pitch: number, to: Vec3, height: number, seconds: number) {
    this.stop()
    const h0 = this.usual
    this.pose = { yaw: this.yaw, pitch: this.pitch, t: this.calm() ? 1 : 0, to: { yaw, pitch }, seconds }
    this.flight = { from: this.offset, to, h0, h1: height, elapsed: 0, seconds: this.calm() ? 0 : seconds, pace: ease, at: (s) => ({ left: 1 - s, height: h0 * (height / h0) ** s }) }
  }

  jump(height: number) {
    this.flight = null
    this.stood = null
    this.stop()
    this.offset = [0, 0, 0]
    this.height = height
  }

  /** Take over a view that somebody shared, at once. */
  restore(mode: Mode, yaw: number, pitch: number, height: number, offset: Vec3) {
    const quarter = Math.PI / 2
    const pose = mode === 'top' ? topPose(height) : POSES[mode]
    this.jump(Math.min(MAX_HEIGHT, height))
    this.fov = FOV
    this.mode = mode
    this.persp = mode === 'free' ? 1 : 0
    this.pose = null
    this.offset = offset
    // The isometric view only knows quarter turns, the top view none.
    this.yaw = mode === 'free' ? yaw : mode === 'iso' ? pose.yaw + Math.round((yaw - pose.yaw) / quarter) * quarter : pose.yaw
    this.pitch = mode === 'free' ? Math.max(-STEEPEST, Math.min(STEEPEST, pitch)) : pose.pitch
  }

  update(dt: number) {
    if (this.fov !== this.fovTo) {
      // The eye stays where it is, unless a trip moves it anyway.
      const eye = this.perspective ? this.eye : null
      const reach = 1 / this.k
      this.fov = this.calm() || Math.abs(this.fovTo - this.fov) < 1e-4 ? this.fovTo : this.fov + (this.fovTo - this.fov) * (1 - Math.exp(-dt * 3))
      if (eye && !this.flight) {
        this.height = 2 * reach * this.tan
        this.offset = add(eye, scale(this.basis().forward, reach))
      }
    }
    if (this.pose) {
      const p = this.pose
      if (this.mode === 'top') p.to = topPose(this.height)
      p.t = Math.min(1, p.t + dt / (p.seconds ?? 1.1))
      const e = ease(p.t)
      const [yaw, pitch] = [p.yaw + shortest(p.to.yaw - p.yaw) * e, p.pitch + (p.to.pitch - p.pitch) * e]
      if (p.inPlace) this.turnTo(yaw, pitch)
      else Object.assign(this, { yaw, pitch })
      if (p.t === 1) this.pose = null
    }
    const persp = this.mode === 'free' ? 1 : 0
    const change = this.calm() ? 1 : dt / 0.9
    this.persp = persp > this.persp ? Math.min(persp, this.persp + change) : Math.max(persp, this.persp - change)
    const flown = this.flight !== null
    if (this.flight) {
      const f = this.flight
      f.elapsed += dt
      const s = f.seconds ? Math.min(1, f.elapsed / f.seconds) : 1
      const { left, height } = f.at(f.pace(s))
      this.offset = add(f.to, scale(sub(f.from, f.to), left))
      this.height = height / this.usually
      if (s === 1) this.flight = null
    } else if (this.mode !== 'free' && Math.abs(this.zoomLeft) > 1e-4) {
      const step = this.zoomLeft * (1 - Math.exp(-dt * 14))
      this.zoomLeft -= step
      this.applyZoom(Math.exp(step))
    }
    if (!this.flight && this.mode !== 'free') this.height = Math.max(this.minHeight, Math.min(this.maxHeight, this.height))
    if (this.mode === 'top') {
      let before = this.basis()
      if (!this.pose) Object.assign(this, topPose(this.height))
      // A trip has put it in its place already, which can be far from where it was with reduced motion.
      if (flown) before = this.basis()
      // What is followed keeps its place on the screen while the view turns, so the way out and back ends where it began.
      // How deep the focus lies cannot be seen, but the stars are shown around it, so it stays level with what is followed.
      if (!this.persp) {
        const { right, up } = this.basis()
        this.offset = add(scale(right, dot(this.offset, before.right)), scale(up, dot(this.offset, before.up)))
      }
    }
  }

  private applyZoom(ratio: number) {
    const before = this.height
    this.height = Math.max(this.minHeight, Math.min(this.maxHeight, before * ratio))
    const real = this.height / before
    if (this.anchor?.body) {
      this.offset = scale(this.offset, real)
    } else if (this.anchor) {
      const { right, up } = this.basis()
      const km = (before - this.height) / 2
      this.offset = add(this.offset, add(scale(right, this.anchor.x * km), scale(up, this.anchor.y * km)))
    }
  }
}

/** Position in view space, km: right, up, and depth behind the focus. */
export const toView = (p: Vec3, focus: Vec3, b: Basis): Vec3 => {
  const d = sub(p, focus)
  return [dot(d, b.right), dot(d, b.up), dot(d, b.forward)]
}
