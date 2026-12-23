import constants from './data/constants.json'
import type { Track, Vec3 } from './ephemeris.ts'

export type BodyId = 'sun' | 'earth' | 'moon' | 'neptune' | 'voyager1'

export const C_KM_S = 299792.458
export const AU_KM = 149597870.7

const { earth, moon } = constants.bodies
const MOON_SHARE = moon.gm / (moon.gm + earth.gm)

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: Vec3): Vec3 => scale(a, 1 / length(a))

/** What a body circles, if not the Sun. */
export const PARENT: Partial<Record<BodyId, BodyId>> = { moon: 'earth' }
export const radiusOf = (id: BodyId) => (id === 'voyager1' ? 0 : constants.bodies[id].radii[0])

/** Sun-centered positions in km, from JPL data only. */
export class SolarSystem {
  private tracks: Map<string, Track>

  constructor(tracks: Map<string, Track>) {
    this.tracks = tracks
  }

  track(id: string) {
    const t = this.tracks.get(id)
    if (!t) throw new Error(`No track for ${id}`)
    return t
  }

  exists(id: BodyId, t: number) {
    return id !== 'voyager1' || this.track(id).covers(t)
  }

  position(id: BodyId, t: number): Vec3 {
    switch (id) {
      case 'sun':
        return [0, 0, 0]
      case 'earth':
        return sub(this.track('emb').position(t), scale(this.track('moon').position(t), MOON_SHARE))
      case 'moon':
        return add(this.position('earth', t), this.track('moon').position(t))
      default:
        return this.track(id).position(t)
    }
  }

  /** km/s relative to the Sun, by central difference over two minutes. */
  speed(id: BodyId, t: number) {
    const h = 60 / 86400
    if (!this.exists(id, t - h) || !this.exists(id, t + h)) return null
    return length(sub(this.position(id, t + h), this.position(id, t - h))) / 120
  }

  distance(a: BodyId, b: BodyId, t: number) {
    return length(sub(this.position(a, t), this.position(b, t)))
  }

  /**
   * Hill radius, km: how far a body's gravity rules over that of what it circles,
   * a * cbrt(m / 3M). Inside it the free camera travels along with the body.
   */
  hill(id: BodyId, t: number) {
    if (id === 'sun') return Infinity
    if (id === 'voyager1') return 0
    const parent = PARENT[id] ?? 'sun'
    const { bodies } = constants
    return this.distance(id, parent, t) * Math.cbrt(bodies[id].gm / (3 * bodies[parent as keyof typeof bodies].gm))
  }

  /**
   * Straight path of light leaving the Sun's surface at `t0` and meeting `target` where it
   * will be on arrival, `targetRadius` km from its center. Returns the unit direction and
   * the travel time in seconds.
   */
  aimLight(target: BodyId, t0: number, targetRadius = 0) {
    const r0 = constants.bodies.sun.radii[0]
    let seconds = 0
    let p: Vec3 = [0, 0, 0]
    for (let i = 0; i < 20; i++) {
      p = this.position(target, t0 + seconds / 86400)
      const next = (length(p) - r0 - targetRadius) / C_KM_S
      if (Math.abs(next - seconds) < 1e-6) break
      seconds = next
    }
    return { direction: scale(p, 1 / length(p)), seconds, startKm: r0 }
  }
}
