import { info, moonsOf, type BodyId } from './bodies.ts'
import data from './data/constants.json' with { type: 'json' } // also read by the build scripts
import type { Curve, Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import { RANGE } from './time.ts'

export type { BodyId }

export const C_KM_S = 299792.458
export const AU_KM = 149597870.7

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: Vec3): Vec3 => scale(a, 1 / length(a))

/** What is known about a body. A missing value has no measurement we can name a source for. */
export interface Physical {
  /** Number in the JPL Small-Body Database. */
  sbdb?: number
  /** Semi-axes in km, as drawn. A body whose orientation nobody can tell is a ball of the same volume. Missing: never measured. */
  radii?: number[]
  /** Measured full lengths in km, where the drawn shape is simpler. */
  lengths?: number[]
  /** Mass times the gravitational constant, km^3/s^2. For moons JPL's value, so that a planet stands exactly opposite them. */
  gm?: number
  /** Mass in kg as published, where that is newer. Null: only guessed so far. */
  kg?: number | null
  massLabel?: string
  spinDays?: number
  spinLabel?: string
  orbitDays?: number
  /** Year and people, as JPL lists them. */
  found?: { year: string; by: string }
  /** Brightness when fully lit, compared with a white disk of the same size. */
  albedo?: number
  /** Lowest and highest published albedo, and whether sides or studies differ. `albedo` is the middle. */
  albedos?: [number, number]
  albedosBy?: 'side' | 'study'
  /** Only this upper limit is known. `albedo` is half of it. */
  albedoBelow?: number
  /** The same as linear red, green and blue. Missing: nobody published it, or it could not be opened. */
  color?: number[]
  /** The rotation model drifts away from the planet this moon always faces, so only its axis is used. */
  faces?: true
  /** Between states that lie years apart, its motion is calculated here, see fall.ts. */
  falls?: true
  /** IAU rotation model, see rotation.ts. */
  model?: {
    poleRa: number[]
    poleDec: number[]
    pm: number[]
    nutRa: number[]
    nutDec: number[]
    nutPm: number[]
    nutAngles: number[]
    nutDegree: number[]
  }
  from: Partial<Record<'size' | 'mass' | 'spin' | 'orbit' | 'albedo' | 'color', SourceId>>
}
const PHYSICAL = data.bodies as unknown as Partial<Record<BodyId, Physical>>
export const physical = (id: BodyId): Physical | undefined => PHYSICAL[id]

/** Largest radius, km. Probes and moons of unknown size are points. */
export const radiusOf = (id: BodyId) => physical(id)?.radii?.[0] ?? 0

/** Something whose place is known, but not its size, or that is far too small to matter. */
export const isPoint = (id: BodyId) => !radiusOf(id)

/** Mean distance in km from what a body circles, by Kepler's third law. Only decides which lines are worth drawing. */
export function orbitKm(id: BodyId) {
  const { gm } = physical(info(id).parent ?? 'sun')!
  return Math.cbrt(gm! * ((physical(id)!.orbitDays! * 86400) / (2 * Math.PI)) ** 2)
}

/** Moons that swing their planet by less than this many km are not worth the work. */
const LEAST_SWAY = 0.01

/** Moons whose curves count from the center of mass of their system, not from the planet. */
const fromCenterOfMass = (c: Curve) => c.meta.center.length === '500@6'.length
const trackOf = (id: BodyId) => (id === 'earth' ? 'emb' : id)

/** Sun-centered positions in km, from JPL data only. */
export class SolarSystem {
  private readonly curves: Map<string, Curve>
  /** For each planet, the moons that swing it around, with their share of the system's mass. */
  private readonly pulls = new Map<BodyId, { curve: Curve; share: number }[]>()
  /** Positions of one moment, because every part of a frame asks for the same ones. */
  private memo = new Map<BodyId, Vec3>()
  private memoTime = NaN

  constructor(curves: Map<string, Curve>) {
    this.curves = curves
    for (const id of curves.keys()) {
      const moons = moonsOf((id === 'emb' ? 'earth' : id) as BodyId)
      if (!moons.length) continue
      const planet = (id === 'emb' ? 'earth' : id) as BodyId
      const total = moons.reduce((sum, m) => sum + (physical(m)!.gm ?? 0), physical(planet)!.gm!)
      const share = (m: BodyId) => (physical(m)!.gm ?? 0) / total
      this.pulls.set(planet, moons.filter((m) => !fromCenterOfMass(this.curve(m)) && share(m) * orbitKm(m) > LEAST_SWAY)
        .map((m) => ({ curve: this.curve(m), share: share(m) })))
    }
  }

  /** The JPL curve of a body: around the Sun, or around its planet for a moon. */
  curve(id: BodyId) {
    const c = this.curves.get(trackOf(id))
    if (!c) throw new Error(`No data for ${id}`)
    return c
  }

  /** Whether JPL has data for this moment. For probes and some small moons it begins or ends between 1950 and 2100. */
  exists(id: BodyId, t: number) {
    return id === 'sun' || this.curve(id).covers(t)
  }

  position(id: BodyId, t: number): Vec3 {
    if (id === 'sun') return [0, 0, 0]
    if (t !== this.memoTime) {
      this.memo.clear()
      this.memoTime = t
    }
    let p = this.memo.get(id)
    if (!p) this.memo.set(id, (p = this.find(id, t)))
    return p
  }

  private find(id: BodyId, t: number): Vec3 {
    const own = this.curve(id).position(t)
    if (info(id).parent) return add(this.anchor(id, t), own)
    // JPL gives the center of mass of a planet and its moons. The planet stands opposite them.
    let p = own
    for (const { curve, share } of this.pulls.get(id) ?? []) p = sub(p, scale(curve.position(t), share))
    return p
  }

  /** The point that the curve of a body is measured from. */
  anchor(id: BodyId, t: number): Vec3 {
    const { parent } = info(id)
    if (!parent) return [0, 0, 0]
    return fromCenterOfMass(this.curve(id)) ? this.curve(parent).position(t) : this.position(parent, t)
  }

  /** km/s relative to `around`, by central difference over two minutes. */
  speed(id: BodyId, t: number, around: BodyId = 'sun') {
    const h = 60 / 86400
    if (!this.exists(id, t - h) || !this.exists(id, t + h)) return null
    const at = (x: number) => sub(this.position(id, x), this.position(around, x))
    return length(sub(at(t + h), at(t - h))) / 120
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
    const parent = info(id).parent ?? 'sun'
    return this.distance(id, parent, t) * Math.cbrt((physical(id)?.gm ?? 0) / (3 * physical(parent)!.gm!))
  }

  /**
   * Straight path of light leaving the Sun's surface at `t0` and meeting `target` where it
   * will be on arrival, `targetRadius` km from its center. Returns the unit direction and
   * the travel time in seconds, or null when JPL's data for the target ends before that.
   */
  aimLight(target: BodyId, t0: number, targetRadius = 0) {
    const startKm = radiusOf('sun')
    const met = this.lightTo(target, t0, [0, 0, 0], startKm + targetRadius)
    return met && { direction: unit(met.way), seconds: met.seconds, startKm }
  }

  /**
   * When light that leaves `from` at `t0` meets a body, and the way to it. `ahead` km of the way are
   * already behind it, or are not needed because the surface comes before the center. Null when the
   * data of the body ends before.
   */
  lightTo(target: BodyId, t0: number, from: Vec3, ahead: number) {
    let seconds = 0
    let way: Vec3 = [0, 0, 0]
    for (let i = 0; i < 20; i++) {
      const t = t0 + seconds / 86400
      if (t > RANGE.end || !this.exists(target, t)) return null
      way = sub(this.position(target, t), from)
      const next = (length(way) - ahead) / C_KM_S
      if (Math.abs(next - seconds) < 1e-6) break
      seconds = next
    }
    return { way, seconds }
  }
}
