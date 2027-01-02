import type { BodyId } from './bodies.ts'
import { toView } from './camera.ts'
import { cross } from './elements.ts'
import type { Vec3 } from './ephemeris.ts'
import type { Placement } from './labels.ts'
import { circle } from './paths.ts'
import { asideOf, ringPartOf, ringsOf, type RingId, type RingPart } from './ring-parts.ts'
import { axesOf } from './rotation.ts'
import { PathLine, type Frame, type SolarScene } from './scene.ts'
import { add, dot, length, radiusOf, scale, sub, unit, type SolarSystem } from './system.ts'

const RINGED = ['saturn', 'uranus', 'jupiter', 'neptune'] as const
/** From this radius on the screen on a ring can be meant, and have a name, px. */
const LARGE = { meant: 40, named: 90 }
/** A gap or a narrow ring within another one counts when somebody is this close to it, px, and no farther away than a part of what a finger misses. */
const CLOSE = 3
/** The names are around the right end of the rings, where they lie apart also when seen from the side: up to so many degrees from there, seen from the side and from above. */
const SPREAD = [15, 62]
const RAD = Math.PI / 180
/** So many times its radius away from its planet, somebody is well outside of a ring. */
const INSIDE = 1.3
/** Lines are drawn a little closer to the eye than the rings that they mark, or both would fight for every pixel. */
const CLOSER = 1e-3
/** What lets so little light pass hides what is behind it, and can be picked in front of its planet. */
const SOLID = 0.95

export interface Seen {
  frame: Frame
  /** One over the distance of the eye from the focus, never 0. */
  k: number
  eye: Vec3
  center: { x: number; y: number }
  pxPerKm: number
  /** Whether a globe is in front of a point. */
  hides(p: Vec3): boolean
}

/** What makes single rings something to point at: which one is meant, lines along its edges, and the names. */
export class RingMarks {
  private readonly lines = [new PathLine('#fff'), new PathLine('#fff')]
  private readonly system: SolarSystem

  constructor(scene: SolarScene, system: SolarSystem) {
    this.system = system
    for (const line of this.lines) {
      line.mesh.visible = false
      scene.add(line)
    }
  }

  /**
   * The ring at a point of the screen. `rayAt` gives the line of sight for an offset from there in px. `beside` is a body
   * that is there or close by as well. Then only a dense ring counts, and only right there.
   */
  at(t: number, eye: Vec3, rayAt: (dx: number, dy: number) => Vec3, reach: number, beside?: BodyId): RingId | undefined {
    const step = length(sub(rayAt(1, 0), rayAt(0, 0)))
    for (const planet of RINGED) {
      const middle = sub(this.system.position(planet, t), eye)
      const north = axesOf(planet, t, this.system)[2]
      const ray = rayAt(0, 0)
      const hit = (way: Vec3) => {
        const along = dot(middle, north) / dot(way, north)
        return along > 0 && Number.isFinite(along) ? { along, at: sub(scale(way, along), middle) } : null
      }
      const [here, right, down] = [hit(ray), hit(rayAt(1, 0)), hit(rayAt(0, 1))]
      if (!here || !right || !down) continue
      const r = length(here.at)
      /** How many km from the planet one px is, in the direction in which that is least. */
      const km = Math.hypot(length(right.at) - r, length(down.at) - r)
      const before = this.globeAt(middle, ray, planet)
      if (before !== null && before < here.along) continue
      let [best, least]: [RingPart | null, number] = [null, Infinity]
      for (const part of ringsOf(planet)) {
        if ((part.core?.[1] ?? part.to) / length(middle) / step < LARGE.meant) continue
        const dense = part.edges !== undefined && part.edges[2] < SOLID
        if (beside && !dense) continue
        const from = length(sub(here.at, asideOf(part, north, t)))
        const [inner, outer] = part.core ?? [part.from, part.to]
        const off = Math.max(inner - from, from - outer, 0) / km
        const wide = (outer - inner) / km
        // From inside of a faint ring, it is everywhere in the sky, also where its bright part looks narrow on the other side of the planet.
        const within = length(middle) > part.from && length(middle) < part.to
        if (!dense && !part.gap && (within || (wide > 2 * reach && length(middle) < INSIDE * outer))) continue
        if (part.gap && wide < 1) continue
        if (off > (beside || (wide > 2 * reach && !dense) ? 0 : part.gap ? Math.min(reach, CLOSE) : reach)) continue
        // On the same spot, the narrower one is meant. Beside them, the closest, and a dense one rather than the faint one that is there.
        const worth = (off > 0 && !part.gap ? 1e6 * (1 + off) : wide) + (dense || part.gap ? 0 : 1e9)
        if (worth < least) [best, least] = [part, worth]
      }
      if (best) return best.id
    }
  }

  /** How far away a planet is on a line of sight, or null beside it. */
  private globeAt(middle: Vec3, ray: Vec3, planet: BodyId) {
    const along = dot(middle, ray)
    const beside = length(sub(middle, scale(ray, along)))
    const radius = radiusOf(planet)
    return along > 0 && beside < radius ? along - Math.sqrt(radius * radius - beside * beside) : null
  }

  /** Lines along the edges of one ring. */
  mark(id: string | null, t: number, { frame, k, eye, pxPerKm }: Seen) {
    const part = ringPartOf(id ?? '')
    for (const line of this.lines) line.mesh.visible = false
    if (!part) return
    const north = axesOf(part.planet, t, this.system)[2]
    const planet = this.system.position(part.planet, t)
    const across = unit(cross(north, Math.abs(north[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]))
    const plane: [Vec3, Vec3] = [across, cross(north, across)]
    const middle = add(planet, asideOf(part, north, t))
    const closer = add(eye, scale(sub(middle, eye), 1 - CLOSER))
    const px = pxPerKm / (k * length(sub(planet, eye)))
    const edges = (part.to - part.from) * px < 3 ? [(part.from + part.to) / 2] : [part.from, part.to]
    edges.forEach((km, i) => {
      this.lines[i].mesh.visible = true
      this.lines[i].set(circle(closer, km * (1 - CLOSER), frame.focus, frame.height, plane), 2.2, 0, true, frame)
    })
  }

  /** Where the names of a planet's rings go. */
  names(planet: BodyId | null, t: number, { frame, k, eye, center, pxPerKm, hides }: Seen, only?: RingId | null): Placement<RingId>[] {
    const parts = planet ? ringsOf(planet) : []
    if (!parts.length) return []
    const north = axesOf(planet!, t, this.system)[2]
    const middle = this.system.position(planet!, t)
    const toEye = sub(eye, middle)
    // Seen from the side, rings are widest at right angles to the line of sight. Seen from above they are round, and the right of the screen is as good.
    const steep = Math.abs(dot(toEye, north)) / length(toEye)
    const widest = unit(cross(north, sub(toEye, scale(north, dot(toEye, north)))))
    const { right } = frame.basis
    const side = unit(add(scale(widest, (1 - steep) * (dot(widest, right) < 0 ? -1 : 1)), scale(sub(right, scale(north, dot(right, north))), steep)))
    const near = cross(north, side)
    const spread = (SPREAD[0] + (SPREAD[1] - SPREAD[0]) * steep) * RAD
    const px = pxPerKm / (k * length(toEye))
    const sorted = [...parts].sort((a, b) => a.to - b.to)
    return sorted.flatMap((part, i) => {
      const chosen = part.id === only
      const [from, to] = part.core ?? [part.from, part.to]
      const km = (from + to) / 2
      if (!chosen && (km * px < LARGE.named || (part.gap && (to - from) * px < 1))) return []
      const angle = (sorted.length > 1 ? (i / (sorted.length - 1)) * 2 - 1 : 0) * spread
      const p = add(middle, add(asideOf(part, north, t), add(scale(side, km * Math.cos(angle)), scale(near, km * Math.sin(angle)))))
      if (hides(p)) return []
      const v = toView(p, frame.focus, frame.basis)
      const w = 1 + v[2] * frame.k
      return [{ id: part.id, x: center.x + (v[0] * pxPerKm) / w, y: center.y - (v[1] * pxPerKm) / w, radius: 0, visible: w > 1e-6, bare: true as const, rank: part.rank - i / 1000 }]
    })
  }
}
