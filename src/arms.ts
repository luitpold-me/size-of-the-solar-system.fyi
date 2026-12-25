/** Lines in the Milky Way: the spiral arms as far as they were measured, and how far the naked eye sees. */
import { GALACTIC } from './galactic.ts'
import type { Vec3 } from './ephemeris.ts'
import { PARSEC_LY } from './star-files.ts'
import { tr } from './words.ts'

export interface Trace {
  id: TraceId
  name: string
  rank: number
  /** Light-years from the Sun, on ecliptic axes. */
  points: Vec3[]
  /** Where its name stands. */
  at: Vec3
  /** Drawn over the dots, which would hide so small a circle. */
  over?: true
}
export type TraceId = `trace-${string}`

const DEG = Math.PI / 180
/** From the Sun to the center as Reid et al. 2019 found it, kpc. Their arms are laid out around that. */
const CENTER_KPC = 8.15
/** In the plane of the galaxy: so many kpc from the Sun toward the center, and toward where the Sun is heading. */
const inPlane = (ahead: number, aside: number): Vec3 =>
  [0, 1, 2].map((i) => (GALACTIC[0][i] * ahead + GALACTIC[1][i] * aside) * 1000 * PARSEC_LY) as Vec3

/**
 * Table 2 of Reid et al. 2019, https://arxiv.org/abs/1910.03357: angles around the center between which an arm was traced,
 * counted from the Sun, in degrees. Then the angle and the distance from the center, kpc, where it bends, and how steeply it
 * winds before and after that.
 */
const ARMS: [name: string, from: number, to: number, bend: number, kpc: number, before: number, after: number][] = [
  ['3-kpc Arm', 15, 18, 15, 3.52, -4.2, -4.2],
  ['Norma Arm', 5, 54, 18, 4.46, -1, 19.5],
  ['Scutum–Centaurus Arm', 0, 104, 23, 4.91, 14.1, 12.1],
  ['Sagittarius–Carina Arm', 2, 97, 24, 6.04, 17.1, 1],
  ['Local Arm', -8, 34, 9, 8.26, 11.4, 11.4],
  ['Perseus Arm', -23, 115, 40, 8.87, 10.3, 8.7],
  ['Outer Arm', -16, 71, 18, 12.24, 3, 9.4],
]
const arms = ARMS.map(([name, from, to, bend, kpc, before, after]): Trace => {
  const at = (angle: number) => {
    const away = kpc * Math.exp(-(angle - bend) * DEG * Math.tan((angle < bend ? before : after) * DEG))
    return inPlane(CENTER_KPC - away * Math.cos(angle * DEG), away * Math.sin(angle * DEG))
  }
  const steps = Math.ceil((to - from) / 1.5)
  return {
    id: `trace-${name.split(/[ –]/)[0].toLowerCase()}`, name: tr(name), rank: 2, at: at(from + (to - from) * 0.7),
    points: Array.from({ length: steps + 1 }, (_, i) => at(from + ((to - from) * i) / steps)),
  }
})

/** Of the stars that the naked eye sees from Earth, 97 in 100 are closer than this, light-years. */
export const SEEN_LY = 4000
const round = (angle: number) => inPlane((SEEN_LY / 1000 / PARSEC_LY) * Math.cos(angle), (SEEN_LY / 1000 / PARSEC_LY) * Math.sin(angle))
export const TRACES: Trace[] = [
  ...arms, { id: 'trace-seen', name: tr('Nearly all stars we see'), rank: 3, at: round(-2), over: true, points: Array.from({ length: 121 }, (_, i) => round((i / 60) * Math.PI)) },
]
export const traceOf = (id: string) => TRACES.find((trace) => trace.id === id)
