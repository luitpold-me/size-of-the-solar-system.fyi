import type { Vec3 } from './ephemeris.ts'
import { drift } from './swarm.ts'

/**
 * The motion of moons far from their planet, where the Sun pulls so hard that no ellipse fits for long. Between two
 * states made from JPL's data, each moves along exact ellipses around the planet, and twice in every step everything
 * else pulls (second order of Laskar and Robutel 2001, https://doi.org/10.1023/A:1012098603882).
 * Lengths are in km and times in days.
 */

/** What pulls on a moon, apart from its planet as a point. */
export interface Field {
  /** Mass of the planet and its inner moons times the gravitational constant, km^3/day^2. */
  gm: number
  /** How much its flat shape and its big moons add, km^2, and the axis of both. */
  flat: number
  pole: Vec3
  /** The Sun and the other giant planets: the same kind of mass, and where they are, seen from the planet, one after the other. */
  others: number[]
  at: (t: number) => Float64Array
}

const FIRST = 0.5 - Math.sqrt(3) / 6
const MIDDLE = Math.sqrt(3) / 3

function kick(s: Float64Array, o: number, t: number, days: number, { gm, flat, pole, others, at }: Field) {
  const [x, y, z] = [s[o], s[o + 1], s[o + 2]]
  const square = x * x + y * y + z * z
  const r = Math.sqrt(square)
  const up = (x * pole[0] + y * pole[1] + z * pole[2]) / r
  const near = (-1.5 * gm * flat) / (square * square)
  const out = (near * (1 - 5 * up * up)) / r
  let ax = out * x + 2 * near * up * pole[0]
  let ay = out * y + 2 * near * up * pole[1]
  let az = out * z + 2 * near * up * pole[2]
  const p = at(t)
  for (let i = 0; i < others.length; i++) {
    // What pulls the moon, less what pulls its planet the same way.
    const [px, py, pz] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
    const [dx, dy, dz] = [px - x, py - y, pz - z]
    const moon = others[i] / (dx * dx + dy * dy + dz * dz) ** 1.5
    const planet = others[i] / (px * px + py * py + pz * pz) ** 1.5
    ax += dx * moon - px * planet
    ay += dy * moon - py * planet
    az += dz * moon - pz * planet
  }
  s[o + 3] += ax * days
  s[o + 4] += ay * days
  s[o + 5] += az * days
}

/** Moves the moon whose place and speed begin at index `o` of `s` by one step, forward or backward. */
export function fall(s: Float64Array, o: number, t: number, days: number, field: Field) {
  drift(s, o, FIRST * days, field.gm)
  kick(s, o, t + FIRST * days, days / 2, field)
  drift(s, o, MIDDLE * days, field.gm)
  kick(s, o, t + (FIRST + MIDDLE) * days, days / 2, field)
  drift(s, o, FIRST * days, field.gm)
}
