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

export interface Arm extends Trace {
  /** The name in English. */
  key: string
  article: string
  also: string
  /** What the paper found out about it. */
  text: string
  /** Places where massive stars are born, whose distances showed where the arm is. */
  places: number
  /** How far it was traced, how far it is from the center there, how close it comes to the Sun, and how wide it is with nine in ten of the places inside. Light-years. */
  long: number
  away: [from: number, to: number]
  near: number
  wide: number
  /** How steeply it winds, degrees. 0 would be a circle, and what is below that winds the other way. */
  steep: [from: number, to: number]
  /** Well-known places in it and their distances from the Sun, light-years. */
  known: [name: string, ly: number][]
}

/**
 * Table 2 of Reid et al. 2019, https://arxiv.org/abs/1910.03357: how many places were measured, the angles around the
 * center between which they are, counted from the Sun, in degrees. Then the angle and the distance from the center, kpc,
 * where the arm bends, how steeply it winds before and after that, and how far the places scatter to both sides, kpc.
 * The well-known places come with their parallaxes from table 1, thousandths of an arcsecond.
 */
const ARMS: [key: string, article: string, also: string, text: string, numbers: number[], known?: [name: string, parallax: number][]][] = [
  ['3-kpc Arm', 'Near_3_kpc_Arm', '', tr('It belongs to the bar in the middle of the galaxy, and may not be a true spiral arm.'),
    [3, 15, 18, 15, 3.52, -4.2, -4.2, 0.18]],
  ['Norma Arm', 'Norma_Arm', '', tr('It begins near the end of the bar in the middle of the galaxy. Most likely it runs around the far side of the center and comes back as the Outer Arm.'),
    [11, 5, 54, 18, 4.46, -1, 19.5, 0.14]],
  ['Scutum–Centaurus Arm', 'Scutum%E2%80%93Centaurus_Arm', 'Scutum–Crux Arm', tr('It seems to go on behind the center and to come out on our side again, outside of all the other arms. One place on the far side, 67,000 light-years from us, lies close to that way.'),
    [36, 0, 104, 23, 4.91, 14.1, 12.1, 0.23], [['W33', 0.408]]],
  ['Sagittarius–Carina Arm', 'Carina%E2%80%93Sagittarius_Arm', '', tr('It has a gap about 6,500 light-years long, and a sharp bend there. On one side of it the arm winds steeply, on the other it is almost part of a circle.'),
    [35, 2, 97, 24, 6.04, 17.1, 1, 0.27], [['Omega Nebula', 0.499], ['W51', 0.185]]],
  ['Local Arm', 'Orion_Arm', 'Orion Arm Orion Spur', tr('This is where we live. It is a separate piece and does not wind around the whole galaxy, but many massive stars are born in it.'),
    [28, -8, 34, 9, 8.26, 11.4, 11.4, 0.31], [['Orion Nebula', 2.421], ['Star VY Canis Majoris', 0.855], ['DR21', 0.666]]],
  ['Perseus Arm', 'Perseus_Arm', '', tr('It was long taken for one of the two main arms. But along some 26,000 light-years of it, few massive stars are born.'),
    [41, -23, 115, 40, 8.87, 10.3, 8.7, 0.35], [['W3', 0.512], ['NGC 7538', 0.378], ['W49', 0.09]]],
  ['Outer Arm', 'Norma_Arm', 'Cygnus Arm', tr('Most likely it is the other end of the Norma Arm. Beyond the Sun, seen from the center, it bends and is almost part of a circle from there on.'),
    [11, -16, 71, 18, 12.24, 3, 9.4, 0.65], [['S269', 0.242], ['Star V838 Monocerotis', 0.163]]],
]
/** Nine in ten of what scatters evenly to both sides are within this many times the usual distance. */
const MOST = 1.645
export const SPIRAL_ARMS: Arm[] = ARMS.map(([key, article, also, text, [places, from, to, bend, kpc, before, after, scatter], known = []]) => {
  const ly = 1000 * PARSEC_LY
  const awayAt = (angle: number) => kpc * Math.exp(-(angle - bend) * DEG * Math.tan((angle < bend ? before : after) * DEG))
  const at = (angle: number) => inPlane(CENTER_KPC - awayAt(angle) * Math.cos(angle * DEG), awayAt(angle) * Math.sin(angle * DEG))
  const steps = Math.ceil((to - from) / 1.5)
  const angles = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps)
  const points = angles.map(at)
  const away = angles.map((angle) => awayAt(angle) * ly)
  return {
    id: `trace-${key.split(/[ –]/)[0].toLowerCase()}`, name: tr(key), key, article, also, text, rank: 2, at: at(from + (to - from) * 0.7), points, places,
    long: points.slice(1).reduce((sum, p, i) => sum + Math.hypot(...p.map((x, axis) => x - points[i][axis])), 0),
    away: [Math.min(...away), Math.max(...away)], near: Math.min(...points.map((p) => Math.hypot(...p))), wide: 2 * MOST * scatter * ly,
    steep: [Math.min(before, after), Math.max(before, after)], known: known.map(([name, parallax]) => [tr(name), ly / parallax]),
  }
})

/** Of the stars that the naked eye sees from Earth, 97 in 100 are closer than this, light-years. */
export const SEEN_LY = 4000
const round = (angle: number) => inPlane((SEEN_LY / 1000 / PARSEC_LY) * Math.cos(angle), (SEEN_LY / 1000 / PARSEC_LY) * Math.sin(angle))
export const TRACES: Trace[] = [
  ...SPIRAL_ARMS, { id: 'trace-seen', name: tr('Nearly all naked-eye stars'), rank: 3, at: round(-2), over: true, points: Array.from({ length: 121 }, (_, i) => round((i / 60) * Math.PI)) },
]
export const traceOf = (id: string) => TRACES.find((trace) => trace.id === id)
export const armOf = (id: string) => SPIRAL_ARMS.find((arm) => arm.id === id)
