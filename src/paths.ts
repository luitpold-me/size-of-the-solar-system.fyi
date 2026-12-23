import type { Vec3 } from './ephemeris.ts'
import type { Dashes } from './scene.ts'
import type { BodyId, SolarSystem } from './system.ts'
import { add, length, sub } from './system.ts'

/** Half of one orbit in days: JPL sidereal periods (see sources: planets, satellites). */
const HALF_ORBIT = { earth: (1.0000174 * 365.25) / 2, moon: 27.322 / 2, neptune: (164.79132 * 365.25) / 2 }

/** Even steps along the whole path, plus ever finer steps toward the body, so any zoom looks smooth. */
function offsets(back: number, ahead: number, steps: number) {
  const step = (back + ahead) / steps
  const near: number[] = []
  for (let d = 10 / 86400; d < step * 2; d *= 1.25) near.push(d)
  const all = [0, ...near.map((d) => -d), ...near]
  for (let i = 0; i <= steps; i++) all.push(-back + i * step)
  return all.filter((d) => d >= -back && d <= ahead).sort((a, b) => a - b)
}

export interface Path {
  points: Vec3[]
  /** -1 is the oldest point, 0 the body itself, 1 the furthest point ahead. */
  phase: number[]
  /** Orbits are dashed. The path of a probe is one solid line. */
  dashes: Dashes | null
}

const OFFSETS = Object.fromEntries(Object.entries(HALF_ORBIT).map(([id, half]) => [id, offsets(half, half, 240)]))

/** One orbit around `t`: half of it behind the body, half ahead. All points come from JPL data. */
export function orbitPath(id: 'earth' | 'moon' | 'neptune', t: number, system: SolarSystem): Path {
  const half = HALF_ORBIT[id]
  const list = OFFSETS[id]
  const center = id === 'moon' ? system.position('earth', t) : null
  const points = list.map((d) =>
    center ? add(center, system.track('moon').position(t + d)) : system.position(id, t + d))
  return {
    points,
    phase: list.map((d) => d / half),
    dashes: { t, days: list, perKm: (list[1] - list[0]) / length(sub(points[1], points[0])) },
  }
}

let voyagerFixed: { t: number[]; p: Vec3[] } | null = null

/** The whole flight as JPL has it: launch in 1977 to the end of the prediction. */
export function voyagerPath(t: number, system: SolarSystem): Path {
  const track = system.track('voyager1')
  if (!voyagerFixed) {
    const times: number[] = []
    const b = track.breaks
    for (let i = 0; i < b.length - 1; i++) for (let j = 0; j < 4; j++) times.push(b[i] + ((b[i + 1] - b[i]) * j) / 4)
    times.push(b[b.length - 1])
    voyagerFixed = { t: times, p: times.map((x) => track.position(x)) }
  }
  const near = track.covers(t) ? offsets(400, 400, 8).map((d) => t + d).filter((x) => track.covers(x)) : []
  const merged = [
    ...voyagerFixed.t.map((x, i) => ({ x, p: voyagerFixed!.p[i] })),
    ...near.map((x) => ({ x, p: track.position(x) })),
  ].sort((a, b) => a.x - b.x)
  return {
    points: merged.map((m) => m.p),
    phase: merged.map((m) => (m.x <= t ? (m.x - t) / (t - track.start || 1) : (m.x - t) / (track.end - t || 1))),
    dashes: null,
  }
}

export const PATH_IDS = ['neptune', 'earth', 'moon', 'voyager1'] as const satisfies BodyId[]
