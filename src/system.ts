import { BODIES, COUPLES, SPOTS, info, isDeep, isProbe, moonsOf, type BodyId, type ModelId } from './bodies.ts'
import { CLOSE_STARS, GLOW, HOLE } from './center.ts'
import craft from './data/craft.json' with { type: 'json' }
import data from './data/constants.json' with { type: 'json' } // also read by the build scripts
import hazes from './data/haze.json' with { type: 'json' }
import near from './data/near.json' with { type: 'json' }
import shapes from './data/shapes.json' with { type: 'json' }
import estimates from './data/estimates.json' with { type: 'json' }
import suns from './data/suns.json' with { type: 'json' }
import { cross } from './elements.ts'
import type { Curve, Track, Vec3 } from './ephemeris.ts'
import type { SourceId } from './facts.ts'
import { farAt, tallAt, type HullInfo } from './hull.ts'
import { SpotCurve, type PairId } from './lagrange.ts'
import { PAIRS } from './pairs.ts'
import { Sets } from './sets.ts'
import type { Sort } from './sorts.ts'
import { RANGE } from './time.ts'

export type { BodyId }

export const C_KM_S = 299792.458
export const AU_KM = 149597870.7
/** What light covers in 365.25 days. */
export const LY_KM = C_KM_S * 86400 * 365.25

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
  /** Semi-axes in km, as drawn, or of the smooth body that stands for a measured shape. A body whose orientation nobody can tell is a ball of the same volume. Missing: never measured. */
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
  light?: Light
  /** Hot gas shines around it: how far from its middle that is shown, km, and what the gas turns around. */
  glow?: { km: number; axis: Vec3 }
  /** Of a spacecraft, how far its farthest part reaches out, km. `radii` then only say how close one can come. */
  reach?: number
  /** Known planets of a star. */
  planets?: number
  /** What a star without a name is called on the map. */
  sort?: Sort
  /** Why the size of a star is not shown although there are estimates: it is two stars, maybe even two that pass in front of each other, or they do not agree. */
  dot?: { why: 'double' | 'eclipses' | 'disagree'; from: SourceId[] }
  /** What Gaia has seen of it does not fit the motion of a single star. */
  unclear?: true
  /** The same, but the pull of its companion is known and taken into account. */
  pulled?: true
  /** Gaia's distance and motion are rougher than they say. */
  rough?: true
  from: Partial<Record<'size' | 'mass' | 'spin' | 'orbit' | 'albedo' | 'color' | 'heat', SourceId>>
}
/** How a star shines. */
export interface Light {
  /** The middle of its disk as linear red, green and blue, where the Sun is white. The strongest of them is 1. */
  color: number[]
  /** Toward the edge, each of these fades with the cosine of the angle to this power. */
  edge: number[]
  /** Temperature of the surface. Of a star that turns so fast that it is flat: at the equator, and at the poles. */
  kelvin: number[]
  kelvinOff?: number
  /** How far off its size may be, as a share of it. Most of that is the distance. */
  off?: number
  /** Its size is only an estimate. It is a doubtful one if the star may be two, or pulsate. */
  guess?: 'plain' | 'doubtful'
  /** The equator of a flat star, compared with `color` at the poles. In between, the change follows the sine of the latitude to the power of `rise`. */
  belt?: number[]
  rise?: number
}
const PHYSICAL = { ...data.bodies, ...suns } as unknown as Partial<Record<BodyId, Physical>>
for (const [id, b] of Object.entries(estimates.stars) as [BodyId, Physical][]) PHYSICAL[id] = { ...b, ...PHYSICAL[id], from: { ...b.from, ...PHYSICAL[id]?.from } }
for (const [id, planets] of Object.entries(estimates.planets) as [BodyId, number][]) PHYSICAL[id] = { from: {}, ...PHYSICAL[id], planets }
for (const { ids, days, from } of PAIRS) for (const id of ids as BodyId[]) PHYSICAL[id] = { ...PHYSICAL[id], orbitDays: days, from: { ...PHYSICAL[id]?.from, orbit: from[0] } }
// A black hole hides what is behind its shadow, which is wider than its horizon. So that is what one can come close to, point at, and see.
PHYSICAL.sgra = { radii: Array(3).fill(HOLE.shadowKm), gm: HOLE.gm, glow: { km: GLOW.reach * HOLE.horizonKm, axis: HOLE.axis }, color: [0, 0, 0], from: { mass: 'centerOrbits', size: 'horizon' } }
for (const { id, days, from } of CLOSE_STARS) PHYSICAL[id] = { orbitDays: days, from: { orbit: from[0] } }
/** The script that builds a new model reads this file, too, before there is anything about it. */
const HULLS = craft as unknown as Partial<Record<ModelId, HullInfo>>
for (const { id, model } of BODIES) {
  const hull = model && HULLS[model]
  if (hull) PHYSICAL[id] = { radii: Array(3).fill(hull.core), reach: hull.frame ?? hull.reach, from: {} }
}
for (const { id, days } of near) {
  const body = id.split('@')[0] as BodyId
  PHYSICAL[body] = { ...PHYSICAL[body], orbitDays: days, from: {} }
}
// They go around in step with the smaller body of their pair.
for (const { id, of } of SPOTS) {
  const { orbitDays, from } = PHYSICAL[COUPLES[of].small]!
  PHYSICAL[id] = { orbitDays, from: { orbit: from.orbit } }
}
export const physical = (id: BodyId): Physical | undefined => PHYSICAL[id]
/** What the larger and the smaller body of a pair with Lagrange points count for there, km^3/s^2. */
export const massesOf = (of: PairId) => [COUPLES[of].large, COUPLES[of].counts].map((ids) => [ids].flat().reduce((sum, id) => sum + PHYSICAL[id]!.gm!, 0))
/** For what somebody has just met. */
export const learn = (id: BodyId, b: Physical) => { PHYSICAL[id] = b }
/** How far from its middle something reaches, km, with the booms of a spacecraft, but not with wires that are far longer. */
export const wholeOf = (id: BodyId) => physical(id)?.reach ?? outlineOf(id)
/** How far a spacecraft sticks out to both sides at a moment, along the axis of its panels, km, 0 for everything else. */
export const tallOf = (id: BodyId, t: number) => {
  const { model } = info(id)
  const hull = model && HULLS[model]
  return hull ? Math.min(tallAt(hull, t), wholeOf(id)) : 0
}

/** How far a spacecraft reaches from its middle at a moment, km, 0 for everything else. */
export const farOf = (id: BodyId, t: number) => {
  const { model } = info(id)
  return model && HULLS[model] ? farAt(HULLS[model], t) : 0
}

/** Largest radius, km. Probes without a model and moons of unknown size are points. */
export const radiusOf = (id: BodyId) => physical(id)?.radii?.[0] ?? 0
/** Radius of what the eye sees, km. Thick haze hides the ground and makes a body look wider. */
export const outlineOf = (id: BodyId) => {
  const { opaque = 0, edge = 0 } = (hazes as Partial<Record<BodyId, { opaque: number; edge: number }>>)[id] ?? {}
  return radiusOf(id) + (opaque && edge)
}
/** How far from the center its highest ground is, or the edge of haze that hides it, km. */
export const reachOf = (id: BodyId) => Math.max(outlineOf(id), (shapes as Partial<Record<BodyId, { reach: number }>>)[id]?.reach ?? 0)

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
const fromCenterOfMass = ({ center }: { center: string }) => center.length === '500@6'.length

/** The share of a moon in the mass of its planet and all its moons. */
function shareOf(moon: BodyId) {
  const planet = info(moon).parent!
  return (physical(moon)!.gm ?? 0) / moonsOf(planet).reduce((sum, m) => sum + (physical(m)!.gm ?? 0), physical(planet)!.gm!)
}
/** Whether a planet stands where it is only with this moon. */
export const sways = (moon: BodyId, meta: { center: string }) => !fromCenterOfMass(meta) && shareOf(moon) * orbitKm(moon) > LEAST_SWAY
const bodyOf = (curve: string) => (curve === 'emb' ? 'earth' : curve) as BodyId

/** A stretch of the way of a body, and what it is counted from: a planet, or the Sun if there is none. */
interface Leg {
  curve: Curve
  around?: BodyId
  /** Farthest from there, km. */
  far?: number
}

/** How strongly an egg of 0.2 tons per cubic meter pulls, for each cubic km between its three half lengths, km^3/s^2. */
const SNOW = 6.6743e-20 * 0.2e12 * (4 / 3) * Math.PI

/** Sun-centered positions in km, from JPL data, and for Hera from a plan of ESA, too. */
export class SolarSystem {
  /** One for everything but some probes, in order of time. */
  private readonly legs = new Map<BodyId, Leg[]>()
  /** Stars that somebody has met on the way. */
  private readonly added = new Map<BodyId, { curve: Curve; around?: BodyId }>()
  /** For each planet, the moons that swing it around, with their share of the system's mass. */
  private readonly pulls = new Map<BodyId, { curve: Curve; share: number }[]>()
  /** For a planet that circles a point outside of itself: the moon that does this to it, and how much of the way to that moon the point is away. */
  private readonly partners = new Map<BodyId, { moon: BodyId; share: number }>()
  /** Positions of one moment, because every part of a frame asks for the same ones. */
  private memo = new Map<BodyId, Vec3>()
  private memoTime = NaN

  constructor(curves: Map<string, Curve>) {
    this.take(curves)
  }

  /** Once more when more curves have arrived. */
  take(curves: Map<string, Curve>) {
    this.legs.clear()
    for (const [id, leg] of this.added) this.legs.set(id, [leg])
    for (const [key, curve] of curves) {
      const [name, planet] = key.split('@')
      const id = bodyOf(name)
      this.legs.set(id, [...(this.legs.get(id) ?? []), { curve, around: (planet as BodyId | undefined) ?? info(id).parent }])
    }
    for (const planet of this.legs.keys()) {
      const moons = moonsOf(planet).filter((m) => this.has(m) && sways(m, this.curve(m).meta))
      if (moons.length) this.pulls.set(planet, moons.map((m) => ({ curve: this.curve(m), share: shareOf(m) })))
      const moon = moons.find((m) => shareOf(m) * orbitKm(m) > radiusOf(planet))
      if (moon) this.partners.set(planet, { moon, share: shareOf(moon) })
    }
    for (const { id, of, number, parent } of SPOTS) {
      const way = this.legs.get(COUPLES[of].small)?.[0].curve
      const [large, small] = massesOf(of)
      if (way) this.legs.set(id, [{ curve: new SpotCurve(id, number, way, small / (large + small)), around: parent }])
    }
  }

  /** One more star or satellite. It stays when other curves arrive later. */
  add(id: BodyId, curve: Curve, around?: BodyId) {
    this.added.set(id, { curve, around })
    this.legs.set(id, [{ curve, around }])
  }

  /** Whether the data of a body has arrived, for whatever dates it is. */
  has(id: BodyId) {
    return id === 'sun' || this.legs.has(id)
  }

  /** Where two legs overlap, the later one counts. Without data for this moment, the first one stands in. */
  private leg(id: BodyId, t: number) {
    const legs = this.legs.get(id)
    if (!legs) throw new Error(`No data for ${id}`)
    for (let i = legs.length - 1; i > 0; i--) if (legs[i].curve.covers(t)) return legs[i]
    return legs[0]
  }

  /** The JPL curve of a body: around the Sun, or around its planet for a moon. Only for some probes it depends on the time. */
  curve(id: BodyId, t = NaN) {
    return this.leg(id, t).curve
  }

  /** The planet that a body circles at a moment. Undefined if that is the Sun. */
  around(id: BodyId, t: number) {
    return id === 'sun' ? undefined : this.leg(id, t).around
  }

  /** Pluto has one: both circle a point between them. All other planets have theirs inside. */
  partner(planet: BodyId) {
    return this.partners.get(planet)
  }

  /** First and last moment that there is data for. The Sun is where everything is counted from, so it needs none. */
  span(id: BodyId): { start: number; end: number } {
    if (id === 'sun') return RANGE
    const legs = this.legs.get(id)!
    return { start: legs[0].curve.meta.start, end: legs.at(-1)!.curve.meta.end }
  }

  /** Largest step in JPL's path of a probe. */
  jump(id: BodyId) {
    return this.legs.get(id)!.flatMap(({ curve: { meta } }) => (meta.kind === 'track' && meta.jump) || []).sort((a, b) => b.km - a.km)[0]
  }

  /** Whether there is data for this moment. For probes and some small moons it begins or ends between 1950 and 2100. */
  exists(id: BodyId, t: number) {
    if (id === 'sun') return true
    if (!this.has(id)) return false
    const curve = this.curve(id, t)
    return curve.covers(t) && (curve.meta.kind !== 'swing' || curve.meta.base.covers(t))
  }

  /** Half the width of an orbit, km. For the way of a probe, its largest distance. A star has one if it is part of a pair or circles a black hole. */
  reachKm(id: BodyId, t: number) {
    const leg = this.leg(id, t)
    if (leg.curve.meta.kind === 'swing') return leg.curve.meta.reachKm
    if (isDeep(id)) return 0
    if (leg.curve instanceof Sets) return leg.curve.reach(t).far
    if (!isProbe(id)) return orbitKm(id)
    return (leg.far ??= Math.max(...Array.from((leg.curve as Track).breaks, (at) => length(leg.curve.position(at)))))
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
    let p = add(this.anchor(id, t), this.leg(id, t).curve.position(t))
    // JPL gives the center of mass of a planet and its moons. The planet stands opposite them.
    for (const { curve, share } of this.pulls.get(id) ?? []) p = sub(p, scale(curve.position(t), share))
    return p
  }

  /** Where the center of mass of a planet and its moons is. That takes a hundredth of the time, and is next to the planet. */
  middleOf(id: BodyId, t: number): Vec3 {
    return this.pulls.has(id) ? add(this.anchor(id, t), this.leg(id, t).curve.position(t)) : this.position(id, t)
  }
  /** How far its moons can swing a planet away from there, km. */
  swayKm(id: BodyId) {
    // All of these moons move nearly in circles.
    return (this.pulls.get(id) ?? []).reduce((sum, { curve, share }) => sum + share * 1.2 * length(curve.position(0)), 0)
  }

  /** The point that the curve of a body is measured from. */
  anchor(id: BodyId, t: number): Vec3 {
    const { curve, around } = this.leg(id, t)
    if (curve.meta.kind === 'swing') return curve.meta.base.position(t)
    if (!around) return [0, 0, 0]
    return fromCenterOfMass(curve.meta) ? this.curve(around).position(t) : this.position(around, t)
  }

  /** km/s relative to `around`, by central difference over two minutes, or less for what turns quickly. */
  speed(id: BodyId, t: number, around: BodyId = 'sun', seconds = 60) {
    const h = seconds / 86400
    if (!this.exists(id, t - h) || !this.exists(id, t + h)) return null
    const at = (x: number) => sub(this.position(id, x), this.position(around, x))
    return length(sub(at(t + h), at(t - h))) / (2 * seconds)
  }

  /**
   * How far from the Sun the orbit of a planet lies in a direction, km. It hardly ever meets that line, so this is
   * the distance of the place on the ellipse, as the planet moves at `t`, that is straight above or below it.
   */
  orbitToward(id: BodyId, direction: Vec3, t: number) {
    const { start, end } = this.span(id)
    const h = 0.5
    const at = Math.max(start + h, Math.min(end - h, t))
    const p = this.position(id, at)
    const v = scale(sub(this.position(id, at + h), this.position(id, at - h)), 1 / (2 * h * 86400))
    const gm = physical('sun')!.gm! + (physical(id)!.gm ?? 0)
    const spin = cross(p, v)
    const toPerihelion = sub(scale(cross(v, spin), 1 / gm), unit(p))
    const [x, y] = direction
    return dot(spin, spin) / gm / (1 + dot(toPerihelion, unit([x, y, -(spin[0] * x + spin[1] * y) / spin[2]])))
  }

  /**
   * How much of the Sun a planet leaves free for something beside it, from 0 to 1. The planet counts as wide as it is in that
   * direction. Its air, which bends some red light into the shadow, is left out.
   */
  sunlit(p: Vec3, planet: BodyId, north: Vec3, t: number) {
    const [wide, , flat] = physical(planet)!.radii!
    // Stretched along its axis until the planet is a ball.
    const round = (v: Vec3) => add(v, scale(north, dot(v, north) * (wide / flat - 1)))
    const down = round(sub(this.position(planet, t), p))
    const sun = round(scale(p, -1))
    const [far, away] = [length(down), length(sun)]
    if (far <= wide) return 0
    const [globe, disk] = [Math.asin(wide / far), radiusOf('sun') / away]
    const apart = Math.atan2(length(cross(down, sun)), dot(down, sun))
    if (apart >= globe + disk) return 1
    if (apart <= Math.abs(globe - disk)) return globe > disk ? 0 : 1 - (globe / disk) ** 2
    // What two circles share.
    const corner = (a: number, b: number) => Math.acos(Math.max(-1, Math.min(1, (apart * apart + a * a - b * b) / (2 * apart * a))))
    const slice = (r: number, angle: number) => r * r * (angle - Math.sin(angle) * Math.cos(angle))
    return 1 - (slice(globe, corner(globe, disk)) + slice(disk, corner(disk, globe))) / (Math.PI * disk * disk)
  }

  distance(a: BodyId, b: BodyId, t: number) {
    return length(sub(this.position(a, t), this.position(b, t)))
  }

  /**
   * Hill radius, km: how far a body's gravity rules over that of what it circles,
   * a * cbrt(m / 3M). Inside it the free camera travels along with the body. Nobody has measured the masses of Sedna,
   * Arrokoth, and Apophis, and those of spacecraft are not here. For the camera they count as if they were as loose as snow. This is shown nowhere.
   */
  hill(id: BodyId, t: number) {
    if (id === 'sun') return Infinity
    // Between the stars, that would lead far beyond what circles it here.
    if (isDeep(id)) return Math.max(radiusOf(id) * 1000, ...moonsOf(id).map((m) => 3 * orbitKm(m)))
    const parent = info(id).parent ?? 'sun'
    const { gm, radii } = physical(id) ?? {}
    const pull = gm ?? (parent === 'sun' && radii ? SNOW * radii[0] * radii[1] * radii[2] : 0)
    return this.distance(id, parent, t) * Math.cbrt(pull / (3 * physical(parent)!.gm!))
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

  /** How long sunlight needs to a body, seconds, from surface to surface as on a ride. Right before the data ends, without its motion on the way. */
  sunlight(id: BodyId, t: number) {
    const edge = outlineOf(id)
    return this.aimLight(id, t, edge)?.seconds ?? (this.distance('sun', id, t) - radiusOf('sun') - edge) / C_KM_S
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
