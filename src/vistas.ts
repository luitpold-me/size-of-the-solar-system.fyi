/** Views of everything there is out there: each has a card, and a place that the camera goes to. */
import { SPIRAL_ARMS, type TraceId } from './arms.ts'
import { CLUSTERS, type ClusterId } from './clusters.ts'
import type { Vec3 } from './ephemeris.ts'
import { CENTER, GALACTIC } from './galactic.ts'
import { LY_KM, add, scale, sub } from './system.ts'
import { tr } from './words.ts'

export interface Vista {
  id: VistaId
  name: string
  /** The name in English. */
  key: string
  kind: string
  /** Other words for it, for the search. */
  also: string
  rank: number
  /** Whether it is about the galaxy, in which everything around the Sun is one spot. */
  wide?: true
  /** What the shorter side of the screen shows. */
  viewKm: number
  /** The middle of the view, km from the Sun. */
  middle: Vec3
  /** Where the free view looks. Missing: where it looks already. */
  ahead?: Vec3
}
export type VistaId = 'stars' | 'ages' | 'galaxy' | TraceId | ClusterId

// From the north, so that the disc lies level on the screen. The Sun stands to the left of the center and moves away from us.
const LEVEL = add(scale(GALACTIC[1], Math.cos(0.85)), scale(GALACTIC[2], -Math.sin(0.85)))

export const VISTAS: Vista[] = [
  { id: 'stars', name: tr('Stars we can see'), key: 'Stars we can see', kind: 'With the eye and binoculars, from Earth', also: 'Stars', rank: 2.35, viewKm: 2500 * LY_KM, middle: [0, 0, 0] },
  {
    id: 'ages', name: tr('Stars over time'), key: 'Stars over time', kind: 'Where they were, and where they will be', rank: 2.355, viewKm: 160 * LY_KM, middle: [0, 0, 0],
    also: ['Time travel', 'Timeline', 'Future', 'Past', 'Million years', 'Motion of the stars'].join(' '),
  },
  {
    id: 'galaxy', name: tr('Milky Way'), key: 'Milky Way', kind: 'Our galaxy', rank: 2.36, wide: true,
    also: ['Galaxy', 'Spiral arms', 'Cepheids', 'Open clusters', 'Globular clusters'].join(' '),
    viewKm: 110_000 * LY_KM, middle: scale(CENTER, LY_KM), ahead: LEVEL,
  },
  ...SPIRAL_ARMS.map(({ id, name, key, also, rank, points }): Vista => {
    const [least, most] = [Math.min, Math.max].map((pick) => [0, 1, 2].map((axis) => pick(...points.map((p) => p[axis]))) as Vec3)
    return {
      id, name, key, kind: 'Spiral arm', also, rank, wide: true, middle: scale(add(least, most), LY_KM / 2), ahead: LEVEL,
      // A short one alone would leave open where in the galaxy it is.
      viewKm: Math.max(45_000, 1.3 * Math.hypot(...sub(most, least))) * LY_KM,
    }
  }),
  ...CLUSTERS.map(({ id, name, key, also, at, half }): Vista => ({ id, name, key, kind: 'Star cluster', also, rank: 1.5, viewKm: 8 * half * LY_KM, middle: scale(at, LY_KM) })),
]
export const vistaOf = (id: string) => VISTAS.find((v) => v.id === id)
