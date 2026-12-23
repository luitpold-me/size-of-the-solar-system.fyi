import type { Vec3 } from './ephemeris.ts'
import { add, dot, length, scale, sub, unit } from './system.ts'

export type Mode = 'top' | 'iso' | 'free'

/**
 * One camera for every scale and both projections.
 *
 * Everything is measured from the point in focus, never from the Sun or from the eye, so the
 * numbers handed to the GPU stay small where the picture is. `height` is how many km fit the
 * screen vertically at the focus. A point `z` km behind the focus is divided by 1 + z * k:
 * k = 0 is an exact orthographic view, larger k adds perspective without moving the focus.
 *
 * The free camera flies: its eye is the fixed point, and the focus is only a helper point
 * straight ahead, kept as far away as the nearest body so that numbers stay precise there.
 */
export const FOV = Math.PI / 4
export const ISO_PITCH = Math.atan(1 / Math.SQRT2) // true isometric: 35.264 degrees
export const MAX_HEIGHT = 9e10 // about 600 au

const TAN = Math.tan(FOV / 2)

const POSES: Record<Mode, { yaw: number; pitch: number }> = {
  top: { yaw: -Math.PI / 2, pitch: Math.PI / 2 },
  iso: { yaw: -Math.PI / 4, pitch: ISO_PITCH },
  free: { yaw: -Math.PI / 4, pitch: 0.45 },
}

export interface Basis {
  right: Vec3
  up: Vec3
  forward: Vec3
}

interface Flight {
  from: Vec3
  h0: number
  h1: number
  seconds: number
  elapsed: number
  at: (s: number) => { left: number; height: number }
}

const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
const shortest = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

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

export class Camera {
  mode: Mode = 'top'
  yaw = POSES.top.yaw
  pitch = POSES.top.pitch
  height = 1e10
  /** Focus relative to the followed body, km. */
  offset: Vec3 = [0, 0, 0]
  minHeight = 1
  /** 0 is orthographic, 1 the full field of view. Eases toward `perspTo`. */
  private persp = 0
  private pose: { yaw: number; pitch: number; t: number; to: (typeof POSES)[Mode] } | null = null
  private flight: Flight | null = null
  private zoomLeft = 0
  private anchor: { x: number; y: number; body: boolean } | null = null
  private heading: Vec3 = [0, 0, 0]
  private velocity: Vec3 = [0, 0, 0]
  private readonly calm: () => boolean

  constructor(calm: () => boolean = () => false) {
    this.calm = calm
  }

  get k() {
    return (2 * Math.tan((ease(this.persp) * FOV) / 2)) / this.height
  }

  /** True when the free camera is in the user's hands, with full perspective and no trip going on. */
  get flying() {
    return this.mode === 'free' && this.persp === 1 && !this.flight && !this.pose
  }

  /** Position of the eye relative to the followed body, km. Needs perspective. */
  get eye(): Vec3 {
    return sub(this.offset, scale(this.basis().forward, 1 / this.k))
  }

  basis(): Basis {
    const [sp, cp] = [Math.sin(this.pitch), Math.cos(this.pitch)]
    const [sy, cy] = [Math.sin(this.yaw), Math.cos(this.yaw)]
    return {
      forward: [-cp * cy, -cp * sy, -sp],
      right: [-sy, cy, 0],
      up: [-sp * cy, -sp * sy, cp],
    }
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

  // ---- free flight: everything here leaves the eye where it is, or moves the eye ----------

  /** Point the free camera somewhere, at once. */
  look(yaw: number, pitch: number) {
    this.mode = 'free'
    this.persp = 1
    this.pose = null
    this.turnTo(yaw, pitch)
  }

  /** Turn the head by screen distance: the picture sticks to the finger. */
  turnHead(dx: number, dy: number) {
    this.pose = null
    this.flight = null
    this.turnTo(this.yaw + dx, this.pitch - dy)
  }

  private turnTo(yaw: number, pitch: number) {
    // While perspective still fades in, the eye is too far out to turn around it.
    const eye = this.persp === 1 ? this.eye : null
    this.yaw = yaw
    this.pitch = Math.max(-1.55, Math.min(1.55, pitch))
    if (eye) this.offset = add(eye, scale(this.basis().forward, 1 / this.k))
  }

  /** World direction seen at a screen point, given in half-heights from the center. */
  rayAt(x: number, y: number): Vec3 {
    const { right, up, forward } = this.basis()
    return unit(add(forward, add(scale(right, x * TAN), scale(up, y * TAN))))
  }

  /** Fly along a world direction. The step is a share of the distance to the nearest body. */
  dolly(logFactor: number, direction: Vec3) {
    this.flight = null
    this.pose = null
    this.zoomLeft += logFactor
    this.heading = direction
  }

  /**
   * One frame of free flight. `reach` is the distance to the nearest surface: far from
   * everything you cross astronomical units, close to a planet you creep.
   * `thrust` is the wanted direction: right, up, forward.
   */
  fly(thrust: Vec3, reach: number, dt: number) {
    if (length(thrust)) {
      this.flight = null
      this.pose = null
    }
    const s = 1 - Math.exp(-dt * 8)
    this.velocity = add(this.velocity, scale(sub(thrust, this.velocity), s))
    if (length(this.velocity) < 1e-3) this.velocity = [0, 0, 0]
    const { right, up, forward } = this.basis()
    const v = scale(this.velocity, reach * dt)
    let move = add(add(scale(right, v[0]), scale(up, v[1])), scale(forward, v[2]))
    if (Math.abs(this.zoomLeft) > 1e-4) {
      const step = this.zoomLeft * s * 1.6
      this.zoomLeft -= step
      move = add(move, scale(this.heading, reach * (1 - Math.exp(step))))
    }
    this.offset = add(this.offset, move)
  }

  /** Put the eye at a point relative to the followed body, without turning. */
  setEye(eye: Vec3) {
    this.offset = add(eye, scale(this.basis().forward, 1 / this.k))
  }

  /** Move only the helper point ahead of the eye. The picture does not change. */
  setReach(reach: number) {
    const eye = this.eye
    this.height = 2 * reach * TAN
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

  /** Follow another body without any visible jump. */
  retarget(oldPosition: Vec3, newPosition: Vec3) {
    this.offset = add(this.offset, sub(oldPosition, newPosition))
  }

  flyTo(height: number) {
    this.stop()
    const from = this.offset
    const path = flightPath(length(from), this.height, height)
    this.flight = {
      from, h0: this.height, h1: height, elapsed: 0,
      seconds: this.calm() ? 0 : Math.max(0.6, Math.min(5.5, path.length * 0.36)),
      at: path.at,
    }
  }

  jump(height: number) {
    this.flight = null
    this.stop()
    this.offset = [0, 0, 0]
    this.height = height
  }

  update(dt: number) {
    if (this.pose) {
      const p = this.pose
      p.t = Math.min(1, p.t + dt / 1.1)
      const e = ease(p.t)
      this.yaw = p.yaw + shortest(p.to.yaw - p.yaw) * e
      this.pitch = p.pitch + (p.to.pitch - p.pitch) * e
      if (p.t === 1) this.pose = null
    }
    const persp = this.mode === 'free' ? 1 : 0
    const change = this.calm() ? 1 : dt / 0.9
    this.persp = persp > this.persp ? Math.min(persp, this.persp + change) : Math.max(persp, this.persp - change)
    if (this.flight) {
      const f = this.flight
      f.elapsed += dt
      const s = f.seconds ? Math.min(1, f.elapsed / f.seconds) : 1
      const { left, height } = f.at(ease(s))
      this.offset = scale(f.from, left)
      this.height = height
      if (s === 1) this.flight = null
    } else if (this.mode !== 'free' && Math.abs(this.zoomLeft) > 1e-4) {
      const step = this.zoomLeft * (1 - Math.exp(-dt * 14))
      this.zoomLeft -= step
      this.applyZoom(Math.exp(step))
    }
    if (!this.flight && this.mode !== 'free') this.height = Math.max(this.minHeight, Math.min(MAX_HEIGHT, this.height))
  }

  private applyZoom(ratio: number) {
    const before = this.height
    this.height = Math.max(this.minHeight, Math.min(MAX_HEIGHT, before * ratio))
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
